'use client';

import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with';
              shape?: 'rectangular' | 'pill';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
  onError?: (msg: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  isDark?: boolean;
}

const GIS_SCRIPT_ID = 'google-identity-services-sdk';

export default function GoogleSignInButton({
  onCredential,
  onError,
  text = 'continue_with',
  isDark = false,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);
  const [clientId, setClientId] = useState<string>(
    () => (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim()
  );
  const [ready, setReady] = useState(false);

  // Fallback: fetch public Google clientId from backend if NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set at build time
  useEffect(() => {
    if (clientId) return;
    let active = true;
    fetch('/api/auth/google/config', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.enabled && typeof data.clientId === 'string') {
          setClientId(data.clientId.trim());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const initButton = () => {
      if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => {
            if (resp?.credential) {
              onCredentialRef.current(resp.credential);
            } else {
              onError?.('Google sign-in did not return a credential.');
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        containerRef.current.innerHTML = '';
        const width = Math.min(360, Math.max(240, containerRef.current.clientWidth || 320));
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: isDark ? 'filled_black' : 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width,
        });
        setReady(true);
      } catch {
        onError?.('Could not initialize Google Sign-In button.');
      }
    };

    if (window.google?.accounts?.id) {
      initButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = GIS_SCRIPT_ID;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', initButton);
    return () => {
      cancelled = true;
      script?.removeEventListener('load', initButton);
    };
  }, [clientId, text, isDark, onError]);

  if (!clientId) return null;

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.1]" />
        <span className="text-[11px] font-medium text-[#6b7280] dark:text-[#9ca3af] uppercase tracking-wider">
          or
        </span>
        <div className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.1]" />
      </div>
      <div
        ref={containerRef}
        className={`w-full flex items-center justify-center min-h-[42px] transition-opacity ${
          ready ? 'opacity-100' : 'opacity-60'
        }`}
      />
    </div>
  );
}
