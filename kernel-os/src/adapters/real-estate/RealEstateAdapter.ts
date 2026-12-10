import { IVerticalAdapter, ICustomFieldDefinition, IPipelineStageDefinition, IIntentParseResult } from '../IVerticalAdapter';
import ScheduledMessage from '../../core/queue/ScheduledMessage';
import Customer from '../../core/messaging/Customer';

export class RealEstateAdapter implements IVerticalAdapter {
  readonly verticalId = 'real_estate' as const;
  readonly displayName = 'Real Estate Broker & Builder Engine';

  getCustomFieldDefinitions(): ICustomFieldDefinition[] {
    return [
      {
        key: 'unitType',
        label: 'Configuration Required',
        type: 'select',
        options: ['1 BHK', '2 BHK', '3 BHK', '4 BHK / Penthouse', 'Villa / Plot', 'Commercial / Retail']
      },
      {
        key: 'budgetRange',
        label: 'Budget Range',
        type: 'select',
        options: ['₹40L - ₹75L', '₹75L - ₹1.5 Cr', '₹1.5 Cr - ₹3 Cr', '₹3 Cr - ₹7 Cr', '₹7 Cr+ Luxury']
      },
      { key: 'preferredLocality', label: 'Preferred Locality', type: 'text', placeholder: 'e.g. Bandra West, Whitefield' },
      { key: 'siteVisitDate', label: 'Site Visit Date', type: 'date' },
      { key: 'cabRequired', label: 'Free Cab Pickup Required', type: 'boolean' }
    ];
  }

  getPipelineStages(): IPipelineStageDefinition[] {
    return [
      { id: 'new_lead', label: 'New Lead (Ad / Form)', color: 'bg-blue-500/20 text-blue-400', autoTriggerTemplate: 'instant_lead_welcome', order: 1 },
      { id: 'call_connected', label: 'Requirement Qualified', color: 'bg-amber-500/20 text-amber-400', order: 2 },
      { id: 'site_visit_scheduled', label: 'Site Tour Booked', color: 'bg-purple-500/20 text-purple-400', autoTriggerTemplate: 'site_visit_confirmation', order: 3 },
      { id: 'site_visit_completed', label: 'Site Tour Done', color: 'bg-indigo-500/20 text-indigo-400', order: 4 },
      { id: 'negotiation_token', label: 'Token / Offer In', color: 'bg-emerald-500/20 text-emerald-400', order: 5 },
      { id: 'deal_won', label: 'Registry / Closed Won', color: 'bg-teal-500/20 text-teal-400', order: 6 },
      { id: 'lost', label: 'Dropped / Cold', color: 'bg-slate-500/20 text-slate-400', order: 7 }
    ];
  }

  async onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void> {
    const customer = await Customer.findOne({ _id: customerId, tenantId });
    if (!customer) return;

    // Send Site Visit Follow-up / Cost Sheet PDF over WhatsApp
    const followupDate = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours after visit
    await ScheduledMessage.create({
      tenantId,
      customerId,
      recipientPhone: customer.phone,
      jobType: 'custom',
      scheduledAt: followupDate,
      payload: {
        templateName: 'site_visit_post_feedback',
        templateLanguage: 'en',
        components: [customer.name, serviceData.projectName || 'our project']
      }
    });

    console.log(`[RealEstateAdapter] Queued post-tour cost-sheet & feedback for buyer ${customer.phone}`);
  }

  async parseInboundIntent(text: string): Promise<IIntentParseResult> {
    const lower = text.toLowerCase();

    if (lower.includes('brochure') || lower.includes('floor plan') || lower.includes('pdf')) {
      return { intent: 'request_brochure', confidence: 0.95, extractedEntities: { documentType: 'brochure' } };
    }
    if (lower.includes('price') || lower.includes('cost') || lower.includes('rate') || lower.includes('kitna')) {
      return { intent: 'price_inquiry', confidence: 0.9, extractedEntities: {} };
    }
    if (lower.includes('visit') || lower.includes('dekhna') || lower.includes('site') || lower.includes('location')) {
      return { intent: 'book_site_visit', confidence: 0.88, extractedEntities: {} };
    }

    return { intent: 'general_property_query', confidence: 0.5, extractedEntities: {} };
  }
}
