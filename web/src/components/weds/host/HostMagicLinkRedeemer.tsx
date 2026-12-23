'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, KeyRound, Sparkles } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';

interface HostMagicLinkRedeemerProps {
  slug: string;
  magicToken: string;
  host?: string;
}

export function HostMagicLinkRedeemer({ slug, magicToken, host }: HostMagicLinkRedeemerProps) {
  const router = useRouter();
  const { t } = useWeddingLocale();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function redeem() {
      try {
        await weddingApiFetch(`/${encodeURIComponent(slug)}/host/magic-login`, {
          method: 'POST',
          body: JSON.stringify({ magicToken }),
        });
        if (!active) return;
        const cleanHostUrl = buildWeddingHref(host, slug, 'host');
        router.replace(cleanHostUrl);
        router.refresh();
      } catch (err: any) {
        if (!active) return;
        setErrorMsg(err?.message || t('msg_magic_link_expired'));
      }
    }
    void redeem();
    return () => {
      active = false;
    };
  }, [slug, magicToken, host, router, t]);

  const otpFallbackHref = buildWeddingHref(host, slug);

  return (
    <div className="min-h-[100dvh] bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-[28px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-6 shadow-xl space-y-5 text-center">
        <div className="flex justify-end">
          <LocalePillSwitcher />
        </div>

        {!errorMsg ? (
          <div className="py-6 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] inline-flex items-center justify-center mx-auto animate-pulse">
              <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="weds-editorial-heading text-2xl font-semibold">
              {t('label_opening_host_lounge')}
            </h1>
            <p className="text-sm text-[color:var(--wed-muted-ink)]">
              {t('msg_verifying_host_magic')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] inline-flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="weds-editorial-heading text-2xl font-semibold">
              {t('title_magic_link_expired')}
            </h1>
            <p className="text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
              {errorMsg}
            </p>
            <a
              href={otpFallbackHref}
              className="w-full min-h-[48px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>{t('cta_verify_otp_instead')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
