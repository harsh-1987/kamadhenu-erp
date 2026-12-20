// src/App.jsx
import React, { useState, useEffect } from 'react';
import { fetchFarmsFromDb, syncFarmToDb } from './services/farmSync';
import { translations, INITIAL_FARMS } from './translations';
import {
  getRatecard,
  detectDefaultRegion,
  formatPriceByRegion,
} from './config/pricing';
import { addLactationCycleToCow } from './utils/cattleHistory';
import { loadDynamicPlans, computeCyclePrice } from './config/planStore';
import Navbar from './components/Navbar';
import RegistrationModal from './modules/auth/RegistrationModal';
import BreedMarketplace from './modules/marketplace/BreedMarketplace';
import SuperAdminDashboard from './modules/admin/SuperAdminDashboard';
import FarmDashboard from './modules/erp/FarmDashboard';
import LoginModal from './components/LoginModal';

export default function App() {
  const [lang, setLang] = useState('en');
  const [theme, setTheme] = useState('dark');
  const [currentView, setCurrentView] = useState(() => localStorage.getItem('kamadhenu_current_view') || 'landing');
  const [selectedPlanForReg, setSelectedPlanForReg] = useState('GROWTH');
  const [toast, setToast] = useState('');

  // Configurable Region / Ratecard ('IN' | 'CROSS_BORDER')
  const [region, setRegion] = useState(() => detectDefaultRegion());
  const [dynamicPlans, setDynamicPlans] = useState(() => loadDynamicPlans());
  const [billingCycle, setBillingCycle] = useState('MONTHLY');

  useEffect(() => {
    const syncPlans = () => setDynamicPlans(loadDynamicPlans());
    window.addEventListener('kamadhenu-plans-updated', syncPlans);
    window.addEventListener('storage', syncPlans);
    return () => {
      window.removeEventListener('kamadhenu-plans-updated', syncPlans);
      window.removeEventListener('storage', syncPlans);
    };
  }, []);
  const activeRatecard = getRatecard(region, dynamicPlans);
  const isInternational = region === 'CROSS_BORDER';

  const formatPlanPrice = (planKey) => formatPriceByRegion(planKey, region, dynamicPlans);

  const [deviceSessions, setDeviceSessions] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(DEVICE_SESSION_KEY) || '{}');
    } catch (_) {
      return {};
    }
  });
  const [deviceLimitPrompt, setDeviceLimitPrompt] = useState(null);

  const registerOrCheckDevice = (farmObj) => {
    if (!farmObj?.id) return true;
    const maxDev = getPlanMaxDevices(farmObj.plan, dynamicPlans);
    const me = getCurrentDeviceInfo();
    const list = Array.isArray(deviceSessions[farmObj.id]) ? deviceSessions[farmObj.id] : [];
    const existingIdx = list.findIndex(d => d.id === me.id);
    const now = Date.now();
    if (existingIdx !== -1) {
      const updated = [...list];
      updated[existingIdx] = { ...updated[existingIdx], lastSeen: now, label: me.label };
      const nextMap = { ...deviceSessions, [farmObj.id]: updated };
      setDeviceSessions(nextMap);
      try { localStorage.setItem(DEVICE_SESSION_KEY, JSON.stringify(nextMap)); } catch (_) {}
      return true;
    }
    if (list.length >= maxDev) {
      setDeviceLimitPrompt({ farm: farmObj, maxDev, currentDevices: list, incomingDevice: me });
      return false;
    }
    const nextList = [...list, { ...me, lastSeen: now }];
    const nextMap = { ...deviceSessions, [farmObj.id]: nextList };
    setDeviceSessions(nextMap);
    try { localStorage.setItem(DEVICE_SESSION_KEY, JSON.stringify(nextMap)); } catch (_) {}
    return true;
  };

  const removeDeviceAndEnter = (farmId, deviceIdToRemove) => {
    const list = Array.isArray(deviceSessions[farmId]) ? deviceSessions[farmId] : [];
    const filtered = list.filter(d => d.id !== deviceIdToRemove);
    const me = getCurrentDeviceInfo();
    const nextList = [...filtered, { ...me, lastSeen: Date.now() }];
    const nextMap = { ...deviceSessions, [farmId]: nextList };
    setDeviceSessions(nextMap);
    try { localStorage.setItem(DEVICE_SESSION_KEY, JSON.stringify(nextMap)); } catch (_) {}
    const targetFarm = farms.find(f => f.id === farmId) || deviceLimitPrompt?.farm;
    setDeviceLimitPrompt(null);
    if (targetFarm) {
      setCurrentView('app');
    }
  };

  // Multi-Tenant Farms Database in localStorage
  const [farms, setFarms] = useState(() => {
    const saved = localStorage.getItem('kamadhenu_multi_farms_v2');
    return saved ? JSON.parse(saved) : INITIAL_FARMS;
  });

  const [activeFarmId, setActiveFarmId] = useState(() => {
    return localStorage.getItem('kamadhenu_active_farm_id') || INITIAL_FARMS[0].id;
  });
  const [loginRole, setLoginRole] = useState(() => localStorage.getItem('kamadhenu_login_role') || null);

  useEffect(() => {
    localStorage.setItem('kamadhenu_multi_farms_v2', JSON.stringify(farms));
  }, [farms]);

  useEffect(() => {
    if (activeFarmId) {
      localStorage.setItem('kamadhenu_active_farm_id', activeFarmId);
    } else {
      localStorage.removeItem('kamadhenu_active_farm_id');
    }
  }, [activeFarmId]);


  useEffect(() => {
    if (currentView) {
      localStorage.setItem('kamadhenu_current_view', currentView);
    }
  }, [currentView]);

  useEffect(() => {
    if (loginRole) {
      localStorage.setItem('kamadhenu_login_role', loginRole);
    } else {
      localStorage.removeItem('kamadhenu_login_role');
    }
  }, [loginRole]);

  // Connecting to distributed network DB forms
  useEffect(() => {
    let active = true;
    fetchFarmsFromDb()
      .then((dbFarms) => {
        if (!active || !dbFarms.length) return;
        setFarms((prev) => {
          const byId = new Map(dbFarms.map((f) => [String(f.id), f]));
          for (const localFarm of prev) {
            if (!byId.has(String(localFarm.id))) {
              byId.set(String(localFarm.id), localFarm);
            }
          }
          return Array.from(byId.values());
        });
      })
      .catch((err) => {
        console.warn('Could not load farms from DB:', err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeFarm = farms.find((f) => String(f.id) === String(activeFarmId)) || farms[0] || null;
  const t = translations[lang] || translations.en;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const pageBg =
    theme === 'light'
      ? 'bg-slate-50 text-slate-900'
      : theme === 'emerald'
      ? 'bg-[#041f18] text-emerald-50'
      : 'bg-slate-900 text-slate-100';

  const cardClass =
    theme === 'light'
      ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
      : theme === 'emerald'
      ? 'bg-[#072e24] border-emerald-800/70 text-emerald-50'
      : 'bg-slate-800/90 border-slate-700 text-slate-100';

  const inputClass =
    theme === 'light'
      ? 'bg-slate-100 border-slate-300 text-slate-900'
      : theme === 'emerald'
      ? 'bg-[#031712] border-emerald-700 text-emerald-50'
      : 'bg-slate-900 border-slate-700 text-white';

  const handleFarmSynced = (updatedFarm) => {
    if (!updatedFarm || !updatedFarm.id) return;
    setFarms((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      const exists = list.some((item) => String(item.id) === String(updatedFarm.id));
      const mergedList = exists
        ? list.map((item) =>
            String(item.id) === String(updatedFarm.id)
              ? {
                  ...item,
                  ...updatedFarm,
                  payload: {
                    ...(item.payload || {}),
                    ...(updatedFarm.payload || {}),
                  },
                }
              : item
          )
        : [updatedFarm, ...list];
      try {
        localStorage.setItem('kamadhenu_multi_farms_v2', JSON.stringify(mergedList));
      } catch {}
      return mergedList;
    });
  };

  // KAMADHENU_DB_HYDRATE
  useEffect(() => {
    let cancelled = false;
    const base =
      (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) ||
      window.__KAMADHENU_API_BASE__ ||
      (window.location.hostname === 'localhost' ? 'http://localhost:4000' : 'https://kamadhenuerp.com');
    const apiRoot = base.replace(/\/$/, '');

    (async () => {
      try {
        const hasSession = Boolean(
          localStorage.getItem('kamadhenu_auth_token') ||
          localStorage.getItem('kamadhenu_session') ||
          localStorage.getItem('kamadhenu_active_farm_id') ||
          activeFarmId
        );
        if (!hasSession) return;
        const res = await fetch(`${apiRoot}/api/farms`, { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (cancelled || rows.length === 0) return;

        setFarms((prev) => {
          const prevList = Array.isArray(prev) ? prev : [];
          const byId = new Map(prevList.map((f) => [String(f.id), f]));
          for (const row of rows) {
            if (!row?.id) continue;
            const existing = byId.get(String(row.id)) || {};
            byId.set(String(row.id), {
              ...existing,
              ...row,
              payload: {
                ...(existing.payload || {}),
                ...(row.payload || {}),
              },
            });
          }
          const merged = Array.from(byId.values());
          try {
            localStorage.setItem('kamadhenu_multi_farms_v2', JSON.stringify(merged));
          } catch {}
          return merged;
        });

        if (activeFarmId) {
          const oneRes = await fetch(`${apiRoot}/api/farms/${encodeURIComponent(activeFarmId)}`, { cache: 'no-store' });
          if (oneRes.ok) {
            const oneJson = await oneRes.json().catch(() => null);
            const oneRow = oneJson?.data;
            if (!cancelled && oneRow?.id) {
              handleFarmSynced(oneRow);
            }
          }
        }
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFarmId]);

  const handleLogout = () => {
    setLoginRole(null);
    setActiveFarmId(null);
    setCurrentView('landing');
    localStorage.removeItem('kamadhenu_login_role');
    localStorage.removeItem('kamadhenu_active_farm_id');
    localStorage.setItem('kamadhenu_current_view', 'landing');
    showToast('Logged out successfully.');
  };

  const handleFarmRegistered = (newFarm) => {
    const farmWithRegion = {
      ...newFarm,
      region: newFarm.region || region,
      worker_pin: newFarm.worker_pin || newFarm.workerPin || null,
    };
    if (!registerOrCheckDevice(farmWithRegion)) return;
    setFarms([farmWithRegion, ...farms]);
    setActiveFarmId(farmWithRegion.id);
    setLoginRole('OWNER');
    setCurrentView('app');
    showToast(`${farmWithRegion.name} enrolled on ${farmWithRegion.plan} Plan!`);
    syncFarmToDb(farmWithRegion);
  };

  const updateActiveFarmCows = (updatedCows) => {
    const updatedFarms = farms.map((f) =>
      f.id === activeFarm.id ? { ...f, cows: updatedCows } : f
    );
    setFarms(updatedFarms);
    const currentFarm = updatedFarms.find((f) => f.id === activeFarm.id);
    if (currentFarm) {
      syncFarmToDb(currentFarm);
    }
  };

  const handleAddCattleCycle = (cowId, cycleEntry) => {
    const currentCows = Array.isArray(activeFarm.cows) ? activeFarm.cows : [];
    const updatedCows = currentCows.map((cow) =>
      String(cow.id) === String(cowId)
        ? addLactationCycleToCow(cow, cycleEntry)
        : cow
    );
    updateActiveFarmCows(updatedCows);
    showToast('Pregnancy & lactation cycle saved!');
  };

  
const DEVICE_SESSION_KEY = 'kamadhenu_device_sessions_v1';
const DEVICE_ID_KEY = 'kamadhenu_this_device_id_v1';

const getCurrentDeviceInfo = () => {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    const ua = navigator.userAgent || '';
    const os = /Mac/i.test(ua) ? 'MacBook' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : 'Browser';
    const br = /Edg/i.test(ua) ? 'Edge' : /Chrome/i.test(ua) ? 'Chrome' : /Firefox/i.test(ua) ? 'Firefox' : /Safari/i.test(ua) ? 'Safari' : 'Web';
    return { id, label: `${os} · ${br}` };
  } catch (_) {
    return { id: 'dev_default', label: 'Current Device' };
  }
};

const getPlanMaxDevices = (planKey, dynamicPlansObj = {}) => {
  const key = String(planKey || 'FREE').toUpperCase();
  const fromCfg = Number(dynamicPlansObj?.[key]?.maxDevices);
  if (!Number.isNaN(fromCfg) && fromCfg > 0) return fromCfg;
  if (key === 'FREE') return 1;
  if (key === 'STARTER') return 2;
  if (key === 'GROWTH') return 4;
  return 10;
};

const getDynamicCardPrice = (tierKey) => {
    if (isInternational) {
    const baseStr = formatPlanPrice(tierKey);
    const m = String(baseStr).match(/^([^0-9]*)([0-9.,]+)(.*)$/);
    if (!m) return baseStr;
    const [, prefix, numRaw] = m;
    const monthlyVal = Number(numRaw.replace(/,/g, '')) || 0;
    const cfg = dynamicPlans[tierKey] || {};
    if (billingCycle === 'HALF_YEARLY') {
      const disc = Number(cfg.discount6M ?? 10);
      const val6 = Math.round(monthlyVal * 6 * (1 - disc / 100));
      return `${prefix}${val6.toLocaleString()}/6m`;
    }
    if (billingCycle === 'ANNUAL') {
      const disc = Number(cfg.discount12M ?? 20);
      const val12 = Math.round(monthlyVal * 12 * (1 - disc / 100));
      return `${prefix}${val12.toLocaleString()}/yr`;
    }
    return baseStr;
  }
    const cfg = dynamicPlans[tierKey];
    const baseMonthly = cfg?.price ?? activeRatecard.plans[tierKey]?.price ?? 0;
    const total = computeCyclePrice(baseMonthly, billingCycle, cfg);
    if (billingCycle === 'HALF_YEARLY') {
      return `₹${total.toLocaleString('en-IN')}/6m`;
    }
    if (billingCycle === 'ANNUAL') {
      return `₹${total.toLocaleString('en-IN')}/yr`;
    }
    return `₹${total.toLocaleString('en-IN')}/mo`;
  };

  const buildTierFeatures = (tierKey, fallbackList) => {
    if (isInternational || !dynamicPlans[tierKey]) return fallbackList;
    const cfg = dynamicPlans[tierKey];
    const cowText = cfg.maxCows >= 9999 ? 'Unlimited Cows' : `Up to ${cfg.maxCows} Cows`;
    const staffText =
      cfg.maxStaff <= 0
        ? '❌ No HRMS Staff'
        : cfg.maxStaff >= 999
          ? 'Unlimited HRMS Staff'
          : `HRMS Limit: ${cfg.maxStaff} Staff`;
    const marketText = cfg.marketplace ? '✅ Public Marketplace Listing' : '❌ No Marketplace Listing';
    const dairyText = cfg.valueAdd ? '✅ Dahi, Makhan & Ghee Log' : 'Herd & Daily Ops Ledger';
    const pnlText = cfg.pAndL ? '✅ Full Economics & Net P&L' : 'Core Farm Tracking';
    const devLimit = Number(cfg.maxDevices ?? (tierKey === 'FREE' ? 1 : tierKey === 'STARTER' ? 2 : tierKey === 'GROWTH' ? 4 : 10));
  const deviceText = devLimit >= 999 ? '📱 Unlimited Devices' : `📱 Up to ${devLimit} Active ${devLimit === 1 ? 'Device' : 'Devices'}`;
  return [cowText, staffText, deviceText, marketText, dairyText, pnlText];
  };

  const pricingCards = [
    {
      key: 'FREE',
      title: t.freeTier,
      price: getDynamicCardPrice('FREE'),
      offerTag: dynamicPlans.FREE?.offerTag || '',
      bonusOffer: dynamicPlans.FREE?.bonusOffer || '',
      features: buildTierFeatures('FREE', [
        `Up to ${activeRatecard.plans.FREE.maxCows} Cows`,
        'Basic Herd Ledger',
        '❌ No HRMS Staff',
        '❌ No Marketplace Listing',
      ]),
    },
    {
      key: 'STARTER',
      title: t.starterTier,
      price: getDynamicCardPrice('STARTER'),
      offerTag: dynamicPlans.STARTER?.offerTag || '',
      bonusOffer: dynamicPlans.STARTER?.bonusOffer || '',
      features: buildTierFeatures('STARTER', [
        `Up to ${activeRatecard.plans.STARTER.maxCows} Cows`,
        `HRMS Limit: ${activeRatecard.plans.STARTER.maxStaff} Staff`,
        'Public Breed Listing',
        'Optional Price Hiding',
      ]),
    },
    {
      key: 'GROWTH',
      title: t.growthTier,
      price: getDynamicCardPrice('GROWTH'),
      offerTag: dynamicPlans.GROWTH?.offerTag || '',
      bonusOffer: dynamicPlans.GROWTH?.bonusOffer || '',
      popular: true,
      features: buildTierFeatures('GROWTH', [
        `Up to ${activeRatecard.plans.GROWTH.maxCows} Cows`,
        'Unlimited HRMS Staff',
        'Dahi, Makhan & Ghee Log',
        '2FA Encrypted Balance Sheet',
      ]),
    },
    {
      key: 'ENTERPRISE',
      title: t.enterpriseTier,
      price: getDynamicCardPrice('ENTERPRISE'),
      offerTag: dynamicPlans.ENTERPRISE?.offerTag || '',
      bonusOffer: dynamicPlans.ENTERPRISE?.bonusOffer || '',
      features: buildTierFeatures('ENTERPRISE', [
        'Unlimited Cows & Farms',
        'Unlimited Staff & Fleet',
        'Top Marketplace Priority',
        'Dedicated Razorpay Payouts',
      ]),
    },
  ];  
  return (
    <>
      <div className={`min-h-screen transition-colors duration-200 font-sans ${pageBg}`}>
      {toast && (
        <div className="fixed bottom-6 right-6 bg-emerald-600 text-white px-6 py-3 rounded-2xl shadow-2xl font-bold text-xs z-50">
          {toast}
        </div>
      )}

      <Navbar
        t={t}
        lang={lang}
        setLang={setLang}
        theme={theme}
        setTheme={setTheme}
        currentView={currentView}
        setCurrentView={setCurrentView}
        activeFarm={activeFarm}
          loginRole={loginRole}
          onLogout={handleLogout}
      />

      {currentView === 'landing' && (
        <div className="max-w-7xl mx-auto px-6 py-16 space-y-20">
          <section className="text-center max-w-4xl mx-auto space-y-6">
            <span className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-xs font-black px-4 py-1.5 rounded-full uppercase tracking-wider">
              🐄 Multi-Farm Dairy SaaS + Public Breed Directory
            </span>
            <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight">
              {t.tagline}
            </h1>
            <p className="text-lg opacity-80 max-w-2xl mx-auto">{t.subtitle}</p>
            <div className="flex flex-wrap justify-center gap-4 pt-4">
              <button
                onClick={() => {
                  setSelectedPlanForReg('FREE');
                  setCurrentView('register');
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-8 py-4 rounded-2xl text-base shadow-xl transition"
              >
                🚀 {t.enrollBtn}
              </button>
              <button
                onClick={() => setCurrentView('marketplace')}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-8 py-4 rounded-2xl text-base shadow-xl transition"
              >
                🔍 {t.marketplaceBtn}
              </button>
              <button
                onClick={() => setCurrentView('app')}
                className={`border font-bold px-8 py-4 rounded-2xl text-base transition ${cardClass}`}
              >
                📊 {t.demoBtn}
              </button>
            </div>
          </section>

          <section className="space-y-8">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <h2 className="text-3xl font-black text-center sm:text-left">
                {t.pricingTitle}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
            {true && (
              <div className={`inline-flex rounded-xl border p-1 text-xs font-bold ${cardClass}`}>
                {[
                  { id: 'MONTHLY', label: 'Monthly' },
                  { id: 'HALF_YEARLY', label: 'Half-Yearly (6M)' },
                  { id: 'ANNUAL', label: 'Annual (12M)' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setBillingCycle(c.id)}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      billingCycle === c.id
                        ? 'bg-emerald-600 text-white'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setRegion((prev) => (prev === 'IN' ? 'CROSS_BORDER' : 'IN'))}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition ${cardClass}`}
            >
              {isInternational
                ? `Cross-Border (${activeRatecard.code}) - Switch to India (INR)`
                : 'India (INR) - Switch to Cross-Border'}
            </button>
          </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {pricingCards.map((plan) => (
                <div
                  key={plan.key}
                  className={`p-7 rounded-3xl border flex flex-col justify-between ${
                    plan.popular ? 'border-emerald-500 ring-2 ring-emerald-500/30' : ''
                  } ${cardClass}`}
                >
                  <div>
                    {plan.popular && (
                      <span className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full">
                        MOST POPULAR
                      </span>

                    )}
                  <>
                    {plan.offerTag && (
                    <span className="ml-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black px-2.5 py-1 rounded-full">
                      {plan.offerTag}
                    </span>

                  )}
                    {plan.bonusOffer && (
                      <span className="ml-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black px-2.5 py-1 rounded-full">
                        +{plan.bonusOffer}
                      </span>
                    )}
                  </>
                    <h3 className="text-lg font-black mt-3">{plan.title}</h3>
                    <p className="text-3xl font-black text-emerald-500 mt-2">
                      {plan.price}
                    </p>
                    <ul className="mt-5 space-y-2.5 text-xs opacity-85">
                      {plan.features.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedPlanForReg(plan.key);
                      setCurrentView('register');
                    }}
                    className="w-full mt-6 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl text-xs transition"
                  >
                    Choose {plan.key}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {currentView === 'register' && (
        <RegistrationModal
          selectedPlan={selectedPlanForReg}
          region={region}
          ratecard={activeRatecard}
          onSuccess={handleFarmRegistered}
          onCancel={() => setCurrentView('landing')}
          cardClass={cardClass}
          inputClass={inputClass}
        />
      )}

      {currentView === 'marketplace' && (
        <BreedMarketplace
          farms={farms}
          t={t}
          cardClass={cardClass}
          inputClass={inputClass}
          onBack={() => setCurrentView('landing')}
        />
      )}

      {currentView === 'superadmin' && (
        <SuperAdminDashboard
          farms={farms}
          setFarms={setFarms}
          cardClass={cardClass}
          inputClass={inputClass}
          onBack={() => setCurrentView('landing')}
        />
      )}

      {currentView === 'login' && (
        <LoginModal
          farms={farms}
          onLoginSuccess={(farm, role) => {
    if (farm) {
      setFarms((prev) => {
        const list = Array.isArray(prev) ? prev : [];
        const exists = list.some((item) => String(item.id) === String(farm.id));
        return exists ? list.map((item) => (String(item.id) === String(farm.id) ? { ...item, ...farm } : item)) : [farm, ...list];
      });
      setActiveFarmId(farm.id);
      try { localStorage.setItem("kamadhenu_active_farm_id", String(farm.id)); } catch {}
    }
    setLoginRole(role);
    try { if (role) localStorage.setItem("kamadhenu_login_role", String(role)); } catch {}
    setCurrentView("app");
    try { localStorage.setItem("kamadhenu_current_view", "app"); } catch {}
    showToast?.(`Welcome back to ${farm?.name || "your farm"}!`);
  }}
          onGoToRegister={() => setCurrentView('register')}
          onCancel={() => setCurrentView('landing')}
          cardClass={cardClass}
          inputClass={inputClass}
          showToast={showToast}
        />
      )}

      {currentView === 'app' && !loginRole && (
        <LoginModal
          farms={farms}
          onLoginSuccess={(farm, role) => {
    if (farm) {
      setFarms((prev) => {
        const list = Array.isArray(prev) ? prev : [];
        const exists = list.some((item) => String(item.id) === String(farm.id));
        return exists ? list.map((item) => (String(item.id) === String(farm.id) ? { ...item, ...farm } : item)) : [farm, ...list];
      });
      setActiveFarmId(farm.id);
      try { localStorage.setItem("kamadhenu_active_farm_id", String(farm.id)); } catch {}
    }
    setLoginRole(role);
    try { if (role) localStorage.setItem("kamadhenu_login_role", String(role)); } catch {}
    setCurrentView("app");
    try { localStorage.setItem("kamadhenu_current_view", "app"); } catch {}
    showToast?.(`Welcome back to ${farm?.name || "your farm"}!`);
  }}
          onGoToRegister={() => setCurrentView('register')}
          onCancel={() => setCurrentView('landing')}
          cardClass={cardClass}
          inputClass={inputClass}
          showToast={showToast}
        />
      )}

      {currentView === 'app' && loginRole && activeFarm && (
        <div>
          <div className="max-w-7xl mx-auto px-6 pt-4">
            <div className="bg-emerald-600/10 border border-emerald-500/30 px-5 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center space-x-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="font-bold opacity-75">Active Secure Workspace:</span>
                <span className="font-black text-emerald-400 text-sm">
                  {activeFarm.name}
                </span>
                <span className="bg-emerald-500/20 text-emerald-400 font-bold px-2.5 py-0.5 rounded-full">
                  {activeFarm.plan} PLAN
                </span>
              </div>
              <div className="opacity-75 text-[11px] font-medium">
                📍 Location: <strong>{activeFarm.location}</strong> • Phone:{' '}
                <strong>{activeFarm.phone}</strong>
              </div>
            </div>
          </div>

          <FarmDashboard
            activeFarm={activeFarm}
            updateFarmCows={updateActiveFarmCows}
            onAddCattleCycle={handleAddCattleCycle}
            ratecard={activeRatecard}
            t={t}
            onFarmSynced={handleFarmSynced}
            initialRole={loginRole}
          onRoleChange={(nextRole) => setLoginRole(nextRole)}
            cardClass={cardClass}
            inputClass={inputClass}
            showToast={showToast}
            onUpgradePlan={() => {
              setSelectedPlanForReg('GROWTH');
              setCurrentView('register');
            }}
          />
        </div>
      )}
    </div>
      {deviceLimitPrompt && (
        <div className="fixed inset-0 z-[999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 text-white border border-amber-400/40 p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">OTT Device Limit Reached</p>
              <h3 className="text-lg font-black">Max {deviceLimitPrompt.maxDev} Active {deviceLimitPrompt.maxDev === 1 ? 'Device' : 'Devices'} Allowed</h3>
              <p className="text-xs opacity-80">
                Sign out of an active device to continue on <strong>{deviceLimitPrompt.incomingDevice?.label}</strong>, or upgrade your plan.
              </p>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {deviceLimitPrompt.currentDevices.map((dev) => (
                <div key={dev.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs">
                  <div>
                    <p className="font-bold">{dev.label}</p>
                    <p className="text-[10px] opacity-60">ID: {dev.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDeviceAndEnter(deviceLimitPrompt.farm.id, dev.id)}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold"
                  >
                    Sign Out
                  </button>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeviceLimitPrompt(null)}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );;
}