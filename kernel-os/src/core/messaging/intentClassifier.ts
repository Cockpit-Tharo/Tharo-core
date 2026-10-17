/**
 * Enterprise WhatsApp Intent Classifier & Auto-Tagger
 * Analyzes incoming message context to identify customer intent,
 * calculate confidence score, recommend queue routing, and apply auto-tags.
 */

export interface IIntentClassificationResult {
  intent: 'appointment_booking' | 'pricing_inquiry' | 'urgent_complaint' | 'service_inquiry' | 'feedback_review' | 'general_chat';
  label: string;
  confidence: number;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  suggestedQueue: string;
  autoTags: string[];
}

export function classifyMessageIntent(text: string): IIntentClassificationResult {
  if (!text) {
    return {
      intent: 'general_chat',
      label: 'General Inquiry',
      confidence: 0.5,
      priority: 'low',
      suggestedQueue: 'General',
      autoTags: []
    };
  }

  const normalized = text.toLowerCase();

  // 1. Urgent / Medical / Critical Complaint
  const urgentKeywords = ['pain', 'severe', 'urgent', 'bleeding', 'emergency', 'swelling', 'broken', 'infection', 'hurts', 'unbearable', 'disaster'];
  if (urgentKeywords.some(w => normalized.includes(w))) {
    return {
      intent: 'urgent_complaint',
      label: 'Urgent Issue',
      confidence: 0.94,
      priority: 'urgent',
      suggestedQueue: 'Emergency',
      autoTags: ['priority-urgent', 'needs-immediate-reply']
    };
  }

  // 2. Booking / Appointment Request
  const bookingKeywords = ['book', 'appointment', 'slot', 'schedule', 'timing', 'visit', 'available', 'consultation', 'reserve', 'tomorrow', 'saturday', 'sunday', 'morning', 'evening'];
  if (bookingKeywords.some(w => normalized.includes(w))) {
    return {
      intent: 'appointment_booking',
      label: 'Booking Request',
      confidence: 0.91,
      priority: 'high',
      suggestedQueue: 'Appointments',
      autoTags: ['booking-intent']
    };
  }

  // 3. Pricing / Cost Inquiry
  const pricingKeywords = ['price', 'cost', 'fee', 'charge', 'rate', 'how much', 'quote', 'package', 'discount', 'emi', 'estimate'];
  if (pricingKeywords.some(w => normalized.includes(w))) {
    return {
      intent: 'pricing_inquiry',
      label: 'Pricing Inquiry',
      confidence: 0.88,
      priority: 'high',
      suggestedQueue: 'Sales',
      autoTags: ['pricing-lead']
    };
  }

  // 4. Specific Service / Treatment Query
  const serviceKeywords = ['aligners', 'invisalign', 'root canal', 'cleaning', 'whitening', 'implant', 'hair', 'facial', 'property', 'flat', 'villa'];
  if (serviceKeywords.some(w => normalized.includes(w))) {
    return {
      intent: 'service_inquiry',
      label: 'Service Query',
      confidence: 0.85,
      priority: 'medium',
      suggestedQueue: 'Consultation',
      autoTags: ['service-inquiry']
    };
  }

  // 5. Feedback / Appreciation
  const feedbackKeywords = ['thank', 'thanks', 'appreciate', 'great service', 'review', 'helpful', 'satisfied'];
  if (feedbackKeywords.some(w => normalized.includes(w))) {
    return {
      intent: 'feedback_review',
      label: 'Customer Feedback',
      confidence: 0.86,
      priority: 'low',
      suggestedQueue: 'General',
      autoTags: ['satisfied-client']
    };
  }

  return {
    intent: 'general_chat',
    label: 'General Inquiry',
    confidence: 0.72,
    priority: 'low',
    suggestedQueue: 'General',
    autoTags: []
  };
}
