import React, { useState, useEffect } from 'react';
import {
  TrendingUp, ShieldCheck, Calculator, Users, Lock,
  Plus, Trash2, Eye, EyeOff, AlertTriangle, KeyRound, LogOut, Smartphone, RefreshCw, Wheat, Calendar
} from 'lucide-react';
import { PLAN_LIMITS } from '../../data/translations';
import FeedAdvisor from './FeedAdvisor';
import { api } from '../../services/api';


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
  const planRules = PLAN_LIMITS[activeFarm.plan] || PLAN_LIMITS.FREE;
  const isPaidPlan = activeFarm.plan !== 'FREE';
  const cows = activeFarm.cows || [];
  const todayStr = new Date().toISOString().split('T')[0];

  // =========================================================================
  // === [SECURITY] : Role Gate, 5-Attempt Lockout & PIN Reset ===============
  // =========================================================================
 // const [authRole, setAuthRole] = useState(isPaidPlan ? null : 'ADMIN');
  const [loginRoleSelect, setLoginRoleSelect] = useState('ADMIN');
  const [loginPinInput, setLoginPinInput] = useState('');

  const [currentAdminPin, setCurrentAdminPin] = useState(activeFarm.pin || '1234');
  const [currentWorkerPin, setCurrentWorkerPin] = useState(activeFarm.workerPin || '0000');

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [careLogs, setCareLogs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kamadhenu_cattle_care_logs_v1") || "null");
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
      const saved = JSON.parse(localStorage.getItem("kamadhenu_vaccinations_v1") || "null");
      return Array.isArray(saved) && saved.length ? saved : INITIAL_VACCINATIONS;
    } catch {
      return INITIAL_VACCINATIONS;
    }
  });
  const [newVax, setNewVax] = useState({ vaccine: "", ageStage: "6+ Months", dueWindow: "Scheduled" });
  const [symptomQuery, setSymptomQuery] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("kamadhenu_vaccinations_v1", JSON.stringify(vaccinations));
    } catch {}
  }, [vaccinations]);
  const [authRole, setAuthRole] = useState(() => normalizeRole(initialRole) || (isPaidPlan ? null : 'ADMIN'));
  useEffect(() => {
    setCurrentAdminPin(activeFarm.pin || '1234');
    setCurrentWorkerPin(activeFarm.workerPin || '0000');
  }, [activeFarm.id, activeFarm.plan, initialRole]);

const [feedDeduct, setFeedDeduct] = useState({ id: 'f1', qty: '' });
  const [stockAdd, setStockAdd] = useState({ id: 'f1', qty: '' });

  
useEffect(() => {
  if (!activeFarm?.id) return;
  let cancelled = false;
  (async () => {
    try {
      const res = await api.getFeedInventory(activeFarm.id);
      const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      if (!cancelled) {
        setInventory(rows.map(normalizeFeedRow));
      }
    } catch (err) {
      console.error("Failed to fetch feed inventory:", err);
    }
  })();
  return () => { cancelled = true; };
}, [activeFarm?.id]);

const handleCreateFeedItem = (e) => {
    e.preventDefault();
    if (!newFeedItem.name.trim()) return;
    const qtyVal = Math.max(0, Number(newFeedItem.stock) || 0);
    const rateVal = Math.max(0, Number(newFeedItem.ratePerUnit) || 0);
    const createdItem = {
      id: "feed-" + Date.now(),
      name: newFeedItem.name.trim(),
      unit: newFeedItem?.unit || "kg",
      stock: qtyVal,
      ratePerUnit: rateVal,
      category: "Feed / Fodder"
    };
    setInventory((prev) => [createdItem, ...prev]);
  syncFeedItemToDb(activeFarm?.id, createdItem);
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
      unit: item?.unit || "kg"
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
              unit: editingInvDraft?.unit || "kg"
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

  const [newEmp, setNewEmp] = useState({ name: '', role: '', salary: '', freeMilk: '' });
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');

  // Revenue & Margin Calculations
  const [milkLogs, setMilkLogs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kamadhenu_milk_logs_v1") || "null");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("kamadhenu_milk_logs_v1", JSON.stringify(milkLogs));
    } catch {}
  }, [milkLogs]);

  
  // Auto-restored missing local ERP states
  const [customItem, setCustomItem] = useState([]);
  const [dairyProducts, setDairyProducts] = useState([]);
  const [editingInvDraft, setEditingInvDraft] = useState([]);
  const [editingInvId, setEditingInvId] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [item, setItem] = useState([]);
  const [newCow, setNewCow] = useState([]);
  const [newFeedItem, setNewFeedItem] = useState({ name: "", stock: "", unit: "kg", ratePerUnit: "" });
  const [newLogEntry, setNewLogEntry] = useState([]);
  const [prev, setPrev] = useState([]);
  const [showCustomForm, setShowCustomForm] = useState([]);

  const normalizeFeedRow = (row = {}) => ({
    ...row,
    id: row.id ?? row.feed_id ?? row.code ?? "",
    name: row.name ?? row.feed_name ?? row.itemName ?? row.item_name ?? "Feed Item",
    qty: Number(row.qty ?? row.quantity ?? row.stock_qty ?? row.stockQty ?? 0),
    unit: row.unit ?? "kg",
    rate: Number(row.rate ?? row.price ?? row.cost_per_kg ?? row.costPerKg ?? 0),
  });

  const handleAddCustomProduct = (e) => {
    e.preventDefault();
    const name = String(customProductForm?.name || customProductForm?.productName || "").trim();
    const rate = Number(customProductForm?.rate || customProductForm?.price || 0);
    const stock = Number(customProductForm?.stock || customProductForm?.qty || 0);
    if (!name) {
      showToast?.("⚠️ Please enter a product name.");
      return;
    }
    const newProd = {
      id: Date.now(),
      name,
      productName: name,
      rate: Number.isFinite(rate) ? rate : 0,
      stock: Number.isFinite(stock) ? stock : 0,
      unit: customProductForm?.unit || "unit",
      createdAt: new Date().toISOString(),
    };
    if (typeof setDairyProducts === "function") {
      setDairyProducts((prev) => [newProd, ...(Array.isArray(prev) ? prev : [])]);
    }
    if (typeof setCustomProductForm === "function") {
      setCustomProductForm({ name: "", rate: "", stock: "", unit: "unit" });
    }
    showToast?.(`✅ Added custom product: ${name}`);
  };

  const syncFeedItemToDb = async (farmId, item) => {
    if (!farmId || !item) return;
    const apiBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    try {
      const res = await fetch(`${apiBase}/api/farms/${encodeURIComponent(farmId)}/feed-inventory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmId,
          id: item.id,
          name: item.name,
          stock: Number(item.stock ?? item.qty ?? 0),
          qty: Number(item.stock ?? item.qty ?? 0),
          unit: item.unit || "kg",
          ratePerUnit: Number(item.ratePerUnit ?? item.rate ?? 0),
          rate: Number(item.ratePerUnit ?? item.rate ?? 0),
          totalValue: Number(item.stock ?? item.qty ?? 0) * Number(item.ratePerUnit ?? item.rate ?? 0),
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.warn("Feed DB sync warning:", errData?.error || res.statusText);
      }
    } catch (err) {
      console.warn("Feed DB sync failed:", err?.message || err);
    }
  };

  const totalLoggedDairyRevenue = milkLogs.reduce(
    (sum, log) => sum + (Number(log.qty) || 0) * (Number(log.rate) || 0),
    0
  );

  const selectedDateRevenue = milkLogs
    .filter(l => l.date === newLogEntry.date)
    .reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);

  const totalDailyYield = cows.reduce((s, c) => s + Number(c.dailyYield || 0), 0);
  const latestMilkLog = milkLogs.find(l => String(l?.productName || "").toLowerCase().includes("milk"));
  const activeMilkRate = latestMilkLog && Number(latestMilkLog.rate) > 0 ? Number(latestMilkLog.rate) : 62;

  const estMonthlyRev = (totalDailyYield * activeMilkRate * 30) + totalLoggedDairyRevenue;
  const [employees, setEmployees] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kamadhenu_employees_v1") || "null");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("kamadhenu_employees_v1", JSON.stringify(employees));
    } catch {}
  }, [employees]);

  const totalSalaries = (Array.isArray(employees) ? employees : []).reduce((s, e) => s + Number(e.salary || 0), 0);
  const netProfit = estMonthlyRev - totalSalaries - 18500;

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
    setNewCow({ tag: '', name: '', breed: 'Gir', purchasePrice: '', dailyYield: '', inMarketplace: true, showPrice: true, askingPrice: '' });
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

  const handleAddEmployee = (e) => {
    e.preventDefault();
    if (employees.length >= planRules.maxStaff) {
      showToast(`⚠️ HRMS Limit! ${activeFarm.plan} plan allows max ${planRules.maxStaff} employees. Upgrade to GROWTH for unlimited staff.`);
      return;
    }
    setEmployees([...employees, {
      id: Date.now(),
      name: newEmp.name,
      role: newEmp.role || 'Farm Hand',
      salary: Number(newEmp.salary) || 10000,
      freeMilk: Number(newEmp.freeMilk) || 1
    }]);
    setNewEmp({ name: '', role: '', salary: '', freeMilk: '' });
    showToast('👷 Employee added to HRMS!');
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
                      onChange={e => setLoginPinInput(e.target.value.replace(/\D/g, ''))}
                      className={`w-44 mx-auto text-center text-3xl font-mono tracking-widest py-3 rounded-2xl border ${inputClass}`}
                    />
                    {failedAttempts > 0 && (
                      <p className="text-xs text-rose-400 font-bold mt-2">
                        Wrong PIN! {5 - failedAttempts} attempt(s) left before 5-min lock.
                      </p>
                    )}
		</div>
	</form>
    )}
  </>
) : (
  <div className="space-y-4 text-center">
    <h3 className="text-lg font-bold">Reset Access PIN</h3>
    <p className="text-xs opacity-75">
      Verify and set a new 4-digit PIN for {loginRoleSelect === 'ADMIN' ? 'Owner' : 'Employee'}.
    </p>
    <button
      type="button"
      onClick={() => setIsResetMode(false)}
      className="text-xs underline opacity-80 hover:opacity-100">
      Back to PIN Login
    </button>
  </div>
)}
      </div>
    </div>
  );
}
}
