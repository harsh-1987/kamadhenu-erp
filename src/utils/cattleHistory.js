// src/utils/cattleHistory.js
export function createLactationCycle(entry = {}) {
  const milkingDays = Number(entry.milkingDays ?? 0);
  const totalMilkLiters = Number(entry.totalMilkLiters ?? 0);
  const maxDailyYieldLiters = Number(entry.maxDailyYieldLiters ?? 0);
  const inseminationAttempts = Number(entry.inseminationAttempts ?? 1);
  const dryPeriodDays = Number(entry.dryPeriodDays ?? 0);

  return {
    id: entry.id || `cycle-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    cycleNumber: Number(entry.cycleNumber ?? 1),
    pregnantDate: entry.pregnantDate || '',
    sireOrBull: entry.sireOrBull || '',
    breedingMethod: entry.breedingMethod || 'AI', // 'AI' | 'Natural Service' | 'IVF'
    inseminationAttempts: Number.isFinite(inseminationAttempts) && inseminationAttempts > 0 ? inseminationAttempts : 1,
    calvingDate: entry.calvingDate || '',
    calfGender: entry.calfGender || 'Female', // 'Male' | 'Female' | 'Stillbirth / NA'
    calfTag: entry.calfTag || '',
    milkingDays: Number.isFinite(milkingDays) ? milkingDays : 0,
    totalMilkLiters: Number.isFinite(totalMilkLiters) ? totalMilkLiters : 0,
    maxDailyYieldLiters: Number.isFinite(maxDailyYieldLiters) ? maxDailyYieldLiters : 0,
    dryPeriodDays: Number.isFinite(dryPeriodDays) ? dryPeriodDays : 0,
    status: entry.status || 'Active', // 'Pregnant' | 'Active Milking' | 'Dry' | 'Completed'
    notes: entry.notes || '',
  };
}

export function addLactationCycleToCow(cow, newCycleData) {
  const existing = Array.isArray(cow.lactationHistory) ? cow.lactationHistory : [];
  const nextCycleNumber =
    newCycleData.cycleNumber ??
    (existing.length > 0
      ? Math.max(...existing.map((c) => Number(c.cycleNumber || 0))) + 1
      : 1);

  const cycle = createLactationCycle({
    ...newCycleData,
    cycleNumber: nextCycleNumber,
  });

  return {
    ...cow,
    lactationHistory: [...existing, cycle],
    dailyYield: cycle.maxDailyYieldLiters > 0 ? cow.dailyYield : cow.dailyYield,
  };
}

export function summarizeCowHistory(cow) {
  const history = Array.isArray(cow?.lactationHistory) ? cow.lactationHistory : [];
  const totalPregnancies = history.length;
  const totalInseminations = history.reduce(
    (sum, c) => sum + Number(c.inseminationAttempts || 0),
    0
  );
  const totalMilkingDays = history.reduce(
    (sum, c) => sum + Number(c.milkingDays || 0),
    0
  );
  const lifetimeMilkLiters = history.reduce(
    (sum, c) => sum + Number(c.totalMilkLiters || 0),
    0
  );
  const peakYieldLiters = history.reduce(
    (max, c) => Math.max(max, Number(c.maxDailyYieldLiters || 0)),
    Number(cow?.dailyYield || 0)
  );
  const avgDryPeriodDays =
    totalPregnancies > 0
      ? Math.round(
          history.reduce((sum, c) => sum + Number(c.dryPeriodDays || 0), 0) /
            totalPregnancies
        )
      : 0;

  return {
    totalPregnancies,
    totalInseminations,
    totalMilkingDays,
    lifetimeMilkLiters,
    peakYieldLiters,
    avgDryPeriodDays,
  };
}