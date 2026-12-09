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
        price: Number(import.meta.env.VITE_XB_PRICE_STARTER ?? 5),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_STARTER ?? 7),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_STARTER ?? 2),
        marketplace: true,
        valueAdd: false,
        pAndL: false,
      },
      GROWTH: {
        id: 'GROWTH',
        name: 'GROWTH',
        price: Number(import.meta.env.VITE_XB_PRICE_GROWTH ?? 10),
        maxCows: Number(import.meta.env.VITE_XB_MAX_COWS_GROWTH ?? 20),
        maxStaff: Number(import.meta.env.VITE_XB_MAX_STAFF_GROWTH ?? 999),
        marketplace: true,
        valueAdd: true,
        pAndL: true,
      },
      ENTERPRISE: {
        id: 'ENTERPRISE',
        name: 'ENTERPRISE',
        price: Number(import.meta.env.VITE_XB_PRICE_ENTERPRISE ?? 20),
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

export function formatPriceByRegion(planKey, region = 'IN') {
  const card = getRatecard(region);
  const plan = card.plans[planKey] || card.plans.FREE;
  return `${card.currency}${plan.price}/mo`;
}