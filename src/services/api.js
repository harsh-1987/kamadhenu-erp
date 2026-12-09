//const API_BASE =import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";

import { AWS_APP_CONFIG } from "../config/awsConfig";

const API_BASE = AWS_APP_CONFIG.apiBaseUrl;

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data.data ?? data;
}

export const api = {
  health: () => request("/health"),
  getFarms: () => request("/api/farms"),
  upsertFarm: (farm) =>
    request("/api/farms", {
      method: "POST",
      body: JSON.stringify(farm),
    }),
  getDailyOps: (farmId) =>
    request(
      farmId
        ? `/api/daily-ops?farmId=${encodeURIComponent(farmId)}`
        : "/api/daily-ops"
    ),
  upsertDailyOp: (op) =>
    request("/api/daily-ops", {
      method: "POST",
      body: JSON.stringify(op),
    }),
  getFeedInventory: (farmId) =>
    request(
      farmId
        ? `/api/feed-inventory?farmId=${encodeURIComponent(farmId)}`
        : "/api/feed-inventory"
    ),
  upsertFeedItem: (item) =>
    request("/api/feed-inventory", {
      method: "POST",
      body: JSON.stringify(item),
    }),
};
