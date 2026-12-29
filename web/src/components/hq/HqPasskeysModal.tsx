'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Loader2, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import {
  createBrowserPasskey,
  isWebAuthnSupported,
  type HqPasskeyCreationOptionsJSON,
} from '@/lib/hqPasskeyClient';

interface HqPasskeyItem {
  _id: string;
  deviceLabel: string;
  transports: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

interface HqPasskeysModalProps {
  open: boolean;
  onClose: () => void;
  onNotice?: (message: string) => void;
}

function defaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Founder Device';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone Face ID';
  if (/iPad/i.test(ua)) return 'iPad Passkey';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'MacBook Touch ID';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  if (/Android/i.test(ua)) return 'Android Passkey';
  return 'Founder Device';
}

export default function HqPasskeysModal({ open, onClose, onNotice }: HqPasskeysModalProps) {
  const [passkeys, setPasskeys] = useState<HqPasskeyItem[]>([]);
  const [hasTotpBackup, setHasTotpBackup] = useState(false);
  const [sessionHours, setSessionHours] = useState(12);
  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [webAuthnReady, setWebAuthnReady] = useState(true);

  const loadPasskeys = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await hqFetch<{
        passkeys?: HqPasskeyItem[];
        hasTotpBackup?: boolean;
        sessionHours?: number;
        error?: string;
      }>('/auth/passkeys');
      if (res.ok) {
        setPasskeys(res.data.passkeys || []);
        setHasTotpBackup(Boolean(res.data.hasTotpBackup));
        if (typeof res.data.sessionHours === 'number') {
          setSessionHours(res.data.sessionHours);
        }
      } else {
        setErrorMessage(res.data?.error || 'Unable to load passkeys.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setWebAuthnReady(isWebAuthnSupported());
    setDeviceLabel((prev) => prev || defaultDeviceLabel());
    void loadPasskeys();
  }, [open, loadPasskeys]);

  if (!open) return null;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registering || !webAuthnReady) return;
    setErrorMessage('');
    setRegistering(true);

    try {
      const optRes = await hqFetch<{
        registrationChallengeToken?: string;
        options?: HqPasskeyCreationOptionsJSON;
        error?: string;
      }>('/auth/passkeys/register/options', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      if (!optRes.ok || !optRes.data?.registrationChallengeToken || !optRes.data?.options) {
        setErrorMessage(optRes.data?.error || 'Unable to start passkey registration.');
        return;
      }

      const credential = await createBrowserPasskey(optRes.data.options);
      const label = deviceLabel.trim() || defaultDeviceLabel();

      const verifyRes = await hqFetch<{ passkey?: HqPasskeyItem; error?: string }>(
        '/auth/passkeys/register/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            registrationChallengeToken: optRes.data.registrationChallengeToken,
            deviceLabel: label,
            credential,
          }),
        }
      );

      if (!verifyRes.ok) {
        setErrorMessage(verifyRes.data?.error || 'Could not verify passkey registration.');
        return;
      }

      setDeviceLabel('');
      onNotice?.(`Passkey "${label}" registered for Founder HQ`);
      await loadPasskeys();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : 'Passkey registration cancelled.';
      setErrorMessage(msg);
    } finally {
      setRegistering(false);
    }
  };

  const handleRevoke = async (item: HqPasskeyItem) => {
    if (revokingId) return;
    setRevokingId(item._id);
    setErrorMessage('');
    try {
      const res = await hqFetch<{ error?: string }>(`/auth/passkeys/${item._id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onNotice?.(`Revoked passkey "${item.deviceLabel}"`);
        await loadPasskeys();
      } else {
        setErrorMessage(res.data?.error || 'Unable to revoke passkey.');
      }
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hq-passkeys-title"
    >
      <div className="w-full max-w-[520px] max-h-[88dvh] overflow-y-auto rounded-[22px] border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827]">
              <Fingerprint className="h-5 w-5" />
            </div>
            <div>
              <h2 id="hq-passkeys-title" className="text-[16px] font-semibold tracking-[-0.015em]">
                Founder Security &amp; Passkeys
              </h2>
              <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                Use Touch ID, Face ID, or Windows Hello instead of typing 6-digit codes every sign-in. Sessions stay active for {sessionHours} hours.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] hover:text-[#111827] dark:text-[#9ca3af] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f7f8fa] dark:bg-white/[0.03] px-3.5 py-2.5 text-[12px] text-[#374151] dark:text-[#d1d5db] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#111827] dark:text-white" />
            <span>
              Authenticator app backup: {hasTotpBackup ? 'Configured for emergency recovery' : 'Not configured in server env'}
            </span>
          </span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[12px] text-amber-900 dark:text-amber-200"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleRegister} className="mt-5 space-y-2.5">
          <label
            htmlFor="hq-passkey-label"
            className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db]"
          >
            Register this device
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="hq-passkey-label"
              type="text"
              maxLength={80}
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              placeholder="e.g. Himank MacBook Touch ID"
              className="flex-1 h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] px-3 text-[13px] outline-none focus:border-black/30 dark:focus:border-white/30"
            />
            <button
              type="submit"
              disabled={registering || !webAuthnReady}
              className="h-10 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {registering ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Touch sensor</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Passkey</span>
                </>
              )}
            </button>
          </div>
          {!webAuthnReady && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Your current browser does not expose WebAuthn Passkeys. Open HQ over HTTPS on Chrome, Safari, or Edge.
            </p>
          )}
        </form>

        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[12px] font-semibold text-[#374151] dark:text-[#d1d5db]">
              Registered devices ({passkeys.length})
            </h3>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-6 text-[12px] text-[#5c6670] dark:text-[#9ca3af] gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading devices</span>
            </div>
          ) : passkeys.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/[0.12] dark:border-white/[0.14] px-4 py-5 text-center text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              No passkeys registered yet. Add your MacBook Touch ID, iPhone Face ID, or Windows Hello above.
            </div>
          ) : (
            <div className="space-y-2">
              {passkeys.map((pk) => (
                <div
                  key={pk._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.03] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium truncate">{pk.deviceLabel}</div>
                    <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                      Added {new Date(pk.createdAt).toLocaleDateString('en-IN')}
                      {pk.lastUsedAt
                        ? ` · Last used ${new Date(pk.lastUsedAt).toLocaleString('en-IN')}`
                        : ' · Not used yet'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={revokingId === pk._id}
                    onClick={() => handleRevoke(pk)}
                    className="h-8 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[11px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 hover:bg-rose-500/10 disabled:opacity-50 shrink-0"
                  >
                    {revokingId === pk._id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>Revoke</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
