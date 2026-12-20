// src/config/pricing.js
export const RATECARD = {
  IN: {
    region: 'IN',
    currency: '₹',
    code: 'INR',
    locale: 'en-IN',
    plans: {
      FREE: {
        id: 'FREE',
        name: 'FREE',
        price: Number(import.meta.env.VITE_IN_PRICE_FREE ?? 0),
        maxCows: Number(import.meta.env.VITE_IN_MAX_COWS_FREE ?? 3),
        maxStaff: Number(import.meta.env.VITE_IN_MAX_STAFF_FREE ?? 0),
        marketplace: false,
        valueAdd: false,
        pAndL: false,
      },
      STARTER: {
        id: 'STARTER',
        name: 'STARTER',
        price: Number(import.meta.env.VITE_IN_PRICE_STARTER ?? 249),
        maxCows: Number(import.meta.env.VITE_IN_MAX_COWS_STARTER ?? 7),
        maxStaff: Number(import.meta.env.VITE_IN_MAX_STAFF_STARTER ?? 2),
        marketplace: true,
        valueAdd: false,
        pAndL: false,
      },
      GROWTH: {
        id: 'GROWTH',
        name: 'GROWTH',
        price: Number(import.meta.env.VITE_IN_PRICE_GROWTH ?? 499),
        maxCows: Number(import.meta.env.VITE_IN_MAX_COWS_GROWTH ?? 20),
        maxStaff: Number(import.meta.env.VITE_IN_MAX_STAFF_GROWTH ?? 999),
        marketplace: true,
        valueAdd: true,
        pAndL: true,
      },
      ENTERPRISE: {
        id: 'ENTERPRISE',
        name: 'ENTERPRISE',
        price: Number(import.meta.env.VITE_IN_PRICE_ENTERPRISE ?? 999),
        maxCows: Number(import.meta.env.VITE_IN_MAX_COWS_ENTERPRISE ?? 9999),
        maxStaff: Number(import.meta.env.VITE_IN_MAX_STAFF_ENTERPRISE ?? 9999),
        marketplace: true,
        valueAdd: true,
        pAndL: true,
      },
    },
  },
  CROSS_BORDER: {
    region: 'CROSS_BORDER',
    currency: import.meta.env.VITE_XB_SYMBOL || '$',
    code: import.meta.env.VITE_XB_CURRENCY || 'USD',
    locale: 'en-US',
    plans: {
      FREE: {
        id: 'FREE',
        name: 'FREE',
        price: Number(import.meta.env.VITE_XB_PRICE_FREE ?? 0),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_FREE ?? 3),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_FREE ?? 0),
        marketplace: false,
        valueAdd: false,
        pAndL: false,
      },
      STARTER: {
        id: 'STARTER',
        name: 'STARTER',
        price: Number(import.meta.env.VITE_XB_PRICE_STARTER ?? 15),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_STARTER ?? 7),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_STARTER ?? 2),
        marketplace: true,
        valueAdd: false,
        pAndL: false,
      },
      GROWTH: {
        id: 'GROWTH',
        name: 'GROWTH',
        price: Number(import.meta.env.VITE_XB_PRICE_GROWTH ?? 29),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_GROWTH ?? 20),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_GROWTH ?? 999),
        marketplace: true,
        valueAdd: true,
        pAndL: true,
      },
      ENTERPRISE: {
        id: 'ENTERPRISE',
        name: 'ENTERPRISE',
        price: Number(import.meta.env.VITE_XB_PRICE_ENTERPRISE ?? 59),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_ENTERPRISE ?? 9999),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_ENTERPRISE ?? 9999),
        marketplace: true,
        valueAdd: true,
        pAndL: true,
      },
    },
  },
};

export function detectDefaultRegion() {
  if (import.meta.env.VITE_DEFAULT_REGION === 'CROSS_BORDER') return 'CROSS_BORDER';
  if (import.meta.env.VITE_DEFAULT_REGION === 'IN') return 'IN';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz && !tz.includes('Kolkata') && !tz.includes('Calcutta')) {
      return 'CROSS_BORDER';
    }
  } catch (_) {
    // fallback to IN
  }
  return 'IN';
}

export function getRatecard(region = 'IN') {
  return RATECARD[region] || RATECARD.IN;
}

export function formatPriceByRegion(planKey, region = 'IN', dynamicPlans = null, billingCycle = 'MONTHLY') {
  const card = getRatecard(region);
  const fallbackPlan = card.plans[planKey] || card.plans.FREE;
  const dyn = dynamicPlans && dynamicPlans[planKey];
  const isIntl = region === 'CROSS_BORDER' || (region && region !== 'IN');

  if (dyn) {
    if (isIntl) {
      const intlVal = dyn.intlPrice ?? dyn.crossBorderPrice ?? dyn.usdPrice ?? fallbackPlan.price;
      const suffix = billingCycle === 'ANNUAL' ? '/yr' : billingCycle === 'HALF_YEARLY' ? '/6m' : '/mo';
      return `$${Number(intlVal) || 0}${suffix}`;
    }
    const baseMonthly = dyn.price ?? fallbackPlan.price;
    const price =
      billingCycle === 'ANNUAL'
        ? (dyn.annualPrice ?? Math.round(baseMonthly * 12 * (1 - (dyn.annualDiscountPct || 0) / 100)))
        : billingCycle === 'HALF_YEARLY'
          ? (dyn.halfYearlyPrice ?? Math.round(baseMonthly * 6 * (1 - (dyn.halfYearlyDiscountPct || 0) / 100)))
          : baseMonthly;
    const suffix = billingCycle === 'ANNUAL' ? '/yr' : billingCycle === 'HALF_YEARLY' ? '/6m' : '/mo';
    return `₹${Number(price) || 0}${suffix}`;
  }

  return `${card.currency}${fallbackPlan.price}/mo`;
}