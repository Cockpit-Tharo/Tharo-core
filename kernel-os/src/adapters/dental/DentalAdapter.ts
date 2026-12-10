import { 
  IVerticalAdapter, 
  ICustomFieldDefinition, 
  IPipelineStageDefinition, 
  IIntentParseResult 
} from '../IVerticalAdapter';
import ScheduledMessage from '../../core/queue/ScheduledMessage';
import Customer from '../../core/messaging/Customer';
import DentalToothRecord from '../../models/dental/DentalToothRecord';
import DentalBranch from '../../models/dental/DentalBranch';
import DentalStaff from '../../models/dental/DentalStaff';
import DentalClinicalMedia, { DentalClinicalMediaCategory } from '../../models/dental/DentalClinicalMedia';
import Tenant from '../../core/tenant/Tenant';

export class DentalAdapter implements IVerticalAdapter {
  readonly verticalId = 'dental' as const;
  readonly displayName = 'Dental Clinic Operating Engine & Practice ERP';

  /**
   * 1. Returns custom fields rendered in the 360° CRM Drawer for Dental clinics
   */
  getCustomFieldDefinitions(): ICustomFieldDefinition[] {
    return [
      {
        key: 'plannedTreatment',
        label: 'Planned Treatment',
        type: 'select',
        options: [
          'Routine Consultation & Scaling',
          'Root Canal Treatment (RCT)',
          'Zirconia / Ceramic Crown',
          'Dental Implants',
          'Invisible Aligners (Invisalign)',
          'Surgical Tooth Extraction',
          'Composite Restoration (Filling)',
          'Pediatric Pulpectomy',
          'Periodontal Deep Curettage'
        ]
      },
      { 
        key: 'toothNumber', 
        label: 'Tooth Number (FDI Notation)', 
        type: 'text', 
        placeholder: 'e.g. FDI #16, #21, #36, #46' 
      },
      { 
        key: 'treatingDoctor', 
        label: 'Doctor In-Charge', 
        type: 'text', 
        placeholder: 'e.g. Dr. Manoj, Dr. Saachi, Dr. Priya' 
      },
      { 
        key: 'chairId', 
        label: 'Operatory Chair', 
        type: 'select', 
        options: ['Operatory 1 (Surgical / RCT)', 'Operatory 2 (Hygiene / General)', 'Operatory 3 (Pediatric / Ortho)'] 
      },
      { 
        key: 'medicalHistory', 
        label: 'Medical Alerts & Allergies', 
        type: 'text', 
        placeholder: 'e.g. Diabetic, Penicillin Allergy, Hypertension, Cardiac Stent' 
      },
      { 
        key: 'tpaInsurance', 
        label: 'TPA / Corporate Plan', 
        type: 'select', 
        options: ['None / Cash', 'Star Health', 'Bajaj Allianz', 'MediBuddy', 'Corporate Tie-up'] 
      },
      { 
        key: 'lastVisitDate', 
        label: 'Last Visit Date', 
        type: 'date' 
      }
    ];
  }

  /**
   * 2. Returns Kanban pipeline stages for Dental patient journey
   */
  getPipelineStages(): IPipelineStageDefinition[] {
    return [
      { id: 'new_inquiry', label: 'New Inquiry', color: 'bg-blue-500/20 text-blue-400', order: 1 },
      { id: 'consultation_booked', label: 'Appt Confirmed', color: 'bg-emerald-500/20 text-emerald-400', autoTriggerTemplate: 'booking_confirmation', order: 2 },
      { id: 'in_treatment', label: 'Treatment Active', color: 'bg-amber-500/20 text-amber-400', order: 3 },
      { id: 'treatment_completed', label: 'Completed (Post-Op)', color: 'bg-purple-500/20 text-purple-400', autoTriggerTemplate: 'review_request', order: 4 },
      { id: 'recall_due', label: '6-Month Recall Due', color: 'bg-rose-500/20 text-rose-400', autoTriggerTemplate: 'six_month_recall', order: 5 }
    ];
  }

  /**
   * 3. Domain Hook: Triggered when an appointment or clinical treatment is marked as completed
   */
  async onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void> {
    const customer = await Customer.findOne({ _id: customerId, tenantId });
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
        components: [customer.name, serviceData?.treatmentName || 'dental consultation']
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

    // 3. If FDI tooth number was specified, record or update tooth status to 'rct_done' or 'healthy'
    if (serviceData?.toothNumber) {
      try {
        await DentalToothRecord.findOneAndUpdate(
          { tenantId, customerId, toothNumber: serviceData.toothNumber },
          {
            $set: {
              condition: serviceData.condition || 'healthy',
              notes: serviceData.treatmentName || 'Procedure completed'
            }
          },
          { upsert: true, new: true }
        );
      } catch (err) {
        console.warn(`[DentalAdapter] Could not upsert tooth record for customer ${customerId}:`, err);
      }
    }

    console.log(`[DentalAdapter] Scheduled 24h Review and 6-Month Recall for patient ${customer.phone}`);
  }

  private async resolveClinicContext(tenantOrId?: any) {
    const publicAppUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
    let tenantDoc = tenantOrId && typeof tenantOrId === 'object' ? tenantOrId : null;
    if (!tenantDoc && typeof tenantOrId === 'string') {
      tenantDoc = await Tenant.findById(tenantOrId).lean().catch(() => null);
    }
    const tenantId = tenantDoc?._id?.toString() || (typeof tenantOrId === 'string' ? tenantOrId : '');
    let primaryBranch: any = null;
    if (tenantId) {
      primaryBranch =
        (await DentalBranch.findOne({ tenantId, isPrimary: true, isActive: true }).lean()) ||
        (await DentalBranch.findOne({ tenantId, isActive: true }).lean());
    }
    const slug = tenantDoc?.slug || primaryBranch?.branchId || 'calicut-dental';
    const clinicName = primaryBranch?.name || tenantDoc?.name || 'Dental Clinic & Implant Center';
    const clinicAddress = [primaryBranch?.address, primaryBranch?.city, primaryBranch?.state]
      .filter(Boolean)
      .join(', ') || 'Please contact reception for directions';
    const workingHours = primaryBranch?.workingHours || 'Monday to Saturday: 09:00 AM - 08:00 PM';
    const helpline = primaryBranch?.phone || tenantDoc?.whatsappPhoneNumber || '+91 98765 43210';
    const bookingUrl = `${publicAppUrl}/book/${slug}`;
    return { clinicName, clinicAddress, workingHours, helpline, bookingUrl };
  }

  /**
   * 4. Natural Language Parser: Extracts dental intents and clinical entities
   */
  async parseInboundIntent(text: string, context?: any): Promise<IIntentParseResult> {
    const trimmed = text.trim();
    const lower = trimmed.toLowerCase();
    const entities: Record<string, any> = {};

    const { clinicName, clinicAddress, workingHours, helpline, bookingUrl } =
      await this.resolveClinicContext(context?.tenant || context?.tenantId);

    // Extract FDI tooth number mentions (e.g. "tooth 36", "tooth #14", "teeth 21", "#36")
    const toothMatch = text.match(/(?:(?:tooth|teeth)\s*#?|#)\s*([1-4][1-8]|[5-8][1-5])\b/i);
    if (toothMatch) {
      entities.toothNumber = parseInt(toothMatch[1], 10);
    }

    // 1. Menu Option 2: Direct Appointment Booking Request (2b Link Dispatch)
    if (
      trimmed === '2' ||
      trimmed === '2.' ||
      lower === 'option 2' ||
      lower === 'two' ||
      lower.includes('book appointment') ||
      lower.includes('book an appointment') ||
      lower.includes('book slot') ||
      lower.includes('appointment booking') ||
      lower.includes('appointment book') ||
      lower.includes('appointment chahiye') ||
      lower.includes('appointment lena hai') ||
      lower.includes('milna hai') ||
      lower.includes('booking link') ||
      lower.includes('want to book') ||
      lower.includes('schedule appointment')
    ) {
      return {
        intent: 'book_appointment_link',
        confidence: 0.99,
        extractedEntities: entities,
        targetStage: 'consultation_booked',
        suggestedReply: `Please use our quick booking link below to select your preferred date, timing slot (Morning, Afternoon, or Evening), and treatment:\n\n${bookingUrl}\n\nOnce submitted, our reception team will review real-time clinic operatory slots and WhatsApp you your confirmed doctor and chair timing!`
      };
    }

    // 2. Menu Option 1: Timings & Location Information
    if (
      trimmed === '1' ||
      trimmed === '1.' ||
      lower === 'option 1' ||
      lower === 'one' ||
      lower.includes('timings') ||
      lower.includes('timing') ||
      lower.includes('working hours') ||
      lower.includes('opening hours') ||
      lower.includes('address') ||
      lower.includes('location') ||
      lower.includes('kahan hai') ||
      lower.includes('kahan par hai') ||
      lower.includes('where are you')
    ) {
      return {
        intent: 'clinic_info',
        confidence: 0.98,
        extractedEntities: entities,
        suggestedReply: `${clinicName}\n\nAddress: ${clinicAddress}\n\nWorking Hours:\n${workingHours}\n\nHelpline: ${helpline}\n\nTo book your appointment slot, reply '2' or click:\n${bookingUrl}`
      };
    }

    // 3. Menu Option 3: Receptionist / Human Handover
    if (
      trimmed === '3' ||
      trimmed === '3.' ||
      lower === 'option 3' ||
      lower === 'three' ||
      lower.includes('speak') ||
      lower.includes('talk to doctor') ||
      lower.includes('talk to receptionist') ||
      lower.includes('receptionist') ||
      lower.includes('reception') ||
      lower.includes('human') ||
      lower.includes('agent') ||
      lower.includes('call me') ||
      lower.includes('connect')
    ) {
      return {
        intent: 'reception_handover',
        confidence: 0.98,
        extractedEntities: entities,
        suggestedReply: `You have been connected to the ${clinicName} reception desk. A team member is reviewing your chat and will assist you shortly, or call us directly at ${helpline}.`
      };
    }

    // 4. Inbound Greetings / Menu Request Trigger (Option 2b Auto-Menu)
    if (
      /^(hi|hello|hey|namaste|menu|start|options|help|halo|salaam)[.!]?$/i.test(trimmed) ||
      lower === 'menu' ||
      lower === 'help' ||
      lower === 'options'
    ) {
      return {
        intent: 'clinic_menu',
        confidence: 0.98,
        extractedEntities: entities,
        suggestedReply: `Welcome to ${clinicName}!\n\nPlease reply with a number to proceed:\n1. Clinic Timings & Location\n2. Book an Appointment (Preferred Date & Slot)\n3. Speak with Receptionist / Doctor`
      };
    }

    // Acute dental pain / emergency
    if (
      lower.includes('tooth pain') || 
      lower.includes('dard') || 
      lower.includes('bleeding') || 
      lower.includes('swelling') ||
      lower.includes('severe pain') ||
      lower.includes('emergency')
    ) {
      return { 
        intent: 'emergency_pain', 
        confidence: 0.95, 
        extractedEntities: { ...entities, urgency: 'high' },
        suggestedReply: `I understand you are experiencing severe dental discomfort. ${clinicName} prioritizes emergency cases. Please call our emergency helpline at ${helpline} or request an immediate emergency slot here:\n${bookingUrl}`
      };
    }

    // Clear aligners / Invisalign / Braces
    if (lower.includes('aligner') || lower.includes('braces') || lower.includes('invisalign') || lower.includes('crooked teeth')) {
      return { 
        intent: 'aligners_inquiry', 
        confidence: 0.9, 
        extractedEntities: { ...entities, procedure: 'aligners' },
        suggestedReply: `We offer US-FDA approved clear invisible aligners with 3D digital smile simulation. You can request a digital scan consultation here:\n${bookingUrl}`
      };
    }

    // Dental Implants / Missing Teeth
    if (lower.includes('implant') || lower.includes('teeth fixing') || lower.includes('missing tooth') || lower.includes('daant lagwana')) {
      return { 
        intent: 'implant_inquiry', 
        confidence: 0.9, 
        extractedEntities: { ...entities, procedure: 'implants' },
        suggestedReply: `We specialize in painless single-day titanium dental implants. You can book an implant assessment with Dr. Manoj here:\n${bookingUrl}`
      };
    }

    // Invoicing / Bill / UPI Payment questions
    if (lower.includes('bill') || lower.includes('invoice') || lower.includes('payment') || lower.includes('upi') || lower.includes('receipt')) {
      return {
        intent: 'invoice_inquiry',
        confidence: 0.88,
        extractedEntities: entities,
        suggestedReply: 'You can view and settle your dental invoice instantly via UPI QR code. Sending you your clinic billing receipt.'
      };
    }

    // Generic booking appointment fallback
    if (lower.includes('book') || lower.includes('appointment') || lower.includes('slot') || lower.includes('consult')) {
      return { 
        intent: 'book_appointment', 
        confidence: 0.85, 
        extractedEntities: entities, 
        targetStage: 'consultation_booked',
        suggestedReply: `I would be happy to book your dental consultation. Please use our quick booking link below to select your preferred date and slot window:\n\n${bookingUrl}`
      };
    }

    return { intent: 'general_query', confidence: 0.5, extractedEntities: entities };
  }

  /**
   * 5. Interactive Hook: Triggered when customer clicks a WhatsApp quick reply button or list menu item
   */
  async onInteractiveReply(params: {
    tenantId: string;
    customerId: string;
    actionId: string;
    title: string;
    payload?: any;
    session?: any;
  }): Promise<void | IIntentParseResult> {
    const { actionId, title, customerId, tenantId } = params;

    if (actionId === 'book_appointment' || actionId === 'open_booking_link' || actionId === 'menu_option_2') {
      const { bookingUrl } = await this.resolveClinicContext(tenantId);
      return {
        intent: 'book_appointment_link',
        confidence: 0.99,
        extractedEntities: {},
        targetStage: 'consultation_booked',
        suggestedReply: `Please use our quick booking link below to select your preferred date, timing slot (Morning, Afternoon, or Evening), and treatment:\n\n${bookingUrl}\n\nOnce submitted, our reception team will review real-time clinic operatory slots and WhatsApp you your confirmed doctor and chair timing!`
      };
    }

    if (actionId.startsWith('book_slot_') || actionId === 'confirm_booking') {
      return {
        intent: 'slot_confirmed',
        confidence: 0.98,
        extractedEntities: { slot: title },
        targetStage: 'consultation_booked',
        suggestedReply: `Thank you! Your dental consultation has been reserved for ${title}. We look forward to seeing you at the clinic.`
      };
    }

    if (actionId === 'pay_upi' || actionId === 'request_invoice') {
      return {
        intent: 'pay_invoice',
        confidence: 0.98,
        extractedEntities: { customerId },
        suggestedReply: 'Generating your secure UPI payment QR code. You can pay via GPay, PhonePe, or Paytm.'
      };
    }

    if (actionId === 'reschedule') {
      return {
        intent: 'reschedule_appointment',
        confidence: 0.95,
        extractedEntities: {},
        suggestedReply: 'Please select a new preferred date and chair slot from our calendar.'
      };
    }

    return undefined;
  }

  /**
   * 6. Conversational Flow Step Hook: Advances clinical triage state machine
   */
  async onSessionStep(params: {
    session: any;
    input: { text?: string; actionId?: string; payload?: any };
    customer: any;
    tenant: any;
  }): Promise<{ nextStep?: string; complete?: boolean; reply?: any }> {
    const currentStep = params.session?.currentStep || params.session?.step || 'triage_start';
    const text = params.input.text?.toLowerCase() || '';

    if (currentStep === 'triage_start') {
      if (text.includes('pain') || text.includes('emergency')) {
        return {
          nextStep: 'triage_pain_duration',
          reply: {
            text: 'We are prioritizing your dental emergency. How long have you had this tooth pain (e.g. today, 2-3 days, or chronic)?'
          }
        };
      }
      return {
        nextStep: 'triage_routine_preference',
        reply: {
          text: 'Welcome to our dental clinic. Would you prefer a morning or evening consultation?'
        }
      };
    }

    if (currentStep === 'triage_pain_duration') {
      const tenantId = params.tenant?._id?.toString();
      const attendingDoc = tenantId
        ? await DentalStaff.findOne({ tenantId, accountStatus: 'Active', roleName: { $regex: /doctor|dentist|admin/i } }).lean()
        : null;
      const docLabel = attendingDoc?.name || 'our duty dentist';
      return {
        nextStep: 'triage_confirm_slot',
        complete: false,
        reply: {
          text: `Thank you for the details. Operatory 1 has an upcoming priority opening with ${docLabel}. Would you like us to confirm this chair?`
        }
      };
    }

    if (currentStep === 'triage_confirm_slot' || currentStep === 'triage_routine_preference') {
      return {
        complete: true,
        reply: {
          text: 'Your chair reservation is confirmed! You will receive a WhatsApp reminder 2 hours prior to your visit.'
        }
      };
    }

    return { complete: true };
  }

  /**
   * 7. Stage Lifecycle Hook: Triggered when customer transitions between pipeline stages
   */
  async onStageChanged(params: {
    tenantId: string;
    customerId: string;
    fromStage: string;
    toStage: string;
  }): Promise<void> {
    const { tenantId, customerId, toStage } = params;
    const customer = await Customer.findOne({ _id: customerId, tenantId });
    if (!customer) return;

    if (toStage === 'treatment_completed') {
      // Send post-operative care instructions
      const postOpDate = new Date(Date.now() + 15 * 60 * 1000); // 15 mins post-visit
      await ScheduledMessage.create({
        tenantId,
        customerId,
        recipientPhone: customer.phone,
        jobType: 'custom',
        scheduledAt: postOpDate,
        payload: {
          customText: `Dear ${customer.name}, here are your post-treatment care tips: avoid very hot/cold beverages for 24h, take prescribed medicines after meals, and contact us immediately if you have any questions.`
        }
      });
      console.log(`[DentalAdapter] Queued post-operative instructions for ${customer.phone}`);
    }
  }

  /**
   * 8. Media Intake Hook: Triggered when patient sends X-ray (IOPA, OPG, CBCT) or photo
   */
  async onMediaReceived(params: {
    tenantId: string;
    customerId: string;
    mediaType: string;
    mediaUrl: string;
    mimeType?: string;
    caption?: string;
  }): Promise<void> {
    const { tenantId, customerId, mediaType, mediaUrl, mimeType, caption } = params;
    const customer = await Customer.findOne({ _id: customerId, tenantId });
    if (!customer) return;

    // Add radiology tags
    const existingTags = customer.tags || [];
    const newTags = Array.from(new Set([...existingTags, 'xray_received', 'radiology_pending_review']));

    customer.tags = newTags;
    if (caption) {
      if (!customer.customFields) {
        customer.customFields = new Map<string, any>();
      }
      customer.customFields.set('lastRadiologyCaption', caption);
      customer.customFields.set('lastRadiologyUrl', mediaUrl);
    }
    await customer.save();

    // Extract FDI tooth numbers from caption if mentioned (e.g. "#36", "tooth 36")
    const toothSet = new Set<number>();
    if (caption) {
      const fdiRegex = /(?:^|[\s#,/(])#?(1[1-8]|2[1-8]|3[1-8]|4[1-8]|5[1-5]|6[1-5]|7[1-5]|8[1-5])\b/g;
      let match: RegExpExecArray | null;
      while ((match = fdiRegex.exec(caption)) !== null) {
        toothSet.add(parseInt(match[1], 10));
      }
    }

    // Infer media category
    const captionLower = (caption || '').toLowerCase();
    const mimeLower = (mimeType || '').toLowerCase();
    let category: DentalClinicalMediaCategory = 'iopa';
    if (captionLower.includes('opg') || captionLower.includes('panoramic')) {
      category = 'opg';
    } else if (captionLower.includes('cbct') || captionLower.includes('cone beam') || captionLower.includes('3d')) {
      category = 'cbct';
    } else if (captionLower.includes('intraoral') || captionLower.includes('photo') || captionLower.includes('smile')) {
      category = 'intraoral';
    } else if (mediaType === 'document' || mimeLower.includes('pdf')) {
      category = 'document';
    } else if (captionLower.includes('iopa') || captionLower.includes('xray') || captionLower.includes('x-ray') || captionLower.includes('rvg')) {
      category = 'iopa';
    }

    // Infer branchId from customer customFields or primary DentalBranch
    let branchId = '';
    if (customer.customFields) {
      branchId = customer.customFields instanceof Map
        ? String(customer.customFields.get('branchId') || '')
        : String((customer.customFields as any).branchId || '');
    }
    if (!branchId) {
      const primaryBranch =
        (await DentalBranch.findOne({ tenantId, isPrimary: true, isActive: true }).lean()) ||
        (await DentalBranch.findOne({ tenantId, isActive: true }).lean());
      branchId = (primaryBranch as any)?.branchId || 'branch_calicut';
    }

    try {
      await DentalClinicalMedia.create({
        tenantId: String(tenantId),
        branchId,
        customerId: customer._id.toString(),
        patientName: customer.name || customer.phone || 'Patient',
        toothNumbers: Array.from(toothSet),
        category,
        url: mediaUrl,
        mimeType: mimeType || (mediaType === 'document' ? 'application/pdf' : 'image/jpeg'),
        caption: caption || '',
        source: 'whatsapp',
        capturedAt: new Date()
      });
    } catch (mediaErr: any) {
      console.warn(`[DentalAdapter] Could not persist DentalClinicalMedia:`, mediaErr.message);
    }

    console.log(`[DentalAdapter] Logged incoming ${mediaType} radiology media for patient ${customer.phone}: ${mediaUrl}`);
  }
}

export default DentalAdapter;
