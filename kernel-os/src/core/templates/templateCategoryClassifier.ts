import { ITemplateComponent, ITemplateInteractiveOption, TemplateCategory } from './MetaTemplate';

export interface ICategoryIntentResult {
  recommendedCategory: TemplateCategory;
  confidence: number;
  reasons: string[];
  matchedTriggers: string[];
  willLikelyReclassifyToMarketing: boolean;
  warningMessage: string | null;
}

export interface IDualFormatTemplateResult {
  plainTextBody: string;
  plainTextMenuPreview: string;
  interactiveOptions: ITemplateInteractiveOption[];
}

const AUTH_TRIGGERS = [
  /\b(?:otp|one[- ]time\s*passcode|verification\s*code|security\s*code|passcode|login\s*code)\b/i,
  /\bnever\s*share\s*(?:this|your)?\s*code\b/i,
];

const PROMO_TRIGGERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:\d+%\s*off|discount|coupon|promo(?:\s*code)?|voucher)\b/i, label: 'promotional discount/coupon' },
  { pattern: /\b(?:special\s+offer|exclusive\s+offer|festive\s+offer|limited\s+time|flash\s+sale|deal|courtesy\s+savings)\b/i, label: 'commercial offer copy' },
  { pattern: /\b(?:shop\s+now|buy\s+now|claim\s+(?:now|your|offer|package)|book\s+now)\b/i, label: 'promotional CTA' },
  { pattern: /\b(?:free\s+(?:gift|trial|sample|consultation|upgrade)|bonus|referral\s+reward)\b/i, label: 'freebie/incentive phrasing' },
  { pattern: /\b(?:we\s+miss\s+you|haven't\s+seen\s+you|come\s+back|renewal\s+offer|privilege)\b/i, label: 're-engagement/upsell phrasing' },
];

const REVIEW_SURVEY_TRIGGERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:google\s*review|leave\s+a\s+review|quick\s+review|share\s+your\s+review|rate\s+us|rate\s+your)\b/i, label: 'review solicitation' },
  { pattern: /\b(?:feedback\s*(?:survey|link)?|how\s+was\s+your\s+(?:experience|visit)|share\s+your\s+experience)\b/i, label: 'feedback/survey CTA' },
  { pattern: /g\.page\/r\/|review\s+here/i, label: 'review URL link' },
];

const UTILITY_TRIGGERS: RegExp[] = [
  /\b(?:booking|appointment|reservation|follow-?up)\b/i,
  /\b(?:confirmed|fixed\s+on|scheduled|starts\s+in|reminder|reschedule|cancel|completed)\b/i,
  /\b(?:reply\s+yes|yes\s+to\s+confirm|receipt|invoice|payment\s+(?:received|confirmed))\b/i,
];

/**
 * Classifies template copy against Meta WhatsApp Cloud API Utility vs Marketing vs Authentication guidelines
 * and warns beforehand when a Utility request contains triggers likely to be reclassified as Marketing by Meta.
 */
export function classifyTemplateCategoryIntent(input: {
  name?: string;
  headerText?: string;
  bodyText: string;
  footerText?: string;
  buttons?: Array<{ type: string; text: string; url?: string }>;
  requestedCategory?: TemplateCategory;
}): ICategoryIntentResult {
  const buttonsText = (input.buttons || [])
    .map((b) => [b.text, b.url].filter(Boolean).join(' '))
    .join(' ');
  const combined = [input.headerText, input.bodyText, input.footerText, buttonsText]
    .filter(Boolean)
    .join('\n')
    .trim();

  const hasCopyCodeBtn = (input.buttons || []).some((b) => b.type === 'COPY_CODE');
  if (hasCopyCodeBtn || AUTH_TRIGGERS.some((rx) => rx.test(combined))) {
    return {
      recommendedCategory: 'AUTHENTICATION',
      confidence: 0.96,
      reasons: ['Contains OTP / verification passcode semantics'],
      matchedTriggers: ['OTP / verification code'],
      willLikelyReclassifyToMarketing: false,
      warningMessage: null,
    };
  }

  const matchedTriggers: string[] = [];
  for (const { pattern, label } of PROMO_TRIGGERS) {
    if (pattern.test(combined)) matchedTriggers.push(label);
  }
  for (const { pattern, label } of REVIEW_SURVEY_TRIGGERS) {
    if (pattern.test(combined)) matchedTriggers.push(label);
  }

  const utilityMatches = UTILITY_TRIGGERS.filter((rx) => rx.test(combined)).length;

  let recommendedCategory: TemplateCategory = 'UTILITY';
  let confidence = 0.86;
  const reasons: string[] = [];

  if (matchedTriggers.length > 0) {
    recommendedCategory = 'MARKETING';
    confidence = Math.min(0.98, 0.78 + matchedTriggers.length * 0.08);
    reasons.push(
      `Contains Meta Marketing triggers (${matchedTriggers.join(', ')}). Meta enforces MARKETING classification for promotional offers, incentives, upsells, and review/survey links.`
    );
  } else if (utilityMatches >= 2) {
    recommendedCategory = 'UTILITY';
    confidence = 0.93;
    reasons.push('Transactional / appointment lifecycle copy with zero promotional or survey CTAs.');
  } else if (utilityMatches === 1) {
    recommendedCategory = 'UTILITY';
    confidence = 0.75;
    reasons.push('Appears transactional; verify wording references a specific user booking or receipt.');
  } else {
    recommendedCategory = 'MARKETING';
    confidence = 0.72;
    reasons.push('General engagement copy without explicit transactional booking or receipt context defaults to MARKETING under Meta review.');
  }

  const requested = input.requestedCategory;
  const willLikelyReclassifyToMarketing =
    requested === 'UTILITY' && recommendedCategory === 'MARKETING';

  const warningMessage = willLikelyReclassifyToMarketing
    ? `Meta Category Reclassification Alert: Submitted as UTILITY, but detected ${matchedTriggers.length > 0 ? matchedTriggers.join(' + ') : 'non-transactional phrasing'}. Meta will likely reclassify or reject this template as MARKETING.`
    : requested === 'MARKETING' && recommendedCategory === 'UTILITY'
    ? 'Tip: This message is purely transactional and qualifies for lower-cost UTILITY approval if kept free of promotional text.'
    : null;

  return {
    recommendedCategory,
    confidence,
    reasons,
    matchedTriggers,
    willLikelyReclassifyToMarketing,
    warningMessage,
  };
}

/**
 * Derives a deterministic semantic actionId for Meta Quick Reply buttons & open-window numeric replies.
 */
export function resolveSemanticActionId(label: string, index: number): string {
  const lower = (label || '').trim().toLowerCase();
  if (/\b(?:yes|confirm|confirmed)\b/.test(lower)) return 'confirm_appointment';
  if (/resched|change\s+time|new\s+slot/.test(lower)) return 'reschedule_appointment';
  if (/cancel/.test(lower)) return 'cancel_appointment';
  if (/\b(?:loved|great|excellent|happy)\b/.test(lower)) return 'feedback_positive';
  if (/\b(?:feedback|improve|issue)\b/.test(lower)) return 'share_feedback';
  if (/\b(?:care|aftercare|instruction)\b/.test(lower)) return 'post_care_instructions';
  if (/\b(?:desk|support|call|agent|help)\b/.test(lower)) return 'contact_desk';
  const slug = lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return slug || `option_${index}`;
}

/**
 * Substitutes {{1}}, {{2}}, ... template parameters into plain-text body/menu strings.
 */
export function renderPlainTextWithParams(templateText: string, params: string[] = []): string {
  let rendered = templateText || '';
  params.forEach((param, idx) => {
    const token = `\\{\\{${idx + 1}\\}\\}`;
    rendered = rendered.replace(new RegExp(token, 'g'), param ?? '');
  });
  return rendered;
}

/**
 * Appends "Press 1 for [Option A]\nPress 2 for [Option B]" to an open-window plain-text message
 * without duplicating if already present.
 */
export function formatNumberedPlainTextMenu(
  bodyText: string,
  options: Array<{ index: number; label: string }>
): string {
  const cleanBody = (bodyText || '').trim();
  if (!options || options.length === 0) return cleanBody;
  if (/Press\s+1\s+for\s+/i.test(cleanBody)) return cleanBody;

  const lines = options
    .filter((o) => o.index > 0 && o.label.trim().length > 0)
    .map((o) => `Press ${o.index} for ${o.label.trim()}`);

  if (lines.length === 0) return cleanBody;
  return cleanBody ? `${cleanBody}\n\n${lines.join('\n')}` : lines.join('\n');
}

/**
 * Builds both:
 * 1) `plainTextBody` (clean copy without native button objects)
 * 2) `interactiveOptions` (mapped quick replies & URL/phone actions)
 * 3) `plainTextMenuPreview` (numbered "Press 1 for ..." menu ready for free open-window dispatch)
 */
export function buildDualFormatTemplate(
  components: ITemplateComponent[] = []
): IDualFormatTemplateResult {
  const headerComp = components.find((c) => c.type === 'HEADER');
  const bodyComp = components.find((c) => c.type === 'BODY');
  const footerComp = components.find((c) => c.type === 'FOOTER');
  const buttonsComp = components.find((c) => c.type === 'BUTTONS');

  const sections: string[] = [];
  if (headerComp?.format === 'TEXT' && headerComp.text?.trim()) {
    sections.push(`*${headerComp.text.trim()}*`);
  }
  if (bodyComp?.text?.trim()) {
    sections.push(bodyComp.text.trim());
  }
  if (footerComp?.text?.trim()) {
    sections.push(footerComp.text.trim());
  }

  const plainTextBody = sections.join('\n\n');
  const interactiveOptions: ITemplateInteractiveOption[] = [];
  const quickReplyMenu: Array<{ index: number; label: string }> = [];
  const linkLines: string[] = [];

  let quickIdx = 1;
  for (const btn of buttonsComp?.buttons || []) {
    const btnType = (btn.type || 'QUICK_REPLY').toUpperCase() as ITemplateInteractiveOption['type'];
    const label = (btn.text || '').trim();
    if (!label) continue;

    if (btnType === 'QUICK_REPLY') {
      const idx = quickIdx++;
      const actionId = resolveSemanticActionId(label, idx);
      interactiveOptions.push({
        index: idx,
        type: 'QUICK_REPLY',
        label,
        actionId,
      });
      quickReplyMenu.push({ index: idx, label });
    } else if (btnType === 'URL') {
      interactiveOptions.push({
        index: 0,
        type: 'URL',
        label,
        actionId: resolveSemanticActionId(label, 0),
        url: btn.url,
      });
      if (btn.url && !plainTextBody.includes(btn.url)) {
        linkLines.push(`${label}: ${btn.url}`);
      }
    } else if (btnType === 'PHONE_NUMBER') {
      interactiveOptions.push({
        index: 0,
        type: 'PHONE_NUMBER',
        label,
        actionId: resolveSemanticActionId(label, 0),
        phoneNumber: btn.phone_number,
      });
      if (btn.phone_number) {
        linkLines.push(`${label}: ${btn.phone_number}`);
      }
    } else {
      interactiveOptions.push({
        index: 0,
        type: btnType,
        label,
        actionId: resolveSemanticActionId(label, 0),
      });
    }
  }

  let plainWithLinks = plainTextBody;
  if (linkLines.length > 0) {
    plainWithLinks = plainWithLinks
      ? `${plainWithLinks}\n\n${linkLines.join('\n')}`
      : linkLines.join('\n');
  }

  const plainTextMenuPreview = formatNumberedPlainTextMenu(plainWithLinks, quickReplyMenu);

  return {
    plainTextBody,
    plainTextMenuPreview,
    interactiveOptions,
  };
}

/**
 * Repeats and normalizes Meta Graph API template category reclassification responses or errors
 * so UI & audit logs show the exact Meta category notice verbatim.
 */
export function extractMetaCategoryErrorNotice(
  errOrResp: any,
  requestedCategory?: string
): {
  reclassified: boolean;
  finalCategory?: TemplateCategory;
  notice?: string;
  rawMetaMessage?: string;
} {
  if (!errOrResp) return { reclassified: false };

  // Case 1: Meta Graph API POST response succeeded, but Meta returned a reclassified category
  const returnedCat =
    typeof errOrResp?.category === 'string' ? (errOrResp.category.toUpperCase() as TemplateCategory) : undefined;
  if (returnedCat && requestedCategory && returnedCat !== requestedCategory.toUpperCase()) {
    const notice = `Meta reclassified template from ${requestedCategory.toUpperCase()} to ${returnedCat}.`;
    return {
      reclassified: true,
      finalCategory: returnedCat,
      notice,
      rawMetaMessage: notice,
    };
  }

  // Case 2: Axios / Graph API error object (e.g., error 100 / 2388072 / 2388073 category mismatch)
  const errObj = errOrResp?.response?.data?.error || errOrResp?.error || errOrResp;
  const code = errObj?.code;
  const subcode = errObj?.error_subcode;
  const rawMetaMessage = [errObj?.error_user_title, errObj?.error_user_msg, errObj?.message]
    .filter((s) => typeof s === 'string' && s.trim().length > 0)
    .join(' — ');

  if (!rawMetaMessage) return { reclassified: false };

  const mentionsCategoryShift =
    subcode === 2388072 ||
    subcode === 2388073 ||
    subcode === 2388091 ||
    /\b(?:reclassif|wrong category|marketing|utility)\b/i.test(rawMetaMessage);

  if (mentionsCategoryShift) {
    const toMarketing = /\bmarketing\b/i.test(rawMetaMessage) && requestedCategory?.toUpperCase() === 'UTILITY';
    const finalCategory: TemplateCategory | undefined = toMarketing
      ? 'MARKETING'
      : /\butility\b/i.test(rawMetaMessage) && requestedCategory?.toUpperCase() === 'MARKETING'
      ? 'UTILITY'
      : undefined;

    return {
      reclassified: true,
      finalCategory,
      notice: `Meta Response${code ? ` (${code}${subcode ? `/${subcode}` : ''})` : ''}: ${rawMetaMessage}`,
      rawMetaMessage,
    };
  }

  return {
    reclassified: false,
    notice: rawMetaMessage,
    rawMetaMessage,
  };
}
