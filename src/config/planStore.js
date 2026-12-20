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
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;

    const merged = {};
    PLAN_ORDER.forEach((key) => {
      const def = defaults[key];
      const saved = parsed[key] || {};
      const nextPlan = {
        ...def,
        ...saved,
        price: Number(saved.price ?? def.price),
        maxCows: Number(saved.maxCows ?? def.maxCows),
        maxStaff: Number(saved.maxStaff ?? def.maxStaff),
        halfYearlyDiscountPct: Number(
          saved.halfYearlyDiscountPct ?? def.halfYearlyDiscountPct
        ),
        annualDiscountPct: Number(
          saved.annualDiscountPct ?? def.annualDiscountPct
        ),
        offerTag: typeof saved.offerTag === 'string' ? saved.offerTag : def.offerTag,
        bonusOffer6M: typeof saved.bonusOffer6M === 'string' ? saved.bonusOffer6M : (def.bonusOffer6M || ''),
        bonusOffer12M: typeof saved.bonusOffer12M === 'string' ? saved.bonusOffer12M : (def.bonusOffer12M || ''),
        halfYearlyPrice: saved.halfYearlyPrice === '' || saved.halfYearlyPrice == null ? '' : Number(saved.halfYearlyPrice),
        annualPrice: saved.annualPrice === '' || saved.annualPrice == null ? '' : Number(saved.annualPrice),
      };

      FEATURE_DEFINITIONS.forEach(({ key: featKey }) => {
        nextPlan[featKey] =
          typeof saved[featKey] === 'boolean' ? saved[featKey] : def[featKey];
      });

      merged[key] = nextPlan;
    });

    return merged;
  } catch {
    return defaults;
  }
}

export function saveDynamicPlans(plansObj) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plansObj));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('kamadhenu-plans-updated'));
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
