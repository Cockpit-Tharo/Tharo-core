export interface MetaEmbeddedSignupSessionMeta {
  sessionId?: string;
  wabaId?: string;
  phoneNumberId?: string;
  messagingAccountIds?: string[];
  isOnBizApp?: boolean;
  event?: string;
}

export interface MetaEmbeddedSignupLaunchResult {
  code: string;
  sessionMeta: MetaEmbeddedSignupSessionMeta;
}

interface MetaFbSdk {
  init: (opts: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void;
  login: (
    cb: (response: { authResponse?: { code?: string } }) => void,
    opts: Record<string, unknown>
  ) => void;
}

let initializedMetaAppId: string | null = null;

/**
 * Shared Meta Embedded Signup v5 (`extras: { version: 'v5' }`) SDK launcher &
 * `WA_EMBEDDED_SIGNUP` session event collector used across Core Settings and Wedding OS portals.
 */
export async function launchMetaEmbeddedSignupV5(params: {
  metaAppId: string;
  metaConfigId: string;
}): Promise<MetaEmbeddedSignupLaunchResult> {
  const { metaAppId, metaConfigId } = params;
  if (typeof window === 'undefined') {
    throw new Error('Meta Embedded Signup can only run in the browser.');
  }
  if (!metaAppId || !metaConfigId) {
    throw new Error(
      'META_APP_ID, META_APP_SECRET, and META_EMBEDDED_SIGNUP_CONFIG_ID must be configured on Kernel OS.'
    );
  }

  let capturedSessionMeta: MetaEmbeddedSignupSessionMeta = {};
  let notifySessionMetaReady: (() => void) | null = null;
  let sessionMetaWaitTimer: number | null = null;

  const onMetaSignupMessage = (event: MessageEvent) => {
    let isAllowedFacebookOrigin = false;
    try {
      if (typeof event.origin === 'string') {
        const parsedOrigin = new URL(event.origin);
        isAllowedFacebookOrigin =
          parsedOrigin.protocol === 'https:' &&
          (parsedOrigin.hostname === 'facebook.com' ||
            parsedOrigin.hostname.endsWith('.facebook.com'));
      }
    } catch {
      isAllowedFacebookOrigin = false;
    }
    if (!isAllowedFacebookOrigin) {
      return;
    }
    try {
      const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (!parsed || parsed.type !== 'WA_EMBEDDED_SIGNUP') return;
      const d = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
      const evtName = String(parsed.event || '');
      const sessionId = typeof d.session_id === 'string' ? d.session_id : undefined;
      const errCode = d.error_code ?? d.code;
      console.info('[Meta Embedded Signup Event]', {
        event: evtName,
        sessionId: sessionId || null,
        errorCode: errCode || null,
      });

      if (
        evtName === 'FINISH' ||
        evtName === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING' ||
        evtName === 'FINISH_ONLY_WABA'
      ) {
        const accountIds = Array.isArray(d.messaging_account_ids)
          ? d.messaging_account_ids.map(String)
          : Array.isArray(d.primary_waac_ids)
          ? d.primary_waac_ids.map(String)
          : undefined;
        capturedSessionMeta = {
          sessionId: sessionId || capturedSessionMeta.sessionId,
          wabaId: typeof d.waba_id === 'string' ? d.waba_id : accountIds?.[0],
          phoneNumberId: typeof d.phone_number_id === 'string' ? d.phone_number_id : undefined,
          messagingAccountIds: accountIds,
          isOnBizApp:
            typeof d.is_on_biz_app === 'boolean'
              ? d.is_on_biz_app
              : evtName === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
              ? true
              : undefined,
          event: evtName,
        };
        notifySessionMetaReady?.();
      } else if (sessionId) {
        capturedSessionMeta = {
          ...capturedSessionMeta,
          sessionId,
          event: evtName || capturedSessionMeta.event,
        };
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  window.addEventListener('message', onMetaSignupMessage);
  try {
    const winWithFb = window as Window & { FB?: MetaFbSdk };
    if (!winWithFb.FB) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://connect.facebook.net/en_US/sdk.js';
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load Facebook SDK'));
        document.body.appendChild(script);
      });
    }
    const FB = winWithFb.FB;
    if (!FB) throw new Error('Facebook SDK unavailable');
    if (initializedMetaAppId !== metaAppId) {
      FB.init({
        appId: metaAppId,
        autoLogAppEvents: true,
        xfbml: true,
        version: (process.env.NEXT_PUBLIC_META_GRAPH_API_VERSION || 'v27.0').trim(),
      });
      initializedMetaAppId = metaAppId;
    }

    const code = await new Promise<string>((resolve, reject) => {
      FB.login(
        (response) => {
          if (response?.authResponse?.code) {
            resolve(String(response.authResponse.code));
          } else {
            reject(
              new Error('Meta Embedded Signup was cancelled or no authorization code was returned')
            );
          }
        },
        {
          config_id: metaConfigId,
          response_type: 'code',
          override_default_response_type: true,
          extras: {
            version: 'v5',
            setup: {},
          },
        }
      );
    });

    // Guard against FB.login resolving milliseconds before Meta's WA_EMBEDDED_SIGNUP FINISH postMessage
    if (code && !capturedSessionMeta.wabaId && !capturedSessionMeta.event) {
      await new Promise<void>((resolveWait) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          notifySessionMetaReady = null;
          if (sessionMetaWaitTimer !== null) {
            window.clearTimeout(sessionMetaWaitTimer);
            sessionMetaWaitTimer = null;
          }
          resolveWait();
        };
        notifySessionMetaReady = done;
        sessionMetaWaitTimer = window.setTimeout(done, 450);
      });
    }

    return { code, sessionMeta: capturedSessionMeta };
  } finally {
    notifySessionMetaReady = null;
    if (sessionMetaWaitTimer !== null) {
      window.clearTimeout(sessionMetaWaitTimer);
      sessionMetaWaitTimer = null;
    }
    window.removeEventListener('message', onMetaSignupMessage);
  }
}
