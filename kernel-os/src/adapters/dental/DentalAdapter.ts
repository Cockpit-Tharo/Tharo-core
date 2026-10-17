import { IVerticalAdapter, ICustomFieldDefinition, IPipelineStageDefinition, IIntentParseResult } from '../IVerticalAdapter';
import ScheduledMessage from '../../core/queue/ScheduledMessage';
import Customer from '../../core/messaging/Customer';

export class DentalAdapter implements IVerticalAdapter {
  readonly verticalId = 'dental' as const;
  readonly displayName = 'Dental Clinic Operating Engine';

  getCustomFieldDefinitions(): ICustomFieldDefinition[] {
    return [
      {
        key: 'plannedTreatment',
        label: 'Planned Treatment',
        type: 'select',
        options: [
          'Routine Consultation',
          'Root Canal Treatment (RCT)',
          'Dental Implants',
          'Teeth Whitening',
          'Invisible Aligners (Invisalign)',
          'Tooth Extraction',
          'Crown & Bridge',
          'Deep Cleaning'
        ]
      },
      { key: 'toothNumber', label: 'Tooth Number / Quadrant', type: 'text', placeholder: 'e.g. Upper Right #14' },
      { key: 'treatingDoctor', label: 'Doctor In-Charge', type: 'text', placeholder: 'e.g. Dr. Saachi' },
      { key: 'medicalHistory', label: 'Medical History / Alerts', type: 'text', placeholder: 'e.g. Diabetic, Penicillin Allergy' },
      { key: 'lastVisitDate', label: 'Last Visit Date', type: 'date' }
    ];
  }

  getPipelineStages(): IPipelineStageDefinition[] {
    return [
      { id: 'new_inquiry', label: 'New Inquiry', color: 'bg-blue-500/20 text-blue-400', order: 1 },
      { id: 'consultation_booked', label: 'Appt Confirmed', color: 'bg-emerald-500/20 text-emerald-400', autoTriggerTemplate: 'booking_confirmation', order: 2 },
      { id: 'treatment_started', label: 'Treatment Active', color: 'bg-amber-500/20 text-amber-400', order: 3 },
      { id: 'treatment_completed', label: 'Completed (Review)', color: 'bg-purple-500/20 text-purple-400', autoTriggerTemplate: 'review_request', order: 4 },
      { id: 'recall_due', label: '6-Month Recall Due', color: 'bg-rose-500/20 text-rose-400', autoTriggerTemplate: 'six_month_recall', order: 5 }
    ];
  }

  async onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void> {
    const customer = await Customer.findById(customerId);
    if (!customer) return;

    // 1. Queue Google Review Follow-Up for 24 hours later
    const reviewDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await ScheduledMessage.create({
      tenantId,
      customerId,
      recipientPhone: customer.phone,
      jobType: 'review_followup',
      scheduledAt: reviewDate,
      payload: {
        templateName: 'review_follow_up',
        templateLanguage: 'en',
        components: [customer.name, serviceData.treatmentName || 'dental consultation']
      }
    });

    // 2. Queue 6-Month Routine Dental Recall Checkup
    const sixMonthsDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
    await ScheduledMessage.create({
      tenantId,
      customerId,
      recipientPhone: customer.phone,
      jobType: 'drip_nurture',
      scheduledAt: sixMonthsDate,
      payload: {
        templateName: 'six_month_recall',
        templateLanguage: 'en',
        components: [customer.name]
      }
    });

    console.log(`[DentalAdapter] Scheduled 24h Review and 6-Month Recall for patient ${customer.phone}`);
  }

  async parseInboundIntent(text: string): Promise<IIntentParseResult> {
    const lower = text.toLowerCase();
    const entities: Record<string, any> = {};

    if (lower.includes('tooth pain') || lower.includes('dard') || lower.includes('bleeding')) {
      return { intent: 'emergency_pain', confidence: 0.95, extractedEntities: { urgency: 'high' } };
    }
    if (lower.includes('aligner') || lower.includes('braces') || lower.includes('invisalign')) {
      return { intent: 'aligners_inquiry', confidence: 0.9, extractedEntities: { procedure: 'aligners' } };
    }
    if (lower.includes('implant') || lower.includes('teeth fixing')) {
      return { intent: 'implant_inquiry', confidence: 0.9, extractedEntities: { procedure: 'implants' } };
    }
    if (lower.includes('book') || lower.includes('appointment') || lower.includes('milna hai')) {
      return { intent: 'book_appointment', confidence: 0.85, extractedEntities: entities, targetStage: 'consultation_booked' };
    }

    return { intent: 'general_query', confidence: 0.5, extractedEntities: {} };
  }
}
