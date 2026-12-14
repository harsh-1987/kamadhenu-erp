import React, { useState, useEffect } from "react";
import { Wheat, Plus, Sparkles, Tag } from "lucide-react";

const DEFAULT_PARTNER_BRANDS = [
  { id: "generic-1", brand: "Generic Farm Mix", product: "Standard Concentrate", cpPct: 18, ratePerKg: 26, partnerTag: "Default" },
  { id: "generic-2", brand: "Generic High-Yield", product: "Bypass Protein Pellet", cpPct: 22, ratePerKg: 32, partnerTag: "Default" }
];

export default function FeedAdvisor({ cardClass, inputClass }) {
  const [ageGroup, setAgeGroup] = useState("LACTATING");
  const [milkYieldLiters, setMilkYieldLiters] = useState(10);
  const [bodyWeightKg, setBodyWeightKg] = useState(420);

  const [partnerFeeds, setPartnerFeeds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kamadhenu_partner_feeds_v1") || "null");
      return Array.isArray(saved) && saved.length ? saved : DEFAULT_PARTNER_BRANDS;
    } catch {
      return DEFAULT_PARTNER_BRANDS;
    }
  });

  const [selectedFeedId, setSelectedFeedId] = useState(() => partnerFeeds[0]?.id || "generic-1");
  const [showAddBrand, setShowAddBrand] = useState(false);
  const [newBrand, setNewBrand] = useState({ brand: "", product: "", cpPct: 20, ratePerKg: 28, partnerTag: "Partner Collab" });

  useEffect(() => {
    try {
      localStorage.setItem("kamadhenu_partner_feeds_v1", JSON.stringify(partnerFeeds));
    } catch {}
  }, [partnerFeeds]);

  const activeFeed = partnerFeeds.find((f) => f.id === selectedFeedId) || partnerFeeds[0];

  const computeRation = () => {
    const milk = Math.max(0, Number(milkYieldLiters) || 0);
    const wt = Math.max(40, Number(bodyWeightKg) || 400);

    if (ageGroup === "CALF_0_6M") {
      return {
        label: "Calf (0–6 Months)",
        greenFodderKg: (wt * 0.015).toFixed(1),
        dryFodderKg: (wt * 0.008).toFixed(1),
        concentrateKg: (wt * 0.006).toFixed(2),
        mineralGrams: 15,
        note: "Focus on colostrum/milk allowance, clean water, and easily digestible calf starter."
      };
    }
    if (ageGroup === "HEIFER_6_24M") {
      return {
        label: "Heifer / Growing (6–24 Months)",
        greenFodderKg: (wt * 0.03).toFixed(1),
        dryFodderKg: (wt * 0.012).toFixed(1),
        concentrateKg: (wt * 0.005).toFixed(2),
        mineralGrams: 30,
        note: "Balanced growth ration to support healthy frame development without excess fat."
      };
    }
    if (ageGroup === "DRY_PREGNANT") {
      return {
        label: "Dry / Pregnant Cow",
        greenFodderKg: (wt * 0.035).toFixed(1),
        dryFodderKg: (wt * 0.012).toFixed(1),
        concentrateKg: (1.5 + (ageGroup === "DRY_PREGNANT" ? 0.5 : 0)).toFixed(2),
        mineralGrams: 50,
        note: "Steaming-up mineral & protein support in late gestation; avoid overfeeding bulky water-heavy fodder."
      };
    }
    // LACTATING
    const maintenanceConc = 1.5;
    const productionConc = milk * 0.4;
    const totalConc = maintenanceConc + productionConc;
    return {
      label: "Lactating Cow",
      greenFodderKg: (18 + milk * 0.6).toFixed(1),
      dryFodderKg: (5 + Math.max(0, (wt - 350) * 0.005)).toFixed(1),
      concentrateKg: totalConc.toFixed(2),
      mineralGrams: Math.round(40 + milk * 2),
      note: "Based on age stage + daily milk yield (~0.4 kg concentrate per liter milk above maintenance)."
    };
  };

  const ration = computeRation();
  const estConcCost = ((Number(ration.concentrateKg) || 0) * (Number(activeFeed?.ratePerKg) || 0)).toFixed(0);

  const handleAddPartnerFeed = (e) => {
    e.preventDefault();
    if (!newBrand.brand.trim() || !newBrand.product.trim()) return;
    const item = {
      id: "brand-" + Date.now(),
      brand: newBrand.brand.trim(),
      product: newBrand.product.trim(),
      cpPct: Number(newBrand.cpPct) || 18,
      ratePerKg: Number(newBrand.ratePerKg) || 28,
      partnerTag: newBrand.partnerTag.trim() || "Brand Collab"
    };
    setPartnerFeeds((prev) => [item, ...prev]);
    setSelectedFeedId(item.id);
    setNewBrand({ brand: "", product: "", cpPct: 20, ratePerKg: 28, partnerTag: "Partner Collab" });
    setShowAddBrand(false);
  };

  return (
    <div className="space-y-5">
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <Wheat className="text-emerald-500" size={20} />
            <h3 className="text-lg font-black">Age & Milk-Based Feed & Ration Planner</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddBrand((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1"
          >
            <Plus size={14} />
            <span>{showAddBrand ? "Close Brand Form" : "Add Partner / Brand Feed"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold opacity-75 mb-1">Age / Stage</label>
            <select value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)} className={`w-full rounded-xl px-3 py-2 border ${inputClass}`}>
              <option value="CALF_0_6M">Calf (0–6 Months)</option>
              <option value="HEIFER_6_24M">Heifer (6–24 Months)</option>
              <option value="LACTATING">Lactating (Milk Yield)</option>
              <option value="DRY_PREGNANT">Dry / Pregnant</option>
            </select>
          </div>
          <div>
            <label className="block font-bold opacity-75 mb-1">Daily Milk Yield (L/day)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              disabled={ageGroup !== "LACTATING"}
              value={milkYieldLiters}
              onChange={(e) => setMilkYieldLiters(e.target.value)}
              className={`w-full rounded-xl px-3 py-2 border ${inputClass} disabled:opacity-50`}
            />
          </div>
          <div>
            <label className="block font-bold opacity-75 mb-1">Approx. Body Weight (kg)</label>
            <input
              type="number"
              min="30"
              step="10"
              value={bodyWeightKg}
              onChange={(e) => setBodyWeightKg(e.target.value)}
              className={`w-full rounded-xl px-3 py-2 border ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-bold opacity-75 mb-1">Feed Brand / Catalog</label>
            <select value={selectedFeedId} onChange={(e) => setSelectedFeedId(e.target.value)} className={`w-full rounded-xl px-3 py-2 border ${inputClass}`}>
              {partnerFeeds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.brand} — {f.product} (₹{f.ratePerKg}/kg)
                </option>
              ))}
            </select>
          </div>
        </div>

        {showAddBrand && (
          <form onSubmit={handleAddPartnerFeed} className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 grid grid-cols-1 md:grid-cols-5 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder="Brand Name (e.g. Godrej / Custom)"
              value={newBrand.brand}
              onChange={(e) => setNewBrand({ ...newBrand, brand: e.target.value })}
              className={`rounded-xl px-3 py-2 border ${inputClass}`}
            />
            <input
              type="text"
              required
              placeholder="Feed / Pellet Name"
              value={newBrand.product}
              onChange={(e) => setNewBrand({ ...newBrand, product: e.target.value })}
              className={`rounded-xl px-3 py-2 border ${inputClass}`}
            />
            <input
              type="number"
              min="5"
              max="45"
              placeholder="CP %"
              value={newBrand.cpPct}
              onChange={(e) => setNewBrand({ ...newBrand, cpPct: e.target.value })}
              className={`rounded-xl px-3 py-2 border ${inputClass}`}
            />
            <input
              type="number"
              min="1"
              placeholder="Rate ₹/kg"
              value={newBrand.ratePerKg}
              onChange={(e) => setNewBrand({ ...newBrand, ratePerKg: e.target.value })}
              className={`rounded-xl px-3 py-2 border ${inputClass}`}
            />
            <button type="submit" className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2">
              Save Brand Feed
            </button>
          </form>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
          <div className="p-4 rounded-2xl border border-current/10">
            <p className="text-[11px] opacity-70">Green Fodder</p>
            <p className="text-xl font-black text-emerald-500 mt-1">{ration.greenFodderKg} kg/day</p>
          </div>
          <div className="p-4 rounded-2xl border border-current/10">
            <p className="text-[11px] opacity-70">Dry Fodder</p>
            <p className="text-xl font-black mt-1">{ration.dryFodderKg} kg/day</p>
          </div>
          <div className="p-4 rounded-2xl border border-current/10">
            <p className="text-[11px] opacity-70">Concentrate ({activeFeed?.brand || "Feed"})</p>
            <p className="text-xl font-black text-amber-400 mt-1">{ration.concentrateKg} kg/day</p>
            <p className="text-[11px] opacity-75 mt-0.5">Est. Cost: ₹{estConcCost}/day • CP {activeFeed?.cpPct || 18}%</p>
          </div>
          <div className="p-4 rounded-2xl border border-current/10">
            <p className="text-[11px] opacity-70">Mineral Mixture</p>
            <p className="text-xl font-black mt-1">{ration.mineralGrams} g/day</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-80 pt-1">
          <span className="flex items-center space-x-1.5">
            <Sparkles size={14} className="text-emerald-500 shrink-0" />
            <span>{ration.note}</span>
          </span>
          {activeFeed && (
            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-400 font-bold">
              <Tag size={12} />
              <span>{activeFeed.partnerTag}: {activeFeed.brand}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
