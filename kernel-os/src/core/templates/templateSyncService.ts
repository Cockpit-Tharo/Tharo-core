import axios from 'axios';
import mongoose from 'mongoose';
import MetaTemplate, { IMetaTemplate, ITemplateComponent, TemplateCategory } from './MetaTemplate';
import Tenant, { ITenant, isSmallSeedMode, DemoOsVertical } from '../tenant/Tenant';
import Snippet from '../messaging/Snippet';
import {
  buildDualFormatTemplate,
  classifyTemplateCategoryIntent,
  extractMetaCategoryErrorNotice,
} from './templateCategoryClassifier';
import {
  SALON_FIXED_TEMPLATES,
  SALON_TEMPLATE_BY_NAME,
  SALON_TEMPLATE_LIBRARY,
  ISalonTemplateLibraryEntry,
  SalonLibraryPack,
} from './salonTemplateLibrary';
import { executeWithMetaBackoff } from '../resilience/circuitBreaker';
import { acquireLock, releaseLock, cacheGet, cacheSet } from '../resilience/redisClient';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { systemLogService } from '../logging';
import { resolveChannelAccessToken } from '../security/secretCrypto';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;
const META_LIBRARY_MEMORY_CACHE = new Map<string, { expiresAt: number; data: any[] }>();
let metaTemplateWabaMigrationCompleted = false;

/**
 * Idempotent P0.3 migration:
 * 1) Backfills missing `wabaId` on legacy MetaTemplate docs from the tenant's channel.
 * 2) Explicitly drops the legacy `{ tenantId: 1, name: 1, language: 1 }` unique index.
 * 3) Ensures the new `{ tenantId: 1, wabaId: 1, name: 1, language: 1 }` unique index exists.
 */
export async function ensureMetaTemplateWabaIndexMigration(options: { force?: boolean } = {}): Promise<{
  backfilled: number;
  droppedLegacyIndexes: string[];
  ensuredWabaIndex: boolean;
}> {
  if (metaTemplateWabaMigrationCompleted && !options.force) {
    return { backfilled: 0, droppedLegacyIndexes: [], ensuredWabaIndex: false };
  }
  if (mongoose.connection.readyState !== 1) {
    return { backfilled: 0, droppedLegacyIndexes: [], ensuredWabaIndex: false };
  }

  let backfilled = 0;
  const droppedLegacyIndexes: string[] = [];

  try {
    const missingWabaDocs = await MetaTemplate.find({
      $or: [{ wabaId: { $exists: false } }, { wabaId: null }, { wabaId: '' }],
    })
      .select('_id tenantId')
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();

    if (missingWabaDocs.length > 0) {
      const tenantIds = Array.from(new Set(missingWabaDocs.map((d: any) => String(d.tenantId)).filter(Boolean)));
      const tenants = await Tenant.find({ _id: { $in: tenantIds } })
        .select('_id channels')
        .lean();
      const tenantWabaMap = new Map<string, string>();
      for (const t of tenants as any[]) {
        const ch = (t.channels || []).find((c: any) => isLiveMetaChannel(c)) || (t.channels || [])[0];
        tenantWabaMap.set(String(t._id), ch?.wabaId || 'waba_mock_001');
      }
      for (const doc of missingWabaDocs as any[]) {
        const fallbackWaba = tenantWabaMap.get(String(doc.tenantId)) || 'waba_mock_001';
        await MetaTemplate.updateOne(
          { _id: doc._id },
          { $set: { wabaId: fallbackWaba } },
          { controlPlaneBypass: true } as any
        );
        backfilled++;
      }
    }

    const col = MetaTemplate.collection;
    let existingIndexes: any[] = [];
    try {
      existingIndexes = await col.indexes();
    } catch (idxErr: any) {
      if (idxErr?.codeName !== 'NamespaceNotFound' && idxErr?.code !== 26) {
        throw idxErr;
      }
    }

    for (const idx of existingIndexes) {
      const keys = Object.keys(idx?.key || {});
      const isLegacyUnique =
        idx?.unique === true &&
        keys.length === 3 &&
        keys[0] === 'tenantId' &&
        keys[1] === 'name' &&
        keys[2] === 'language' &&
        !idx.key?.wabaId;
      if (isLegacyUnique && idx.name) {
        try {
          await col.dropIndex(idx.name);
          droppedLegacyIndexes.push(idx.name);
        } catch (dropErr: any) {
          if (dropErr?.codeName !== 'IndexNotFound' && dropErr?.code !== 27) {
            console.warn(`[MetaTemplate Migration] Could not drop legacy index ${idx.name}:`, dropErr?.message || dropErr);
          }
        }
      }
    }

    await col.createIndex({ tenantId: 1, wabaId: 1, name: 1, language: 1 }, { unique: true, background: true });
    metaTemplateWabaMigrationCompleted = true;
    if (backfilled > 0 || droppedLegacyIndexes.length > 0) {
      console.log(
        `[MetaTemplate Migration] Backfilled=${backfilled}, Dropped legacy indexes=[${droppedLegacyIndexes.join(', ')}], Unique WABA index active.`
      );
    }
    return { backfilled, droppedLegacyIndexes, ensuredWabaIndex: true };
  } catch (err: any) {
    console.warn('[MetaTemplate Migration] Non-fatal warning:', err?.message || err);
    return { backfilled, droppedLegacyIndexes, ensuredWabaIndex: false };
  }
}

/**
 * Extracts the number of unique {{N}} variables in a template body text.
 */
function countBodyVariables(text: string): number {
  const matches = text.match(/\{\{\d+\}\}/g);
  return matches ? new Set(matches).size : 0;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isLiveMetaChannel(channel?: { wabaId?: string; accessToken?: string }): boolean {
  const token = resolveChannelAccessToken(channel);
  if (!channel?.wabaId || !token) return false;
  if (channel.wabaId.startsWith('waba_mock')) return false;
  if (token.includes('Demo') || token.startsWith('mock_')) return false;
  return true;
}

function ensureTemplateExamples(components: ITemplateComponent[] = []): ITemplateComponent[] {
  return components.map((comp) => {
    if (comp.type !== 'BODY' || !comp.text) return comp;
    const varCount = countBodyVariables(comp.text);
    if (varCount === 0 || comp.example?.body_text?.length) return comp;
    const sampleRow = Array.from({ length: varCount }, (_, idx) => `Sample Value ${idx + 1}`);
    return {
      ...comp,
      example: { body_text: [sampleRow] },
    };
  });
}

function computeTemplateDerivedFields(
  components: ITemplateComponent[] = [],
  requestedCategory?: TemplateCategory
) {
  const normalizedComponents = ensureTemplateExamples(components);
  const bodyComponent = normalizedComponents.find((c) => c.type === 'BODY');
  const headerComponent = normalizedComponents.find((c) => c.type === 'HEADER');
  const footerComponent = normalizedComponents.find((c) => c.type === 'FOOTER');
  const buttonsComponent = normalizedComponents.find((c) => c.type === 'BUTTONS');

  const dual = buildDualFormatTemplate(normalizedComponents);
  const intentAnalysis = classifyTemplateCategoryIntent({
    headerText: headerComponent?.text,
    bodyText: bodyComponent?.text || '',
    footerText: footerComponent?.text,
    buttons: (buttonsComponent?.buttons || []).map((b) => ({ type: b.type, text: b.text || '' })),
    requestedCategory,
  });

  return {
    components: normalizedComponents,
    bodyVariableCount: bodyComponent?.text ? countBodyVariables(bodyComponent.text) : 0,
    headerType: headerComponent?.format,
    hasButtons: Boolean(buttonsComponent?.buttons?.length),
    plainTextBody: dual.plainTextBody,
    plainTextMenuPreview: dual.plainTextMenuPreview,
    interactiveOptions: dual.interactiveOptions,
    intentAnalysis,
  };
}

function expandTemplateLanguageVariants(language?: string): string[] {
  const clean = String(language || 'en').trim() || 'en';
  if (clean === 'en' || clean === 'en_US') {
    return ['en', 'en_US'];
  }
  return [clean];
}

async function upsertDualSnippetFromTemplate(params: {
  tenantId: string | mongoose.Types.ObjectId;
  name: string;
  title: string;
  content: string;
  category: string;
}) {
  if (!params.content.trim()) return;
  await Snippet.findOneAndUpdate(
    { tenantId: params.tenantId, code: params.name },
    {
      $set: {
        tenantId: params.tenantId,
        code: params.name,
        title: params.title,
        content: params.content,
        category: params.category || 'General',
      },
    },
    { upsert: true }
  );
}

/**
 * Syncs all approved templates for a specific tenant from Meta's Graph API.
 * Should be called on tenant onboarding and daily via cron ticker.
 */
export async function syncTenantTemplates(
  tenantId: string,
  activeVertical?: DemoOsVertical
): Promise<{ synced: number; errors: number; warnings: string[] }> {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new Error(`Tenant ${tenantId} not found.`);

  let totalSynced = 0;
  let totalErrors = 0;
  const warnings: string[] = [];

  // Each channel may belong to a different WABA : deduplicate strictly by wabaId string
  const wabaMap = new Map<string, { wabaId: string; accessToken: string }>();
  for (const ch of tenant.channels || []) {
    if (!ch?.wabaId || !isLiveMetaChannel(ch)) continue;
    if (!wabaMap.has(ch.wabaId)) {
      wabaMap.set(ch.wabaId, { wabaId: ch.wabaId, accessToken: resolveChannelAccessToken(ch) });
    }
  }
  const uniqueWabas = Array.from(wabaMap.values());

  const upsertSyncedTemplate = async (tpl: any, wabaId: string) => {
    const langVariants = expandTemplateLanguageVariants(tpl.language);
    const existingTpl = await MetaTemplate.findOne({
      tenantId,
      wabaId,
      name: tpl.name,
      language: { $in: langVariants },
    })
      .select('status category language')
      .lean();

    const derived = computeTemplateDerivedFields(
      tpl.components || [],
      tpl.category as TemplateCategory
    );

    const rawQuality = String(tpl.quality_score?.score || tpl.quality_score || '').toUpperCase();
    const qualityScore = ['GREEN', 'YELLOW', 'RED'].includes(rawQuality)
      ? (rawQuality as 'GREEN' | 'YELLOW' | 'RED')
      : 'UNKNOWN';

    const updateDoc: Record<string, any> = {
      $set: {
        tenantId,
        wabaId,
        metaTemplateId: tpl.id,
        name: tpl.name,
        language: tpl.language,
        category: tpl.category,
        ...(tpl.previous_category ? { previousCategory: tpl.previous_category } : {}),
        ...(tpl.library_template_name ? { libraryTemplateName: tpl.library_template_name } : {}),
        status: tpl.status,
        qualityScore,
        components: derived.components,
        bodyVariableCount: derived.bodyVariableCount,
        headerType: derived.headerType,
        hasButtons: derived.hasButtons,
        plainTextBody: derived.plainTextBody,
        plainTextMenuPreview: derived.plainTextMenuPreview,
        interactiveOptions: derived.interactiveOptions,
        detectedIntentCategory: derived.intentAnalysis.recommendedCategory,
        metaSubmissionStatus:
          tpl.status === 'APPROVED'
            ? 'approved'
            : tpl.status === 'REJECTED'
            ? 'rejected'
            : 'submitted',
        rejectionReason: tpl.rejected_reason,
        syncedAt: new Date()
      }
    };

    // Preserve existing vertical on stored templates; stamp active vertical on newly discovered ones
    if (activeVertical) {
      updateDoc.$setOnInsert = { vertical: activeVertical };
    }

    const targetLang = existingTpl?.language || tpl.language || 'en';
    const updatedDoc = await MetaTemplate.findOneAndUpdate(
      { tenantId, wabaId, name: tpl.name, language: targetLang },
      updateDoc,
      { upsert: true, new: true }
    );

    totalSynced++;

    const tenantIdStr = tenantId.toString();
    if (existingTpl && existingTpl.status !== tpl.status) {
      broadcastRealtimeEvent(tenantIdStr, 'template:status_updated', {
        templateId: updatedDoc?._id?.toString(),
        name: tpl.name,
        language: tpl.language,
        status: tpl.status,
        previousStatus: existingTpl.status,
        qualityScore,
      });
    }
    if (existingTpl && existingTpl.category !== tpl.category) {
      broadcastRealtimeEvent(tenantIdStr, 'template:category_updated', {
        templateId: updatedDoc?._id?.toString(),
        name: tpl.name,
        language: tpl.language,
        category: tpl.category,
        previousCategory: existingTpl.category,
      });
    }

    if (tpl.status === 'APPROVED' && (derived.plainTextMenuPreview || derived.plainTextBody)) {
      await upsertDualSnippetFromTemplate({
        tenantId,
        name: tpl.name,
        title: tpl.name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
        content: derived.plainTextMenuPreview || derived.plainTextBody,
        category: tpl.category || 'General'
      });
    }
  };

  for (const { wabaId, accessToken } of uniqueWabas) {
    try {
      console.log(`[Template Sync] Fetching templates for WABA ${wabaId} (Tenant: ${tenant.slug})`);

      const response = await executeWithMetaBackoff(() =>
        axios.get(`${GRAPH_URL}/${wabaId}/message_templates`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          params: {
            fields: 'id,name,language,category,status,quality_score,components,rejected_reason',
            limit: 100
          },
          timeout: 12000
        })
      );

      const templates = response.data?.data || [];
      console.log(`[Template Sync] Found ${templates.length} templates for WABA ${wabaId}`);

      for (const tpl of templates) {
        try {
          await upsertSyncedTemplate(tpl, wabaId);
        } catch (templateErr: any) {
          console.error(`[Template Sync] Error saving template "${tpl.name}":`, templateErr.message);
          warnings.push(`Failed saving template "${tpl.name}": ${templateErr.message}`);
          totalErrors++;
        }
      }

      // Handle pagination (Meta returns 100 at a time)
      let nextCursor = response.data?.paging?.cursors?.after;
      let pageCount = 0;
      const seenCursors = new Set<string>();
      while (nextCursor && pageCount < 100 && !seenCursors.has(nextCursor)) {
        seenCursors.add(nextCursor);
        pageCount += 1;
        const nextPage = await executeWithMetaBackoff(() =>
          axios.get(`${GRAPH_URL}/${wabaId}/message_templates`, {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: {
              fields: 'id,name,language,category,status,quality_score,components,rejected_reason',
              limit: 100,
              after: nextCursor
            },
            timeout: 12000
          })
        );

        const nextTemplates = nextPage.data?.data || [];
        for (const tpl of nextTemplates) {
          try {
            await upsertSyncedTemplate(tpl, wabaId);
          } catch (templateErr: any) {
            console.error(`[Template Sync] Error saving paginated template "${tpl.name}":`, templateErr.message);
            warnings.push(`Failed saving template "${tpl.name}": ${templateErr.message}`);
            totalErrors++;
          }
        }

        nextCursor = nextPage.data?.paging?.cursors?.after;
        if (!nextCursor || nextTemplates.length === 0) break;
      }

    } catch (wabaErr: any) {
      const wabaErrMsg = wabaErr.response?.data?.error?.message || wabaErr.message || 'Unknown Meta API error';
      console.error(`[Template Sync] Failed to fetch templates for WABA ${wabaId}:`, wabaErr.response?.data || wabaErr.message);
      warnings.push(`WABA ${wabaId}: ${wabaErrMsg}`);
      totalErrors++;
    }
  }

  console.log(`[Template Sync] Complete for tenant ${tenant.slug}. Synced: ${totalSynced}, Errors: ${totalErrors}`);
  return { synced: totalSynced, errors: totalErrors, warnings };
}

/**
 * Syncs templates for ALL active tenants. Called by cron ticker daily.
 */
export async function syncAllTenantsTemplates(): Promise<void> {
  const tenants = await Tenant.find({ active: true }).select('_id slug');
  console.log(`[Template Sync] Starting daily sync for ${tenants.length} active tenants...`);

  for (const tenant of tenants) {
    try {
      await syncTenantTemplates(tenant._id.toString());
    } catch (err: any) {
      console.error(`[Template Sync] Failed for tenant ${tenant.slug}:`, err.message);
    }
  }
}

/**
 * Get approved templates for a tenant (from local DB cache, not Meta API).
 */
export async function getTenantApprovedTemplates(
  tenantId: string,
  category?: string,
  vertical?: DemoOsVertical,
  wabaId?: string
) {
  await seedDefaultTemplatesIfEmpty(tenantId, wabaId || 'waba_mock_001', vertical);
  const query: any = { tenantId, status: 'APPROVED' };
  if (wabaId && wabaId.trim() && wabaId.trim().toUpperCase() !== 'ALL') {
    query.wabaId = wabaId.trim();
  }
  if (category && category !== 'ALL') query.category = category;
  if (vertical) {
    if (vertical === 'dental') {
      query.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else {
      query.vertical = vertical;
    }
  }

  return MetaTemplate.find(query)
    .sort({ category: 1, name: 1 })
    .lean();
}

/**
 * Get full template with components (for template preview in UI).
 */
export async function getTemplateDetail(
  tenantId: string,
  templateName: string,
  language = 'en',
  wabaId?: string
) {
  return MetaTemplate.findOne({
    tenantId,
    name: templateName,
    language: { $in: expandTemplateLanguageVariants(language) },
    ...(wabaId && wabaId.trim() ? { wabaId: wabaId.trim() } : {}),
  }).lean();
}

/**
 * Seeds default enterprise WhatsApp templates if none exist for the tenant.
 */
export async function seedDefaultTemplatesIfEmpty(
  tenantId: string,
  wabaId = 'waba_mock_001',
  vertical: DemoOsVertical = 'dental'
): Promise<number> {
  if (vertical === 'salon') {
    return ensureSalonFixedTemplatesSeeded(tenantId, wabaId, { overwrite: false });
  }
  if (await isSmallSeedMode(tenantId, vertical)) return 0;
  const count = await MetaTemplate.countDocuments({
    tenantId,
    ...(vertical === 'dental'
      ? { $or: [{ vertical: 'dental' }, { vertical: { $exists: false } }] }
      : { vertical })
  });
  if (count > 0) return count;

  const rawDefaults = [
    {
      tenantId,
      wabaId,
      metaTemplateId: 'meta_tpl_001',
      name: 'appointment_reminder',
      displayName: 'Appointment Confirmation & Reminder',
      language: 'en',
      category: 'UTILITY' as const,
      status: 'APPROVED' as const,
      bodyVariableCount: 4,
      headerType: 'TEXT',
      hasButtons: true,
      components: [
        {
          type: 'HEADER',
          format: 'TEXT',
          text: 'Appointment Confirmation'
        },
        {
          type: 'BODY',
          text: 'Hello {{1}}, this is a reminder for your upcoming appointment with {{2}} scheduled on {{3}} at {{4}}. Please let us know if you need to reschedule.'
        },
        {
          type: 'FOOTER',
          text: 'Tharo Health & Wellness'
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'QUICK_REPLY', text: 'Confirm Booking' },
            { type: 'QUICK_REPLY', text: 'Reschedule Visit' }
          ]
        }
      ],
      syncedAt: new Date()
    },
    {
      tenantId,
      wabaId,
      metaTemplateId: 'meta_tpl_002',
      name: 'consultation_followup',
      displayName: 'Post Consultation Care & Privilege Offer',
      language: 'en',
      category: 'MARKETING' as const,
      status: 'APPROVED' as const,
      bodyVariableCount: 2,
      headerType: 'TEXT',
      hasButtons: true,
      components: [
        {
          type: 'HEADER',
          format: 'TEXT',
          text: 'Personalized Care Plan'
        },
        {
          type: 'BODY',
          text: 'Hi {{1}}, thank you for visiting us today. As discussed, your personalized treatment plan is ready. Book your next appointment within 7 days to receive {{2}} courtesy savings.'
        },
        {
          type: 'FOOTER',
          text: 'Valid for one week from visit'
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'URL', text: 'View Care Plan', url: 'https://tharo.io/portal/plan' },
            { type: 'PHONE_NUMBER', text: 'Call Clinic Desk', phone_number: '+919876543210' }
          ]
        }
      ],
      syncedAt: new Date()
    },
    {
      tenantId,
      wabaId,
      metaTemplateId: 'meta_tpl_003',
      name: 'payment_receipt_ack',
      displayName: 'Payment Acknowledgment & Invoice Receipt',
      language: 'en',
      category: 'UTILITY' as const,
      status: 'APPROVED' as const,
      bodyVariableCount: 3,
      headerType: 'TEXT',
      hasButtons: true,
      components: [
        {
          type: 'HEADER',
          format: 'TEXT',
          text: 'Payment Received'
        },
        {
          type: 'BODY',
          text: 'Dear {{1}}, we have confirmed your transaction of INR {{2}} for receipt #{{3}}. Your treatment file has been updated.'
        },
        {
          type: 'FOOTER',
          text: 'Billing Department'
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'QUICK_REPLY', text: 'Download Tax Invoice' }
          ]
        }
      ],
      syncedAt: new Date()
    },
    {
      tenantId,
      wabaId,
      metaTemplateId: 'meta_tpl_004',
      name: 'festival_greeting_offer',
      displayName: 'Seasonal Privilege & Family Wellness Package',
      language: 'en',
      category: 'MARKETING' as const,
      status: 'APPROVED' as const,
      bodyVariableCount: 3,
      headerType: 'TEXT',
      hasButtons: true,
      components: [
        {
          type: 'HEADER',
          format: 'TEXT',
          text: 'Festive Season Privilege'
        },
        {
          type: 'BODY',
          text: 'Dear {{1}}, celebrate this festive season with complete family wellness packages at {{2}}. Enjoy {{3}} on all consultations through Sunday.'
        },
        {
          type: 'FOOTER',
          text: 'Reply STOP to opt out'
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'URL', text: 'Claim Package', url: 'https://tharo.io/special' },
            { type: 'QUICK_REPLY', text: 'Speak to Counselor' }
          ]
        }
      ],
      syncedAt: new Date()
    },
    {
      tenantId,
      wabaId,
      metaTemplateId: 'meta_tpl_005',
      name: 'vip_feedback_checkin',
      displayName: 'Patient Experience Survey (Under Review)',
      language: 'en',
      category: 'MARKETING' as const,
      status: 'PENDING' as const,
      bodyVariableCount: 2,
      headerType: 'TEXT',
      hasButtons: true,
      components: [
        {
          type: 'HEADER',
          format: 'TEXT',
          text: 'How was your experience?'
        },
        {
          type: 'BODY',
          text: 'Hello {{1}}, we value your recent visit to {{2}}. Please take 30 seconds to rate our doctor consultation and front-desk service.'
        },
        {
          type: 'FOOTER',
          text: 'Tharo Patient Care Team'
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'QUICK_REPLY', text: 'Excellent Service' },
            { type: 'QUICK_REPLY', text: 'Needs Improvement' }
          ]
        }
      ],
      syncedAt: new Date()
    }
  ];

  const defaults = rawDefaults.map((def) => {
    const derived = computeTemplateDerivedFields(def.components as ITemplateComponent[], def.category);
    return {
      ...def,
      components: derived.components,
      plainTextBody: derived.plainTextBody,
      plainTextMenuPreview: derived.plainTextMenuPreview,
      interactiveOptions: derived.interactiveOptions,
      detectedIntentCategory: derived.intentAnalysis.recommendedCategory,
      requestedCategory: def.category,
      metaSubmissionStatus: def.status === 'APPROVED' ? 'approved' : 'submitted',
    };
  });

  await MetaTemplate.insertMany(defaults);

  // Seed matching verified snippets so composers have immediate 1-tap shortcuts
  for (const def of defaults) {
    if (def.plainTextMenuPreview || def.plainTextBody) {
      await upsertDualSnippetFromTemplate({
        tenantId,
        name: def.name,
        title: def.displayName || def.name,
        content: def.plainTextMenuPreview || def.plainTextBody,
        category: def.category,
      });
    }
  }

  return defaults.length;
}

/**
 * Upserts a library or fixed-system template with dual-format open-window plain text & numbered menu.
 */
export async function upsertDualFormatTemplateEntry(params: {
  tenantId: string;
  entry: ISalonTemplateLibraryEntry;
  wabaId?: string;
  vertical?: DemoOsVertical;
  defaultStatus?: 'APPROVED' | 'PENDING';
  overwrite?: boolean;
}): Promise<IMetaTemplate> {
  const {
    tenantId,
    entry,
    wabaId = 'waba_mock_001',
    vertical = 'salon',
    defaultStatus = 'APPROVED',
    overwrite = false,
  } = params;
  const derived = computeTemplateDerivedFields(entry.components, entry.category);

  const existing = await MetaTemplate.findOne({
    tenantId,
    wabaId,
    name: entry.name,
    language: { $in: expandTemplateLanguageVariants(entry.language || 'en') },
  });

  if (existing) {
    if (!overwrite) {
      let metadataUpdated = false;
      if ((!existing.variableSlots || existing.variableSlots.length === 0) && entry.variableSlots?.length) {
        existing.variableSlots = entry.variableSlots;
        metadataUpdated = true;
      }
      if (!existing.defaultTriggerEvent && entry.defaultTriggerEvent) {
        existing.defaultTriggerEvent = entry.defaultTriggerEvent;
        metadataUpdated = true;
      }
      if (!existing.workflowKey && entry.workflowKey) {
        existing.workflowKey = entry.workflowKey;
        metadataUpdated = true;
      }
      if (metadataUpdated) {
        await existing.save();
      }
      return existing;
    }
    existing.displayName = entry.displayName;
    existing.vertical = vertical;
    existing.components = derived.components;
    existing.bodyVariableCount = derived.bodyVariableCount;
    existing.headerType = derived.headerType;
    existing.hasButtons = derived.hasButtons;
    existing.plainTextBody = derived.plainTextBody;
    existing.plainTextMenuPreview = derived.plainTextMenuPreview;
    existing.interactiveOptions = derived.interactiveOptions;
    existing.detectedIntentCategory = derived.intentAnalysis.recommendedCategory;
    existing.workflowKey = entry.workflowKey;
    existing.libraryTemplateName = entry.libraryTemplateName;
    existing.libraryPack = entry.pack;
    existing.isFixedSystemTemplate = Boolean(entry.isFixedSystemTemplate);
    existing.variableSlots = entry.variableSlots;
    existing.defaultTriggerEvent = entry.defaultTriggerEvent;
    if (!existing.requestedCategory) existing.requestedCategory = entry.category;
    await existing.save();

    await upsertDualSnippetFromTemplate({
      tenantId,
      name: existing.name,
      title: entry.displayName,
      content: derived.plainTextMenuPreview || derived.plainTextBody,
      category: existing.category,
    });
    return existing;
  }

  const created = await MetaTemplate.create({
    tenantId,
    vertical,
    wabaId,
    metaTemplateId: `meta_lib_${entry.name}_${Date.now()}`,
    name: entry.name,
    displayName: entry.displayName,
    language: entry.language || 'en',
    category: entry.category,
    requestedCategory: entry.category,
    detectedIntentCategory: derived.intentAnalysis.recommendedCategory,
    categoryAutoAdjusted: derived.intentAnalysis.willLikelyReclassifyToMarketing,
    categoryWarning: derived.intentAnalysis.warningMessage || undefined,
    status: defaultStatus,
    components: derived.components,
    bodyVariableCount: derived.bodyVariableCount,
    headerType: derived.headerType,
    hasButtons: derived.hasButtons,
    plainTextBody: derived.plainTextBody,
    plainTextMenuPreview: derived.plainTextMenuPreview,
    interactiveOptions: derived.interactiveOptions,
    workflowKey: entry.workflowKey,
    libraryTemplateName: entry.libraryTemplateName,
    libraryPack: entry.pack,
    isFixedSystemTemplate: Boolean(entry.isFixedSystemTemplate),
    variableSlots: entry.variableSlots,
    defaultTriggerEvent: entry.defaultTriggerEvent,
    metaSubmissionStatus: defaultStatus === 'APPROVED' ? 'approved' : 'scheduled',
    syncedAt: new Date(),
  });

  await upsertDualSnippetFromTemplate({
    tenantId,
    name: created.name,
    title: entry.displayName,
    content: derived.plainTextMenuPreview || derived.plainTextBody,
    category: created.category,
  });

  return created;
}

/**
 * Seeds all 7 fixed Salon workflow templates idempotently (even if a single test template already existed).
 */
export async function ensureSalonFixedTemplatesSeeded(
  tenantId: string,
  wabaId = 'waba_mock_001',
  options?: { overwrite?: boolean }
): Promise<number> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) return 0;
  let count = 0;
  for (const entry of SALON_FIXED_TEMPLATES) {
    await upsertDualFormatTemplateEntry({
      tenantId,
      entry,
      wabaId,
      vertical: 'salon',
      defaultStatus: 'APPROVED',
      overwrite: Boolean(options?.overwrite),
    });
    count++;
  }
  return count;
}

/**
 * Submits a template to Meta Graph API for approval (using Meta Template Library slug when configured),
 * and accurately captures & repeats any Meta Utility -> Marketing reclassification error or adjustment.
 */
export async function submitTemplateToMeta(
  tenant: ITenant,
  templateDoc: IMetaTemplate,
  options?: { allowLibrarySubmission?: boolean; allowSandboxAutoApprove?: boolean }
): Promise<{
  submitted: boolean;
  liveMetaSubmitted: boolean;
  status: string;
  category: TemplateCategory;
  categoryAutoAdjusted: boolean;
  categoryWarning?: string;
  metaTemplateId?: string;
  metaError?: string;
}> {
  const requestedCategory = (templateDoc.requestedCategory || templateDoc.category) as TemplateCategory;
  const derived = computeTemplateDerivedFields(templateDoc.components || [], requestedCategory);
  templateDoc.components = derived.components;
  templateDoc.plainTextBody = derived.plainTextBody;
  templateDoc.plainTextMenuPreview = derived.plainTextMenuPreview;
  templateDoc.interactiveOptions = derived.interactiveOptions;
  templateDoc.detectedIntentCategory = derived.intentAnalysis.recommendedCategory;
  templateDoc.requestedCategory = requestedCategory;

  const liveChannel =
    (templateDoc.wabaId
      ? tenant.channels?.find((c) => c.wabaId === templateDoc.wabaId && isLiveMetaChannel(c))
      : undefined) || tenant.channels?.find((c) => isLiveMetaChannel(c));

  if (!liveChannel) {
    // Sandbox / Dev simulation path: faithfully run Meta policy & reclassification rules
    const reclassified = derived.intentAnalysis.willLikelyReclassifyToMarketing;
    if (reclassified) {
      templateDoc.previousCategory = requestedCategory;
      templateDoc.category = 'MARKETING';
      templateDoc.categoryAutoAdjusted = true;
      templateDoc.categoryWarning =
        derived.intentAnalysis.warningMessage ||
        `Meta Sandbox Check: Template "${templateDoc.name}" shifted from ${requestedCategory} to MARKETING due to promotional or review-link content.`;
      templateDoc.metaSubmissionStatus = 'reclassified';
    } else {
      templateDoc.categoryWarning = derived.intentAnalysis.warningMessage || undefined;
      templateDoc.metaSubmissionStatus =
        options?.allowSandboxAutoApprove === false ? 'submitted' : 'approved';
    }
    if (options?.allowSandboxAutoApprove !== false) {
      templateDoc.status = 'APPROVED';
    }
    templateDoc.metaSubmittedAt = new Date();
    templateDoc.syncedAt = new Date();
    await templateDoc.save();

    return {
      submitted: true,
      liveMetaSubmitted: false,
      status: templateDoc.status,
      category: templateDoc.category,
      categoryAutoAdjusted: Boolean(templateDoc.categoryAutoAdjusted),
      categoryWarning: templateDoc.categoryWarning,
      metaTemplateId: templateDoc.metaTemplateId,
    };
  }

  const endpoint = `${GRAPH_URL}/${liveChannel.wabaId}/message_templates`;
  const headers = {
    Authorization: `Bearer ${resolveChannelAccessToken(liveChannel)}`,
    'Content-Type': 'application/json',
  };

  const buildStandardPayload = () => ({
    name: templateDoc.name,
    language: templateDoc.language || 'en',
    category: templateDoc.category,
    allow_category_change: true,
    components: derived.components,
  });

  const shouldTryLibraryFirst = Boolean(options?.allowLibrarySubmission && templateDoc.libraryTemplateName);

  try {
    let response: any;
    if (shouldTryLibraryFirst) {
      try {
        response = await executeWithMetaBackoff(() =>
          axios.post(
            endpoint,
            {
              name: templateDoc.name,
              language: templateDoc.language === 'en' ? 'en_US' : templateDoc.language || 'en',
              category: templateDoc.category,
              library_template_name: templateDoc.libraryTemplateName,
            },
            { headers, timeout: 12000 }
          )
        );
      } catch {
        // Fallback to full structured components if library slug is unavailable for this WABA/locale
        response = await executeWithMetaBackoff(() =>
          axios.post(endpoint, buildStandardPayload(), { headers, timeout: 12000 })
        );
      }
    } else {
      response = await executeWithMetaBackoff(() =>
        axios.post(endpoint, buildStandardPayload(), { headers, timeout: 12000 })
      );
    }

    const respData = response?.data || {};
    const metaCheck = extractMetaCategoryErrorNotice(respData, requestedCategory);
    const resolvedCategory = (respData.category || templateDoc.category) as TemplateCategory;
    const resolvedStatus = (respData.status || 'PENDING') as IMetaTemplate['status'];

    templateDoc.wabaId = liveChannel.wabaId;
    templateDoc.metaTemplateId = respData.id || templateDoc.metaTemplateId;
    templateDoc.status = resolvedStatus;
    templateDoc.category = resolvedCategory;
    templateDoc.metaSubmittedAt = new Date();
    templateDoc.metaSubmissionError = undefined;
    templateDoc.syncedAt = new Date();

    if (metaCheck.reclassified) {
      templateDoc.previousCategory = requestedCategory;
      templateDoc.categoryAutoAdjusted = true;
      templateDoc.categoryWarning = metaCheck.notice;
      templateDoc.metaSubmissionStatus = 'reclassified';

      await broadcastRealtimeEvent(tenant._id.toString(), 'template:category_updated', {
        templateName: templateDoc.name,
        previousCategory: requestedCategory,
        newCategory: resolvedCategory,
        notice: metaCheck.notice,
      });
    } else {
      templateDoc.categoryWarning = derived.intentAnalysis.warningMessage || undefined;
      templateDoc.metaSubmissionStatus = resolvedStatus === 'APPROVED' ? 'approved' : 'submitted';
    }

    await templateDoc.save();

    return {
      submitted: true,
      liveMetaSubmitted: true,
      status: templateDoc.status,
      category: templateDoc.category,
      categoryAutoAdjusted: Boolean(templateDoc.categoryAutoAdjusted),
      categoryWarning: templateDoc.categoryWarning,
      metaTemplateId: templateDoc.metaTemplateId,
    };
  } catch (err: any) {
    const errData = err?.response?.data?.error;
    const subcode = errData?.error_subcode;
    const metaCheck = extractMetaCategoryErrorNotice(err, requestedCategory);
    const metaMessage =
      metaCheck.notice || errData?.error_user_msg || errData?.message || err.message || 'Meta template submission error';

    // Already exists on Meta WABA (subcode 2388024): pull latest status & category cleanly
    if (subcode === 2388024) {
      try {
        await syncTenantTemplates(tenant._id.toString(), templateDoc.vertical);
        const refreshed = await MetaTemplate.findOne({
          tenantId: tenant._id,
          wabaId: liveChannel.wabaId,
          name: templateDoc.name,
          language: templateDoc.language,
        });
        if (refreshed) {
          return {
            submitted: true,
            liveMetaSubmitted: true,
            status: refreshed.status,
            category: refreshed.category,
            categoryAutoAdjusted: Boolean(refreshed.categoryAutoAdjusted),
            categoryWarning: refreshed.categoryWarning,
            metaTemplateId: refreshed.metaTemplateId,
          };
        }
      } catch {
        // Ignore sync error and fall through
      }
    }

    templateDoc.metaSubmissionStatus = metaCheck.reclassified ? 'reclassified' : 'rejected';
    templateDoc.metaSubmissionError = metaMessage;
    if (metaCheck.reclassified && metaCheck.finalCategory) {
      templateDoc.previousCategory = requestedCategory;
      templateDoc.category = metaCheck.finalCategory;
      templateDoc.categoryAutoAdjusted = true;
    }
    if (metaCheck.reclassified || metaMessage) {
      templateDoc.categoryWarning = metaMessage;
    }
    templateDoc.syncedAt = new Date();
    await templateDoc.save();

    systemLogService.logWarn(
      'CHANNELS',
      'META_TEMPLATE_SUBMISSION_NOTICE',
      `Meta submission response for "${templateDoc.name}": ${metaMessage}`,
      {
        tenantId: tenant._id,
        tenantSlug: tenant.slug,
        details: { templateName: templateDoc.name, requestedCategory, code: errData?.code, subcode },
      }
    );

    return {
      submitted: false,
      liveMetaSubmitted: true,
      status: templateDoc.status,
      category: templateDoc.category,
      categoryAutoAdjusted: Boolean(templateDoc.categoryAutoAdjusted),
      categoryWarning: templateDoc.categoryWarning,
      metaError: metaMessage,
    };
  }
}

/**
 * Ensures all 7 fixed Salon templates exist and schedules/submits them to Meta when webhooks & channel are connected.
 */
export async function ensureAndSubmitSalonFixedTemplates(
  tenantId: string,
  options: { trigger?: string; submitToMeta?: boolean } = {}
): Promise<{ ensured: number; results: any[] }> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
    return { ensured: 0, results: [] };
  }

  const lockKey = `lock:salon_tpl_autosubmit:${tenantId}`;
  const lockToken = await acquireLock(lockKey, 45);
  if (!lockToken) {
    return { ensured: 0, results: [] };
  }

  try {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return { ensured: 0, results: [] };

    const primaryWaba = tenant.channels?.[0]?.wabaId || 'waba_mock_001';
    const hasLiveChannel = Boolean(tenant.channels?.some((c) => isLiveMetaChannel(c)));
    const ensured = await ensureSalonFixedTemplatesSeeded(tenantId, primaryWaba);

    const results: any[] = [];
    if (hasLiveChannel || options.submitToMeta) {
      const fixedDocs = await MetaTemplate.find({
        tenantId: tenant._id,
        name: { $in: SALON_FIXED_TEMPLATES.map((t) => t.name) },
      });

      for (const doc of fixedDocs) {
        // Submit automatically if never submitted cleanly or still in mock/scheduled state on a live channel
        const needsSubmit =
          hasLiveChannel
            ? doc.metaTemplateId.startsWith('meta_lib_') ||
              doc.metaSubmissionStatus === 'not_submitted' ||
              doc.metaSubmissionStatus === 'scheduled'
            : options.submitToMeta && doc.metaSubmissionStatus === 'not_submitted';

        if (!needsSubmit) {
          results.push({
            name: doc.name,
            status: doc.status,
            category: doc.category,
            skipped: true,
            categoryWarning: doc.categoryWarning,
          });
          continue;
        }

        const submitRes = await submitTemplateToMeta(tenant, doc, {
          allowLibrarySubmission: Boolean(doc.libraryTemplateName),
          allowSandboxAutoApprove: !hasLiveChannel,
        });
        results.push({ name: doc.name, ...submitRes });

        if (hasLiveChannel) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }

      systemLogService.logInfo(
        'CHANNELS',
        'SALON_FIXED_TEMPLATES_SUBMITTED',
        `Scheduled & processed ${results.length} fixed Salon Meta templates (trigger: ${options.trigger || 'manual'}).`,
        {
          tenantId: tenant._id,
          tenantSlug: tenant.slug,
          details: { trigger: options.trigger, results },
        }
      );
    }

    return { ensured, results };
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

/**
 * Invoked asynchronously once Meta webhook verification succeeds (`GET /api/webhook`) or on boot,
 * queuing automatic Salon fixed template approval submission for connected tenants.
 */
export function scheduleSalonTemplatesAutoSubmissionForConnectedTenants(trigger = 'webhook_ready'): void {
  setTimeout(async () => {
    try {
      const tenants = await Tenant.find({
        active: true,
        'channels.0': { $exists: true },
      })
        .select('_id slug vertical')
        .lean();

      for (const t of tenants) {
        await ensureAndSubmitSalonFixedTemplates(t._id.toString(), {
          trigger,
          submitToMeta: true,
        }).catch((err) => {
          console.warn(`[Salon Template Auto-Submit] Tenant ${t.slug} notice:`, err.message);
        });
      }
    } catch (err: any) {
      console.warn('[Salon Template Auto-Submit] Sweep warning:', err.message);
    }
  }, 1500);
}

/**
 * Returns the curated Meta-compliant Salon Template Library alongside live Meta Graph Template Library entries (cached).
 */
export async function fetchMetaTemplateLibrary(
  tenantId: string,
  filters: { pack?: string; category?: string; search?: string } = {}
) {
  const existing = await MetaTemplate.find({ tenantId })
    .select('name status category metaSubmissionStatus categoryWarning plainTextMenuPreview')
    .lean();
  const existingMap = new Map<string, any>(existing.map((t: any) => [t.name, t]));

  const curatedCatalog = SALON_TEMPLATE_LIBRARY.filter((item) => {
    if (filters.pack && filters.pack !== 'ALL' && item.pack !== filters.pack) return false;
    if (filters.category && filters.category !== 'ALL' && item.category !== filters.category.toUpperCase()) {
      return false;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      const bodyTxt = item.components.find((c) => c.type === 'BODY')?.text || '';
      if (
        !item.name.toLowerCase().includes(q) &&
        !item.displayName.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !bodyTxt.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  }).map((item) => {
    const derived = computeTemplateDerivedFields(item.components, item.category);
    const installedDoc = existingMap.get(item.name);
    return {
      ...item,
      plainTextBody: derived.plainTextBody,
      plainTextMenuPreview: derived.plainTextMenuPreview,
      interactiveOptions: derived.interactiveOptions,
      intentAnalysis: derived.intentAnalysis,
      installed: Boolean(installedDoc),
      installedStatus: installedDoc?.status || null,
      installedCategory: installedDoc?.category || null,
      categoryWarning: installedDoc?.categoryWarning || derived.intentAnalysis.warningMessage,
    };
  });

  // Query live Meta Graph API Message Template Library if tenant has a live channel (15-min Redis + memory cache)
  let metaLibraryTemplates: any[] = [];
  const tenant = await Tenant.findById(tenantId);
  const liveChannel = tenant?.channels?.find((c) => isLiveMetaChannel(c));

  if (liveChannel) {
    const cacheKey = `cache:meta_tpl_library:${liveChannel.wabaId}`;
    const cachedRedis = await cacheGet<any[]>(cacheKey);
    const memCached = META_LIBRARY_MEMORY_CACHE.get(cacheKey);
    if (cachedRedis) {
      metaLibraryTemplates = cachedRedis;
    } else if (memCached && memCached.expiresAt > Date.now()) {
      metaLibraryTemplates = memCached.data;
    } else {
      try {
        const res = await axios.get(`${GRAPH_URL}/message_template_library`, {
          headers: { Authorization: `Bearer ${resolveChannelAccessToken(liveChannel)}` },
          params: {
            topic: 'APPOINTMENT_UPDATE,ACCOUNT_UPDATE,PAYMENT_UPDATE',
            language: 'en_US',
          },
          timeout: 8000,
        });
        const items = Array.isArray(res.data?.data) ? res.data.data : [];
        metaLibraryTemplates = items.slice(0, 25);
        await cacheSet(cacheKey, metaLibraryTemplates, 900);
        META_LIBRARY_MEMORY_CACHE.set(cacheKey, {
          expiresAt: Date.now() + 900 * 1000,
          data: metaLibraryTemplates,
        });
      } catch {
        // Fail gracefully when Meta endpoint is inaccessible in local sandbox
        metaLibraryTemplates = [];
      }
    }
  }

  return {
    curatedCatalog,
    metaLibraryTemplates,
    installedNames: Array.from(existingMap.keys()),
  };
}

/**
 * Installs one library template or an entire pack (`salon_core`, `meta_utility_library`, `salon_engagement`)
 * and submits them to Meta if requested.
 */
export async function installLibraryTemplates(params: {
  tenantId: string;
  templateName?: string;
  pack?: SalonLibraryPack | 'all';
  submitToMeta?: boolean;
  vertical?: DemoOsVertical;
}) {
  const tenant = await Tenant.findById(params.tenantId);
  if (!tenant) throw new Error('Tenant not found.');

  let entries: ISalonTemplateLibraryEntry[] = [];
  if (params.templateName) {
    const match = SALON_TEMPLATE_LIBRARY.find((t) => t.name === params.templateName);
    if (!match) throw new Error(`Library template "${params.templateName}" not found.`);
    entries = [match];
  } else if (params.pack === 'all') {
    entries = SALON_TEMPLATE_LIBRARY;
  } else if (params.pack) {
    entries = SALON_TEMPLATE_LIBRARY.filter((t) => t.pack === params.pack);
  } else {
    entries = SALON_FIXED_TEMPLATES;
  }

  const wabaId = tenant.channels?.[0]?.wabaId || 'waba_mock_001';
  const hasLiveChannel = Boolean(tenant.channels?.some((c) => isLiveMetaChannel(c)));
  const installedResults: any[] = [];
  const targetVertical: DemoOsVertical = params.vertical || 'salon';

  for (const entry of entries) {
    const doc = await upsertDualFormatTemplateEntry({
      tenantId: tenant._id.toString(),
      entry,
      wabaId,
      vertical: targetVertical,
      defaultStatus: hasLiveChannel && params.submitToMeta ? 'PENDING' : 'APPROVED',
    });

    if (params.submitToMeta !== false) {
      const submitRes = await submitTemplateToMeta(tenant, doc, {
        allowLibrarySubmission: Boolean(entry.libraryTemplateName),
        allowSandboxAutoApprove: !hasLiveChannel,
      });
      installedResults.push({
        name: doc.name,
        displayName: doc.displayName,
        ...submitRes,
      });
    } else {
      installedResults.push({
        name: doc.name,
        displayName: doc.displayName,
        status: doc.status,
        category: doc.category,
        categoryWarning: doc.categoryWarning,
      });
    }
  }

  return {
    installedCount: installedResults.length,
    templates: installedResults,
  };
}

/**
 * Filter and search tenant templates with breakdown statistics.
 */
export async function getTenantTemplatesList(
  tenantId: string,
  options: {
    status?: string;
    category?: string;
    search?: string;
    language?: string;
    sort?: string;
    wabaId?: string;
    vertical?: DemoOsVertical;
  } = {}
) {
  await seedDefaultTemplatesIfEmpty(tenantId, options.wabaId || 'waba_mock_001', options.vertical);

  const cleanWabaFilter =
    options.wabaId && options.wabaId.trim() && options.wabaId.trim().toUpperCase() !== 'ALL'
      ? options.wabaId.trim()
      : undefined;

  const baseMatch: any = { tenantId: new mongoose.Types.ObjectId(tenantId) };
  if (cleanWabaFilter) {
    baseMatch.wabaId = cleanWabaFilter;
  }
  if (options.vertical) {
    if (options.vertical === 'dental') {
      baseMatch.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else {
      baseMatch.vertical = options.vertical;
    }
  }

  const query: any = { tenantId };
  if (cleanWabaFilter) {
    query.wabaId = cleanWabaFilter;
  }
  const andConditions: any[] = [];
  if (options.vertical) {
    if (options.vertical === 'dental') {
      andConditions.push({ $or: [{ vertical: 'dental' }, { vertical: { $exists: false } }] });
    } else {
      andConditions.push({ vertical: options.vertical });
    }
  }

  if (options.status && options.status !== 'ALL') {
    query.status = options.status.toUpperCase();
  }

  if (options.category && options.category !== 'ALL') {
    query.category = options.category.toUpperCase();
  }

  if (options.language && options.language.trim() && options.language.trim().toUpperCase() !== 'ALL') {
    const langVariants = expandTemplateLanguageVariants(options.language.trim());
    query.language = langVariants.length > 1 ? { $in: langVariants } : langVariants[0];
  }

  if (options.search && options.search.trim()) {
    const term = escapeRegex(options.search.trim());
    andConditions.push({
      $or: [
        { name: { $regex: term, $options: 'i' } },
        { displayName: { $regex: term, $options: 'i' } },
        { 'components.text': { $regex: term, $options: 'i' } }
      ]
    });
  }

  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  let sortSpec: Record<string, 1 | -1> = { status: 1, name: 1 };
  const normalizedSort = String(options.sort || '').trim().toLowerCase();
  if (normalizedSort === 'name_asc' || normalizedSort === 'name') {
    sortSpec = { name: 1 };
  } else if (normalizedSort === 'name_desc') {
    sortSpec = { name: -1 };
  } else if (normalizedSort === 'newest' || normalizedSort === 'created_desc' || normalizedSort === 'recent') {
    sortSpec = { createdAt: -1 };
  } else if (normalizedSort === 'oldest' || normalizedSort === 'created_asc') {
    sortSpec = { createdAt: 1 };
  } else if (normalizedSort === 'updated_desc' || normalizedSort === 'synced_desc') {
    sortSpec = { updatedAt: -1 };
  } else if (normalizedSort === 'category') {
    sortSpec = { category: 1, name: 1 };
  }

  const [templates, allCounts] = await Promise.all([
    MetaTemplate.find(query).sort(sortSpec).lean(),
    MetaTemplate.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);

  let total = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let pausedCount = 0;
  let disabledCount = 0;

  for (const item of allCounts) {
    total += item.count;
    if (item._id === 'APPROVED') approvedCount = item.count;
    if (item._id === 'PENDING') pendingCount = item.count;
    if (item._id === 'REJECTED') rejectedCount = item.count;
    if (item._id === 'PAUSED') pausedCount = item.count;
    if (item._id === 'DISABLED') disabledCount = item.count;
  }

  const stats = {
    total,
    approvedCount,
    pendingCount,
    rejectedCount,
    pausedCount,
    disabledCount,
  };

  const hydratedTemplates = templates.map((tpl: any) => {
    const libEntry = SALON_TEMPLATE_BY_NAME[String(tpl.name || '')];
    if (!libEntry) return tpl;
    return {
      ...tpl,
      variableSlots:
        Array.isArray(tpl.variableSlots) && tpl.variableSlots.length > 0
          ? tpl.variableSlots
          : libEntry.variableSlots,
      defaultTriggerEvent: tpl.defaultTriggerEvent || libEntry.defaultTriggerEvent,
    };
  });

  return {
    templates: hydratedTemplates,
    total,
    approvedCount,
    pendingCount,
    rejectedCount,
    pausedCount,
    disabledCount,
    stats,
  };
}

/**
 * Edits an existing Meta template's components and/or category on Meta Graph API
 * (`POST https://graph.facebook.com/v22.0/{metaTemplateId}`) when a live Meta template ID exists,
 * falling back gracefully to a local DB update in sandbox/mock mode.
 */
export async function editTemplateOnMeta(params: {
  tenantId: string;
  templateId: string;
  components?: ITemplateComponent[];
  category?: TemplateCategory;
  displayName?: string;
}): Promise<{
  template: IMetaTemplate;
  liveMetaUpdated: boolean;
}> {
  const { tenantId, templateId, components, category, displayName } = params;
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    throw Object.assign(new Error('Tenant not found.'), { status: 404 });
  }

  const filter: Record<string, any> = { tenantId: tenant._id };
  if (mongoose.Types.ObjectId.isValid(templateId)) {
    filter.$or = [{ _id: new mongoose.Types.ObjectId(templateId) }, { name: templateId }];
  } else {
    filter.name = templateId;
  }

  const template = await MetaTemplate.findOne(filter);
  if (!template) {
    throw Object.assign(new Error('Template not found.'), { status: 404 });
  }

  const nextCategory = (category || template.category) as TemplateCategory;
  const nextComponents =
    Array.isArray(components) && components.length > 0 ? components : template.components || [];
  const derived = computeTemplateDerivedFields(nextComponents, nextCategory);

  const liveChannel =
    tenant.channels?.find((c) => c.wabaId === template.wabaId && isLiveMetaChannel(c)) ||
    tenant.channels?.find((c) => isLiveMetaChannel(c));

  const hasRemoteMetaId = Boolean(
    template.metaTemplateId &&
      !template.metaTemplateId.startsWith('meta_tpl_') &&
      !template.metaTemplateId.startsWith('meta_lib_') &&
      !/^meta_\d+$/.test(template.metaTemplateId)
  );

  let liveMetaUpdated = false;
  let metaReturnedStatus: IMetaTemplate['status'] | undefined;

  if (template.metaTemplateId && liveChannel && hasRemoteMetaId) {
    try {
      const response = await executeWithMetaBackoff(() =>
        axios.post(
          `${GRAPH_URL}/${encodeURIComponent(template.metaTemplateId)}`,
          {
            ...(category ? { category: nextCategory } : {}),
            components: derived.components,
          },
          {
            headers: {
              Authorization: `Bearer ${resolveChannelAccessToken(liveChannel)}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        )
      );
      liveMetaUpdated = true;
      const respStatus = response?.data?.status;
      if (respStatus && ['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED'].includes(respStatus)) {
        metaReturnedStatus = respStatus as IMetaTemplate['status'];
      } else {
        metaReturnedStatus = 'PENDING';
      }
    } catch (err: any) {
      const errData = err?.response?.data?.error;
      const errMsg =
        errData?.error_user_msg ||
        errData?.message ||
        err.message ||
        'Failed to update template on Meta Graph API.';
      throw Object.assign(new Error(errMsg), { status: err?.response?.status || 400 });
    }
  }

  template.components = derived.components;
  template.category = nextCategory;
  if (category) {
    template.requestedCategory = nextCategory;
  }
  if (displayName !== undefined && String(displayName).trim()) {
    template.displayName = String(displayName).trim();
  }
  template.bodyVariableCount = derived.bodyVariableCount;
  template.headerType = derived.headerType;
  template.hasButtons = derived.hasButtons;
  template.plainTextBody = derived.plainTextBody;
  template.plainTextMenuPreview = derived.plainTextMenuPreview;
  template.interactiveOptions = derived.interactiveOptions;
  template.detectedIntentCategory = derived.intentAnalysis.recommendedCategory;
  template.categoryWarning = derived.intentAnalysis.warningMessage || undefined;
  template.syncedAt = new Date();
  if (metaReturnedStatus) {
    template.status = metaReturnedStatus;
    template.metaSubmissionStatus = metaReturnedStatus === 'APPROVED' ? 'approved' : 'submitted';
  }
  await template.save();

  await upsertDualSnippetFromTemplate({
    tenantId: tenant._id,
    name: template.name,
    title: template.displayName || template.name,
    content: derived.plainTextMenuPreview || derived.plainTextBody || template.name,
    category: template.category,
  });

  return { template, liveMetaUpdated };
}

/**
 * Meta Resumable Upload API helper returning a header_handle (`4::...`) for IMAGE/VIDEO/DOCUMENT headers.
 * Uses clean deterministic mock handles in dev/mock-channel mode.
 */
export async function uploadMetaTemplateMediaHandle(params: {
  tenant: ITenant;
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{ handle: string; simulated: boolean }> {
  const { tenant, fileBuffer, fileName, mimeType } = params;
  const channel = tenant.channels?.find((c) => isLiveMetaChannel(c)) || tenant.channels?.[0];
  const token = resolveChannelAccessToken(channel);
  const appId = process.env.META_APP_ID || (tenant as any).metaAdsConfig?.appId;

  if (!channel || !isLiveMetaChannel(channel) || !token || !appId) {
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    return {
      handle: `4::tharo_mock_handle_${Date.now()}_${safeName}`,
      simulated: true,
    };
  }

  const sessionRes = await axios.post(
    `${GRAPH_URL}/${appId}/uploads`,
    null,
    {
      params: {
        file_name: fileName,
        file_length: fileBuffer.length,
        file_type: mimeType || 'application/octet-stream',
      },
      headers: { Authorization: `Bearer ${token}` },
      timeout: 15000,
    }
  );
  const uploadSessionId = sessionRes.data?.id;
  if (!uploadSessionId) {
    throw new Error('Meta Resumable Upload session did not return an upload id.');
  }

  const uploadRes = await axios.post(`${GRAPH_URL}/${uploadSessionId}`, fileBuffer, {
    headers: {
      Authorization: `OAuth ${token}`,
      file_offset: '0',
      'Content-Type': mimeType || 'application/octet-stream',
    },
    timeout: 30000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });
  const handle = uploadRes.data?.h;
  if (!handle) {
    throw new Error('Meta Resumable Upload completed without returning a media handle (h).');
  }
  return { handle: String(handle), simulated: false };
}

/**
 * Clones / resubmits selected MetaTemplate records from a source WABA to one or multiple
 * target WABAs on the same tenant without overwriting source WABA records.
 */
export async function migrateTemplatesBetweenWabas(params: {
  tenant: ITenant;
  sourceWabaId?: string;
  targetWabaId?: string;
  targetWabaIds?: string[];
  cloneToAllOtherWabas?: boolean;
  templateIds?: string[];
}): Promise<{
  migratedCount: number;
  skippedCount: number;
  clonedTargetWabas: string[];
  templates: IMetaTemplate[];
  errors: string[];
}> {
  const { tenant, sourceWabaId, targetWabaId, targetWabaIds, cloneToAllOtherWabas, templateIds } = params;
  const resolvedTargets = new Set<string>();
  if (Array.isArray(targetWabaIds)) {
    for (const tid of targetWabaIds) {
      if (typeof tid === 'string' && tid.trim()) resolvedTargets.add(tid.trim());
    }
  }
  if (typeof targetWabaId === 'string' && targetWabaId.trim() && targetWabaId.trim() !== '__all__') {
    resolvedTargets.add(targetWabaId.trim());
  }
  if (cloneToAllOtherWabas || targetWabaId === '__all__') {
    for (const ch of tenant.channels || []) {
      const wid = String(ch.wabaId || '').trim();
      if (wid && (!sourceWabaId || wid !== sourceWabaId)) {
        resolvedTargets.add(wid);
      }
    }
  }

  const targetList = Array.from(resolvedTargets);
  if (targetList.length === 0) {
    throw new Error('At least one target WABA ID is required.');
  }

  const filter: Record<string, any> = { tenantId: tenant._id };
  if (sourceWabaId) filter.wabaId = sourceWabaId;
  if (Array.isArray(templateIds) && templateIds.length > 0) {
    filter._id = {
      $in: templateIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  const sourceTemplates = await MetaTemplate.find(filter).lean();
  const migrated: IMetaTemplate[] = [];
  const errors: string[] = [];
  let skippedCount = 0;

  for (const tWabaId of targetList) {
    const targetChannel = tenant.channels?.find((c) => c.wabaId === tWabaId);
    const targetToken = resolveChannelAccessToken(targetChannel);
    const isTargetLive = Boolean(targetChannel && isLiveMetaChannel(targetChannel) && targetToken);
    const targetLabel = targetChannel?.label || tWabaId;

    for (const tpl of sourceTemplates) {
      if (tpl.wabaId === tWabaId) {
        skippedCount += 1;
        continue;
      }

      let nextMetaId = `meta_mig_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      let nextStatus = isTargetLive ? 'PENDING' : 'APPROVED';
      if (isTargetLive) {
        try {
          const subRes = await axios.post(
            `${GRAPH_URL}/${tWabaId}/message_templates`,
            {
              name: tpl.name,
              category: tpl.category,
              language: tpl.language,
              components: tpl.components || [],
            },
            {
              headers: { Authorization: `Bearer ${targetToken}` },
              timeout: 15000,
            }
          );
          if (subRes.data?.id) nextMetaId = String(subRes.data.id);
          if (subRes.data?.status) nextStatus = String(subRes.data.status);
        } catch (err: any) {
          errors.push(`[${tWabaId}] ${tpl.name}: ${err.response?.data?.error?.message || err.message}`);
          continue;
        }
      }

      const baseDisplayName =
        String(tpl.displayName || tpl.name)
          .replace(/\s*\([^)]*\)\s*$/, '')
          .trim() || tpl.name;

      const cloned = await MetaTemplate.findOneAndUpdate(
        { tenantId: tenant._id, wabaId: tWabaId, name: tpl.name, language: tpl.language },
        {
          $set: {
            tenantId: tenant._id,
            vertical: tpl.vertical,
            wabaId: tWabaId,
            metaTemplateId: nextMetaId,
            name: tpl.name,
            displayName: `${baseDisplayName} (${targetLabel})`,
            language: tpl.language,
            category: tpl.category,
            status: nextStatus,
            qualityScore: tpl.qualityScore || 'UNKNOWN',
            components: tpl.components,
            bodyVariableCount: tpl.bodyVariableCount,
            headerType: tpl.headerType,
            hasButtons: tpl.hasButtons,
            plainTextBody: tpl.plainTextBody,
            plainTextMenuPreview: tpl.plainTextMenuPreview,
            interactiveOptions: tpl.interactiveOptions,
            metaSubmissionStatus: nextStatus === 'APPROVED' ? 'approved' : 'submitted',
            syncedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );
      if (cloned) migrated.push(cloned);
    }
  }

  return {
    migratedCount: migrated.length,
    skippedCount,
    clonedTargetWabas: targetList,
    templates: migrated,
    errors,
  };
}

export const cloneTemplatesAcrossWabas = migrateTemplatesBetweenWabas;
