import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import {
  toolDraftHouseholdNoteUpdate,
  toolDraftPickupAssignmentSuggestion,
  toolDraftTargetedReminder,
  toolGetAutomationsStatus,
  toolGetCeremonySchedule,
  toolGetHouseholdDetails,
  toolGetRsvpAndCateringSummary,
  toolListPendingHouseholds,
  toolListUnassignedArrivals,
  toolListUnassignedRooms,
  WeddingPipoActorScope,
  WeddingPipoDraftActionType,
} from './weddingPipoTools';
import { recordWeddingAiUsage } from '../../../wedding/models/WeddingAiUsageLedger';
import { getRsvpStatusLabel } from '../../../wedding/utils/weddingStatusCanonical';

export interface WeddingPipoSuggestedAction {
  label: string;
  subTab?: string;
  prompt?: string;
}

export interface WeddingPipoStagedConfirmation {
  confirmToken: string;
  actionType: WeddingPipoDraftActionType;
  title: string;
  summary: string;
  targetCount?: number;
  previewText?: string;
  expiresAt: string;
  details: Record<string, any>;
}

export interface WeddingPipoChatResponse {
  reply: string;
  provider: 'gemini_wedding_pipo' | 'mock_wedding_pipo';
  toolsUsed: string[];
  requiresConfirmation: boolean;
  stagedAction?: WeddingPipoStagedConfirmation | null;
  suggestedActions: WeddingPipoSuggestedAction[];
  dataPreview?: Record<string, any>;
}

function buildStagedConfirmationFromToolOutput(
  out: Record<string, any>
): WeddingPipoStagedConfirmation | null {
  if (!out?.staged || !out?.confirmToken) return null;
  return {
    confirmToken: String(out.confirmToken),
    actionType: out.actionType as WeddingPipoDraftActionType,
    title: String(out.title || 'Confirm Pipo Action'),
    summary: String(out.summary || ''),
    targetCount: typeof out.targetCount === 'number' ? out.targetCount : undefined,
    previewText: out.previewText ? String(out.previewText) : undefined,
    expiresAt: String(out.expiresAt || ''),
    details: out,
  };
}

function extractNoteComponents(message: string): { householdQuery: string; noteToAppend: string; deskTag?: string } {
  const clean = message.trim();
  const quotedMatch = clean.match(/["']([^"']{2,350})["']/);
  const forFamilyMatch = clean.match(
    /(?:for|on)\s+([A-Za-z0-9 &'.-]{2,50}?)(?::|,|\s+(?:saying|with|note|to|desk)\b|$)/i
  );
  const deskMatch = clean.match(/desk(?:\s*tag)?\s*(?:=|:|as)?\s*([A-Za-z0-9 _-]{2,30})/i);

  let noteToAppend = quotedMatch?.[1]?.trim() || '';
  if (!noteToAppend) {
    const colonSplit = clean.split(':');
    if (colonSplit.length > 1) {
      noteToAppend = colonSplit.slice(1).join(':').trim();
    } else {
      const sayingSplit = clean.match(/(?:saying|reading|text)\s+(.+)$/i);
      noteToAppend = sayingSplit?.[1]?.trim() || clean;
    }
  }

  return {
    householdQuery: forFamilyMatch?.[1]?.trim() || '',
    noteToAppend,
    deskTag: deskMatch?.[1]?.trim(),
  };
}

/**
 * Deterministic Wedding Copilot Provider backed by real MongoDB tools.
 * Used when `WEDDING_FORCE_MOCK_PIPO === 'true'`, in unit/stress suites,
 * or as a safe fallback when GEMINI_API_KEY is absent/unavailable.
 */
export class MockWeddingPipoProvider {
  async chat(scope: WeddingPipoActorScope, rawMessage: string): Promise<WeddingPipoChatResponse> {
    const msg = String(rawMessage || '').trim();
    const lower = msg.toLowerCase();
    const toolsUsed: string[] = [];

    // 1. Draft Pickup Assignment Suggestion
    if (
      /(draft|suggest|assign|put)\b.*\b(pickup|shuttle|vehicle|batch|arrival)\b|\bpickup assignment\b/i.test(
        lower
      ) &&
      !/(how many|list|unassigned|missing|who)\b.*\barrivals\b/i.test(lower)
    ) {
      if (!scope.canEdit || scope.actorRole === 'host') {
        const arrivals = await toolListUnassignedArrivals(scope);
        toolsUsed.push('listUnassignedArrivals');
        return {
          reply: `Read-only access: Hosts cannot assign pickup batches directly. Currently ${arrivals.unassignedCount} arrival(s) on your scope are awaiting pickup assignment.`,
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Pickups & Vehicles', subTab: 'pickups' }],
        };
      }
      const familyMatch = msg.match(/(?:for|assign)\s+([A-Za-z0-9 &'.-]{2,40})/i);
      try {
        const drafted = await toolDraftPickupAssignmentSuggestion(scope, {
          householdQuery: familyMatch?.[1]?.trim(),
        });
        toolsUsed.push('draftPickupAssignmentSuggestion');
        return {
          reply: `Draft ready (not yet saved): ${drafted.title} — ${drafted.summary}. Click Confirm to commit this stop.`,
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: true,
          stagedAction: buildStagedConfirmationFromToolOutput(drafted),
          suggestedActions: [{ label: 'Open Pickups & Vehicles', subTab: 'pickups' }],
        };
      } catch (err: any) {
        toolsUsed.push('listUnassignedArrivals');
        return {
          reply: err?.message || 'Could not draft a pickup assignment right now.',
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Pickups & Vehicles', subTab: 'pickups' }],
        };
      }
    }

    // 2. Draft Household Dossier Note
    if (/(add|save|append|update)\s+(?:a\s+)?(?:dossier\s+)?note\b/i.test(lower)) {
      if (!scope.canEdit || scope.actorRole === 'host') {
        return {
          reply: 'Read-only access: only Planners with edit access can write household dossier notes.',
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'View Households', subTab: 'households' }],
        };
      }
      const parsed = extractNoteComponents(msg);
      if (!parsed.householdQuery) {
        return {
          reply: 'Please include the family name (for example: Add note for Kapoor Family: "Arriving with elderly parents").',
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Households', subTab: 'households' }],
        };
      }
      try {
        const drafted = await toolDraftHouseholdNoteUpdate(scope, parsed);
        toolsUsed.push('draftHouseholdNoteUpdate');
        return {
          reply: `Ready to save internal note on ${drafted.householdName}: "${drafted.previewText}". Confirm below to save.`,
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: true,
          stagedAction: buildStagedConfirmationFromToolOutput(drafted),
          suggestedActions: [{ label: 'Open Households', subTab: 'households' }],
        };
      } catch (err: any) {
        return {
          reply: err?.message || 'Could not match that household to draft a note.',
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Households', subTab: 'households' }],
        };
      }
    }

    // 3. Draft Targeted WhatsApp Reminder
    if (
      /(draft|prepare|send|nudge|chase|remind)\b.*\b(reminder|whatsapp|pending|maybe|family|families|rsvp)\b/i.test(
        lower
      ) &&
      !/(list|show|who|count|how many)\b.*\bpending\b/i.test(lower)
    ) {
      if (!scope.canEdit || scope.actorRole === 'host') {
        const pending = await toolListPendingHouseholds(scope);
        toolsUsed.push('listPendingHouseholds');
        return {
          reply: `Read-only access: only Planners with edit permission can queue WhatsApp reminders. There are ${pending.totalCount} pending households in your scope.`,
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Households', subTab: 'households' }],
        };
      }
      const rsvpStatusFilter = /\ball\b/.test(lower)
        ? 'all'
        : 'pending';
      const drafted = await toolDraftTargetedReminder(scope, { rsvpStatusFilter });
      toolsUsed.push('draftTargetedReminder');
      return {
        reply: `Preview ready (no WhatsApp message sent yet): ${drafted.householdCount} eligible family(ies) (${drafted.targetCount} phone(s)). Review and confirm to dispatch.`,
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: true,
        stagedAction: buildStagedConfirmationFromToolOutput(drafted),
        suggestedActions: [{ label: 'Open Broadcast', subTab: 'broadcast' }],
      };
    }

    // 4. Unassigned Arrivals
    if (/(unassigned|pending|missing)\s*(airport|train|arrival|pickup|shuttle|transport)|arrivals\b/i.test(lower)) {
      const arrivals = await toolListUnassignedArrivals(scope);
      toolsUsed.push('listUnassignedArrivals');
      const topList = arrivals.unassignedArrivals
        .slice(0, 5)
        .map((a) => `• ${a.householdName} (${a.memberName} · ${a.carrierCode || a.mode})`)
        .join('\n');
      return {
        reply:
          arrivals.unassignedCount === 0
            ? `All arriving guests requiring pickup are assigned! (${arrivals.availableBatches.length} arrival batch(es) tracked.)`
            : `${arrivals.unassignedCount} arriving guest leg(s) need pickup batch assignment across ${arrivals.availableBatches.length} vehicle batch(es):\n${topList}`,
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: false,
        suggestedActions: [
          { label: 'Open Pickups & Vehicles', subTab: 'pickups' },
          ...(scope.canEdit && scope.actorRole === 'planner' && arrivals.availableBatches.length > 0
            ? [{ label: 'Draft Pickup Assignment', prompt: 'Suggest pickup assignment for the next unassigned arrival' }]
            : []),
        ],
        dataPreview: arrivals,
      };
    }

    // 5. Unassigned Rooms / Accommodation
    if (/(room|hotel|suite|allot|stay|accommodation)\b/i.test(lower)) {
      const rooms = await toolListUnassignedRooms(scope);
      toolsUsed.push('listUnassignedRooms');
      const previewList = rooms.unassignedHouseholds
        .slice(0, 5)
        .map((h) => `• ${h.householdName} (${h.memberCount} pax)`)
        .join('\n');
      return {
        reply:
          `Rooms status: ${rooms.unassignedHouseholdsCount} stay-needing household(s) unassigned · ${rooms.inventory.availableCount} available, ${rooms.inventory.publishedCount} assigned, ${rooms.inventory.checkedInCount} checked in, ${rooms.inventory.maintenanceCount} maintenance.` +
          (previewList ? `\nPending rooms:\n${previewList}` : ''),
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: false,
        suggestedActions: [{ label: 'Open Rooms & Keys', subTab: 'rooms' }],
        dataPreview: rooms,
      };
    }

    // 6. Pending Households List
    if (/(pending|unconfirmed|not responded|awaiting)\b.*\b(family|families|household|guest|rsvp)\b|\bwho hasn't responded\b/i.test(lower)) {
      const pending = await toolListPendingHouseholds(scope);
      toolsUsed.push('listPendingHouseholds');
      const list = pending.households
        .slice(0, 6)
        .map((h) => `• ${h.householdName} (${h.side}, ${h.rsvpStatus}, ${h.billablePhoneCount} WA phones)`)
        .join('\n');
      return {
        reply:
          pending.totalCount === 0
            ? 'Zero pending households remaining in this scope!'
            : `${pending.totalCount} household(s) still pending/maybe/partial:\n${list}`,
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: false,
        suggestedActions: [
          { label: 'Open Households & CSV', subTab: 'households' },
          ...(scope.canEdit && scope.actorRole === 'planner' && pending.totalCount > 0
            ? [{ label: 'Draft RSVP Reminder', prompt: 'Draft WhatsApp reminder for pending households' }]
            : []),
        ],
        dataPreview: pending,
      };
    }

    // 7. Ceremonies & Schedule
    if (/(ceremon|schedule|timeline|haldi|mehendi|sangeet|pheras|reception|venue|delay)\b/i.test(lower)) {
      const schedule = await toolGetCeremonySchedule(scope);
      toolsUsed.push('getCeremonySchedule');
      const lines = schedule.ceremonies
        .slice(0, 6)
        .map((c) => `• ${c.title} [${c.state}${c.delayMinutes > 0 ? ` +${c.delayMinutes}m` : ''}] · ${c.effectiveVenue}`)
        .join('\n');
      return {
        reply:
          schedule.ceremonyCount === 0
            ? 'No ceremonies configured yet for this wedding.'
            : `${schedule.ceremonyCount} ceremony event(s) (${schedule.venueTimezone}):\n${lines}`,
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: false,
        suggestedActions: [
          { label: 'Open Ceremonies', subTab: 'ceremonies' },
          { label: 'Open Households & CSV', subTab: 'households' },
        ],
        dataPreview: schedule,
      };
    }

    // 8. Automations Status
    if (/(automation|cron|rule|quiet hours)\b/i.test(lower)) {
      const auto = await toolGetAutomationsStatus(scope);
      toolsUsed.push('getAutomationsStatus');
      return {
        reply: `Wedding Automations: ${auto.enabledCount}/${auto.totalRules} rule(s) active (${auto.pausedCount} paused).`,
        provider: 'mock_wedding_pipo',
        toolsUsed,
        requiresConfirmation: false,
        suggestedActions: [{ label: 'Open Automate', subTab: 'automation' }],
        dataPreview: auto,
      };
    }

    // 9. Explicit Household Lookup
    const lookupMatch = msg.match(/(?:find|lookup|check|details for|family|household)\s+([A-Za-z0-9 .'-]{2,40})/i);
    if (lookupMatch && !/(rsvp|catering|summary|status|wedding|count)\b/i.test(lookupMatch[1])) {
      const detail = await toolGetHouseholdDetails(scope, { queryText: lookupMatch[1].trim() });
      toolsUsed.push('getHouseholdDetails');
      if (detail.found && detail.household) {
        const h = detail.household;
        return {
          reply: `${h.salutation} ${h.householdName} (${h.side}${h.functionGroupLabel ? ` · ${h.functionGroupLabel}` : ''}): RSVP is ${getRsvpStatusLabel(h.rsvpStatus)}, ${h.members.length} member(s), ${h.billablePhoneCount} WA phone(s), Chat Mode: ${h.pipoChatMode === 'human' ? 'Human' : 'Pipo 24x7'}.`,
          provider: 'mock_wedding_pipo',
          toolsUsed,
          requiresConfirmation: false,
          suggestedActions: [{ label: 'Open Households & CSV', subTab: 'households' }],
          dataPreview: detail,
        };
      }
    }

    // 10. Default: RSVP & Catering Summary
    const summary = await toolGetRsvpAndCateringSummary(scope);
    toolsUsed.push('getRsvpAndCateringSummary');
    return {
      reply:
        `${summary.coupleNames} (${summary.venueCity}) — Households: ${summary.confirmedHouseholds}/${summary.householdsTotal} confirmed, ${(summary.pendingHouseholds || 0) + (summary.maybeHouseholds || 0)} pending, ${summary.declinedHouseholds} declined.\n` +
        `Attending Pax: ${summary.totalAttendingPax} total (Veg: ${summary.vegCount}, Jain: ${summary.jainCount}, Chauvihar: ${summary.chauviharCount}, Non-Veg: ${summary.nonVegCount}, Kids: ${summary.kidsCount}, Bar: ${summary.barGuestsCount}).`,
      provider: 'mock_wedding_pipo',
      toolsUsed,
      requiresConfirmation: false,
      suggestedActions: [
        { label: 'View Pending Families', prompt: 'List pending households yet to RSVP' },
        { label: 'Check Unassigned Rooms', subTab: 'rooms' },
        ...(scope.canEdit && scope.actorRole === 'planner'
          ? [{ label: 'Draft RSVP Nudge', prompt: 'Draft WhatsApp reminder for pending households' }]
          : []),
      ],
      dataPreview: summary,
    };
  }
}

const READ_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'getRsvpAndCateringSummary',
    description: 'Get live household RSVP counts, Function Group breakdown, attending pax, dietary counts (Veg, Jain, Chauvihar, Non-Veg), kids, bar, and per-ceremony breakdown.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'listPendingHouseholds',
    description: 'List pending or partial RSVP households with Function Group and billable WhatsApp phone counts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        side: { type: Type.STRING, description: 'Optional filter: bride or groom' },
        functionGroupId: {
          type: Type.STRING,
          description: 'Optional Function Group ID or label filter (use "__unassigned__" for unassigned families)',
        },
        limit: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'listUnassignedArrivals',
    description: 'List arriving guests needing airport/station pickup who do not yet have a TravelBatch assigned, plus available pickup batches.',
    parameters: {
      type: Type.OBJECT,
      properties: { limit: { type: Type.NUMBER } },
    },
  },
  {
    name: 'listUnassignedRooms',
    description: 'List stay-needing households without room assignments and current hotel room inventory counts.',
    parameters: {
      type: Type.OBJECT,
      properties: { limit: { type: Type.NUMBER } },
    },
  },
  {
    name: 'getCeremonySchedule',
    description: 'Get wedding ceremony timetable, venues, live states, delays, and dress codes in venue timezone.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'getAutomationsStatus',
    description: 'Get wedding WhatsApp automation rule states, quiet hours, and next scheduled runs.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'getHouseholdDetails',
    description: 'Look up a specific family/household (including Function Group, side, RSVP status, room) by name, member name, or last digits of phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING },
        queryText: { type: Type.STRING },
      },
    },
  },
];

const WRITE_DRAFT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'draftTargetedReminder',
    description: 'Draft (preview-only, NEVER sends immediately) a WhatsApp reminder for pending or specified households (optionally filtered by Function Group) and generate a confirm token.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        rsvpStatusFilter: { type: Type.STRING, enum: ['pending', 'all'] },
        side: { type: Type.STRING, enum: ['bride', 'groom'] },
        functionGroupId: {
          type: Type.STRING,
          description: 'Optional Function Group ID or label (use "__unassigned__" for unassigned families)',
        },
        messageTemplate: { type: Type.STRING },
        reasonSummary: { type: Type.STRING },
      },
    },
  },
  {
    name: 'draftHouseholdNoteUpdate',
    description: 'Draft (preview-only) saving an internal planner dossier note or desk tag onto a household.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdQuery: { type: Type.STRING },
        noteToAppend: { type: Type.STRING },
        deskTag: { type: Type.STRING },
      },
      required: ['householdQuery', 'noteToAppend'],
    },
  },
  {
    name: 'draftPickupAssignmentSuggestion',
    description: 'Draft (preview-only) assigning an unassigned arriving guest household to an arrival pickup vehicle batch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdQuery: { type: Type.STRING },
        batchId: { type: Type.STRING },
      },
    },
  },
];

async function executeWeddingCopilotToolCall(
  scope: WeddingPipoActorScope,
  toolName: string,
  args: Record<string, any>
): Promise<Record<string, any>> {
  switch (toolName) {
    case 'getRsvpAndCateringSummary':
      return toolGetRsvpAndCateringSummary(scope);
    case 'listPendingHouseholds':
      return toolListPendingHouseholds(scope, args as any);
    case 'listUnassignedArrivals':
      return toolListUnassignedArrivals(scope, args as any);
    case 'listUnassignedRooms':
      return toolListUnassignedRooms(scope, args as any);
    case 'getCeremonySchedule':
      return toolGetCeremonySchedule(scope);
    case 'getAutomationsStatus':
      return toolGetAutomationsStatus(scope);
    case 'getHouseholdDetails':
      return toolGetHouseholdDetails(scope, args as any);
    case 'draftTargetedReminder':
      return toolDraftTargetedReminder(scope, args as any);
    case 'draftHouseholdNoteUpdate':
      return toolDraftHouseholdNoteUpdate(scope, args as any);
    case 'draftPickupAssignmentSuggestion':
      return toolDraftPickupAssignmentSuggestion(scope, args as any);
    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

/**
 * Live Gemini Wedding Copilot using @google/genai function calling,
 * strictly scoped to one Wedding OS wedding with confirmation-gated write drafts.
 */
export class GeminiWeddingPipoProvider {
  private readonly fallback = new MockWeddingPipoProvider();

  async chat(
    scope: WeddingPipoActorScope,
    message: string,
    history: Array<{ role: 'user' | 'assistant'; text: string }> = []
  ): Promise<WeddingPipoChatResponse> {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      if (process.env.NODE_ENV === 'production' && process.env.WEDDING_FORCE_MOCK_PIPO !== 'true') {
        const err: any = new Error('GEMINI_API_KEY is not configured for Wedding Pipo AI.');
        err.status = 503;
        err.code = 'GEMINI_API_KEY_MISSING';
        throw err;
      }
      return this.fallback.chat(scope, message);
    }

    const model = (process.env.WEDDING_PIPO_MODEL || 'gemini-3.1-flash-lite').trim();
    const ai = new GoogleGenAI({ apiKey });
    const allowDraftTools = scope.canEdit && scope.actorRole === 'planner';
    const declarations = allowDraftTools
      ? [...READ_FUNCTION_DECLARATIONS, ...WRITE_DRAFT_FUNCTION_DECLARATIONS]
      : READ_FUNCTION_DECLARATIONS;

    const systemInstruction = [
      'You are Pipo, the Wedding Operations AI Copilot inside Tharo Wedding OS.',
      'Domain Rules: Speak ONLY in Indian wedding hospitality terms (households, ceremonies, Jain/Chauvihar/Veg catering, rooms, airport pickups, WhatsApp invites).',
      'NEVER fabricate counts or guest data—always call tools first and cite only real tool outputs.',
      allowDraftTools
        ? 'For write requests (reminders, household notes, pickup assignments), ONLY call a `draft*` preview tool and instruct the user to click Confirm. Never claim an action is already sent/saved until confirmed.'
        : 'You are in READ-ONLY mode for this user; never draft writes or modify wedding data.',
      scope.viewerHostSide
        ? `Strict Side Isolation is active: discuss ONLY ${scope.viewerHostSide} & shared ('both') families.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');

    const contents: any[] = [
      ...history.slice(-6).map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const toolsUsed: string[] = [];
    let stagedAction: WeddingPipoStagedConfirmation | null = null;

    try {
      for (let round = 0; round < 3; round++) {
        const resp = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 900,
            thinkingConfig: { thinkingBudget: 0 },
            tools: [{ functionDeclarations: declarations }],
          },
        });
        void recordWeddingAiUsage({
          agencyId: scope.agencyId || null,
          weddingId: scope.weddingId || null,
          feature: 'pipo_copilot',
          model,
          usageMetadata: (resp as any)?.usageMetadata,
        });

        const calls = (resp as any)?.functionCalls;
        if (!Array.isArray(calls) || calls.length === 0) {
          const replyText = String(resp.text || '').trim();
          if (!replyText) break;
          return {
            reply: replyText,
            provider: 'gemini_wedding_pipo',
            toolsUsed,
            requiresConfirmation: Boolean(stagedAction),
            stagedAction,
            suggestedActions: stagedAction
              ? [{ label: 'Open Households & CSV', subTab: 'households' }]
              : [
                  { label: 'RSVP & Catering', prompt: 'Summarize confirmed heads and Jain / Veg catering count' },
                  { label: 'Unassigned Arrivals', subTab: 'pickups' },
                ],
          };
        }

        const candidateContent = (resp as any)?.candidates?.[0]?.content;
        if (candidateContent) contents.push(candidateContent);

        const responseParts: any[] = [];
        for (const call of calls) {
          const fnName = String(call.name || '');
          const fnArgs = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
            string,
            any
          >;
          toolsUsed.push(fnName);
          let out: Record<string, any>;
          try {
            out = await executeWeddingCopilotToolCall(scope, fnName, fnArgs);
            const maybeStaged = buildStagedConfirmationFromToolOutput(out);
            if (maybeStaged) stagedAction = maybeStaged;
          } catch (toolErr: any) {
            out = { error: toolErr?.message || 'Tool execution error' };
          }
          responseParts.push({
            functionResponse: {
              name: fnName,
              response: out,
            },
          });
        }
        contents.push({ role: 'user', parts: responseParts });
      }
    } catch {
      return this.fallback.chat(scope, message);
    }

    return this.fallback.chat(scope, message);
  }
}

export async function runWeddingPipoCopilotChat(
  scope: WeddingPipoActorScope,
  message: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = []
): Promise<WeddingPipoChatResponse> {
  const forceMock = process.env.WEDDING_FORCE_MOCK_PIPO === 'true';
  if (forceMock) {
    return new MockWeddingPipoProvider().chat(scope, message);
  }
  const hasKey = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  if (!hasKey && process.env.NODE_ENV === 'production') {
    const err: any = new Error(
      'Pipo AI is temporarily unavailable because GEMINI_API_KEY is not configured.'
    );
    err.status = 503;
    err.code = 'GEMINI_API_KEY_MISSING';
    throw err;
  }
  if (!hasKey) {
    return new MockWeddingPipoProvider().chat(scope, message);
  }
  return new GeminiWeddingPipoProvider().chat(scope, message, history);
}
