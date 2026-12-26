import { api } from "./api";

export function toApiFarmPayload(farm) {
  return {
    id: String(farm.id),
    name: farm.name || "Unnamed Farm",
    owner: farm.owner || farm.ownerName || "Owner",
    phone: String(farm.phone || farm.mobile || "0000000000"),
    email: farm.email || "",
    location: farm.location || "",
    plan: farm.plan || "FREE",
    status: farm.status || "Active",
    pin: String(farm.pin || "1234"),
    worker_pin: String(farm.worker_pin || farm.workerPin || "0000"),
    payload: farm,
  };
}

export function fromApiFarmRow(row) {
  const base =
    row && typeof row.payload === "object" && row.payload !== null
      ? row.payload
      : {};
  return {
    ...base,
    id: row.id ?? base.id,
    name: row.name ?? base.name,
    owner: row.owner ?? base.owner,
    phone: row.phone ?? base.phone,
    email: row.email ?? base.email,
    location: row.location ?? base.location,
    plan: row.plan ?? base.plan,
    status: row.status ?? base.status,
    pin: row.pin ?? base.pin,
    worker_pin: row.worker_pin ?? base.worker_pin,
  };
}

export async function fetchFarmsFromDb() {
  const rows = await api.getFarms();
  if (!Array.isArray(rows)) return [];
  return rows.map(fromApiFarmRow);
}

export async function syncFarmToDb(farm) {
  if (!farm || !farm.id) return;
  try {
    await api.upsertFarm(toApiFarmPayload(farm));
  } catch (err) {
    if (err?.status === 409 || /already registered/i.test(err?.message || "")) {
      throw err;
    }
    console.warn("DB farm sync warning:", err.message);
  }
}

export function mergeFarmPayload(prevPayload = {}, patch = {}) {
  const base = prevPayload && typeof prevPayload === "object" ? prevPayload : {};
  const next = patch && typeof patch === "object" ? patch : {};
  const merged = { ...base, ...next };
  if (Array.isArray(base.cows) && (!Array.isArray(next.cows) || next.cows.length === 0) && next.__allowEmptyCows !== true) merged.cows = base.cows;
  if (Array.isArray(base.vaccinations) && (!Array.isArray(next.vaccinations) || next.vaccinations.length === 0) && next.__allowEmptyVaccinations !== true) merged.vaccinations = base.vaccinations;
  delete merged.__allowEmptyCows;
  delete merged.__allowEmptyVaccinations;
  return merged;
}
