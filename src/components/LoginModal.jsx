// src/components/LoginModal.jsx
import React, { useState } from 'react';
import { KeyRound, ArrowLeft, LogIn, Mail, RefreshCw } from 'lucide-react';

export default function LoginModal({
  farms = [],
  onLoginSuccess,
  onGoToRegister,
  onCancel,
  cardClass,
  inputClass,
  showToast,
}) {
  const [phoneInput, setPhoneInput] = useState('');
  const verifyEmployeeLogin = (farm, phoneInput, pinInput) => {
  const cleanPin = String(pinInput || '').trim();
  const cleanPhone = String(phoneInput || '').replace(/\D/g, '').slice(-10);
  const employees = Array.isArray(farm?.payload?.employees)
    ? farm.payload.employees
    : Array.isArray(farm?.employees)
      ? farm.employees
      : [];
  return employees.find((emp) => {
    if (!emp || emp.active === false) return false;
    const empPin = String(emp.pin || '').trim();
    const empPhone = String(emp.phone || '').replace(/\D/g, '').slice(-10);
    if (!empPin || empPin !== cleanPin) return false;
    if (cleanPhone && empPhone) return empPhone === cleanPhone;
    return true;
  }) || null;
};

const [roleType, setRoleType] = useState('ADMIN'); // 'ADMIN' or 'WORKER'
  const [pinInput, setPinInput] = useState('');

  // Forgot PIN via Email OTP states
  const [isResetMode, setIsResetMode] = useState(false);
  const [resetFarm, setResetFarm] = useState(null);
  const [resetOtpInput, setResetOtpInput] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [newWorkerPin, setNewWorkerPin] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isResettingPin, setIsResettingPin] = useState(false);

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

  const handlePhoneChange = (e) => {
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
    setPhoneInput(cleaned);
  };

  const findFarmByPhone = (digits) => {
    return farms.find((f) => {
      const farmDigits = String(f.phone || '').replace(/\D/g, '').slice(-10);
      return farmDigits === digits;
    });
  };

  const handleLoginSubmit = (e) => {
    e.preventDefault();

    const forgotDigits = String(phoneInput || '').replace(/\D/g, '');
    if (forgotDigits.length < 7 || forgotDigits.length > 15) {
      showToast?.('⚠️ Please enter a valid 10-digit registered mobile number.');
      return;
    }

    const matchedFarm = findFarmByPhone(phoneInput);

    if (!matchedFarm) {
      showToast?.('❌ No dairy farm found with this mobile number. Please enroll first.');
      return;
    }

    if (matchedFarm.status === 'Suspended') {
      showToast?.('🚫 This farm is currently Suspended by Super Admin.');
      return;
    }

    if (roleType === 'ADMIN') {
      const expectedOwnerPin = String(matchedFarm.pin || '').trim();
      if (!expectedOwnerPin || pinInput !== expectedOwnerPin) {
        showToast?.('❌ Incorrect Owner PIN!');
        return;
      }
    } else {
      const matchedEmp = verifyEmployeeLogin(matchedFarm, phoneInput, pinInput);
      const legacyPin = String(matchedFarm.worker_pin || matchedFarm.workerPin || '').trim();
      if (!matchedEmp && (!legacyPin || pinInput !== legacyPin)) {
        showToast?.('❌ Invalid Worker phone/PIN or inactive account!');
        return;
      }
    }

    onLoginSuccess(matchedFarm, roleType);
  };

  const handleStartForgotPin = async () => {
    if (phoneInput.length !== 10) {
      showToast?.('⚠️ First enter your 10-digit registered mobile number above.');
      return;
    }

    const matchedFarm = findFarmByPhone(phoneInput);
    if (!matchedFarm) {
      showToast?.('❌ No dairy farm found with this mobile number.');
      return;
    }

    const ownerEmail = String(matchedFarm.email || '').trim();
    if (!ownerEmail || !ownerEmail.includes('@')) {
      showToast?.('❌ No registered email found on this farm. Contact Super Admin to reset PIN.');
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await fetch(`${apiBase}/api/sms/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: ownerEmail,
          phone: matchedFarm.phone || phoneInput,
          purpose: 'PIN_RESET',
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.ok === false) {
        showToast?.('❌ ' + (data?.error || data?.message || 'Failed to send reset OTP email.'));
        return;
      }
      setResetFarm(matchedFarm);
      setResetOtpInput('');
      setNewAdminPin('');
      setNewWorkerPin('');
      setIsResetMode(true);
      showToast?.(`✅ 6-digit OTP sent to ${ownerEmail}`);
    } catch (err) {
      showToast?.('❌ Error sending OTP: ' + err.message);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleConfirmPinReset = async (e) => {
    e.preventDefault();
    if (!resetFarm) return;

    const cleanOtp = String(resetOtpInput || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      showToast?.('⚠️ Enter the 6-digit OTP sent to your registered email.');
      return;
    }
    if (!/^\d{4}$/.test(newAdminPin)) {
      showToast?.('⚠️ New Owner PIN must be exactly 4 digits.');
      return;
    }

    const isPaidPlan =
      String(resetFarm.plan || '').toLowerCase().includes('pro') ||
      String(resetFarm.plan || '').toLowerCase().includes('enterprise') ||
      String(resetFarm.plan || '').toLowerCase().includes('paid');

    setIsResettingPin(true);
    try {
      const ownerEmail = String(resetFarm.email || '').trim();
      const verifyRes = await fetch(`${apiBase}/api/sms/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: ownerEmail,
          phone: resetFarm.phone || phoneInput,
          otp: cleanOtp,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || verifyData?.ok === false) {
        showToast?.('❌ ' + (verifyData?.error || verifyData?.message || 'Invalid or expired OTP.'));
        return;
      }

      const resetRes = await fetch(`${apiBase}/api/farms/reset-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmId: resetFarm.id,
          pin: newAdminPin,
          workerPin: isPaidPlan && /^\d{4}$/.test(newWorkerPin) ? newWorkerPin : undefined,
        }),
      });
      const resetData = await resetRes.json();
      if (!resetRes.ok || resetData?.ok === false) {
        showToast?.('❌ ' + (resetData?.error || 'Failed to update PIN in database.'));
        return;
      }

      // Sync updated PIN in local memory & localStorage
      resetFarm.pin = newAdminPin;
      if (isPaidPlan && /^\d{4}$/.test(newWorkerPin)) {
        resetFarm.workerPin = newWorkerPin;
        resetFarm.worker_pin = newWorkerPin;
      }
      try {
        const savedFarms = JSON.parse(localStorage.getItem('kamadhenu_multi_farms_v2') || '[]');
        const updatedFarms = savedFarms.map((f) =>
          f.id === resetFarm.id
            ? {
                ...f,
                pin: newAdminPin,
                workerPin: isPaidPlan && /^\d{4}$/.test(newWorkerPin) ? newWorkerPin : f.workerPin,
                worker_pin: isPaidPlan && /^\d{4}$/.test(newWorkerPin) ? newWorkerPin : f.worker_pin,
              }
            : f
        );
        localStorage.setItem('kamadhenu_multi_farms_v2', JSON.stringify(updatedFarms));
      } catch {}

      setPinInput('');
      setIsResetMode(false);
      showToast?.('✅ PIN updated successfully! Log in with your new PIN.');
    } catch (err) {
      showToast?.('❌ Reset failed: ' + err.message);
    } finally {
      setIsResettingPin(false);
    }
  };

  const isResetPaidPlan =
    resetFarm &&
    (String(resetFarm.plan || '').toLowerCase().includes('pro') ||
      String(resetFarm.plan || '').toLowerCase().includes('enterprise') ||
      String(resetFarm.plan || '').toLowerCase().includes('paid'));

  return (
    <div className="w-full max-w-md mx-auto my-10 px-4">
      <div className={`p-7 rounded-3xl border shadow-2xl space-y-6 ${cardClass}`}>
        <button
          type="button"
          onClick={isResetMode ? () => setIsResetMode(false) : onCancel}
          className="text-xs opacity-70 hover:opacity-100 flex items-center space-x-1"
        >
          <ArrowLeft size={14} />
          <span>{isResetMode ? 'Back to Login' : 'Back to Home'}</span>
        </button>

        {!isResetMode ? (
          <>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                <LogIn size={24} />
              </div>
              <h2 className="text-2xl font-black text-emerald-500">Login to KamadhenuERP</h2>
              <p className="text-xs opacity-75">
                Sign in with your registered mobile number & 4-digit PIN
              </p>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setRoleType('ADMIN');
                    setPinInput('');
                  }}
                  className={`p-2.5 rounded-xl border transition ${
                    roleType === 'ADMIN'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                      : 'border-current/20 opacity-75 hover:opacity-100'
                  }`}
                >
                  👑 Owner / Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleType('WORKER');
                    setPinInput('');
                  }}
                  className={`p-2.5 rounded-xl border transition ${
                    roleType === 'WORKER'
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                      : 'border-current/20 opacity-75 hover:opacity-100'
                  }`}
                >
                  🧑‍🌾 Staff / Worker
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Registered Mobile Number *</label>
                <div className="flex">
                  <span className="bg-emerald-600/20 border border-r-0 border-current/20 rounded-l-xl px-3 flex items-center text-xs font-bold text-emerald-400">
                    +91
                  </span>
                  <input
                    required
                    type="tel"
                    maxLength={10}
                    placeholder="9826145001"
                    value={phoneInput}
                    onChange={handlePhoneChange}
                    className={`w-full rounded-r-xl px-4 py-2.5 border font-mono ${inputClass}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                  <KeyRound size={13} className="text-emerald-400" />
                  <span>4-Digit {roleType === 'ADMIN' ? 'Owner' : 'Worker'} PIN *</span>
                </label>
                <input
                  required
                     type="password"
                  maxLength={4}
                  placeholder="••••"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className={`w-full rounded-xl px-4 py-2.5 border font-mono text-center text-2xl tracking-widest ${inputClass}`}
                />
              </div>

              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 rounded-xl shadow-lg transition"
              >
                Login to Farm Dashboard →
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={isSendingOtp}
                  onClick={handleStartForgotPin}
                  className="text-xs text-amber-400 hover:underline font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw size={12} className={isSendingOtp ? 'animate-spin' : ''} />
                  <span>
                    {isSendingOtp
                      ? 'Sending Email OTP...'
                      : 'Forgot PIN? Reset via Owner Email OTP'}
                  </span>
                </button>
              </div>
            </form>

            <div className="pt-3 border-t border-current/10 text-center text-xs">
              <span className="opacity-75">Don&apos;t have a farm account yet? </span>
              <button
                type="button"
                onClick={onGoToRegister}
                className="text-emerald-400 font-bold hover:underline"
              >
                Enroll New Farm
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleConfirmPinReset} className="space-y-4 text-sm">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                <Mail size={22} />
              </div>
              <h2 className="text-xl font-black text-emerald-500">Reset Farm Access PIN</h2>
              <p className="text-xs opacity-75">
                OTP sent to <strong>{resetFarm?.email}</strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Enter 6-Digit Email OTP *</label>
              <input
                required
                type="text"
                maxLength={6}
                placeholder="6-digit OTP"
                value={resetOtpInput}
                onChange={(e) => setResetOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`w-full rounded-xl px-4 py-2.5 border font-mono text-center text-lg tracking-widest ${inputClass}`}
              />
            </div>

            <div className={isResetPaidPlan ? 'grid grid-cols-2 gap-3' : ''}>
              <div>
                <label className="block text-xs font-bold mb-1">New Owner PIN *</label>
                <input
                  required
                  type="text"
                  maxLength={4}
                  placeholder="e.g. 4321"
                  value={newAdminPin}
                  onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className={`w-full rounded-xl px-4 py-2.5 border font-mono text-center text-lg tracking-widest ${inputClass}`}
                />
              </div>

              {isResetPaidPlan && (
                <div>
                  <label className="block text-xs font-bold mb-1">New Staff PIN</label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="e.g. 1111"
                    value={newWorkerPin}
                    onChange={(e) => setNewWorkerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className={`w-full rounded-xl px-4 py-2.5 border font-mono text-center text-lg tracking-widest ${inputClass}`}
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isResettingPin}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 rounded-xl shadow-lg transition disabled:opacity-50"
            >
              {isResettingPin ? 'Verifying & Updating PIN...' : 'Verify OTP & Update PIN →'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
