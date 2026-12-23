let _memoryRegion = null;
let _memoryPlans = null;
import { RATECARD } from './pricing';

const STORAGE_KEY = 'kamadhenu_dynamic_plans_v1';
const PLAN_ORDER = ['FREE', 'STARTER', 'GROWTH', 'ENTERPRISE'];

export const FEATURE_DEFINITIONS = [
  { key: 'marketplace', label: 'Public Breed Marketplace' },
  { key: 'valueAdd', label: 'Dairy Products (Dahi/Makhan/Ghee)' },
  { key: 'pAndL', label: 'Full Economics & Net P&L' },
  { key: 'dailyOps', label: 'Daily Ops & Feed Stock' },
  { key: 'vaccinations', label: 'Vaccination & Care Logs' },
  { key: 'dietAdvisor', label: 'Cow Diet & Ration Advisor' },
  { key: 'hrms', label: 'HRMS & Staff Payroll' },
  { key: 'workerPin', label: 'Separate Worker PIN Login' },
];

export function getDefaultDynamicPlans() {
  const basePlans = RATECARD?.IN?.plans || {};
  const result = {};

  PLAN_ORDER.forEach((key, idx) => {
    const src = basePlans[key] || {
      id: key,
      name: key,
      price: 0,
      maxCows: 3,
      maxStaff: 0,
      marketplace: false,
      valueAdd: false,
      pAndL: false,
    };

    const isFree = key === 'FREE';
    const isStarter = key === 'STARTER';

    result[key] = {
      id: src.id || key,
      name: src.name || key,
      price: Number(src.price ?? 0),
      maxCows: Number(src.maxCows ?? 5),
      maxStaff: Number(src.maxStaff ?? 0),
      marketplace: Boolean(src.marketplace),
      valueAdd: Boolean(src.valueAdd),
      pAndL: Boolean(src.pAndL),
      dailyOps: true,
      vaccinations: !isFree,
      dietAdvisor: !isFree,
      hrms: !isFree && Number(src.maxStaff ?? 0) > 0,
      workerPin: !isFree && !isStarter,
      halfYearlyDiscountPct: idx === 0 ? 0 : 10,
      annualDiscountPct: idx === 0 ? 0 : 20,
      offerTag: key === 'GROWTH' ? 'Popular • Save up to 20%' : '',
    };
  });

  return result;
}

export function loadDynamicPlans() {
  const defaults = getDefaultDynamicPlans();
  if (_memoryPlans && typeof _memoryPlans === 'object') {
    const merged = {};
    for (const key of Object.keys(defaults)) {
      merged[key] = { ...defaults[key], ...(_memoryPlans[key] || {}) };
    }
    return merged;
  }
  return defaults;
}

export function saveDynamicPlans(plansObj) {
  try {
    const defaults = getDefaultDynamicPlans();
    if (plansObj && typeof plansObj === 'object') {
      const merged = {};
      for (const key of Object.keys(defaults)) {
        merged[key] = { ...defaults[key], ...(plansObj[key] || {}) };
      }
      _memoryPlans = merged;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kamadhenu-plans-updated', { detail: _memoryPlans }));
    }
  } catch {}
}

export function getEffectivePlanRules(planKey) {
  const plans = loadDynamicPlans();
  const normalized = String(planKey || 'FREE').toUpperCase();
  return plans[normalized] || plans.FREE;
}

export function computeCyclePrice(monthlyPrice, cycle, planConfig) {
  const base = Math.max(0, Number(monthlyPrice || 0));
  if (cycle === 'HALF_YEARLY') {
    const direct6M = Number(planConfig?.halfYearlyPrice);
    if (
      planConfig?.halfYearlyPrice !== undefined &&
      planConfig?.halfYearlyPrice !== '' &&
      !Number.isNaN(direct6M) &&
      direct6M > 0
    ) {
      return Math.max(0, Math.round(direct6M));
    }
    const pct = Math.min(90, Math.max(0, Number(planConfig?.halfYearlyDiscountPct || 0)));
    return Math.round(base * 6 * (1 - pct / 100));
  }
  if (cycle === 'ANNUAL') {
    const direct12M = Number(planConfig?.annualPrice);
    if (
      planConfig?.annualPrice !== undefined &&
      planConfig?.annualPrice !== '' &&
      !Number.isNaN(direct12M) &&
      direct12M > 0
    ) {
      return Math.max(0, Math.round(direct12M));
    }
    const pct = Math.min(90, Math.max(0, Number(planConfig?.annualDiscountPct || 0)));
    return Math.round(base * 12 * (1 - pct / 100));
  }
  return Math.round(base);
}

export { PLAN_ORDER };

export async function fetchDynamicPlans() {
  const apiRoot =
    typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'http://localhost:4000'
      : 'https://kamadhenuerp.com';

  try {
    const res = await fetch(`${apiRoot}/api/plans`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return loadDynamicPlans();
    const json = await res.json();
    const rawCfg = json?.data?.data && typeof json.data.data === 'object' ? json.data.data : json?.data;
    if (json?.ok && rawCfg && typeof rawCfg === 'object' && (rawCfg.FREE || rawCfg.STARTER || rawCfg.GROWTH)) {
      if (json?.region === 'IN' || json?.region === 'CROSS_BORDER') _memoryRegion = json.region;
      saveDynamicPlans(rawCfg);
      return loadDynamicPlans();
    }
    return loadDynamicPlans();
  } catch {
    return loadDynamicPlans();
  }
}

export function getDetectedRegion() {
  return _memoryRegion;
}
