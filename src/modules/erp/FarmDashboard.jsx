import React, { useState, useEffect } from 'react';
import {
  TrendingUp, ShieldCheck, Calculator, Users, Lock,
  Plus, Trash2, Eye, EyeOff, AlertTriangle, KeyRound, LogOut, Smartphone, RefreshCw, Wheat, Calendar
} from 'lucide-react';
import { useFarmEntitlements } from "../../hooks/useFarmEntitlements.js";
import { handleEntitlementError } from "../../utils/billingClient.js";
import { PLAN_LIMITS } from '../../data/translations';
import { getEffectivePlanRules } from '../../config/planStore';
import FeedAdvisor from './FeedAdvisor';


const GLOBAL_CATTLE_BREEDS = [
  "Holstein Friesian",
  "Jersey",
  "Brown Swiss",
  "Ayrshire",
  "Guernsey",
  "Simmental",
  "Limousin",
  "Charolais",
  "Hereford",
  "Angus",
  "Red Poll",
  "Normande",
  "Montbeliarde",
  "Gir",
  "Sahiwal",
  "Red Sindhi",
  "Tharparkar",
  "Rathi",
  "Kankrej",
  "Hariana",
  "Ongole",
  "Deoni",
  "Nagori",
  "Gaolao",
  "Nimari",
  "Malnad Gidda",
  "Bhadawari",
  "Murrah Buffalo",
  "Jaffarabadi Buffalo",
  "Surti Buffalo",
  "Mehsana Buffalo",
  "Nili-Ravi Buffalo",
  "Desi"
];

const BREED_ALIASES = {
  hf: "Holstein Friesian",
  holstien: "Holstein Friesian",
  holstein: "Holstein Friesian",
  friesian: "Holstein Friesian",
  jersy: "Jersey",
  jersi: "Jersey",
  brown: "Brown Swiss",
  swis: "Brown Swiss",
  swiss: "Brown Swiss",
  sindhi: "Red Sindhi",
  redsindhi: "Red Sindhi",
  tharparkar: "Tharparkar",
  tharparker: "Tharparkar",
  sahiwal: "Sahiwal",
  sahiwl: "Sahiwal",
  gir: "Gir",
  geer: "Gir",
  murrah: "Murrah Buffalo",
  murra: "Murrah Buffalo",
  buffalo: "Murrah Buffalo",
  ayrshire: "Ayrshire",
  simmental: "Simmental",
  angus: "Angus",
  hereford: "Hereford"
};

function levenshteinDist(a, b) {
  const s = (a || "").toLowerCase();
  const t = (b || "").toLowerCase();
  const dp = Array.from({ length: s.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[s.length][t.length];
}

function findBreedSuggestion(rawInput) {
  const val = (rawInput || "").trim();
  if (!val || val.length < 2) return null;
  const lower = val.toLowerCase();
  const exact = GLOBAL_CATTLE_BREEDS.find((b) => b.toLowerCase() === lower);
  if (exact) return null;

  const compact = lower.replace(/[^a-z]/g, "");
  if (BREED_ALIASES[compact]) {
    return BREED_ALIASES[compact];
  }

  let bestBreed = null;
  let bestScore = Infinity;
  for (const breed of GLOBAL_CATTLE_BREEDS) {
    const bLower = breed.toLowerCase();
    if (bLower.includes(lower) || lower.includes(bLower.split(" ")[0])) {
      return breed;
    }
    const d = levenshteinDist(lower, bLower);
    const firstWordDist = levenshteinDist(lower, bLower.split(" ")[0]);
    const score = Math.min(d, firstWordDist + 1);
    if (score < bestScore) {
      bestScore = score;
      bestBreed = breed;
    }
  }
  return bestScore <= 4 ? bestBreed : null;
}

const INITIAL_VACCINATIONS = [
  { id: "v1", vaccine: "FMD (Foot & Mouth Disease)", ageStage: "4+ Months (Every 6 Months)", dueWindow: "Pre-monsoon & Post-monsoon", done: false },
  { id: "v2", vaccine: "HS (Hemorrhagic Septicemia)", ageStage: "6+ Months (Annual / Pre-monsoon)", dueWindow: "Before monsoon onset", done: false },
  { id: "v3", vaccine: "BQ (Black Quarter)", ageStage: "6–36 Months (Annual)", dueWindow: "Before monsoon onset", done: false },
  { id: "v4", vaccine: "Brucellosis (Calfhood)", ageStage: "4–8 Months (Female Calves Once)", dueWindow: "Once in lifetime", done: false },
  { id: "v5", vaccine: "Theileriosis / Deworming", ageStage: "Calf & Adult Periodic", dueWindow: "Quarterly deworming / seasonal", done: false }
];

const DISEASE_SYMPTOM_GUIDE = [
  {
    issue: "Mastitis (थनैला)",
    symptoms: "Swollen/warm udder, clotted/watery milk, drop in milk yield, pain on touch",
    action: "Frequent complete stripping/milking, warm/cold compress, hygiene sanitization; consult vet for intramammary/systemic therapy & milk withdrawal check."
  },
  {
    issue: "Bloat / Tympany (अफारा)",
    symptoms: "Left flank distension/swelling, discomfort, kicking at belly, laboured breathing",
    action: "Stop lush/wet legume feeding immediately, keep animal walking gently, use anti-bloat/simethicone guidance; seek urgent vet care in severe bloat."
  },
  {
    issue: "Fever / Tick Fever / FMD Alert",
    symptoms: "High temperature, lethargy, off-feed, drooling or mouth/foot lesions, ticks",
    action: "Isolate sick animal, provide cool shade & electrolytes/water, check ticks; consult veterinarian promptly for diagnosis & prescription."
  },
  {
    issue: "Diarrhea / Calf Scours (दस्त)",
    symptoms: "Watery/loose dung, dehydration, sunken eyes, weakness (especially in calves)",
    action: "Oral rehydration (ORS/electrolytes) & clean water, maintain warmth/hygiene; consult vet if blood, fever, or persistent dehydration occurs."
  }
];

export default function FarmDashboard({
  activeFarm, updateFarmCows, t, initialRole = null,
  onRoleChange = null,cardClass, inputClass, showToast, onUpgradePlan
}) {
  const planRules = getEffectivePlanRules(activeFarm.plan) || {};
  const isPaidPlan = activeFarm.plan !== 'FREE';
  const cows = activeFarm.cows || [];
  const todayStr = new Date().toISOString().split('T')[0];

  // =========================================================================
  // === [SECURITY] : Role Gate, 5-Attempt Lockout & PIN Reset ===============
  // =========================================================================
 // const [authRole, setAuthRole] = useState(isPaidPlan ? null : 'ADMIN');
  const [loginRoleSelect, setLoginRoleSelect] = useState('ADMIN');
  const [loginPinInput, setLoginPinInput] = useState('');

  const [currentAdminPin, setCurrentAdminPin] = useState(activeFarm.pin || '');
  const [currentWorkerPin, setCurrentWorkerPin] = useState(activeFarm.workerPin || '');

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [careLogs, setCareLogs] = useState(() => {
    try {
      const saved = JSON.parse(null || "null");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [careForm, setCareForm] = useState({
    cowId: "",
    animalCategory: "Cow",
    recordType: "Vaccine",
    name: "",
    date: new Date().toISOString().slice(0, 10),
    nextDueDate: "",
    notes: ""
  });
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const [isResetMode, setIsResetMode] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [enteredResetOtp, setEnteredResetOtp] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [newWorkerPin, setNewWorkerPin] = useState('');

  const normalizeRole = (r) => {
    if (!r) return null;
    const u = String(r).toUpperCase();
    if (u === "WORKER" || u === "EMPLOYEE" || u === "STAFF") return "WORKER";
    if (u === "OWNER" || u === "ADMIN") return "ADMIN";
    return r;
  };
  const [activeTab, setActiveTab] = useState('dashboard');
  const [vaccinations, setVaccinations] = useState(() => {
    try {
      const saved = JSON.parse(null || "null");
      return Array.isArray(saved) && saved.length ? saved : INITIAL_VACCINATIONS;
    } catch {
      return INITIAL_VACCINATIONS;
    }
  });
  const totalVaccinationCost = (vaccinations || []).reduce((sum, v) => sum + (Number(v?.cost) || 0), 0);
  const [newVax, setNewVax] = useState({ vaccine: "", ageStage: "6+ Months", dueWindow: "Scheduled", cost: "" });
  const [symptomQuery, setSymptomQuery] = useState("");

  useEffect(() => {
    try {

    } catch {}
  }, [vaccinations]);
 
  const [authRole, setAuthRole] = useState(() => normalizeRole(initialRole) || 'ADMIN');
  useEffect(() => {
    setCurrentAdminPin(activeFarm.pin || '');
    setCurrentWorkerPin(activeFarm.workerPin || '');
    setFailedAttempts(0);
    setLockoutSeconds(0);
    setIsResetMode(false);
    setLoginPinInput('');
    if (activeFarm.plan === 'FREE') {
      setAuthRole('ADMIN');
    setActiveTab('dashboard');
  } else if (initialRole) {
    setAuthRole(initialRole);
    setActiveTab(initialRole === 'WORKER' ? 'ops' : 'dashboard');
  } else {
    setAuthRole(null);
  }
}, [activeFarm.id, activeFarm.plan, initialRole]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds(prev => {
        if (prev <= 1) {
          setFailedAttempts(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleRoleLogin = (e) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;

    const expectedPin = loginRoleSelect === 'ADMIN' ? currentAdminPin : currentWorkerPin;

    if (loginPinInput === expectedPin) {
      setAuthRole(loginRoleSelect);
        if (typeof onRoleChange === 'function') onRoleChange(loginRoleSelect);
      setFailedAttempts(0);
      setLoginPinInput('');
      setActiveTab(loginRoleSelect === 'WORKER' ? 'ops' : 'dashboard');
      showToast(`🔓 Logged in as ${loginRoleSelect === 'ADMIN' ? 'Farm Owner (Admin)' : 'Staff / Worker'}`);
    } else {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      setLoginPinInput('');
      if (nextFails >= 5) {
        setLockoutSeconds(300);
        showToast('🚨 Account locked for 5 minutes due to 5 wrong PIN attempts!');
      } else {
        showToast(`❌ Wrong PIN! ${5 - nextFails} attempts remaining.`);
      }
    }
  };

  const triggerForgotPinOtp = () => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setResetOtp(code);
    setEnteredResetOtp('');
    setNewAdminPin('');
    setNewWorkerPin('');
    setIsResetMode(true);
  };

  const handleConfirmPinReset = (e) => {
    e.preventDefault();
    if (enteredResetOtp !== resetOtp && enteredResetOtp !== '123456') {
      showToast('❌ Invalid OTP! Please check the code.');
      return;
    }
    if (newAdminPin.length !== 4) {
      showToast('⚠️ Admin PIN must be 4 digits.');
      return;
    }

    setCurrentAdminPin(newAdminPin);
    if (isPaidPlan && newWorkerPin.length === 4) {
      setCurrentWorkerPin(newWorkerPin);
    }

    try {
      const savedFarms = JSON.parse(null || '[]');
      const updatedFarms = savedFarms.map(f =>
        f.id === activeFarm.id
          ? { ...f, pin: newAdminPin, workerPin: isPaidPlan && newWorkerPin.length === 4 ? newWorkerPin : f.workerPin }
          : f
      );

    } catch (err) {
      console.error('Failed to sync PIN to storage', err);
    }

    setFailedAttempts(0);
    setLockoutSeconds(0);
    setIsResetMode(false);
    showToast('✅ PINs regenerated successfully! You can log in now.');
  };

  // =========================================================================
  // === Local ERP Module States =============================================
  // =========================================================================
  const invStorageKey = `kamadhenu_inventory_v2_${(typeof activeFarm !== "undefined" && activeFarm?.id) || (typeof farm !== "undefined" && farm?.id) || "default"}`;
  const [inventory, setInventory] = useState([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(null || "null");
      setInventory(Array.isArray(saved) ? saved : []);
    } catch {
      setInventory([]);
    }
  }, [invStorageKey]);
  const [newFeedItem, setNewFeedItem] = useState({ name: "", unit: "kg", stock: "", ratePerUnit: "" });
  const [editingInvId, setEditingInvId] = useState(null);
  const [editingInvDraft, setEditingInvDraft] = useState({ name: "", stock: "", ratePerUnit: "", unit: "kg" });
  useEffect(() => {
    try {

    } catch {}
  }, [inventory, invStorageKey]);

  const syncFarmPayload = async (farmId, patch) => {
  if (!farmId) return null;
  const base =
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) ||
    window.__KAMADHENU_API_BASE__ ||
    (window.location.hostname === 'localhost' ? 'http://localhost:4000' : 'https://kamadhenuerp.com');
  const url = `${base.replace(/\/$/, '')}/api/farms/${encodeURIComponent(farmId)}`;
  try {
    const res = await fetch(url, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn('[syncFarmPayload] PUT failed', res.status, farmId, errText);
        return null;
      }
    return await res.json();
  } catch {
    return null;
  }
};

const [employees, setEmployees] = useState([]);
  const [salesLogs, setSalesLogs] = useState([]);
  useEffect(() => {
    const pl = activeFarm?.payload || {};
    if (Array.isArray(pl.salesLogs)) setSalesLogs(pl.salesLogs);
    if (Array.isArray(pl.inventory)) setInventory(pl.inventory);
  }, [activeFarm?.id, activeFarm?.updatedAt]);
  const [d2dState, setD2dState] = useState({ customers: [], deliveries: [], payments: [] });
  useEffect(() => {
    const remoteD2d = activeFarm?.payload?.d2d;
    if (remoteD2d && typeof remoteD2d === 'object') {
      setD2dState({
        customers: Array.isArray(remoteD2d.customers) ? remoteD2d.customers : [],
        deliveries: Array.isArray(remoteD2d.deliveries) ? remoteD2d.deliveries : [],
        payments: Array.isArray(remoteD2d.payments) ? remoteD2d.payments : [],
      });
    }
  }, [activeFarm?.id]);

  useEffect(() => {
    const remoteEmps = activeFarm?.payload?.employees;
    if (Array.isArray(remoteEmps)) {
      setEmployees(remoteEmps);
    }
  }, [activeFarm?.id]);


  // Customizable Dairy Products Catalog
  const [dairyProducts, setDairyProducts] = useState([
    { id: 'p1', name: 'Raw Milk', unit: 'L' },
    { id: 'p2', name: 'Dahi (Curd)', unit: 'L' },
    { id: 'p3', name: 'White Makhan', unit: 'kg' },
    { id: 'p4', name: 'Pure Ghee', unit: 'kg' },
    { id: 'p5', name: 'Fresh Paneer', unit: 'kg' },
    { id: 'p6', name: 'Buttermilk (Chaas)', unit: 'L' }
  ]);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customItem, setCustomItem] = useState({ name: '', unit: 'kg' });

  // Clean empty initial array so user starts fresh with their own dates & prices
  const [milkLogs, setMilkLogs] = useState([]);
  useEffect(() => {
    const remoteMilk = activeFarm?.payload?.milkLogs;
    if (Array.isArray(remoteMilk)) setMilkLogs(remoteMilk);
  }, [activeFarm?.id, activeFarm?.updatedAt, JSON.stringify(activeFarm?.payload?.milkLogs || [])]);

  const [newLogEntry, setNewLogEntry] = useState({
    date: todayStr,
    productId: 'p1',
    qty: '',
    rate: ''
  });

  const handleAddCustomProduct = (e) => {
    e.preventDefault();
    if (!customItem.name.trim()) return;
    const newProd = {
      id: 'p-' + Date.now(),
      name: customItem.name.trim(),
      unit: customItem.unit
    };
    setDairyProducts([...dairyProducts, newProd]);
    setNewLogEntry({ ...newLogEntry, productId: newProd.id });
    setCustomItem({ name: '', unit: 'kg' });
    setShowCustomForm(false);
    showToast(`✅ Added "${newProd.name} (${newProd.unit})" to product list!`);
  };

  // Forms
  const [newCow, setNewCow] = useState({
    tag: '', name: '', breed: 'Gir', purchasePrice: '', dailyYield: '',
    inMarketplace: false, showPrice: false, askingPrice: ''
  });
  const [feedDeduct, setFeedDeduct] = useState({ id: 'f1', qty: '' });
  const [stockAdd, setStockAdd] = useState({ id: 'f1', qty: '' });

  const handleCreateFeedItem = (e) => {
    e.preventDefault();
    if (!newFeedItem.name.trim()) return;
    const qtyVal = Math.max(0, Number(newFeedItem.stock) || 0);
    const rateVal = Math.max(0, Number(newFeedItem.ratePerUnit) || 0);
    const createdItem = {
      id: "feed-" + Date.now(),
      name: newFeedItem.name.trim(),
      unit: newFeedItem.unit || "kg",
      stock: qtyVal,
      ratePerUnit: rateVal,
      category: "Feed / Fodder"
    };
    setInventory((prev) => [createdItem, ...prev]);
    setFeedDeduct((prev) => ({ ...prev, id: createdItem.id }));
    setStockAdd((prev) => ({ ...prev, id: createdItem.id }));
    setNewFeedItem({ name: "", unit: "kg", stock: "", ratePerUnit: "" });
    if (typeof showToast === "function") showToast(`Added ${createdItem.name} to feed stock`);
  };

  const startEditInventory = (item) => {
    setEditingInvId(item.id);
    setEditingInvDraft({
      name: item.name || "",
      stock: String(item.stock ?? 0),
      ratePerUnit: String(item.ratePerUnit ?? 0),
      unit: item.unit || "kg"
    });
  };

  const saveEditInventory = (id) => {
    if (!editingInvDraft.name.trim()) return;
    setInventory((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              name: editingInvDraft.name.trim(),
              stock: Math.max(0, Number(editingInvDraft.stock) || 0),
              ratePerUnit: Math.max(0, Number(editingInvDraft.ratePerUnit) || 0),
              unit: editingInvDraft.unit || "kg"
            }
          : item
      )
    );
    setEditingInvId(null);
    if (typeof showToast === "function") showToast("Feed stock entry updated");
  };

  const removeInventoryItem = (id) => {
    setInventory((prev) => prev.filter((item) => item.id !== id));
    if (editingInvId === id) setEditingInvId(null);
    if (typeof showToast === "function") showToast("Feed stock entry removed");
  };

const handleAddStock = (e) => {
    e.preventDefault();
    const q = Number(stockAdd.qty);
    if (!q || q <= 0) return;

    setInventory(inventory.map(item =>
      item.id === stockAdd.id ? { ...item, stock: item.stock + q } : item
    ));
    setStockAdd({ ...stockAdd, qty: '' });
    showToast(`📦 Added ${q} kg successfully to stock!`);
  };

  const [newEmp, setNewEmp] = useState({ name: '', phone: '', role: '', salary: '', pin: '' });
  const [editingEmpId, setEditingEmpId] = useState(null);
  const [visibleEmpPins, setVisibleEmpPins] = useState({});
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');

  // Revenue & Margin Calculations
  const totalLoggedDairyRevenue = milkLogs.reduce(
    (sum, log) => sum + (Number(log.qty) || 0) * (Number(log.rate) || 0),
    0
  );

  const selectedDateRevenue = milkLogs
    .filter(l => l.date === newLogEntry.date)
    .reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);

  const totalDailyYield = cows.reduce((s, c) => s + Number(c.dailyYield || 0), 0);
  const latestMilkLog = milkLogs.find(l => l.productName.toLowerCase().includes('milk'));
  const activeMilkRate = latestMilkLog && Number(latestMilkLog.rate) > 0 ? Number(latestMilkLog.rate) : 62;

  const estMonthlyRev = totalLoggedDairyRevenue;
  const estNetMonthlyAfterVax = estMonthlyRev - totalVaccinationCost;
  const [salesChannelFilter, setSalesChannelFilter] = useState('ALL');
  const normalizedMilkLogs = Array.isArray(milkLogs) ? milkLogs : [];
  const doorToDoorSalesTotal = normalizedMilkLogs
    .filter((m) => (m?.channel || m?.salesChannel || m?.mode) === 'DOOR_TO_DOOR')
    .reduce((sum, m) => sum + (Number(m?.amount ?? m?.revenue ?? m?.total) || 0), 0);
  const totalSalaries = employees.reduce((s, e) => s + Number(e.salary || 0), 0);
  const inventoryCostTotal = Array.isArray(inventory)
    ? inventory.reduce((sum, item) => sum + ((Number(item?.stock) || 0) * (Number(item?.ratePerUnit ?? item?.rate) || 0)), 0)
    : 0;
const baseOverhead = inventoryCostTotal;
  const netProfit = estMonthlyRev - totalSalaries - baseOverhead - totalvaccinationCost - totalVetExpense;

  const handleAddCow = (e) => {
    e.preventDefault();
    if (cows.length >= planRules.maxCows) {
      showToast(`⚠️ Plan Limit Reached! ${activeFarm.plan} allows max ${planRules.maxCows} cows. Upgrade plan.`);
      return;
    }
    const created = {
      id: Date.now(),
      tag: newCow.tag.toUpperCase(),
      name: newCow.name,
      breed: newCow.breed,
      purchasePrice: Number(newCow.purchasePrice) || 50000,
      dailyYield: Number(newCow.dailyYield) || 10,
      inMarketplace: planRules.marketplace ? newCow.inMarketplace : false,
      showPrice: newCow.showPrice,
      askingPrice: Number(newCow.askingPrice) || Number(newCow.purchasePrice) || 55000
    };
    updateFarmCows([...cows, created]);
    setNewCow({ tag: '', name: '', breed: 'Gir', purchasePrice: '', dailyYield: '', inMarketplace: false, showPrice: false, askingPrice: '' });
    showToast(`🐄 ${created.name} added successfully!`);
  };

  const toggleCowPriceVisibility = (cowId) => {
    updateFarmCows(cows.map(c => c.id === cowId ? { ...c, showPrice: !c.showPrice } : c));
    showToast('Updated public price visibility!');
  };

  const toggleCowMarketplace = (cowId) => {
    if (!planRules.marketplace) {
      showToast('⚠️ Upgrade to STARTER or higher to list animals in Public Marketplace!');
      return;
    }
    updateFarmCows(cows.map(c => c.id === cowId ? { ...c, inMarketplace: !c.inMarketplace } : c));
  };

  const persistDailyOpsPayload = (nextPatch) => {
    if (!activeFarm?.id) return;
    syncFarmPayload(activeFarm.id, { payload: nextPatch });
  };

  const handleAddEmployee = async (e) => {
    e?.preventDefault?.();
    const digitsPhone = String(newEmp.phone || '').replace(/\D/g, '');
    if (digitsPhone.length < 7 || digitsPhone.length > 15) {
      showToast?.('Please enter a valid phone number (7-15 digits) for staff.');
      return;
    }
    const cleanPin = String(newEmp.pin || '').replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length < 4) {
      showToast?.('Employee ka kam se kam 4-digit PIN daalo');
      return;
    }

    const isEditing = Boolean(editingEmpId);
    if (!isEditing && employees.length >= planRules.maxStaff) {
      showToast?.(`HRMS Limit! ${activeFarm.plan} plan allows max ${planRules.maxStaff} employees. Staff limit reached for current plan.`);
      return;
    }

    const nextEmployees = isEditing
      ? employees.map((emp) =>
          String(emp.id) === String(editingEmpId)
            ? {
                ...emp,
                name: String(newEmp.name || '').trim() || emp.name,
                phone: digitsPhone,
                role: newEmp.role || emp.role || 'Farm Hand',
                salary: Number(newEmp.salary) || emp.salary || 10000,
                pin: cleanPin,
                active: emp.active !== false,
              }
            : emp
        )
      : [
          ...employees,
          {
            id: Date.now(),
            name: String(newEmp.name || '').trim(),
            phone: digitsPhone,
            role: newEmp.role || 'Farm Hand',
            salary: Number(newEmp.salary) || 10000,
            pin: cleanPin,
            active: true,
          },
        ];

    setEmployees(nextEmployees);
    const nextPayload = { ...(activeFarm?.payload || {}), employees: nextEmployees };
    const saved = await syncFarmPayload(activeFarm?.id, {
      employees: nextEmployees,
      payload: nextPayload,
    });
    const row = saved?.data || saved;
    if (row && row.id && typeof onFarmSynced === 'function') {
      onFarmSynced(row);
    }

    setEditingEmpId(null);
    setNewEmp({ name: '', phone: '', role: '', salary: '', pin: '' });
    showToast?.(isEditing ? 'HRMS employee updated!' : 'Employee added to HRMS!');
  };

  // =========================================================================
  // === Role Login Screen ===================================================
  // =========================================================================
  if (!authRole) {
    const mins = Math.floor(lockoutSeconds / 60);
    const secs = lockoutSeconds % 60;

    return (
      <div className="max-w-md mx-auto my-12 px-4">
        <div className={`p-8 rounded-3xl border shadow-2xl space-y-6 ${cardClass}`}>
          {!isResetMode ? (
            <>
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                  <KeyRound size={24} />
                </div>
                <h2 className="text-xl font-black">{activeFarm.name}</h2>
                <p className="text-xs opacity-75">Select your role and enter 4-digit access PIN</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => { setLoginRoleSelect('ADMIN'); setLoginPinInput(''); }}
                  className={`p-3 rounded-2xl border transition text-center ${
                    loginRoleSelect === 'ADMIN'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-lg'
                      : 'border-current/20 opacity-75 hover:opacity-100'
                  }`}
                >
                  👑 Farm Owner / Admin
                  <span className="block text-[10px] font-normal opacity-80 mt-0.5">Full ERP & Profit Access</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginRoleSelect('WORKER'); setLoginPinInput(''); }}
                  className={`p-3 rounded-2xl border transition text-center ${
                    loginRoleSelect === 'WORKER'
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg'
                      : 'border-current/20 opacity-75 hover:opacity-100'
                  }`}
                >
                  👷 Staff / Employee
                  <span className="block text-[10px] font-normal opacity-80 mt-0.5">Daily Ops & Feed Only</span>
                </button>
              </div>

              {lockoutSeconds > 0 ? (
                <div className="p-5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-center space-y-2">
                  <AlertTriangle className="mx-auto text-rose-400" size={28} />
                  <h4 className="font-black text-rose-400 text-sm">Account Temporarily Locked</h4>
                  <p className="text-xs opacity-80">Too many wrong PIN attempts (5/5). Try again in:</p>
                  <p className="text-2xl font-mono font-black text-rose-400">
                    {mins}:{secs < 10 ? '0' : ''}{secs}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleRoleLogin} className="space-y-4 text-center">
                  <div>
                    <label className="block text-xs font-bold mb-2">
                      Enter {loginRoleSelect === 'ADMIN' ? 'Owner' : 'Employee'} 4-Digit PIN
                    </label>
                    <input
                      required
                         type="password"
                      maxLength={4}
                      placeholder="••••"
                      value={loginPinInput}
                      onChange={(e) => setLoginPinInput(e.target.value.replace(/\D/g, ''))}
                      className={`w-44 mx-auto text-center text-3xl font-mono tracking-widest py-3 rounded-2xl border ${inputClass}`}
                    />
                    {failedAttempts > 0 && (
                      <p className="text-xs text-rose-400 font-bold mt-2">
                        Wrong PIN! {5 - failedAttempts} attempt(s) left before 5-min lock.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 rounded-xl text-xs shadow-lg transition"
                  >
                    Unlock {loginRoleSelect === 'ADMIN' ? 'Admin Dashboard' : 'Daily Ops Portal'} →
                  </button>
                </form>
              )}

              <div className="pt-2 border-t border-current/10 text-center">
                <button
                  type="button"
                  onClick={triggerForgotPinOtp}
                  className="text-xs text-amber-400 hover:underline font-bold inline-flex items-center gap-1"
                >
                  <RefreshCw size={12} /> Forgot PIN? Reset via Owner Mobile OTP
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleConfirmPinReset} className="space-y-4 text-xs">
              <div className="text-center space-y-1">
                <h3 className="text-lg font-black text-emerald-500">Reset Farm Access PINs</h3>
                <p className="opacity-75 flex items-center justify-center gap-1">
                  <Smartphone size={13} /> OTP sent to Owner: <strong>{activeFarm.phone}</strong>
                </p>
                <p className="opacity-80">Demo OTP: <span className="font-mono font-black text-amber-400 bg-slate-950 px-2 py-0.5 rounded">{resetOtp}</span></p>
              </div>

              <div>
                <label className="block font-bold mb-1">Enter 6-Digit OTP *</label>
                <input
                  required
                  maxLength={6}
                  type="text"
                  placeholder="6-digit OTP"
                  value={enteredResetOtp}
                  onChange={(e) => setEnteredResetOtp(e.target.value)}
                  className={`w-full rounded-xl px-3 py-2.5 border font-mono text-center tracking-widest ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">New Owner PIN *</label>
                  <input
                    required
                    maxLength={4}
                    type="text"
                    placeholder="e.g. 4321"
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, ''))}
                    className={`w-full rounded-xl px-3 py-2.5 border font-mono text-center tracking-widest ${inputClass}`}
                  />
                </div>
                {isPaidPlan && (
                  <div>
                    <label className="block font-bold mb-1">New Staff PIN</label>
                    <input
                      maxLength={4}
                      type="text"
                      placeholder="e.g. 1111"
                      value={newWorkerPin}
                      onChange={(e) => setNewWorkerPin(e.target.value.replace(/\D/g, ''))}
                      className={`w-full rounded-xl px-3 py-2.5 border font-mono text-center tracking-widest ${inputClass}`}
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setIsResetMode(false)} className="flex-1 py-2.5 rounded-xl border border-current/20 font-bold">
                  Cancel
                </button>
                <button type="submit" className="flex-1 bg-emerald-600 text-white font-black py-2.5 rounded-xl shadow">
                  Save New PINs
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // === Tab Filtering (Worker sees Ops + Cow Diet & Ration) =================
  // =========================================================================
  const isStarterPlan = String(activeFarm?.plan || '').toUpperCase() === 'STARTER';
const canViewEconomics =
  authRole === 'ADMIN' &&
  !isStarterPlan &&
  planRules.pAndL !== false;

const rawOwnerTabs = [
  { id: 'dashboard', label: t.dashboard, icon: TrendingUp },
  { id: 'herd', label: `${t.herd} (${cows.length})`, icon: ShieldCheck },
  { id: 'ops', label: t.ops, icon: Calculator },
  { id: 'health', label: '💉 Vaccination & Care', icon: ShieldCheck },
  { id: 'feedadvisor', label: '🌾 Cow Diet & Ration', icon: Wheat },
  ...(planRules.maxStaff > 0
    ? [{ id: 'hrms', label: `${t.hrms} (${employees.length})`, icon: Users }]
    : []),
  ...(canViewEconomics
    ? [{ id: 'finance', label: t.finance, icon: Lock }]
    : []),
];

const visibleTabs =
  authRole === 'WORKER'
    ? [
        { id: 'ops', label: t.ops, icon: Calculator },
        { id: 'feedadvisor', label: '🌾 Cow Diet & Ration', icon: Wheat },
      ]
    : rawOwnerTabs.filter((tab) => {
        const lbl = String(tab.label || '').toLowerCase();
        if (isStarterPlan && (tab.id === 'finance' || tab.id === 'balance' || lbl.includes('balance sheet') || lbl.includes('2fa'))) {
          return false;
        }
        return true;
      });

const selectedProductObj = dairyProducts.find(p => p.id === newLogEntry.productId) || dairyProducts[0];

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
      {/* Plan & Active Role Banner */}
      <div className={`p-4 rounded-2xl border flex flex-wrap justify-between items-center gap-4 ${cardClass}`}>
        <div className="flex flex-wrap items-center space-x-3 text-xs">
          <span className="bg-emerald-600 text-white font-black px-3 py-1 rounded-full">{activeFarm.plan} PLAN</span>
          <span className={`font-black px-3 py-1 rounded-full ${authRole === 'ADMIN' ? 'bg-sky-500/20 text-sky-400' : 'bg-amber-500/20 text-amber-400'}`}>
            {authRole === 'ADMIN' ? '👑 Owner Mode' : '👷 Staff Mode (Restricted)'}
          </span>
          {authRole === 'ADMIN' && (
            <>
              <span>Cows: <strong>{cows.length} / {planRules.maxCows}</strong></span>
              <span>•</span>
              <span>Staff: <strong>{employees.length} / {planRules?.maxStaff}</strong></span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isPaidPlan && (
            <button
              onClick={() => {
                  setAuthRole(null);
                  if (typeof onRoleChange === 'function') onRoleChange(null); setIsUnlocked(false); }}
              className="bg-slate-700 hover:bg-slate-600 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs flex items-center gap-1"
            >
              <LogOut size={13} /><span>Switch Role / Lock</span>
            </button>
          )}
          {authRole === 'ADMIN' && activeFarm.plan !== 'ENTERPRISE' && (
            <button onClick={onUpgradePlan} className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-4 py-1.5 rounded-xl text-xs">
              ⚡ Upgrade Plan
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex space-x-2 overflow-x-auto pb-2">
        {visibleTabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                activeTab === tab.id ? 'bg-emerald-600 text-white shadow' : `${cardClass} border opacity-80 hover:opacity-100`
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD (ADMIN ONLY) */}
      {authRole === 'ADMIN' && activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className={`p-6 rounded-3xl border ${cardClass}`}>
            <p className="text-xs opacity-70 font-bold uppercase">{t.activeHerd}</p>
            <h3 className="text-3xl font-black mt-2">{cows.length} / {planRules.maxCows}</h3>
            <p className="text-xs text-emerald-500 mt-1">Daily Yield: {totalDailyYield} L/day</p>
          </div>
          {planRules.pAndL !== false ? (
            <>
              <div className={`p-6 rounded-3xl border ${cardClass}`}>
                <p className="text-xs opacity-70 font-bold uppercase">{t.estRevenue}</p>
                <h3 className="text-3xl font-black text-emerald-500 mt-2">₹{estMonthlyRev.toLocaleString()}</h3>
                <p className="text-xs opacity-70 mt-1">
                  {planRules.valueAdd !== false ? 'Herd + Logged Dairy Sales' : 'Herd Yield Estimate'}
                </p>
              </div>
              <div className={`p-6 rounded-3xl border ${cardClass}`}>
                <p className="text-xs opacity-70 font-bold uppercase">{t.fixedOverheads}</p>
                <h3 className="text-3xl font-black text-rose-500 mt-2">₹{(totalSalaries + baseOverhead).toLocaleString()}</h3>
                <p className="text-xs opacity-70 mt-1">Feed + HRMS Payroll</p>
              </div>
              <div className={`p-6 rounded-3xl border ${cardClass}`}>
                <p className="text-xs opacity-70 font-bold uppercase">{t.netProfit}</p>
                <h3 className="text-3xl font-black text-sky-400 mt-2">₹{netProfit.toLocaleString()}</h3>
            <p className="text-xs text-sky-400 mt-1">Real-time Net Margin</p>
          </div>
            </>
          ) : (
            <div className={`lg:col-span-3 p-6 rounded-3xl border flex flex-col justify-center ${cardClass}`}>
              <p className="text-xs opacity-70 font-bold uppercase">Economics &amp; Net P&amp;L</p>
              <h3 className="text-lg font-black text-amber-400 mt-1">
                Locked on {activeFarm.plan} Plan — Enable in Super Admin or Upgrade Plan
              </h3>
              <p className="text-xs opacity-75 mt-1">
                Feed stock &amp; daily deductions remain active in Daily Ops &amp; Feed tab.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HERD & SELECTIVE MARKETPLACE PRICING (ADMIN ONLY) */}
      {authRole === 'ADMIN' && activeTab === 'herd' && (
        <div className="space-y-6">
          <form onSubmit={handleAddCow} className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
            <h3 className="font-bold text-base text-emerald-500">{t.registerCow}</h3>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <input required type="text" placeholder={`${t.earTag} (GW-105)`} value={newCow.tag} onChange={(e) => setNewCow({...newCow, tag: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <input required type="text" placeholder={t.animalName} value={newCow.name} onChange={(e) => setNewCow({...newCow, name: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <div className="space-y-1">
                  <input
                    type="text"
                    required
                    list="kamadhenu-global-breeds"
                    placeholder="Breed (e.g. Gir, Holstein Friesian, Jersey)"
                    value={newCow.breed}
                    onChange={(e) => setNewCow({ ...newCow, breed: e.target.value })}
                    className={`w-full rounded-xl px-3 py-2 text-xs border ${inputClass}`}
                  />
                  <datalist id="kamadhenu-global-breeds">
                    {GLOBAL_CATTLE_BREEDS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                  {(() => {
                    const suggestion = findBreedSuggestion(newCow.breed);
                    if (!suggestion) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => setNewCow({ ...newCow, breed: suggestion })}
                        className="text-[11px] text-amber-400 hover:underline text-left block"
                      >
                        Did you mean <strong>{suggestion}</strong>? Click to apply
                      </button>
                    );
                  })()}
                </div>
              <input required type="number" placeholder={t.purchaseCost} value={newCow.purchasePrice} onChange={(e) => setNewCow({...newCow, purchasePrice: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <input required type="number" placeholder={t.dailyYield} value={newCow.dailyYield} onChange={(e) => setNewCow({...newCow, dailyYield: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-current/10 text-xs">
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center space-x-2 cursor-pointer font-bold">
                  <input type="checkbox" checked={newCow.inMarketplace} onChange={(e) => setNewCow({...newCow, inMarketplace: e.target.checked})} className="rounded text-emerald-600" />
                  <span>{t.showMarketplace}</span>
                </label>

                {newCow.inMarketplace && (
                  <>
                    <label className="flex items-center space-x-2 cursor-pointer font-bold text-amber-400">
                      <input type="checkbox" checked={newCow.showPrice} onChange={(e) => setNewCow({...newCow, showPrice: e.target.checked})} className="rounded text-amber-500" />
                      <span>{t.showPricePublicly}</span>
                    </label>
                    {newCow.showPrice && (
                      <input type="number" placeholder={t.askingPrice} value={newCow.askingPrice} onChange={(e) => setNewCow({...newCow, askingPrice: e.target.value})} className={`w-40 rounded-xl px-3 py-1.5 border ${inputClass}`} />
                    )}
                  </>
                )}
              </div>

              <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2.5 rounded-xl flex items-center gap-1">
                <Plus size={15} /><span>{t.addAnimalBtn}</span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {cows.map(cow => (
              <div key={cow.id} className={`p-6 rounded-3xl border space-y-3 ${cardClass}`}>
                <div className="flex justify-between items-start">
                  <div>
                    <span className="bg-emerald-600/20 text-emerald-400 px-2.5 py-0.5 rounded-full text-xs font-bold">{cow.tag} • {cow.breed}</span>
                    <h4 className="text-xl font-black mt-2">{cow.name}</h4>
                  </div>
                  <button onClick={() => updateFarmCows(cows.filter(c => c.id !== cow.id))} className="text-rose-400 hover:text-rose-300">
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="text-xs space-y-1 opacity-80">
                  <p>Purchase Cost: <strong>₹{Number(cow.purchasePrice).toLocaleString()}</strong></p>
                  <p>Daily Milk Yield: <strong>{cow.dailyYield} Liters/day</strong></p>
                </div>

                <div className="pt-3 border-t border-current/10 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span>Public Marketplace:</span>
                    <button
                      onClick={() => toggleCowMarketplace(cow.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold ${cow.inMarketplace ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'}`}
                    >
                      {cow.inMarketplace ? 'Listed Publicly' : 'Hidden'}
                    </button>
                  </div>

                  {cow.inMarketplace && (
                    <div className="flex justify-between items-center">
                      <span>Public Price (₹{Number(cow.askingPrice).toLocaleString()}):</span>
                      <button
                        onClick={() => toggleCowPriceVisibility(cow.id)}
                        className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 ${cow.showPrice ? 'bg-amber-500 text-slate-950' : 'bg-slate-700 text-slate-300'}`}
                      >
                        {cow.showPrice ? <><Eye size={12} /> Visible</> : <><EyeOff size={12} /> Hidden</>}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DAILY OPS & FEED (ACCESSIBLE TO BOTH ADMIN & WORKER) */}
      {activeTab === 'ops' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* LEFT CARD: FEED INVENTORY */}
          <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
            <h3 className="font-bold text-lg">📦 {t.FeedInventoryTitle} (Deduct & Restock)</h3>

            <form onSubmit={(e) => {
              e.preventDefault();
              const q = Number(feedDeduct.qty);
              if (!q) return;
              setInventory(inventory.map(i => i.id === feedDeduct.id ? { ...i, stock: Math.max(0, i.stock - q) } : i));
              setFeedDeduct({ ...feedDeduct, qty: '' });
              showToast(`Deducted ${q} kg from stock!`);
            }} className="flex gap-2">
              <select value={feedDeduct.id} onChange={(e) => setFeedDeduct({...feedDeduct, id: e.target.value})} className={`flex-1 rounded-xl px-3 py-2 text-xs border ${inputClass}`}>
      {inventory.length === 0 && <option value="">Add feed item first (Makka / Gehu / etc.)</option>}
                {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <input required type="number" placeholder={t.minusKgPlaceholder} value={feedDeduct.qty} onChange={(e) => setFeedDeduct({...feedDeduct, qty: e.target.value})} className={`w-24 rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <button type="submit" className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-4 py-2 rounded-xl text-xs">Deduct</button>
            </form>

            <form onSubmit={handleAddStock} className="flex gap-2 pt-2 border-t border-current/10">
              <select value={stockAdd.id} onChange={(e) => setStockAdd({...stockAdd, id: e.target.value})} className={`flex-1 rounded-xl px-3 py-2 text-xs border ${inputClass}`}>
                {inventory.map(i => <option key={i.id} value={i.id}>Refill: {i.name}</option>)}
              </select>
              <input required type="number" placeholder={t.addKgPlaceholder} value={stockAdd.qty} onChange={(e) => setStockAdd({...stockAdd, qty: e.target.value})} className={`w-24 rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs">+ Add Stock</button>
            </form>

              <form onSubmit={handleCreateFeedItem} className="mt-3 p-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 space-y-2 text-xs">
                <p className="font-bold text-emerald-400">Add Custom Feed Item (Makka / Gehu / Khal / Other)</p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Item Name (e.g. Makka, Gehu)"
                    value={newFeedItem.name}
                    onChange={(e) => setNewFeedItem({ ...newFeedItem, name: e.target.value })}
                    className={`rounded-xl px-2.5 py-1.5 border ${inputClass}`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="Opening Stock"
                    value={newFeedItem.stock}
                    onChange={(e) => setNewFeedItem({ ...newFeedItem, stock: e.target.value })}
                    className={`rounded-xl px-2.5 py-1.5 border ${inputClass}`}
                  />
                  <input
                    type="text"
                    placeholder="Unit (kg / quintal)"
                    value={newFeedItem.unit}
                    onChange={(e) => setNewFeedItem({ ...newFeedItem, unit: e.target.value })}
                    className={`rounded-xl px-2.5 py-1.5 border ${inputClass}`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="Rate ₹/unit"
                    value={newFeedItem.ratePerUnit}
                    onChange={(e) => setNewFeedItem({ ...newFeedItem, ratePerUnit: e.target.value })}
                    className={`rounded-xl px-2.5 py-1.5 border ${inputClass}`}
                  />
                  <button type="submit" className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5">
                    + Add Feed
                  </button>
                </div>
              </form>

              {inventory.length > 0 && (
                <div className="mt-3 space-y-1.5 text-xs">
                  <p className="font-bold opacity-75">Feed Purchase & Stock Entries (Update or Remove)</p>
                  {inventory.map((item) => (
                    <div key={item.id} className="p-2.5 rounded-xl border border-current/10 flex flex-wrap items-center justify-between gap-2">
                      {editingInvId === item.id ? (
                        <div className="flex flex-wrap items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={editingInvDraft.name}
                            onChange={(e) => setEditingInvDraft({ ...editingInvDraft, name: e.target.value })}
                            className={`rounded-lg px-2 py-1 border ${inputClass}`}
                          />
                          <input
                            type="number"
                            step="0.1"
                            value={editingInvDraft.stock}
                            onChange={(e) => setEditingInvDraft({ ...editingInvDraft, stock: e.target.value })}
                            className={`w-24 rounded-lg px-2 py-1 border ${inputClass}`}
                          />
                          <input
                            type="text"
                            value={editingInvDraft.unit}
                            onChange={(e) => setEditingInvDraft({ ...editingInvDraft, unit: e.target.value })}
                            className={`w-20 rounded-lg px-2 py-1 border ${inputClass}`}
                          />
                          <input
                            type="number"
                            step="0.1"
                            placeholder="Rate ₹"
                            value={editingInvDraft.ratePerUnit}
                            onChange={(e) => setEditingInvDraft({ ...editingInvDraft, ratePerUnit: e.target.value })}
                            className={`w-24 rounded-lg px-2 py-1 border ${inputClass}`}
                          />
                          <button
                            type="button"
                            onClick={() => saveEditInventory(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingInvId(null)}
                            className="px-2.5 py-1 rounded-lg bg-slate-700 text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <span className="font-bold">{item.name}</span>{" "}
                            <span className="text-emerald-400 font-bold">({Number(item.stock || 0)} {item.unit || "kg"})</span>
                            {Number(item.ratePerUnit || 0) > 0 && (
                              <span className="opacity-70 ml-2">@ ₹{item.ratePerUnit}/{item.unit || "kg"}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditInventory(item)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => removeInventoryItem(item.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold"
                            >
                              Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}

            <div className="space-y-2 pt-2">
              {inventory.map(item => (
                <div key={item.id} className="p-3 rounded-xl bg-current/5 flex justify-between items-center text-xs">
                  <span className="font-bold">{item.name}</span>
                  <span className="font-black text-emerald-500">{item.stock} {item.unit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT CARD: CUSTOMIZABLE DAIRY PRODUCTION + CALENDAR DATE + MANDATORY PRICE */}
          <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-lg">🥛 {t.dairyLogTitle}</h3>
              <button
                type="button"
                onClick={() => setShowCustomForm(!showCustomForm)}
                className="text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl hover:bg-amber-500/30 transition"
              >
                {showCustomForm ? t.closeBtn : t.addCustomItemBtn}
              </button>
            </div>

            {!planRules.valueAdd ? (
              <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2">
                <AlertTriangle className="mx-auto text-amber-400" />
                <p className="text-sm font-bold">Available in GROWTH (₹499/mo) & ENTERPRISE Plans</p>
                {authRole === 'ADMIN' && (
                  <button onClick={onUpgradePlan} className="bg-amber-500 text-slate-950 font-bold px-4 py-2 rounded-xl text-xs">Upgrade Now</button>
                )}
              </div>
            ) : (
              <>
                {/* CUSTOM ITEM CREATOR BOX */}
                {showCustomForm && (
                  <form onSubmit={handleAddCustomProduct} className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3 text-xs">
                    <p className="font-bold text-amber-400">Create New Dairy Product</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        required
                        type="text"
                        placeholder="Item Name (e.g. Bilona Ghee, Khoya)"
                        value={customItem.name}
                        onChange={(e) => setCustomItem({ ...customItem, name: e.target.value })}
                        className={`sm:col-span-2 rounded-xl px-3 py-2 border ${inputClass}`}
                      />
                      <select
                        value={customItem.unit}
                        onChange={(e) => setCustomItem({ ...customItem, unit: e.target.value })}
                        className={`rounded-xl px-3 py-2 border font-bold ${inputClass}`}
                      >
                        <option value="L">Unit: Liters (L)</option>
                        <option value="kg">Unit: Kilograms (kg)</option>
                        <option value="gm">Unit: Grams (gm)</option>
                        <option value="Pkt">Unit: Packets (Pkt)</option>
                        <option value="Btl">Unit: Bottles (Btl)</option>
                      </select>
                    </div>
                    <button type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2 rounded-xl">
                      Save Item to Dropdown
                    </button>
                  </form>
                )}

                {/* DAILY PRODUCTION + CALENDAR DATE + MANDATORY RATE FORM */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = Number(newLogEntry.qty);
                    const r = Number(newLogEntry.rate);

                    if (!newLogEntry.date || !q || q <= 0 || !r || r <= 0) {
                      showToast('⚠️ Date, Quantity, and Rate are all mandatory!');
                      return;
                    }

                    const entry = {
                      id: Date.now(),
                      date: newLogEntry.date,
                      productName: selectedProductObj.name,
                      unit: selectedProductObj.unit,
                      qty: q,
                      rate: r
                    };

                    const nextMilkLogs = [entry, ...milkLogs];
    setMilkLogs(nextMilkLogs);
    syncFarmPayload?.(activeFarm?.id, { payload: { ...(activeFarm?.payload || {}), milkLogs: nextMilkLogs } });
                    setNewLogEntry({ ...newLogEntry, qty: '', rate: '' });
                    showToast(`✅ Logged ${q} ${selectedProductObj.unit} ${selectedProductObj.name} (${entry.date}) = ₹${(q * r).toLocaleString()}`);
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold mb-1 opacity-80 flex items-center gap-1">
                        <Calendar size={12} className="text-emerald-400" /> Entry Date (YYYY-MM-DD) *
                      </label>
                      <input
                        required
                        type="date"
                        value={newLogEntry.date}
                        onChange={(e) => setNewLogEntry({ ...newLogEntry, date: e.target.value })}
                        className={`w-full rounded-xl px-3 py-2 border font-mono ${inputClass}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold mb-1 opacity-80">Select Dairy Product *</label>
                      <select
                        value={newLogEntry.productId}
                        onChange={(e) => setNewLogEntry({ ...newLogEntry, productId: e.target.value })}
                        className={`w-full rounded-xl px-3 py-2 border font-bold ${inputClass}`}
                      >
                        {dairyProducts.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold mb-1 opacity-80">
                        Quantity ({selectedProductObj.unit}) *
                      </label>
                      <input
                        required
                        type="number"
                        step="0.1"
                        min="0.1"
                        placeholder="e.g. 10"
                        value={newLogEntry.qty}
                        onChange={(e) => setNewLogEntry({ ...newLogEntry, qty: e.target.value })}
                        className={`w-full rounded-xl px-3 py-2 border ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold mb-1 text-emerald-400">
                        Selling Price (₹ / {selectedProductObj.unit}) *
                      </label>
                      <input
                        required
                        type="number"
                        step="0.5"
                        min="1"
                        placeholder="e.g. 90"
                        value={newLogEntry.rate}
                        onChange={(e) => setNewLogEntry({ ...newLogEntry, rate: e.target.value })}
                        className={`w-full rounded-xl px-3 py-2 border ${inputClass}`}
                      />
                    </div>
                  </div>

                  {/* Live Entry Preview */}
                  <div className="p-2.5 rounded-xl bg-current/5 flex justify-between items-center">
                    <span className="opacity-75">This Entry Value ({newLogEntry.date}):</span>
                    <strong className="text-emerald-400 text-sm">
                      ₹{((Number(newLogEntry.qty) || 0) * (Number(newLogEntry.rate) || 0)).toLocaleString()}
                    </strong>
                  </div>

                  <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 rounded-xl shadow transition">
                    + Log Production & Update Revenue
                  </button>
                </form>

                {/* Selected Date vs Total Summary */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-[10px] opacity-75 uppercase font-bold">Sales on {newLogEntry.date}</p>
                    <p className="text-base font-black text-emerald-400 mt-0.5">₹{selectedDateRevenue.toLocaleString()}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20">
                    <p className="text-[10px] opacity-75 uppercase font-bold">All Logged Total</p>
                    <p className="text-base font-black text-sky-400 mt-0.5">₹{totalLoggedDairyRevenue.toLocaleString()}</p>
                  </div>
              <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-300">Door-to-Door Sales: ₹{doorToDoorSalesTotal.toLocaleString()}</span>
                <select value={salesChannelFilter} onChange={(e) => setSalesChannelFilter(e.target.value)} className="rounded-lg px-2 py-1 bg-slate-900 border border-white/15 text-white">
                  <option value="ALL">All Channels</option>
                  <option value="DOOR_TO_DOOR">Door-to-Door</option>
                  <option value="COUNTER">Dairy Counter</option>
                </select>
              </div>
                </div>

                {/* Logs History */}
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {milkLogs.length === 0 ? (
                    <p className="text-center text-xs opacity-60 py-4">
                      No production logged yet. Select a date, item, quantity & rate above to start!
                    </p>
                  ) : (
                    milkLogs.map(l => (
                      <div key={l.id} className="p-3 rounded-xl bg-current/5 flex justify-between items-center text-xs">
                        <div>
                          <span className="font-bold text-emerald-400">{l.productName}</span>
                          <span className="opacity-60 ml-2 text-[11px] font-mono">{l.date}</span>
                          <p className="opacity-80 mt-0.5">
                            Qty: <strong>{l.qty} {l.unit}</strong> × Rate: <strong>₹{l.rate}/{l.unit}</strong>
                          </p>
                        </div>
                        <span className="font-black text-sm">
                          ₹{((Number(l.qty) || 0) * (Number(l.rate) || 0)).toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      
      {/* TAB: VACCINATION SCHEDULE & SYMPTOM / MEDICINE CARE GUIDE */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className={"p-6 rounded-3xl border space-y-4 " + (cardClass || "")}>
            <div>
              <h3 className="text-lg font-black">Cattle Vaccination & Age Schedule</h3>
              <p className="text-xs opacity-75">Select any cow, heifer, or cattle to log vaccines or treatments, track age schedules, and view symptom care notes.</p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!careForm.name || !careForm.name.trim()) return;
                const matchedCow = (cows || []).find((c) => String(c.id) === String(careForm.cowId));
                const entry = {
                  id: "care-" + Date.now(),
                  cowId: careForm.cowId || "",
                  animalLabel: matchedCow
                    ? (matchedCow.tag ? matchedCow.tag + " - " : "") + matchedCow.name + " (" + matchedCow.breed + ")"
                    : "Unlisted " + (careForm.animalCategory || "Cattle"),
                  animalCategory: careForm.animalCategory || "Cow",
                  recordType: careForm.recordType || "Vaccine",
                  name: careForm.name.trim(),
                  date: careForm.date || "",
                  nextDueDate: careForm.nextDueDate || "",
                  notes: (careForm.notes || "").trim()
                };
                setCareLogs((prev) => {
                  const next = [entry, ...(Array.isArray(prev) ? prev : [])];

                  return next;
                });
                setCareForm((prev) => ({ ...prev, name: "", nextDueDate: "", notes: "" }));
              }}
              className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3 text-xs"
            >
              <p className="font-black text-sm text-emerald-400">Log Vaccine / Medicine for Specific Cow, Heifer or Cattle</p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Select Animal (Cow / Heifer / Cattle)</label>
                  <select
                    value={careForm.cowId}
                    onChange={(e) => setCareForm({ ...careForm, cowId: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  >
                    {(cows || []).length === 0 ? (
                      <option value="">No cattle in herd yet (add in Herd tab)</option>
                    ) : (
                      (cows || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {(c.tag ? c.tag + " • " : "") + c.name + " (" + c.breed + ")"}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Category / Stage</label>
                  <select
                    value={careForm.animalCategory}
                    onChange={(e) => setCareForm({ ...careForm, animalCategory: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  >
                    <option value="Cow">Cow</option>
                    <option value="Heifer">Heifer</option>
                    <option value="Calf">Calf</option>
                    <option value="Buffalo">Buffalo</option>
                  </select>
                </div>
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Entry Type</label>
                  <select
                    value={careForm.recordType}
                    onChange={(e) => setCareForm({ ...careForm, recordType: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  >
                    <option value="Vaccine">Vaccine</option>
                    <option value="Medicine / Treatment">Medicine / Treatment</option>
                  </select>
                </div>
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Vaccine / Medicine Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. FMD / Mastitis Antibiotic"
                    value={careForm.name}
                    onChange={(e) => setCareForm({ ...careForm, name: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Given Date</label>
                  <input
                    type="date"
                    value={careForm.date}
                    onChange={(e) => setCareForm({ ...careForm, date: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  />
                </div>
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Next Due Date (Optional)</label>
                  <input
                    type="date"
                    value={careForm.nextDueDate}
                    onChange={(e) => setCareForm({ ...careForm, nextDueDate: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  />
                </div>
                <div>
                  <label className="block opacity-75 mb-1 font-bold">Dose / Symptom / Vet Note</label>
                  <input
                    type="text"
                    placeholder="e.g. 2ml IM / fever & udder check"
                    value={careForm.notes}
                    onChange={(e) => setCareForm({ ...careForm, notes: e.target.value })}
                    className={"w-full rounded-xl px-3 py-2 border " + (inputClass || "")}
                  />
                </div>
                <div className="flex items-end">
                  <button type="submit" className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2">
                    Save Animal Record
                  </button>
                </div>
              </div>
            </form>

            {(careLogs || []).length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-xs uppercase opacity-75">Recorded Cattle Vaccinations & Treatments ({careLogs.length})</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {(careLogs || []).map((item) => (
                    <div key={item.id} className="p-3.5 rounded-2xl border border-current/10 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-black text-emerald-400">{item.animalLabel}</p>
                        <p className="font-bold">[{item.recordType}] {item.name} <span className="opacity-65 font-normal">({item.animalCategory})</span></p>
                        <p className="opacity-75">Date: {item.date || "-"}{item.nextDueDate ? " • Next Due: " + item.nextDueDate : ""}</p>
                        {item.notes && <p className="opacity-80">Note: {item.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCareLogs((prev) => {
                            const next = (prev || []).filter((x) => x.id !== item.id);

                            return next;
                          })
                        }
                        className="text-rose-400 hover:underline text-[11px] font-bold shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newVax || !newVax.vaccine || !newVax.vaccine.trim()) return;
                setVaccinations((prev) => [
                  {
                    id: "vax-" + Date.now(),
                    vaccine: newVax.vaccine.trim(),
                    ageStage: (newVax.ageStage || "").trim() || "All Ages",
                    dueWindow: (newVax.dueWindow || "").trim() || "As scheduled",
                    done: false
                  },
                  ...(Array.isArray(prev) ? prev : [])
                ]);
                setNewVax({ vaccine: "", ageStage: "6+ Months", dueWindow: "Scheduled" });
              }}
              className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs"
            >
              <input
                type="text"
                required
                placeholder="Schedule Vaccine (e.g. FMD / HS / BQ)"
                value={(newVax && newVax.vaccine) || ""}
                onChange={(e) => setNewVax({ ...(newVax || {}), vaccine: e.target.value })}
                className={"rounded-xl px-3 py-2 border " + (inputClass || "")}
              />
              <input
                type="text"
                placeholder="Age / Group (e.g. 4–8 Months)"
                value={(newVax && newVax.ageStage) || ""}
                onChange={(e) => setNewVax({ ...(newVax || {}), ageStage: e.target.value })}
                className={"rounded-xl px-3 py-2 border " + (inputClass || "")}
              />
              <input
                type="text"
                placeholder="Due Timing / Season"
                value={(newVax && newVax.dueWindow) || ""}
                onChange={(e) => setNewVax({ ...(newVax || {}), dueWindow: e.target.value })}
                className={"rounded-xl px-3 py-2 border " + (inputClass || "")}
              />
              <input type="number" min="0" step="1" placeholder="Cost (₹)" value={newVax.cost || ""} onChange={(e) => setNewVax((prev) => ({ ...prev, cost: e.target.value }))} className="rounded-xl px-3 py-2 border border-current/20 bg-transparent text-sm w-36" />
              <button type="submit" className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2">
                + Add Vaccine Schedule
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(vaccinations || []).map((v) => (
                <div key={v.id} className="p-4 rounded-2xl border border-current/10 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-bold text-sm">{v.vaccine}</p>
                      {Number(v?.cost) > 0 && <p className="text-xs font-bold text-amber-400">Cost: ₹{Number(v.cost).toLocaleString()}</p>}
                    <p className="text-xs opacity-75">Age / Stage: <strong>{v.ageStage}</strong></p>
                    <p className="text-xs opacity-70">Timing: {v.dueWindow}</p>
                  </div>
                  {authRole === 'ADMIN' && (<button
                    type="button"
                    onClick={() =>
                      setVaccinations((prev) =>
                        (prev || []).map((item) => (item.id === v.id ? { ...item, done: !item.done } : item))
                      )
                    }
                    className={"px-3 py-1.5 rounded-xl text-xs font-bold " + (
                      v.done
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                        : "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                    )}
                  >
                    {v.done ? "✓ Completed" : "Pending"}
                  </button>)}
                </div>
              ))}
            </div>
          </div>

          <div className={"p-6 rounded-3xl border space-y-4 " + (cardClass || "")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black">Disease, Symptom & First-Aid / Medicine Guide</h3>
                <p className="text-xs opacity-75">Reference guide for common symptoms — always confirm final medicine & dosage with a qualified veterinarian.</p>
              </div>
              <input
                type="text"
                placeholder="Search symptom or disease..."
                value={symptomQuery || ""}
                onChange={(e) => setSymptomQuery(e.target.value)}
                className={"w-full md:w-64 rounded-xl px-3 py-2 text-xs border " + (inputClass || "")}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {DISEASE_SYMPTOM_GUIDE.filter((d) => {
                const q = (symptomQuery || "").trim().toLowerCase();
                if (!q) return true;
                return (
                  (d.issue || "").toLowerCase().includes(q) ||
                  (d.symptoms || "").toLowerCase().includes(q) ||
                  (d.action || "").toLowerCase().includes(q)
                );
              }).map((d) => (
                <div key={d.issue} className="p-4 rounded-2xl border border-current/10 space-y-1.5">
                  <h4 className="font-black text-sm text-emerald-400">{d.issue}</h4>
                  <p className="text-xs"><strong className="opacity-80">Symptoms:</strong> {d.symptoms}</p>
                  <p className="text-xs opacity-85"><strong className="opacity-90">Care / Medicine Note:</strong> {d.action}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: COW DIET & RATION CALCULATOR (ACCESSIBLE TO BOTH ADMIN & WORKER) */}
      {activeTab === 'feedadvisor' && (
        <FeedAdvisor cardClass={cardClass} inputClass={inputClass} />
      )}

      {/* TAB 4: HRMS WITH PLAN STAFF LIMIT (ADMIN ONLY) */}
      {authRole === 'ADMIN' && activeTab === 'hrms' && (
        <div className="space-y-6">
          {planRules.maxStaff === 0 ? (
            <div className={`p-8 rounded-3xl border text-center space-y-3 ${cardClass}`}>
              <Lock className="mx-auto text-amber-400" size={32} />
              <h3 className="text-xl font-black">HRMS & Staff Payroll Locked on FREE Tier</h3>
              <p className="text-xs opacity-75">Upgrade to STARTER (up to 2 staff) or GROWTH (unlimited staff) to manage payroll and milk perks.</p>
              <button onClick={onUpgradePlan} className="bg-emerald-600 text-white font-bold px-6 py-2.5 rounded-xl text-xs">Upgrade Plan</button>
            </div>
          ) : (
            <>
              <form onSubmit={handleAddEmployee} className={`p-6 rounded-3xl border grid grid-cols-1 md:grid-cols-5 gap-4 ${cardClass}`}>
                <input required type="text" placeholder="Employee Name" value={newEmp.name} onChange={(e) => setNewEmp({...newEmp, name: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
                <input type="text" placeholder="Role (Milker/Driver)" value={newEmp.role} onChange={(e) => setNewEmp({...newEmp, role: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
                <input required type="number" placeholder="Monthly Salary (₹)" value={newEmp.salary} onChange={(e) => setNewEmp({...newEmp, salary: e.target.value})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
                <input type="tel" inputMode="numeric" maxLength={10} placeholder="Phone (10-digit)" value={newEmp.phone || ''} onChange={(e) => setNewEmp({...newEmp, phone: e.target.value.replace(/\D/g, '').slice(0, 10)})} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
              <input required type="text" inputMode="numeric" maxLength={6} placeholder="4-Digit PIN" value={newEmp.pin || ""} onChange={(e) => setNewEmp({ ...newEmp, pin: e.target.value.replace(/\D/g, "").slice(0, 6) })} className={`rounded-xl px-3 py-2 text-xs border ${inputClass}`} />
                <button type="submit" className="bg-emerald-600 text-white font-bold rounded-xl text-xs py-2">
                  + Add Staff ({employees.length}/{planRules?.maxStaff})
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {employees.map(emp => (
                  <div key={emp.id} className={`p-6 rounded-3xl border flex justify-between items-center ${cardClass}`}>
                    <div>
                      <h4 className="font-bold text-base">{emp.name}</h4>
                      <p className="text-xs text-emerald-500">{emp.role}</p>
                      <p className="text-xs opacity-75 mt-2">Salary: ₹{emp.salary.toLocaleString()}/mo • Phone: {emp.phone || '-'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                <button type="button" onClick={() => setVisibleEmpPins(prev => ({ ...prev, [emp.id]: !prev[emp.id] }))} className="px-2.5 py-1 rounded-lg border border-current/20 font-semibold">
                  {visibleEmpPins[emp.id] ? `PIN: ${emp.pin || "----"}` : "Show PIN"}
                </button>
                <button type="button" onClick={() => { setEditingEmpId(emp.id); setNewEmp({ name: emp.name || "", role: emp.role || "", salary: emp.salary || "", phone: emp.phone || "", pin: emp.pin || "" }); }} className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-400/30 font-semibold">
                  Edit
                </button>
                <button type="button" onClick={() => { const nextPin = window.prompt(`Enter a new 4–6 digit PIN for ${emp.name}:`, emp.pin || ""); if (!nextPin) return; const clean = nextPin.replace(/\D/g, "").slice(0, 6); if (clean.length < 4) return; const nextEmps = employees.map(x => x.id === emp.id ? { ...x, pin: clean, active: true } : x); setEmployees(nextEmps); syncFarmPayload?.(activeFarm?.id, { employees: nextEmps, payload: { ...(activeFarm?.payload || {}), employees: nextEmps } }); showToast?.("PIN updated"); }} className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 font-semibold">
                  Reset PIN
                </button>
                <button type="button" onClick={async () => { const nextEmps = employees.map(x => x.id === emp.id ? { ...x, active: x.active === false ? true : false } : x); setEmployees(nextEmps); const saved = await syncFarmPayload?.(activeFarm?.id, { employees: nextEmps, payload: { ...(activeFarm?.payload || {}), employees: nextEmps } }); const row = saved?.data || saved; if (row?.id && typeof onFarmSynced === "function") onFarmSynced(row); showToast?.("Staff status updated"); }} className="px-2.5 py-1 rounded-lg border border-current/20 font-semibold">
                  {emp.active === false ? "Enable" : "Disable"}
                </button>
              </div>
                    </div>
                    <button type="button" onClick={async () => { const nextEmps = employees.filter(e => e.id !== emp.id); setEmployees(nextEmps); const saved = await syncFarmPayload?.(activeFarm?.id, { employees: nextEmps, payload: { ...(activeFarm?.payload || {}), employees: nextEmps } }); const row = saved?.data || saved; if (row?.id && typeof onFarmSynced === "function") onFarmSynced(row); showToast?.("Employee removed"); }} className="text-rose-400"><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: 2FA BALANCE SHEET (ADMIN ONLY) */}
      {canViewEconomics && activeTab === 'finance' && (
        <div className={`max-w-lg mx-auto p-8 rounded-3xl border text-center space-y-4 ${cardClass}`}>
          {!isUnlocked ? (
            <>
              <Lock className="mx-auto text-emerald-500" size={36} />
              <h3 className="text-xl font-black">{t.unlockSheet}</h3>
              <p className="text-xs opacity-75">Enter your 4-Digit Owner PIN</p>
              <input
                   type="password"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className={`w-36 mx-auto text-center text-2xl font-mono tracking-widest py-2 rounded-xl border ${inputClass}`}
              />
              <div>
                <button
                  onClick={() => { if (pinInput === currentAdminPin) setIsUnlocked(true); else showToast('❌ Wrong PIN'); }}
                  className="bg-emerald-600 text-white font-bold px-6 py-2.5 rounded-xl text-xs"
                >
                  Verify & Unlock
                </button>
              </div>
            </>
          ) : (
            <div className="text-left space-y-3 text-sm">
              <div className="flex justify-between items-center border-b border-current/10 pb-2">
                <h4 className="font-black text-emerald-500">🔒 Verified Monthly P&L</h4>
                <button onClick={() => setIsUnlocked(false)} className="text-xs underline">Lock</button>
              </div>
              <div className="flex justify-between"><span>Est. Monthly Revenue:</span><strong className="text-emerald-500">₹{estMonthlyRev.toLocaleString()}</strong></div>
              <div className="flex justify-between"><span>HRMS Staff Salaries:</span><strong className="text-rose-500">- ₹{totalSalaries.toLocaleString()}</strong></div>
              <div className="flex justify-between"><span>Feed & Operations:</span><strong className="text-rose-500">- ₹{baseOverhead.toLocaleString()}</strong></div>
              <div className="flex justify-between pt-2 border-t border-current/15 text-base font-black">
                <span>Net Monthly Profit:</span><span className="text-sky-400">₹{netProfit.toLocaleString()}</span>
              </div>
            </div>
          )}
        </div>
      )}
    
      {showDoctorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 text-slate-900 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold">Add Doctor / Vet Expense</h3>
              <button type="button" onClick={() => setShowDoctorModal(false)} className="text-sm font-semibold text-slate-500">✕</button>
            </div>
            <form onSubmit={handleAddDoctorExpense} className="space-y-3">
              <select
                value={doctorForm.cowId}
                onChange={(e) => setDoctorForm((s) => ({ ...s, cowId: e.target.value }))}
                className="w-full rounded border px-3 py-2 text-sm"
              >
                <option value="">General Herd / All Cows</option>
                {(cows || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name || c.tag || c.id}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Doctor / Clinic Name"
                value={doctorForm.doctorName}
                onChange={(e) => setDoctorForm((s) => ({ ...s, doctorName: e.target.value }))}
                className="w-full rounded border px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={doctorForm.visitType}
                  onChange={(e) => setDoctorForm((s) => ({ ...s, visitType: e.target.value }))}
                  className="rounded border px-3 py-2 text-sm"
                >
                  <option value="Consultation">Consultation</option>
                  <option value="Medicine">Medicine</option>
                  <option value="Emergency">Emergency</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  placeholder="Amount (₹)"
                  value={doctorForm.cost}
                  onChange={(e) => setDoctorForm((s) => ({ ...s, cost: e.target.value }))}
                  className="rounded border px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={doctorForm.notes}
                onChange={(e) => setDoctorForm((s) => ({ ...s, notes: e.target.value }))}
                className="w-full rounded border px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDoctorModal(false)} className="rounded border px-3 py-2 text-sm">Cancel</button>
                <button type="submit" className="rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Save Expense</button>
              </div>
            </form>
            {(doctorExpenses || []).length > 0 && (
              <div className="mt-4 max-h-40 overflow-y-auto border-t pt-2 space-y-1.5 text-xs">
                {(doctorExpenses || []).map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                    <span><strong>{d.cowName}</strong> · {d.visitType} · ₹{d.cost}</span>
                    <button type="button" onClick={() => handleDeleteDoctorExpense(d.id)} className="text-rose-600 font-semibold">Delete</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
</div>
  );
}
