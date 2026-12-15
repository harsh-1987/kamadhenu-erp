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
  const activeRatecard = getRatecard(region);
  const isInternational = region === 'CROSS_BORDER';

  const formatPlanPrice = (planKey) => formatPriceByRegion(planKey, region);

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
      worker_pin: newFarm.worker_pin || newFarm.workerPin || '0000',
    };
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

  const pricingCards = [
    {
      key: 'FREE',
      title: t.freeTier,
      price: formatPlanPrice('FREE'),
      features: [
        `Up to ${activeRatecard.plans.FREE.maxCows} Cows`,
        'Basic Herd Ledger',
        '❌ No HRMS Staff',
        '❌ No Marketplace Listing',
      ],
    },
    {
      key: 'STARTER',
      title: t.starterTier,
      price: formatPlanPrice('STARTER'),
      features: [
        `Up to ${activeRatecard.plans.STARTER.maxCows} Cows`,
        `HRMS Limit: ${activeRatecard.plans.STARTER.maxStaff} Staff`,
        'Public Breed Listing',
        'Optional Price Hiding',
      ],
    },
    {
      key: 'GROWTH',
      title: t.growthTier,
      price: formatPlanPrice('GROWTH'),
      popular: true,
      features: [
        `Up to ${activeRatecard.plans.GROWTH.maxCows} Cows`,
        'Unlimited HRMS Staff',
        'Dahi, Makhan & Ghee Log',
        '2FA Encrypted Balance Sheet',
      ],
    },
    {
      key: 'ENTERPRISE',
      title: t.enterpriseTier,
      price: formatPlanPrice('ENTERPRISE'),
      features: [
        'Unlimited Cows & Farms',
        'Unlimited Staff & Fleet',
        'Top Marketplace Priority',
        'Dedicated Razorpay Payouts',
      ],
    },
  ];

  return (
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
              <button
                type="button"
                onClick={() =>
                  setRegion((prev) => (prev === 'IN' ? 'CROSS_BORDER' : 'IN'))
                }
                className={`px-4 py-2 rounded-xl border text-xs font-bold transition ${cardClass}`}
              >
                {isInternational
                  ? `🌍 Cross-Border (${activeRatecard.code}) — Switch to India (INR)`
                  : '🇮🇳 India (INR) — Switch to Cross-Border'}
              </button>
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
  );
}