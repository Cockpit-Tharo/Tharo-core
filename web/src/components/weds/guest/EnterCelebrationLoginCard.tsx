'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Camera, KeyRound, Mail, Phone, ShieldCheck, Users } from 'lucide-react';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { useWeddingLocale } from '../WeddingLocaleProvider';

interface EnterCelebrationLoginCardProps {
  slug: string;
  host: string;
  initialTab?: 'invited' | 'family_code' | 'moments';
  prefillIdentifier?: string;
  prefillCode?: string;
  allowMomentsViewerSharing?: boolean;
}

/**
 * End-of-Invitation Theme-Matched Login Card:
 * - Tab 1: Already Invited (Phone/Email -> 6-digit OTP -> RBAC redirect)
 * - Tab 2: Join Family with Invite Code (`familyInviteCode` + Full Name + Phone/Email -> OTP -> `/timetable`)
 * - Tab 3 (Optional, Planner-enabled): Watch Moments (`momentsViewerCode` -> OTP -> read-only `/moments`)
 */
export function EnterCelebrationLoginCard({
  slug,
  host,
  initialTab = 'invited',
  prefillIdentifier = '',
  prefillCode = '',
  allowMomentsViewerSharing = false,
}: EnterCelebrationLoginCardProps) {
  const router = useRouter();
  const { t } = useWeddingLocale();

  const [tab, setTab] = useState<'invited' | 'family_code' | 'moments'>(initialTab);
  const [identifierType, setIdentifierType] = useState<'phone' | 'email'>('phone');
  const [identifier, setIdentifier] = useState(prefillIdentifier);
  const [familyInviteCode, setFamilyInviteCode] = useState(
    initialTab === 'family_code' ? prefillCode : ''
  );
  const [momentsViewerCode, setMomentsViewerCode] = useState(
    initialTab === 'moments' ? prefillCode : ''
  );
  const [memberName, setMemberName] = useState('');

  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (prefillCode) {
      if (initialTab === 'moments') {
        setMomentsViewerCode(prefillCode.toUpperCase());
      } else if (initialTab === 'family_code') {
        setFamilyInviteCode(prefillCode.toUpperCase());
      }
    }
  }, [prefillCode, initialTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const mode = sp.get('mode');
    const code = (sp.get('code') || '').trim().toUpperCase();
    if (mode === 'moments' && allowMomentsViewerSharing) {
      setTab('moments');
      if (code) setMomentsViewerCode(code);
    } else if (code) {
      if (code.startsWith('BTS-') && allowMomentsViewerSharing) {
        setTab('moments');
        setMomentsViewerCode(code);
      } else {
        setTab('family_code');
        setFamilyInviteCode(code);
      }
    }
  }, [allowMomentsViewerSharing]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload: Record<string, string> = {
        identifier: identifier.trim(),
        identifierType,
      };
      if (tab === 'family_code') {
        payload.familyInviteCode = familyInviteCode.trim().toUpperCase();
        payload.memberName = memberName.trim();
      } else if (tab === 'moments') {
        payload.momentsViewerCode = momentsViewerCode.trim().toUpperCase();
        if (memberName.trim()) {
          payload.memberName = memberName.trim();
        }
      }
      const res = await weddingApiFetch<{
        challengeId: string;
        devPreviewCode?: string;
      }>(`/${encodeURIComponent(slug)}/auth/otp/request`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setChallengeId(res.challengeId);
      setDevPreviewCode(res.devPreviewCode || null);
    } catch (err: any) {
      if (err instanceof WeddingApiError && err.code === 'UNLISTED_CONTACT') {
        setError('This number/email is not listed yet. Ask your family for their Family Invite Code and use the "Join with Family Code" tab.');
      } else {
        setError(err?.message || 'Could not send OTP. Please check your contact details.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setError(null);
    setBusy(true);
    try {
      const res = await weddingApiFetch<{
        verified: boolean;
        role: 'PLANNER' | 'HOST' | 'CREW' | 'GUEST' | 'MOMENTS_VIEWER';
        defaultRoute: string;
      }>(`/${encodeURIComponent(slug)}/auth/otp/verify`, {
        method: 'POST',
        body: JSON.stringify({
          challengeId,
          code: otpCode.trim(),
        }),
      });

      const subTarget =
        res.role === 'PLANNER'
          ? 'planner-live'
          : res.role === 'HOST'
          ? 'host'
          : res.role === 'CREW'
          ? 'crew'
          : res.role === 'MOMENTS_VIEWER'
          ? 'moments'
          : 'timetable';

      router.push(buildWeddingHref(host, slug, subTarget));
      router.refresh();
    } catch (err: any) {
      setError(err?.message || 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      id="enter-celebration"
      className="weds-ornamental-card rounded-[26px] p-5 sm:p-7 text-left space-y-5"
    >
      <div className="text-center space-y-1">
        <p className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[color:var(--wed-accent)]">
          {t('cta_enter_portal')}
        </p>
        <h2 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
          Enter the Celebration
        </h2>
        <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
          {t('msg_otp_hint')}
        </p>
      </div>

      {/* Tab Switcher: Already Invited vs Join with Family Invite Code vs Optional Watch Moments */}
      <div
        className={`grid gap-1.5 rounded-2xl p-1 bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 ${
          allowMomentsViewerSharing ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setTab('invited');
            setChallengeId(null);
            setError(null);
          }}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            tab === 'invited'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
              : 'text-[color:var(--wed-ink)]/75 hover:text-[color:var(--wed-ink)]'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{t('tab_already_invited')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('family_code');
            setChallengeId(null);
            setError(null);
          }}
          className={`min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            tab === 'family_code'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
              : 'text-[color:var(--wed-ink)]/75 hover:text-[color:var(--wed-ink)]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>{t('tab_family_code')}</span>
        </button>
        {allowMomentsViewerSharing && (
          <button
            type="button"
            onClick={() => {
              setTab('moments');
              setChallengeId(null);
              setError(null);
            }}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'moments'
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)]'
                : 'text-[color:var(--wed-ink)]/75 hover:text-[color:var(--wed-ink)]'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Watch Moments</span>
          </button>
        )}
      </div>

      {!challengeId ? (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          {tab === 'family_code' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                  {t('label_family_code')}
                </span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--wed-accent)]" />
                  <input
                    type="text"
                    required
                    value={familyInviteCode}
                    onChange={(e) => setFamilyInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. VERMA-482"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm font-semibold uppercase tracking-wider text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                  />
                </div>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                  {t('label_full_name')}
                </span>
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                />
              </label>
            </div>
          )}

          {tab === 'moments' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                    Moments Viewer Pass
                  </span>
                  <div className="relative">
                    <Camera className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--wed-accent)]" />
                    <input
                      type="text"
                      required
                      value={momentsViewerCode}
                      onChange={(e) => setMomentsViewerCode(e.target.value.toUpperCase())}
                      placeholder="e.g. BTS-VERMA-482"
                      className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm font-semibold uppercase tracking-wider text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                    />
                  </div>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
                    Your Name
                  </span>
                  <input
                    type="text"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Well-wisher name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-sm text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[color:var(--wed-muted-ink)] leading-snug">
                Virtual read-only pass to view public celebration Moments &amp; Blessings from afar. Does not unlock hotel stay or timetable details.
              </p>
            </div>
          )}

          {/* Contact Mode Switcher */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIdentifierType('phone')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                identifierType === 'phone'
                  ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-primary)]'
                  : 'border-[color:var(--wed-accent)]/30 text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              {t('label_phone')}
            </button>
            <button
              type="button"
              onClick={() => setIdentifierType('email')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
                identifierType === 'email'
                  ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-primary)]'
                  : 'border-[color:var(--wed-accent)]/30 text-[color:var(--wed-muted-ink)]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              {t('label_email')}
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {identifierType === 'phone' ? `${t('label_phone')} (+91 / E.164)` : t('label_email')}
            </span>
            <input
              type={identifierType === 'phone' ? 'tel' : 'email'}
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={identifierType === 'phone' ? '+91 98201 12233' : 'name@example.com'}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/35 text-base text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
            />
          </label>

          {error && (
            <p className="text-xs sm:text-sm rounded-xl px-3.5 py-2.5 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span>{busy ? 'Sending...' : t('cta_send_otp')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {devPreviewCode && (
            <div className="rounded-xl px-3.5 py-2.5 bg-amber-500/15 border border-amber-500/35 text-xs font-medium text-[color:var(--wed-ink)]">
              Dev Mode OTP Preview: <strong className="weds-tabular tracking-widest">{devPreviewCode}</strong>
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_otp_code')}
            </span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full min-h-[48px] px-4 rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/40 text-center text-2xl tracking-[0.45em] font-semibold weds-tabular text-[color:var(--wed-ink)] focus:outline-none focus:border-[color:var(--wed-primary)]"
            />
          </label>

          {error && (
            <p className="text-xs sm:text-sm rounded-xl px-3.5 py-2.5 bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={busy || otpCode.length !== 6}
              className="flex-1 min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-bg)] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <span>{busy ? 'Verifying...' : t('cta_verify_enter')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setChallengeId(null);
                setOtpCode('');
                setError(null);
              }}
              className="min-h-[48px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
            >
              Change Contact
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
