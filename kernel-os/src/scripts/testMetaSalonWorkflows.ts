import assert from 'assert';
import {
  buildDualFormatTemplate,
  classifyTemplateCategoryIntent,
  extractMetaCategoryErrorNotice,
  formatNumberedPlainTextMenu,
  renderPlainTextWithParams,
} from '../core/templates/templateCategoryClassifier';
import {
  SALON_FIXED_TEMPLATES,
  SALON_TEMPLATE_LIBRARY,
  SALON_WORKFLOW_KEY_TO_TEMPLATE,
} from '../core/templates/salonTemplateLibrary';
import { buildCompletionWhatsAppCopy } from '../core/messaging/smartInterceptor';
import { evaluateTwoHourReminderWindow } from '../core/salon/salonMessagingWorkflows';

function run() {
  // 1. Verify all 7 fixed Salon templates exist and generate dual-format open-window copy
  assert.strictEqual(SALON_FIXED_TEMPLATES.length, 7, 'Expected 7 fixed Salon workflow templates');
  assert.ok(SALON_TEMPLATE_LIBRARY.length >= 15, 'Expected comprehensive Salon + Meta utility library');

  const bookingTpl = SALON_WORKFLOW_KEY_TO_TEMPLATE.salon_booking_confirmation;
  assert.ok(bookingTpl, 'Missing salon_booking_confirmation workflow mapping');
  const dualBooking = buildDualFormatTemplate(bookingTpl.components);
  assert.ok(
    dualBooking.plainTextMenuPreview.includes('Press 1 for YES - Confirm'),
    'Expected numbered Press 1 option in plainTextMenuPreview'
  );
  assert.ok(
    dualBooking.plainTextMenuPreview.includes('Press 2 for Reschedule'),
    'Expected numbered Press 2 option in plainTextMenuPreview'
  );
  assert.ok(
    dualBooking.plainTextMenuPreview.includes('Press 3 for Cancel Booking'),
    'Expected numbered Press 3 option in plainTextMenuPreview'
  );
  assert.deepStrictEqual(
    dualBooking.interactiveOptions.map((o) => o.actionId),
    ['confirm_appointment', 'reschedule_appointment', 'cancel_appointment'],
    'Interactive actionIds must map cleanly to Salon booking actions'
  );

  // Verify parameter substitution preserves numbered menu
  const renderedOpenWindow = formatNumberedPlainTextMenu(
    renderPlainTextWithParams(dualBooking.plainTextBody, [
      'Aarav',
      'Aura Salon',
      'Haircut with Rahul',
      'Thu 26 Nov 03:00 PM',
    ]),
    dualBooking.interactiveOptions
  );
  assert.ok(renderedOpenWindow.includes('Please reply YES to confirm.'));
  assert.ok(renderedOpenWindow.includes('Press 1 for YES - Confirm'));

  // 2. Verify Utility vs Marketing classifier
  const utilIntent = classifyTemplateCategoryIntent({
    bodyText:
      'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.',
    requestedCategory: 'UTILITY',
  });
  assert.strictEqual(utilIntent.recommendedCategory, 'UTILITY');
  assert.strictEqual(utilIntent.willLikelyReclassifyToMarketing, false);

  const reviewInUtilIntent = classifyTemplateCategoryIntent({
    bodyText:
      'Hello {{1}}, thanks for visiting {{2}}! Leave us a Google review here: {{3}} and enjoy 20% off discount coupon.',
    requestedCategory: 'UTILITY',
  });
  assert.strictEqual(reviewInUtilIntent.recommendedCategory, 'MARKETING');
  assert.strictEqual(reviewInUtilIntent.willLikelyReclassifyToMarketing, true);
  assert.ok(reviewInUtilIntent.warningMessage && reviewInUtilIntent.warningMessage.includes('MARKETING'));

  // 3. Verify Meta category error / reclassification notice repetition
  const metaReclassErr = {
    response: {
      data: {
        error: {
          code: 100,
          error_subcode: 2388072,
          error_user_title: 'Template category mismatch',
          error_user_msg: 'This template contains promotional content and will be converted to MARKETING.',
        },
      },
    },
  };
  const extractedErr = extractMetaCategoryErrorNotice(metaReclassErr, 'UTILITY');
  assert.strictEqual(extractedErr.reclassified, true);
  assert.strictEqual(extractedErr.finalCategory, 'MARKETING');
  assert.ok(
    extractedErr.notice?.includes('This template contains promotional content and will be converted to MARKETING.')
  );

  // 4. Verify strict 5-hour reminder exception rule
  const baseNow = new Date('2026-11-25T10:00:00.000Z').getTime();
  const within5h = evaluateTwoHourReminderWindow(new Date(baseNow + 4.5 * 60 * 60 * 1000), baseNow);
  assert.strictEqual(within5h.shouldSchedule, false);
  assert.strictEqual(within5h.skippedReason, 'booked_within_5h_window');

  const exact5h = evaluateTwoHourReminderWindow(new Date(baseNow + 5 * 60 * 60 * 1000), baseNow);
  assert.strictEqual(exact5h.shouldSchedule, false);
  assert.strictEqual(exact5h.skippedReason, 'booked_within_5h_window');

  const beyond5hStart = new Date(baseNow + 6 * 60 * 60 * 1000);
  const beyond5h = evaluateTwoHourReminderWindow(beyond5hStart, baseNow);
  assert.strictEqual(beyond5h.shouldSchedule, true);
  assert.strictEqual(
    beyond5h.reminderScheduledAt?.getTime(),
    beyond5hStart.getTime() - 2 * 60 * 60 * 1000
  );

  // 5. Verify all 6 Salon completion actions produce expected outputs
  assert.strictEqual(
    buildCompletionWhatsAppCopy({
      vertical: 'salon',
      action: 'complete_only',
      customerName: 'Aarav',
      businessName: 'Aura Salon',
    }),
    null
  );
  const tyCopy = buildCompletionWhatsAppCopy({
    vertical: 'salon',
    action: 'thank_you_only',
    customerName: 'Aarav',
    businessName: 'Aura Salon',
    providerName: 'Rahul M.',
    followUpSubject: 'Haircut',
  });
  assert.ok(tyCopy && !tyCopy.includes('g.page'));

  const reviewCopy = buildCompletionWhatsAppCopy({
    vertical: 'salon',
    action: 'review_and_thank_you',
    customerName: 'Aarav',
    businessName: 'Aura Salon',
    reviewUrl: 'https://g.page/r/aura-salon',
  });
  assert.ok(reviewCopy && reviewCopy.includes('https://g.page/r/aura-salon'));

  const fuReviewCopy = buildCompletionWhatsAppCopy({
    vertical: 'salon',
    action: 'followup_and_review',
    customerName: 'Aarav',
    businessName: 'Aura Salon',
    followUpDateLabel: 'Dec 24',
    followUpTimeLabel: '15:00',
    reviewUrl: 'https://g.page/r/aura-salon',
  });
  assert.ok(fuReviewCopy && fuReviewCopy.includes('reply YES to confirm') && fuReviewCopy.includes('https://g.page/r/aura-salon'));

  const allThreeCopy = buildCompletionWhatsAppCopy({
    vertical: 'salon',
    action: 'complete_all_three',
    customerName: 'Aarav',
    businessName: 'Aura Salon',
    followUpDateLabel: 'Dec 24',
    followUpTimeLabel: '15:00',
    reviewUrl: 'https://g.page/r/aura-salon',
  });
  assert.ok(
    allThreeCopy &&
      allThreeCopy.includes('thank you for visiting') &&
      allThreeCopy.includes('follow-up booking') &&
      allThreeCopy.includes('reply YES to confirm') &&
      allThreeCopy.includes('https://g.page/r/aura-salon')
  );

  console.log('ALL_META_SALON_TESTS_PASSED');
}

run();
