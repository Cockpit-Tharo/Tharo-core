import axios from 'axios';
import mongoose from 'mongoose';
import MetaTemplate from './MetaTemplate';
import Tenant, { isSmallSeedMode, DemoOsVertical } from '../tenant/Tenant';
import Snippet from '../messaging/Snippet';

const GRAPH_URL = 'https://graph.facebook.com/v22.0';

/**
 * Extracts the number of {{N}} variables in a template body text.
 */
function countBodyVariables(text: string): number {
  const matches = text.match(/\{\{\d+\}\}/g);
  return matches ? matches.length : 0;
}

/**
 * Syncs all approved templates for a specific tenant from Meta's Graph API.
 * Should be called on tenant onboarding and daily via cron ticker.
 */
export async function syncTenantTemplates(tenantId: string): Promise<{ synced: number; errors: number }> {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new Error(`Tenant ${tenantId} not found.`);

  let totalSynced = 0;
  let totalErrors = 0;

  // Each channel may belong to a different WABA :  sync all unique WABAs
  const uniqueWabas = [...new Set(tenant.channels.map(c => ({ wabaId: c.wabaId, accessToken: c.accessToken })))];

  for (const { wabaId, accessToken } of uniqueWabas) {
    try {
      console.log(`[Template Sync] Fetching templates for WABA ${wabaId} (Tenant: ${tenant.slug})`);
      
      const response = await axios.get(`${GRAPH_URL}/${wabaId}/message_templates`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params: {
          fields: 'id,name,language,category,status,components,rejected_reason',
          limit: 100
        }
      });

      const templates = response.data?.data || [];
      console.log(`[Template Sync] Found ${templates.length} templates for WABA ${wabaId}`);

      for (const tpl of templates) {
        try {
          const bodyComponent = tpl.components?.find((c: any) => c.type === 'BODY');
          const headerComponent = tpl.components?.find((c: any) => c.type === 'HEADER');
          const buttonsComponent = tpl.components?.find((c: any) => c.type === 'BUTTONS');

          const bodyVariableCount = bodyComponent?.text 
            ? countBodyVariables(bodyComponent.text) 
            : 0;

          await MetaTemplate.findOneAndUpdate(
            { tenantId, name: tpl.name, language: tpl.language },
            {
              $set: {
                tenantId,
                wabaId,
                metaTemplateId: tpl.id,
                name: tpl.name,
                language: tpl.language,
                category: tpl.category,
                status: tpl.status,
                components: tpl.components || [],
                bodyVariableCount,
                headerType: headerComponent?.format,
                hasButtons: !!(buttonsComponent?.buttons?.length),
                rejectionReason: tpl.rejected_reason,
                syncedAt: new Date()
              }
            },
            { upsert: true, new: true }
          );

          totalSynced++;

          // Also keep a verified quick copy in Snippet collection for instant free-form reuse
          if (tpl.status === 'APPROVED' && bodyComponent?.text) {
            await Snippet.findOneAndUpdate(
              { tenantId, code: tpl.name },
              {
                $set: {
                  tenantId,
                  code: tpl.name,
                  title: tpl.name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
                  content: bodyComponent.text,
                  category: tpl.category || 'General'
                }
              },
              { upsert: true }
            );
          }
        } catch (templateErr: any) {
          console.error(`[Template Sync] Error saving template "${tpl.name}":`, templateErr.message);
          totalErrors++;
        }
      }

      // Handle pagination (Meta returns 100 at a time)
      let nextCursor = response.data?.paging?.cursors?.after;
      while (nextCursor) {
        const nextPage = await axios.get(`${GRAPH_URL}/${wabaId}/message_templates`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          params: {
            fields: 'id,name,language,category,status,components,rejected_reason',
            limit: 100,
            after: nextCursor
          }
        });

        const nextTemplates = nextPage.data?.data || [];
        for (const tpl of nextTemplates) {
          const bodyComponent = tpl.components?.find((c: any) => c.type === 'BODY');
          const headerComponent = tpl.components?.find((c: any) => c.type === 'HEADER');
          const buttonsComponent = tpl.components?.find((c: any) => c.type === 'BUTTONS');

          await MetaTemplate.findOneAndUpdate(
            { tenantId, name: tpl.name, language: tpl.language },
            {
              $set: {
                tenantId,
                wabaId,
                metaTemplateId: tpl.id,
                name: tpl.name,
                language: tpl.language,
                category: tpl.category,
                status: tpl.status,
                components: tpl.components || [],
                bodyVariableCount: bodyComponent?.text ? countBodyVariables(bodyComponent.text) : 0,
                headerType: headerComponent?.format,
                hasButtons: !!(buttonsComponent?.buttons?.length),
                rejectionReason: tpl.rejected_reason,
                syncedAt: new Date()
              }
            },
            { upsert: true, new: true }
          );
          totalSynced++;
        }

        nextCursor = nextPage.data?.paging?.cursors?.after;
        if (!nextCursor || nextTemplates.length === 0) break;
      }

    } catch (wabaErr: any) {
      console.error(`[Template Sync] Failed to fetch templates for WABA ${wabaId}:`, wabaErr.response?.data || wabaErr.message);
      totalErrors++;
    }
  }

  console.log(`[Template Sync] Complete for tenant ${tenant.slug}. Synced: ${totalSynced}, Errors: ${totalErrors}`);
  return { synced: totalSynced, errors: totalErrors };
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
  vertical?: DemoOsVertical
) {
  await seedDefaultTemplatesIfEmpty(tenantId, 'waba_mock_001', vertical);
  const query: any = { tenantId, status: 'APPROVED' };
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
export async function getTemplateDetail(tenantId: string, templateName: string, language = 'en') {
  return MetaTemplate.findOne({ tenantId, name: templateName, language }).lean();
}

/**
 * Seeds default enterprise WhatsApp templates if none exist for the tenant.
 */
export async function seedDefaultTemplatesIfEmpty(
  tenantId: string,
  wabaId = 'waba_mock_001',
  vertical: DemoOsVertical = 'dental'
): Promise<number> {
  if (await isSmallSeedMode(tenantId, vertical)) return 0;
  const count = await MetaTemplate.countDocuments({
    tenantId,
    ...(vertical === 'dental'
      ? { $or: [{ vertical: 'dental' }, { vertical: { $exists: false } }] }
      : { vertical })
  });
  if (count > 0) return count;

  const defaults = [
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

  await MetaTemplate.insertMany(defaults);

  // Seed matching verified snippets so composers have immediate 1-tap shortcuts
  for (const def of defaults) {
    const bodyComp = def.components?.find((c: any) => c.type === 'BODY');
    if (bodyComp?.text) {
      await Snippet.findOneAndUpdate(
        { tenantId, code: def.name },
        {
          $set: {
            tenantId,
            code: def.name,
            title: def.displayName || def.name,
            content: bodyComp.text,
            category: def.category
          }
        },
        { upsert: true }
      );
    }
  }

  return defaults.length;
}

/**
 * Filter and search tenant templates with breakdown statistics.
 */
export async function getTenantTemplatesList(
  tenantId: string,
  options: { status?: string; category?: string; search?: string; vertical?: DemoOsVertical } = {}
) {
  await seedDefaultTemplatesIfEmpty(tenantId, 'waba_mock_001', options.vertical);

  const baseMatch: any = { tenantId: new mongoose.Types.ObjectId(tenantId) };
  if (options.vertical) {
    if (options.vertical === 'dental') {
      baseMatch.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else {
      baseMatch.vertical = options.vertical;
    }
  }

  const query: any = { tenantId };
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

  if (options.search && options.search.trim()) {
    const term = options.search.trim();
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

  const [templates, allCounts] = await Promise.all([
    MetaTemplate.find(query).sort({ status: 1, name: 1 }).lean(),
    MetaTemplate.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);

  let total = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  for (const item of allCounts) {
    total += item.count;
    if (item._id === 'APPROVED') approvedCount = item.count;
    if (item._id === 'PENDING') pendingCount = item.count;
    if (item._id === 'REJECTED') rejectedCount = item.count;
  }

  return {
    templates,
    total,
    approvedCount,
    pendingCount,
    rejectedCount
  };
}
