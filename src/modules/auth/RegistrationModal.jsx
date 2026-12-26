import React, { useState, useEffect } from 'react';
import { fetchFarmsFromDb } from '../../services/farmSync';
import { ShieldCheck, Smartphone, Mail, Clock, CreditCard, CheckCircle, ArrowLeft, Users } from 'lucide-react';
import { PLAN_LIMITS } from '../../data/translations';
import { AWS_APP_CONFIG } from '../../config/awsConfig';
import { createPlanOrder, verifyPlanPayment } from "../../utils/billingClient.js";

export default function RegistrationModal({ selectedPlan, onSuccess, onCancel, cardClass, inputClass }) {
  const [step, setStep] = useState(1); // 1: Details, 2: OTP Verify, 3: Razorpay Checkout
  const [otpFallbackAllowed, setOtpFallbackAllowed] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    owner: '',
    phone: '',
    email: '',
    location: 'Raipur, Chhattisgarh',
    plan: selectedPlan || 'GROWTH',
    pin: '',
    workerPin: ''
  });

  const [phoneError, setPhoneError] = useState('');
  const [nameError, setNameError] = useState('');

  // OTP States (15-minute = 900 seconds validity)
  const [enteredOtp, setEnteredOtp] = useState('');
  const [timeLeft, setTimeLeft] = useState(900);
  const [otpError, setOtpError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  const apiBase = AWS_APP_CONFIG.apiBaseUrl;

  useEffect(() => {
    if (step !== 2 || timeLeft <= 0) return;
    const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);

    return () => clearInterval(timer);
  }, [step, timeLeft]);

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleOwnerNameChange = (e) => {
    const val = e.target.value;
    if (/[0-9]/.test(val)) {
      setNameError('Numbers are not allowed in owner name!');
    } else {
      setNameError('');
    }
    setFormData(prev => ({ ...prev, owner: val }));
  };

  const handlePhoneChange = (e) => {
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
    setFormData(prev => ({ ...prev, phone: cleaned }));

    if (cleaned.length > 0 && cleaned.length < 10) {
      setPhoneError('Phone number must be exactly 10 digits.');
    } else {
      setPhoneError('');
    }
  };

  const handleSendOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    console.log("[OTP] handleSendOtp clicked", {
      name: formData.name,
      owner: formData.owner,
      phone: formData.phone,
      email: formData.email,
      pin: formData.pin,
    });

    const trimmedFarmName = (formData.name || "").trim();
    const trimmedOwnerName = (formData.owner || "").trim();

    if (!trimmedFarmName) {
      alert("Please enter Dairy Farm Name.");
      return;
    }

    if (!trimmedOwnerName || /[0-9]/.test(trimmedOwnerName)) {
      setNameError("Owner name is required and cannot contain numbers.");
      alert("Owner name is required and cannot contain numbers.");
      return;
    }
    setNameError("");

    if (!formData.phone || formData.phone.length !== 10) {
      setPhoneError("Please enter a valid 10-digit mobile number.");
      alert("Please enter a valid 10-digit mobile number.");
      return;
    }
    setPhoneError("");

    try {
      const existingFarms = await fetchFarmsFromDb();
      const targetPhone = String(formData.phone).replace(/\D/g, "").slice(-10);
      const isDuplicate = Array.isArray(existingFarms) && existingFarms.some((f) => {
        const raw = f?.phone || f?.mobile || "";
        return String(raw).replace(/\D/g, "").slice(-10) === targetPhone;
      });
      if (isDuplicate) {
        setPhoneError("This mobile number is already registered with an account/farm.");
        alert("This mobile number is already registered with an account/farm.");
        return;
      }
    } catch (err) {
      console.warn("[OTP] fetchFarmsFromDb check warning:", err);
    }

    if (!formData.pin || formData.pin.length !== 4) {
      alert("Please enter a valid 4-digit Owner PIN.");
      return;
    }

    setSendingOtp(true);
    setOtpError("");
    try {
      const payload = {
        phone: formData.phone,
        email: (formData.email || "").trim(),
      };
      console.log("[OTP] Calling send-otp:", `${apiBase}/api/sms/send-otp`, payload);
      const res = await fetch(`${apiBase}/api/sms/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      console.log("[OTP] send-otp response:", res.status, data);

      if (!res.ok || !data.ok) {
        const msg = data.error || "OTP delivery unavailable right now. You can continue without OTP.";
        setOtpError(msg);
        setOtpFallbackAllowed(true);
        return;
      }

      setEnteredOtp("");
      setTimeLeft(data.expiresInSec || 900);
      setStep(2);
    } catch (err) {
      console.error("[OTP] Network error:", err);
      setOtpError("OTP service unreachable right now. You can continue without OTP.");
      setOtpFallbackAllowed(true);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (timeLeft <= 0) {
      setOtpError('OTP expired (15 min limit exceeded). Please resend.');
      return;
    }

    setVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await fetch(`${apiBase}/api/sms/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formData.phone, otp: enteredOtp.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.verified) {
        setOtpError(data.error || 'Invalid OTP! Please check the code sent to your phone.');
        return;
      }
      if (PLAN_LIMITS[formData.plan]?.price === 0) {
        completeRegistration('FREE-TRIAL');
      } else {
        setStep(3);
      }
    } catch (_) {
      setOtpError('OTP service unreachable right now. You can continue without OTP.');
      setOtpFallbackAllowed(true);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const loadRazorpayScript = () => new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

  const handleRazorpaySimulate = async () => {
    const amount = Number(planObj?.price || 0);
    if (!amount || amount <= 0) {
      completeRegistration("FREE_PLAN");
      return;
    }

    setIsPaying(true);
    try {
      const sdkOk = await loadRazorpayScript();
      if (!sdkOk) {
        alert("Razorpay checkout script load nahi ho paaya. Network check karo.");
        setIsPaying(false);
        return;
      }

      const orderRes = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: "INR",
          receipt: "farm_" + Date.now(),
          notes: {
            plan: formData.plan,
            farmName: formData.name,
            phone: formData.phone
          }
        })
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData?.order?.id || !orderData?.keyId) {
        alert(orderData?.error || "Razorpay order create nahi ho paaya.");
        setIsPaying(false);
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: orderData.order.currency || "INR",
        name: "KamadhenuERP",
        description: (planObj?.name || formData.plan) + " Subscription",
        order_id: orderData.order.id,
        prefill: {
          name: formData.owner || "",
          email: formData.email || "",
          contact: formData.phone || ""
        },
        handler: async function (response) {
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                plan: formData.plan,
                farmName: formData.name
              })
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            setIsPaying(false);
            if (!verifyRes.ok || !verifyData?.verified) {
              alert(verifyData?.error || "Payment verification failed on server.");
              return;
            }
            completeRegistration(response.razorpay_payment_id);
          } catch (err) {
            setIsPaying(false);
            alert("Payment verification error: " + (err?.message || err));
          }
        },
        modal: {
          ondismiss: function () {
            setIsPaying(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (resp) {
        setIsPaying(false);
        alert(resp?.error?.description || "Payment failed.");
      });
      rzp.open();
    } catch (err) {
      setIsPaying(false);
      alert("Payment initiate karte waqt error aaya: " + (err?.message || err));
    }
  };

  const completeRegistration = (paymentId) => {
    const newFarm = {
      id: 'farm-' + Date.now(),
      name: formData.name.trim(),
      owner: formData.owner.trim(),
      phone: `+91 ${formData.phone}`,
      email: formData.email.trim(),
      location: formData.location.trim(),
      plan: formData.plan,
      pin: formData.pin,
      workerPin: formData.plan !== 'FREE' ? (formData.workerPin || '0000') : null,
      joinedDate: new Date().toISOString().split('T')[0],
      status: 'Active',
      paymentId,
      cows: [],
      customers: [],
      employees: []
    };
    onSuccess(newFarm);
  };

  const planObj = PLAN_LIMITS[formData.plan];


const handleUseLiveLocation = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
            const data = await res.json();
            const addr = data?.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
            if (typeof setFarmAddress === 'function') setFarmAddress(addr);
            if (typeof setLocation === 'function') setLocation(addr);
          } catch {
            const coordsStr = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
            if (typeof setFarmAddress === 'function') setFarmAddress(coordsStr);
            if (typeof setLocation === 'function') setLocation(coordsStr);
          }
        },
        () => {
          alert('Location permission allow karein ya address manually enter karein.');
        }
      );
    } else {
      alert('Is browser me live location supported nahi hai.');
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto my-10 px-4">
      <div className={`p-8 rounded-3xl border shadow-2xl ${cardClass}`}>
        <button onClick={onCancel} className="text-xs opacity-70 hover:opacity-100 flex items-center space-x-1 mb-4">
          <ArrowLeft size={14} />
              <span>Back to Home</span>
        </button>
              {/* Step Indicator */}
        <div className="flex items-center justify-between mb-6 text-xs font-bold">
          <span className={step >= 1 ? 'text-emerald-500' : 'opacity-40'}>1. Farm Details</span>
          <span>→</span>
          <span className={step >= 2 ? 'text-emerald-500' : 'opacity-40'}>2. Phone/Email OTP</span>
          <span>→</span>
          <span className={step >= 3 ? 'text-emerald-500' : 'opacity-40'}>3. Razorpay Activation</span>
        </div>

        {/* STEP 1: FARM DETAILS */}
        {step === 1 && (
          <form onSubmit={handleSendOtp} className="space-y-4 text-sm">
            <h2 className="text-2xl font-black text-emerald-500">Enroll Your Dairy Farm</h2>
            <p className="text-xs opacity-75">Start with FREE plan or choose a commercial tier.</p>

            <div>
              <label className="block text-xs font-bold mb-1">Dairy Farm Name (Alphanumeric allowed) *</label>
              <input
                required
                type="text"
                placeholder="e.g., Krishna Gir Gaushala No. 1"
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className={`w-full rounded-xl px-4 py-2.5 border ${inputClass}`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Owner Full Name (Alphabets only) *</label>
                <input
                  required
                  type="text"
                  placeholder="Ramesh Verma"
                  value={formData.owner}
                  onChange={handleOwnerNameChange}
                  className={`w-full rounded-xl px-4 py-2.5 border ${inputClass}`}
                />
                {nameError && <p className="text-[10px] text-rose-400 font-bold mt-1">{nameError}</p>}
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">City & State *</label>
                <input
                  required
                  type="text"
                  placeholder="Raipur, Chhattisgarh"
                  value={formData.location}
                  onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}
                  className={`w-full rounded-xl px-4 py-2.5 border ${inputClass}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Mobile Number (+91 Default) *</label>
                <div className="flex">
                  <span className="bg-emerald-600/20 border border-r-0 border-current/20 rounded-l-xl px-3 flex items-center text-xs font-bold text-emerald-400">+91</span>
                  <input
                    required
                    type="tel"
                    maxLength={10}
                    placeholder="9826145001"
                    value={formData.phone}
                    onChange={handlePhoneChange}
                    className={`w-full rounded-r-xl px-4 py-2.5 border font-mono ${inputClass}`}
                  />
                </div>
                {phoneError && <p className="text-[10px] text-rose-400 font-bold mt-1">{phoneError}</p>}
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Email ID (Optional — Not required to enroll)</label>
                <input
                  type="email"
                  placeholder="owner@dairyfarm.in"
                  value={formData.email}
                  onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  className={`w-full rounded-xl px-4 py-2.5 border ${inputClass}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Select SaaS Tier</label>
                <select
                  value={formData.plan}
                  onChange={e => setFormData(prev => ({ ...prev, plan: e.target.value }))}
                  className={`w-full rounded-xl px-4 py-2.5 border ${inputClass}`}
                >
                  <option value="FREE">FREE (₹0/mo - Up to 3 Cows)</option>
                  <option value="STARTER">STARTER (₹249/mo - 7 Cows, 2 Staff)</option>
                  <option value="GROWTH">GROWTH (₹499/mo - 20 Cows, Full ERP)</option>
                  <option value="ENTERPRISE">ENTERPRISE (₹999/mo - Unlimited)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Set 4-Digit Owner 2FA PIN *</label>
                <input
                  required
                  maxLength={4}
                  type="text"
                  placeholder="e.g. 5678"
                  value={formData.pin}
                  onChange={e => setFormData(prev => ({ ...prev, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                  className={`w-full rounded-xl px-4 py-2.5 border font-mono text-center tracking-widest ${inputClass}`}
                />
              </div>
            </div>

            

            <button
              type="submit"
              disabled={sendingOtp}
              className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black py-3 rounded-xl shadow-lg mt-2 transition"
            >
              {sendingOtp ? 'Sending OTP...' : 'Send Verification OTP →'}
            </button>
          </form>
        )}

        {/* STEP 2: OTP VERIFICATION (15 MIN VALIDITY) */}
        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="space-y-5 text-center">
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl space-y-1">
              <p className="font-bold text-emerald-400 flex items-center justify-center gap-1">
                <Smartphone size={14} /> <Mail size={14} /> OTP Dispatched to +91 {formData.phone} & {formData.email || 'N/A'}
              </p>
            </div>

            <div>
              <h3 className="text-xl font-black">Verify 6-Digit OTP</h3>
              <p className="text-xs opacity-75 mt-1 flex items-center justify-center gap-1">
                <Clock size={13} className="text-amber-400" /> Valid for 15 minutes • Expires in <span className="font-mono font-bold text-amber-400">{formatTimer(timeLeft)}</span>
              </p>
            </div>

            <input
              required
              maxLength={6}
              type="text"
              placeholder="• • • • • •"
              value={enteredOtp}
              onChange={e => setEnteredOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={`w-48 mx-auto text-center text-2xl font-mono tracking-widest py-3 rounded-2xl border ${inputClass}`}
            />

            {otpError && <p className="text-xs text-rose-400 font-bold">{otpError}</p>}

            <div className="flex gap-3">
              <button
                type="button"
                disabled={sendingOtp}
                onClick={handleSendOtp}
                className="flex-1 py-3 rounded-xl border border-current/20 text-xs font-bold"
              >
                {sendingOtp ? 'Resending...' : 'Resend OTP'}
              </button>
              <button
                type="submit"
                disabled={verifyingOtp}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black py-3 rounded-xl text-xs shadow-lg"
              >
                {verifyingOtp ? 'Verifying...' : 'Verify & Proceed'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpError('');
                  if (PLAN_LIMITS[formData.plan]?.price === 0) {
                    completeRegistration('FREE-TRIAL-NO-OTP');
                  } else {
                    setStep(3);
                  }
                }}
                className="w-full mt-2.5 py-2.5 px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-xs transition"
              >
                Continue Without Email / OTP →
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: RAZORPAY CHECKOUT POPUP SIMULATION */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="bg-sky-950/60 border border-sky-700/50 p-5 rounded-2xl">
              <div className="flex justify-between items-center border-b border-sky-800/60 pb-3">
                <div>
                  <span className="text-[10px] uppercase tracking-wider bg-sky-500 text-slate-950 font-black px-2 py-0.5 rounded">Razorpay Secure Checkout</span>
                  <h4 className="font-black text-lg text-white mt-1">KamadhenuERP - {planObj.name} Plan</h4>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-black text-emerald-400">₹{planObj.price}</p>
                  <p className="text-[10px] text-slate-400">Billed Monthly</p>
                </div>
              </div>
              <div className="pt-3 text-xs text-slate-300 space-y-1">
                <p>✓ Merchant: <strong>Kamadhenu AgriTech SaaS (Owner Master Account)</strong></p>
                <p>✓ Instant UPI / Card / NetBanking Settlement</p>
                <p>✓ Farm: {formData.name} (+91 {formData.phone})</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
              <div className="p-3 rounded-xl border border-emerald-500 bg-emerald-500/10 text-emerald-400">UPI / QR Code</div>
              <div className="p-3 rounded-xl border border-current/20 opacity-75">Debit / Credit Card</div>
              <div className="p-3 rounded-xl border border-current/20 opacity-75">NetBanking</div>
            </div>

            <button
              disabled={isPaying}
              onClick={handleRazorpaySimulate}
              className="w-full bg-sky-600 hover:bg-sky-500 text-white font-black py-4 rounded-xl shadow-xl flex items-center justify-center space-x-2 transition"
            >
              <CreditCard size={18} />
              <span>{isPaying ? 'Processing via Razorpay Gateway...' : `Pay ₹${planObj.price} Now via UPI / Razorpay`}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
