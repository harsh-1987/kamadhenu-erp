import { useEffect, useState, useCallback } from "react";

export function useFarmEntitlements(farmId, apiBase = "") {
  const [entitlements, setEntitlements] = useState(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!farmId) return null;
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/farms/${farmId}/entitlements`, {
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setEntitlements(json.entitlements);
        return json.entitlements;
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [farmId, apiBase]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { entitlements, loading, refresh };
}
