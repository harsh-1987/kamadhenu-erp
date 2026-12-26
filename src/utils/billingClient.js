export function handleEntitlementError(errJson, onOpenUpgrade) {
  const code = errJson?.code;
  if (
    code === "SUBSCRIPTION_EXPIRED" ||
    code === "PLAN_QUOTA_EXCEEDED" ||
    code === "PLAN_FEATURE_DISABLED"
  ) {
    onOpenUpgrade?.({ code, message: errJson.error });
    return true;
  }
  return false;
}

export async function createPlanOrder({ apiBase = "", planId, billingCycle = "MONTHLY", farmId, notes = {} }) {
  const res = await fetch(`${apiBase}/api/razorpay/order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      planId,
      billingCycle,
      farmId,
      notes: { ...notes, farmId, planId, billingCycle },
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Failed to create Razorpay order");
  }
  return data;
}

export async function verifyPlanPayment({ apiBase = "", paymentResp, farmId, planId, billingCycle = "MONTHLY" }) {
  const res = await fetch(`${apiBase}/api/razorpay/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      ...paymentResp,
      farmId,
      planId,
      billingCycle,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.verified) {
    throw new Error(data.error || "Payment verification failed");
  }
  return data;
}
