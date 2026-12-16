'use client';

import React, { useMemo, useState } from 'react';
import { Shield, QrCode, Copy, Check, KeyRound, ShieldOff } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { generateQrMatrix } from '@/lib/qrCode';
import {
  SALON_GOV_CARD_CLASS,
  SALON_GOV_INPUT_CLASS,
  usePanelToast,
} from './salonSettingsShared';

interface TotpTwoFactorPanelProps {
  initialEnabled: boolean;
  onTwoFactorChange?: (enabled: boolean) => void;
}

export const TotpTwoFactorPanel: React.FC<TotpTwoFactorPanelProps> = ({
  initialEnabled,
  onTwoFactorChange,
}) => {
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const enabled = enabledOverride ?? initialEnabled;
  const [enrolling, setEnrolling] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [otpauthUrl, setOtpauthUrl] = useState('');
  const [secretBase32, setSecretBase32] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [showDisablePrompt, setShowDisablePrompt] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [showRotatePrompt, setShowRotatePrompt] = useState(false);
  const [rotateCode, setRotateCode] = useState('');
  const [rotatePassword, setRotatePassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { showToast, toastElement } = usePanelToast();

  const qrMatrix = useMemo(() => {
    if (!otpauthUrl) return null;
    try {
      return generateQrMatrix(otpauthUrl);
    } catch {
      return null;
    }
  }, [otpauthUrl]);

  const handleStartEnroll = async (reauth?: {
    currentPassword?: string;
    currentTotpCode?: string;
  }) => {
    const cleanCode = (reauth?.currentTotpCode || '').replace(/\D/g, '').slice(0, 6);
    const cleanPassword = (reauth?.currentPassword || '').trim();
    if (enabled && !cleanCode && !cleanPassword) {
      setErrorMsg('Enter your account password or current 6-digit TOTP code before rotating 2FA.');
      return;
    }

    setEnrolling(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        secretBase32?: string;
        otpauthUrl?: string;
        twoFactorEnabled?: boolean;
      }>('/api/auth/2fa/enroll', {
        method: 'POST',
        body: JSON.stringify({
          issuer: 'Tharo OS',
          ...(cleanPassword ? { currentPassword: reauth?.currentPassword } : {}),
          ...(cleanCode ? { currentTotpCode: cleanCode } : {}),
        }),
      });
      if (!res?.otpauthUrl || !res?.secretBase32) {
        throw new Error('Server did not return a TOTP provisioning secret.');
      }
      setSecretBase32(res.secretBase32);
      setOtpauthUrl(res.otpauthUrl);
      setOtpInput('');
      setShowRotatePrompt(false);
      setRotateCode('');
      setRotatePassword('');
      showToast('Scan QR code with your authenticator app', 'info');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not start 2FA enrollment.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setEnrolling(false);
    }
  };

  const handleVerifyEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setErrorMsg('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ success?: boolean; twoFactorEnabled?: boolean }>(
        '/api/auth/2fa/verify',
        {
          method: 'POST',
          body: JSON.stringify({ code: cleanCode }),
        }
      );
      if (res?.twoFactorEnabled) {
        setEnabledOverride(true);
        setOtpauthUrl('');
        setSecretBase32('');
        setOtpInput('');
        onTwoFactorChange?.(true);
        showToast('Two-Factor Authentication enabled', 'success');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = disableCode.replace(/\D/g, '').slice(0, 6);
    if (!cleanCode && !disablePassword.trim()) {
      setErrorMsg('Enter either a 6-digit TOTP code or your account password.');
      return;
    }
    setDisabling(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ success?: boolean; twoFactorEnabled?: boolean }>(
        '/api/auth/2fa/disable',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(cleanCode ? { code: cleanCode } : {}),
            ...(disablePassword.trim() ? { password: disablePassword } : {}),
          }),
        }
      );
      if (res?.success) {
        setEnabledOverride(false);
        setShowDisablePrompt(false);
        setDisableCode('');
        setDisablePassword('');
        onTwoFactorChange?.(false);
        showToast('Two-Factor Authentication disabled', 'info');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not disable 2FA.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setDisabling(false);
    }
  };

  const handleCopySecret = async () => {
    if (!secretBase32) return;
    try {
      await navigator.clipboard.writeText(secretBase32);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div data-settings-anchor="security-2fa" className={SALON_GOV_CARD_CLASS}>
      {toastElement}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Two-Factor Authentication (Authenticator TOTP)
            </h4>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Protect account logins with time-based 6-digit codes from Google Authenticator, 1Password, or Apple Passwords
          </p>
        </div>

        <span
          className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-xl border ${
            enabled
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/25'
              : 'bg-slate-100 text-slate-600 dark:bg-white/[0.07] dark:text-zinc-300 border-slate-200/80 dark:border-white/10'
          }`}
        >
          {enabled ? 'Enrolled (TOTP Active)' : 'Not Enrolled'}
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/20 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Not enrolled -> Start enrollment CTA or active QR + verification step */}
      {!enabled && !otpauthUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
          <div className="text-xs text-slate-600 dark:text-zinc-300">
            Scan a QR code once to bind your authenticator app before 2FA is enforced on login.
          </div>
          <button
            type="button"
            disabled={enrolling}
            onClick={() => void handleStartEnroll()}
            className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>{enrolling ? 'Generating QR' : 'Enable Authenticator 2FA'}</span>
          </button>
        </div>
      )}

      {otpauthUrl && (
        <form
          onSubmit={handleVerifyEnroll}
          className="p-4 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-4"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            {qrMatrix && (
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs shrink-0">
                <svg
                  width={148}
                  height={148}
                  viewBox={`0 0 ${qrMatrix.length + 8} ${qrMatrix.length + 8}`}
                  role="img"
                  aria-label="Authenticator 2FA QR code"
                >
                  <rect width={qrMatrix.length + 8} height={qrMatrix.length + 8} fill="#ffffff" />
                  {qrMatrix.map((row, r) =>
                    row.map((cell, c) =>
                      cell ? (
                        <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#0f172a" />
                      ) : null
                    )
                  )}
                </svg>
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Step 1: Scan QR or Copy Manual Setup Key
              </div>
              <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                Open your authenticator app, choose &ldquo;Add account&rdquo; &rarr; &ldquo;Scan QR code&rdquo;, or enter this Base32 key manually:
              </p>

              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-black/30 border border-slate-200/80 dark:border-white/10 text-xs font-mono text-slate-800 dark:text-zinc-100 break-all tabular-nums">
                  {secretBase32}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className="tahoe-touch-target h-9 px-3 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 min-w-0">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                Step 2: Enter 6-Digit Verification Code *
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className={`${SALON_GOV_INPUT_CLASS} font-mono font-bold tracking-[0.25em] tabular-nums`}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOtpauthUrl('');
                  setSecretBase32('');
                  setOtpInput('');
                  setErrorMsg(null);
                }}
                className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={verifying || otpInput.length !== 6}
                className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>{verifying ? 'Verifying' : 'Verify & Activate 2FA'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Enrolled -> Rotate or Disable flow */}
      {enabled && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div className="text-xs text-slate-600 dark:text-zinc-300">
              Your account requires a valid 6-digit TOTP authenticator code when signing in.
            </div>
            {!showDisablePrompt && !showRotatePrompt && !otpauthUrl && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowRotatePrompt(true);
                    setErrorMsg(null);
                  }}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Rotate Secret</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDisablePrompt(true);
                    setErrorMsg(null);
                  }}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Disable 2FA</span>
                </button>
              </div>
            )}
          </div>

          {showRotatePrompt && !otpauthUrl && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleStartEnroll({
                  currentPassword: rotatePassword,
                  currentTotpCode: rotateCode,
                });
              }}
              className="p-4 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-3"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Confirm Identity to Rotate Authenticator Secret
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Current 6-Digit TOTP Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={rotateCode}
                    onChange={(e) => setRotateCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`${SALON_GOV_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Or Account Password
                  </label>
                  <input
                    type="password"
                    value={rotatePassword}
                    onChange={(e) => setRotatePassword(e.target.value)}
                    placeholder="Account password"
                    className={SALON_GOV_INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRotatePrompt(false);
                    setRotateCode('');
                    setRotatePassword('');
                    setErrorMsg(null);
                  }}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enrolling}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {enrolling ? 'Generating QR' : 'Confirm & Generate QR'}
                </button>
              </div>
            </form>
          )}

          {showDisablePrompt && (
            <form
              onSubmit={handleDisable2fa}
              className="p-4 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-3"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Confirm Identity to Disable 2FA
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Current 6-Digit TOTP Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className={`${SALON_GOV_INPUT_CLASS} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Or Account Password
                  </label>
                  <input
                    type="password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    placeholder="Account password"
                    className={SALON_GOV_INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDisablePrompt(false);
                    setDisableCode('');
                    setDisablePassword('');
                    setErrorMsg(null);
                  }}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={disabling}
                  className="tahoe-touch-target min-h-[44px] sm:min-h-[34px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {disabling ? 'Disabling' : 'Confirm Disable 2FA'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
