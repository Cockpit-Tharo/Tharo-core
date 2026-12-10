import { IVerticalAdapter, ICustomFieldDefinition, IPipelineStageDefinition, IIntentParseResult } from '../IVerticalAdapter';
import ScheduledMessage from '../../core/queue/ScheduledMessage';
import Customer from '../../core/messaging/Customer';

export class SalonAdapter implements IVerticalAdapter {
  readonly verticalId = 'salon' as const;
  readonly displayName = 'Salon & Spa Operating Engine';

  getCustomFieldDefinitions(): ICustomFieldDefinition[] {
    return [
      {
        key: 'serviceCategory',
        label: 'Service Category',
        type: 'select',
        options: ['Haircut & Styling', 'Hair Color / Balayage', 'Keratin / Botox', 'Facial & Skin Care', 'Nail Art / Extensions', 'Bridal & Grooming']
      },
      { key: 'preferredStylist', label: 'Preferred Stylist / Therapist', type: 'text', placeholder: 'e.g. Rahul, Simran' },
      {
        key: 'membershipTier',
        label: 'VIP Membership Status',
        type: 'select',
        options: ['None', 'Silver Member', 'Gold Member', 'Platinum Elite']
      },
      { key: 'durationMinutes', label: 'Estimated Duration (Mins)', type: 'number', placeholder: '45' }
    ];
  }

  getPipelineStages(): IPipelineStageDefinition[] {
    return [
      { id: 'inquiry', label: 'Inquiry', color: 'bg-blue-500/20 text-blue-400', order: 1 },
      { id: 'slot_reserved', label: 'Chair Reserved', color: 'bg-emerald-500/20 text-emerald-400', autoTriggerTemplate: 'salon_booking_confirmed', order: 2 },
      { id: 'service_in_progress', label: 'Service In Chair', color: 'bg-amber-500/20 text-amber-400', order: 3 },
      { id: 'completed_feedback', label: 'Done (Review Sent)', color: 'bg-purple-500/20 text-purple-400', autoTriggerTemplate: 'salon_review_request', order: 4 },
      { id: 'recall_due', label: '30-Day Grooming Recall', color: 'bg-rose-500/20 text-rose-400', autoTriggerTemplate: 'thirty_day_haircut_reminder', order: 5 }
    ];
  }

  async onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void> {
    const customer = await Customer.findOne({ _id: customerId, tenantId });
    if (!customer) return;

    // 1. Send Google Review Request 1 hour after salon visit
    const reviewDate = new Date(Date.now() + 60 * 60 * 1000);
    await ScheduledMessage.create({
      tenantId,
      customerId,
      recipientPhone: customer.phone,
      jobType: 'review_followup',
      scheduledAt: reviewDate,
      payload: {
        templateName: 'salon_review_request',
        templateLanguage: 'en',
        components: [customer.name, serviceData.stylistName || 'our salon team']
      }
    });

    // 2. Queue 30-Day Haircut / Color Retouch Reminder
    const thirtyDaysDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await ScheduledMessage.create({
      tenantId,
      customerId,
      recipientPhone: customer.phone,
      jobType: 'drip_nurture',
      scheduledAt: thirtyDaysDate,
      payload: {
        templateName: 'thirty_day_haircut_reminder',
        templateLanguage: 'en',
        components: [customer.name]
      }
    });

    console.log(`[SalonAdapter] Queued review request and 30-day grooming reminder for ${customer.phone}`);
  }

  async parseInboundIntent(text: string): Promise<IIntentParseResult> {
    const lower = text.toLowerCase();

    if (lower.includes('rate') || lower.includes('price') || lower.includes('menu') || lower.includes('charges')) {
      return { intent: 'price_menu_request', confidence: 0.92, extractedEntities: {} };
    }
    if (lower.includes('book') || lower.includes('haircut') || lower.includes('slot') || lower.includes('facial')) {
      return { intent: 'reserve_slot', confidence: 0.88, extractedEntities: {} };
    }

    return { intent: 'general_salon_query', confidence: 0.5, extractedEntities: {} };
  }
}
