/**
 * Error Taxonomy & Client Resolution Engine
 * 
 * Maps technical exceptions, upstream provider failures, and runtime errors into:
 * 1. Technical Diagnostics (for Super Admin & engineering root-cause debugging).
 * 2. Non-Technical Client Resolutions (plain-English explanations, step-by-step
 *    resolution checklists, incident reference codes, and direct action CTAs for clinic staff).
 */

export interface IClientResolution {
  friendlyTitle: string;
  plainExplanation: string;
  operationalImpact: string;
  incidentReferenceCode: string;
  actionSteps: string[];
  actionCta?: {
    label: string;
    url?: string;
    actionType?: 'RECHARGE_WALLET' | 'OPEN_META_BILLING' | 'RETRY_CHANNEL' | 'OPEN_TEMPLATES' | 'NAVIGATE' | 'RETRY_ACTION' | 'CONTACT_SUPPORT';
    route?: string;
  };
}

export interface ITechnicalDiagnostics {
  message: string;
  code?: string | number;
  stack?: string;
  upstreamProvider?: 'meta' | 'razorpay' | 'redis' | 'twilio' | 'mongo' | 'internal';
  rawResponse?: any;
  httpStatus?: number;
}

export interface IResolvedErrorData {
  technical: ITechnicalDiagnostics;
  clientResolution: IClientResolution;
}

/**
 * Generates a clean, 6-character incident reference code (e.g. "Ref: TH-8291").
 * Gives non-technical clinic staff a simple code to share with support without
 * needing to understand or quote technical stack traces.
 */
export function generateIncidentReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Ref: TH-${code}`;
}

/**
 * Translates any raw error or exception into a structured dual-perspective object.
 */
export function translateErrorToResolution(
  err: any,
  context?: {
    action?: string;
    tenantSlug?: string;
    phone?: string;
    resource?: string;
  }
): IResolvedErrorData {
  const incidentRef = generateIncidentReferenceCode();

  // Extract raw error details safely
  const rawMessage = err?.message || String(err) || 'Unknown runtime error';
  const rawStack = err?.stack || undefined;
  const httpStatus = err?.response?.status || err?.status || (err?.statusCode as number) || undefined;
  const upstreamData = err?.response?.data || err?.error || undefined;
  const metaError = upstreamData?.error;
  const rawCode = metaError?.code || err?.code || (err?.name as string) || 'UNKNOWN_ERROR';

  // Base technical diagnostics
  const technical: ITechnicalDiagnostics = {
    message: rawMessage,
    code: rawCode,
    stack: rawStack,
    upstreamProvider: metaError ? 'meta' : (err?.isAxiosError ? 'meta' : 'internal'),
    rawResponse: upstreamData,
    httpStatus
  };

  // ── 1. META WHATSAPP CLOUD API ERRORS ──────────────────────────────────────
  const metaCodeNum = Number(metaError?.code || rawCode);

  // 1A. Billing / Payment Method Failure (131031, 131042)
  if (metaCodeNum === 131031 || metaCodeNum === 131042 || /payment/i.test(rawMessage) && /meta|waba/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'WhatsApp Billing Card Declined',
        plainExplanation: 'Meta was unable to process the per-conversation fee on your credit card. Messaging is safely paused to prevent account penalties. Incoming chats are still saved safely in your inbox.',
        operationalImpact: 'Outbound appointment reminders and marketing broadcasts are paused. Inbound customer chats remain active.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Open Meta Business Suite Billing & Payments settings.',
          'Verify your card is valid and international transactions are enabled.',
          'Tap "Test Connection" in Channel Settings once your card is updated.'
        ],
        actionCta: {
          label: 'Open Meta Billing',
          url: 'https://business.facebook.com/billing_hub',
          actionType: 'OPEN_META_BILLING'
        }
      }
    };
  }

  // 1B. 24-Hour Customer Service Window Expired (131045, 131051)
  if (metaCodeNum === 131045 || metaCodeNum === 131051 || /24.*hour|session.*expired/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: '24-Hour Reply Window Closed',
        plainExplanation: 'WhatsApp requires pre-approved templates when responding to a customer after 24 hours since their last message. Regular free-form text messages cannot be sent right now.',
        operationalImpact: 'Free-form chat is temporarily restricted for this single conversation until the customer responds.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Choose an approved WhatsApp Utility or Follow-Up Template.',
          'Review the template placeholders and click Send.',
          'Free-form typing will unlock automatically once the customer sends a reply.'
        ],
        actionCta: {
          label: 'Choose Approved Template',
          actionType: 'OPEN_TEMPLATES'
        }
      }
    };
  }

  // 1C. Invalid / Unregistered WhatsApp Phone Number (131026, 1013, 131009)
  if (metaCodeNum === 131026 || metaCodeNum === 1013 || metaCodeNum === 131009 || /not.*registered.*whatsapp|undeliverable/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Phone Number Not on WhatsApp',
        plainExplanation: 'This mobile number is either incorrect, deactivated, or not registered on WhatsApp messenger.',
        operationalImpact: 'WhatsApp delivery failed for this recipient only. Other patient messages are unaffected.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Verify the 10-digit mobile number in the patient clinic file.',
          'Confirm that the country code (+91 for India) is selected.',
          'If urgent, place a regular phone call to the patient.'
        ],
        actionCta: {
          label: 'Call Patient Phone',
          actionType: 'NAVIGATE'
        }
      }
    };
  }

  // 1D. Template Parameter Mismatch (132000, 132001)
  if (metaCodeNum === 132000 || metaCodeNum === 132001 || /template.*param|variable/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Missing Message Details',
        plainExplanation: 'The selected WhatsApp template requires specific details (such as Patient Name or Appointment Time) that were left blank.',
        operationalImpact: 'This template message could not be sent because Meta requires all placeholders to be populated.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Review the required fields in the template composer.',
          'Fill in the patient name or appointment details.',
          'Resend the message.'
        ],
        actionCta: {
          label: 'Review Template Fields',
          actionType: 'OPEN_TEMPLATES'
        }
      }
    };
  }

  // 1E. Sending Speed / Tier Rate Limit (131056)
  if (metaCodeNum === 131056 || /rate.*limit|throughput/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Daily Sending Speed Reached',
        plainExplanation: 'Meta restricts newly created WhatsApp business accounts to 250 conversations per 24-hour period. This daily quota resets at midnight.',
        operationalImpact: 'Remaining scheduled broadcast messages are paused until midnight to protect account reputation.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Scheduled messages will resume automatically after midnight.',
          'Maintain a high response quality rating for 7 days to trigger Meta automatic upgrade to 1,000 messages/day.'
        ],
        actionCta: {
          label: 'View WhatsApp Health',
          route: 'connectors',
          actionType: 'NAVIGATE'
        }
      }
    };
  }

  // 1F. Marketing Message Recipient Suppression or MM API Opt-In (131049, 131063, 131066)
  if (metaCodeNum === 131049 || metaCodeNum === 131066) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Marketing Message Temporarily Held by Meta',
        plainExplanation: 'Meta held this promotional template for this single contact due to ecosystem frequency caps, recipient engagement signals, or bid thresholds. Your WhatsApp number remains connected.',
        operationalImpact: 'Only this promotional send was skipped. Utility reminders, OTPs, and 24-hour chat replies continue normally.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Do not resend the same promotional template immediately to this customer.',
          'Check template quality and engagement ratings inside Meta WhatsApp Manager.',
          'Wait until the customer initiates a reply or reduce promotional broadcast frequency.'
        ],
        actionCta: {
          label: 'Open Meta WhatsApp Manager',
          url: 'https://business.facebook.com/wa/manage/message-templates/',
          actionType: 'OPEN_TEMPLATES'
        }
      }
    };
  }

  if (metaCodeNum === 131063 || /131063|marketing_messages.*not eligible/i.test(rawMessage)) {
    technical.upstreamProvider = 'meta';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Marketing Messages API Not Enabled Yet',
        plainExplanation: 'Your WhatsApp Business Account has not completed opt-in or eligibility approval for the dedicated Marketing Messages route.',
        operationalImpact: 'Promotional templates routed to Marketing Messages are paused until eligibility is active.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Turn off the Marketing Messages API toggle in Channel Settings to send via standard Cloud API, or enable eligibility in Meta Business Manager.'
        ],
        actionCta: {
          label: 'Check Channel Settings',
          route: 'connectors',
          actionType: 'NAVIGATE'
        }
      }
    };
  }

  // ── 2. WALLET & PAYMENT ERRORS ─────────────────────────────────────────────
  if (/insufficient.*wallet|wallet.*balance|low.*funds/i.test(rawMessage) || rawCode === 'WALLET_INSUFFICIENT_FUNDS') {
    technical.upstreamProvider = 'internal';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Practice Wallet Balance Low',
        plainExplanation: 'Your practice wallet balance is below the minimum required to initiate this broadcast campaign or utility message.',
        operationalImpact: 'Outbound campaigns are on hold until wallet recharge is confirmed.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Open your Practice Wallet settings.',
          'Add funds using UPI, Card, or Net Banking.',
          'Once credited, re-launch your broadcast campaign with one tap.'
        ],
        actionCta: {
          label: 'Recharge Practice Wallet',
          actionType: 'RECHARGE_WALLET'
        }
      }
    };
  }

  // ── 3. DATABASE DUPLICATE RECORD ERRORS (MongoDB E11000) ───────────────────
  if (/E11000|duplicate key/i.test(rawMessage) || rawCode === 11000 || rawCode === 'E11000') {
    technical.upstreamProvider = 'mongo';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Patient Record Already Exists',
        plainExplanation: 'Another patient record is already registered in your clinic with this exact phone number or email address.',
        operationalImpact: 'A duplicate profile was prevented to keep patient clinical records unified and safe.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Search for this phone number in your Patients directory.',
          'Open the existing patient chart to schedule an appointment or add clinical notes.',
          'If this is a family member sharing a phone number, update the name on the existing file.'
        ],
        actionCta: {
          label: 'Search Existing Patients',
          actionType: 'NAVIGATE',
          route: 'patients'
        }
      }
    };
  }

  // ── 4. AUTHENTICATION & SESSION EXPIRATION ──────────────────────────────────
  if (/jwt expired|invalid token|unauthorized|session expired/i.test(rawMessage) || httpStatus === 401) {
    technical.upstreamProvider = 'internal';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Session Timed Out',
        plainExplanation: 'For the safety of clinic patient data, your session has safely expired after a period of inactivity.',
        operationalImpact: 'Access to patient data requires signing in again.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Log in again with your email and password.',
          'You will be returned to your active page immediately.'
        ],
        actionCta: {
          label: 'Log In Again',
          actionType: 'NAVIGATE',
          route: 'auth'
        }
      }
    };
  }

  // ── 5. MEDIA & FILE ATTACHMENT ERRORS ──────────────────────────────────────
  if (/file too large|LIMIT_FILE_SIZE|media.*unsupported/i.test(rawMessage)) {
    technical.upstreamProvider = 'internal';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Attachment Too Large',
        plainExplanation: 'WhatsApp allows images up to 5 MB and clinical PDF documents up to 16 MB. The selected file exceeds these limits.',
        operationalImpact: 'The file could not be attached to the message.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Select an image under 5 MB or compress the dental X-ray/photo.',
          'Ensure the document is in standard PDF, JPEG, or PNG format.',
          'Attach the compressed file and resend.'
        ],
        actionCta: {
          label: 'Select Another File',
          actionType: 'RETRY_ACTION'
        }
      }
    };
  }

  // ── 6. CIRCUIT BREAKER SAFETY ENGAGED ──────────────────────────────────────
  if (/circuit.*breaker/i.test(rawMessage) || rawCode === 'CIRCUIT_BREAKER_TRIPPED') {
    technical.upstreamProvider = 'internal';
    return {
      technical,
      clientResolution: {
        friendlyTitle: 'Messaging Safety Pause Activated',
        plainExplanation: 'Our automated safety monitor temporarily paused outbound messages to protect your WhatsApp Business number from spam penalties.',
        operationalImpact: 'Outbound sending is paused for 5 minutes. Inbound messages continue to be received without issue.',
        incidentReferenceCode: incidentRef,
        actionSteps: [
          'Wait 5 minutes for the safety cooldown window to finish.',
          'Tap "Test Channel Status" in Connectors to verify your number health.',
          'Resume sending once the status badge shows Green.'
        ],
        actionCta: {
          label: 'Test Channel Status',
          actionType: 'RETRY_CHANNEL',
          route: 'connectors'
        }
      }
    };
  }

  // ── 7. UNIVERSAL SAFE FALLBACK (Zero Jargon Guarantee) ─────────────────────
  return {
    technical,
    clientResolution: {
      friendlyTitle: 'Temporary System Hiccup',
      plainExplanation: 'A momentary processing delay occurred while completing this action. Your clinic records are completely safe, and our automated monitor has noted the occurrence.',
      operationalImpact: 'This specific action could not be finalized right now. Existing patient records remain untouched.',
      incidentReferenceCode: incidentRef,
      actionSteps: [
        'Wait 5 to 10 seconds.',
        'Tap "Try Again" below to retry the action.',
        `If the issue continues, share ${incidentRef} with clinic support.`
      ],
      actionCta: {
        label: 'Try Again',
        actionType: 'RETRY_ACTION'
      }
    }
  };
}
