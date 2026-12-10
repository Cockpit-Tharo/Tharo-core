import {
  IVerticalAdapter,
  ICustomFieldDefinition,
  IPipelineStageDefinition,
  IIntentParseResult,
} from '../IVerticalAdapter';

/**
 * Neutral General CRM Adapter used when a tenant has no specialized vertical configured.
 * Prevents silent fallback to clinical DentalAdapter semantics for non-dental tenants.
 */
export class GeneralAdapter implements IVerticalAdapter {
  readonly verticalId = 'general' as const;
  readonly displayName = 'General Business CRM';

  getCustomFieldDefinitions(): ICustomFieldDefinition[] {
    return [
      { key: 'company', label: 'Company / Organization', type: 'text', placeholder: 'Acme Corp' },
      { key: 'source', label: 'Lead Source', type: 'text', placeholder: 'WhatsApp / Web' },
      { key: 'notes', label: 'Notes', type: 'text' },
    ];
  }

  getPipelineStages(): IPipelineStageDefinition[] {
    return [
      { id: 'new_lead', label: 'New Inquiry', color: 'bg-slate-500/20 text-slate-500', order: 1 },
      { id: 'contacted', label: 'Contacted', color: 'bg-blue-500/20 text-blue-500', order: 2 },
      { id: 'qualified', label: 'Qualified', color: 'bg-amber-500/20 text-amber-500', order: 3 },
      { id: 'won', label: 'Converted', color: 'bg-emerald-500/20 text-emerald-500', order: 4 },
      { id: 'lost', label: 'Closed / Lost', color: 'bg-rose-500/20 text-rose-500', order: 5 },
    ];
  }

  async onServiceCompleted(_tenantId: string, _customerId: string, _serviceData: any): Promise<void> {
    // No vertical-specific post-service side effects for general CRM
  }

  async parseInboundIntent(text: string): Promise<IIntentParseResult> {
    const lower = String(text || '').toLowerCase();
    if (/\b(price|cost|quote|plan|pricing)\b/.test(lower)) {
      return { intent: 'pricing_inquiry', confidence: 0.7, extractedEntities: {} };
    }
    if (/\b(book|schedule|appointment|demo|call)\b/.test(lower)) {
      return { intent: 'schedule_request', confidence: 0.7, extractedEntities: {} };
    }
    if (/\b(help|support|issue|problem)\b/.test(lower)) {
      return { intent: 'support_request', confidence: 0.7, extractedEntities: {} };
    }
    return { intent: 'general_inquiry', confidence: 0.5, extractedEntities: {} };
  }
}
