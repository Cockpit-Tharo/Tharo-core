import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import getAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getWeddingGuestIssueModel from '../models/WeddingGuestIssue';
import getWeddingContactModel from '../models/WeddingContact';
import getWeddingAutomationRuleModel from '../models/WeddingAutomationRule';
import getMediaPostModel from '../models/MediaPost';
import getWeddingGameModel from '../models/WeddingGame';
import getCrewPassModel from '../models/CrewPass';
import {
  clearDemoWeddingForAgency,
  ensureDemoWeddingForAgency,
  resetDemoWeddingForAgency,
} from '../services/demoWeddingSeeder';
import {
  computeCanonicalHouseholdRsvpStatus,
  doesHouseholdNeedRoomCanonical,
  isPickupBatchActiveOrComplete,
  normalizeCeremonyState,
  normalizeHamperStatus,
  normalizeRsvpStatus,
} from '../utils/weddingStatusCanonical';

async function main() {
  const mongod = await MongoMemoryServer.create();
  try {
    process.env.WEDDING_MONGO_URI = mongod.getUri();
    await initWeddingConnection();

    // 1. Unit tests for canonical status mappers
    assert.equal(normalizeRsvpStatus('maybe'), 'pending');
    assert.equal(normalizeRsvpStatus('attending'), 'confirmed');
    assert.equal(normalizeRsvpStatus('partial'), 'confirmed');
    assert.equal(normalizeRsvpStatus('cancelled'), 'declined');
    assert.equal(normalizeRsvpStatus('rejected'), 'declined');
    assert.equal(normalizeRsvpStatus('unconfirmed'), 'pending');
    assert.equal(normalizeRsvpStatus(null), 'pending');

    assert.equal(normalizeCeremonyState('ended'), 'completed');
    assert.equal(normalizeCeremonyState('ongoing'), 'live');
    assert.equal(normalizeCeremonyState('upcoming'), 'scheduled');
    assert.equal(normalizeCeremonyState('pre_event'), 'scheduled');
    assert.equal(normalizeCeremonyState('delayed'), 'delayed');

    assert.equal(isPickupBatchActiveOrComplete('dropped'), true);
    assert.equal(isPickupBatchActiveOrComplete('picked_up'), true);
    assert.equal(isPickupBatchActiveOrComplete('en_route'), false);
    assert.equal(normalizeHamperStatus(null, true), 'placed_in_room');
    assert.equal(normalizeHamperStatus(null, false), 'not_needed');

    assert.equal(
      computeCanonicalHouseholdRsvpStatus({
        members: [
          { invitedCeremonyIds: ['c1'], ceremonyRsvps: [{ ceremonyId: 'c1', status: 'attending' }] },
          { invitedCeremonyIds: ['c1'], ceremonyRsvps: [{ ceremonyId: 'c1', status: 'pending' }] },
        ],
      }),
      'confirmed'
    );
    assert.equal(
      computeCanonicalHouseholdRsvpStatus({
        members: [
          { invitedCeremonyIds: ['c1'], ceremonyRsvps: [{ ceremonyId: 'c1', status: 'declined' }] },
          { invitedCeremonyIds: ['c1'], ceremonyRsvps: [{ ceremonyId: 'c1', status: 'pending' }] },
        ],
      }),
      'pending'
    );
    assert.equal(
      computeCanonicalHouseholdRsvpStatus({
        members: [
          { invitedCeremonyIds: ['c1'], ceremonyRsvps: [{ ceremonyId: 'c1', status: 'declined' }] },
        ],
      }),
      'declined'
    );

    assert.equal(doesHouseholdNeedRoomCanonical({ rsvpStatus: 'confirmed', needsRoom: 'yes' }, { onlyConfirmed: true }), true);
    assert.equal(doesHouseholdNeedRoomCanonical({ rsvpStatus: 'confirmed', needsRoom: 'own_stay' }, { onlyConfirmed: true }), false);
    assert.equal(doesHouseholdNeedRoomCanonical({ rsvpStatus: 'declined', needsRoom: 'yes' }, { onlyConfirmed: true }), false);
    assert.equal(doesHouseholdNeedRoomCanonical({ rsvpStatus: 'pending', needsRoom: 'yes' }, { onlyConfirmed: true }), false);
    console.log('✅ 1. Canonical mapper assertions passed');

    // 2. Track B: Isolated Demo Wedding Load / Reset / Clear protecting real weddings & contacts
    const Agency = getAgencyModel();
    const WeddingUser = getWeddingUserModel();
    const Wedding = getWeddingModelDef();
    const Ceremony = getCeremonyModel();
    const Household = getHouseholdModel();
    const Room = getRoomModel();
    const TravelBatch = getTravelBatchModel();
    const Issue = getWeddingGuestIssueModel();
    const Contact = getWeddingContactModel();
    const AutomationRule = getWeddingAutomationRuleModel();
    const MediaPost = getMediaPostModel();
    const WeddingGame = getWeddingGameModel();
    const CrewPass = getCrewPassModel();

    const agency = await Agency.create({
      name: 'Stage 2 Test Agency',
      slug: `stage2-${Date.now()}`,
      primaryEmail: `stage2-${Date.now()}@test.local`,
      primaryPhoneE164: '+919820000201',
    });
    const planner = await WeddingUser.create({
      agencyId: agency._id,
      email: `stage2-${Date.now()}@test.local`,
      phoneE164: '+919820000201',
      name: 'Stage 2 Admin',
      role: 'planner',
      agencyRole: 'super_admin',
      isActive: true,
    });

    const realWedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Real Client Wedding',
      coupleNames: { partner1: 'Aarav', partner2: 'Meera' },
      subdomainSlug: `real-${Date.now()}`,
      startDate: new Date('2027-02-10'),
      endDate: new Date('2027-02-12'),
      venueCity: 'Udaipur',
      venueCountry: 'IN',
      venueTimezone: 'Asia/Kolkata',
      baseThemeTokens: {
        background: '#FAF7F2',
        surface: '#FFFFFF',
        primary: '#8B1E2D',
        accent: '#C99A46',
        ink: '#2A1D1B',
        mutedInk: '#6B5A56',
        motifAsset: 'lotus_royal',
      },
      toneCopy: {
        default: {
          greeting: 'Warmest welcome',
          rsvpPrompt: 'Kindly confirm your presence',
          arrivalWelcome: 'Welcome to the celebration',
        },
      },
      status: 'active',
      lifecycleStatus: 'active',
      isDemo: false,
    });
    const realContact = await Contact.create({
      agencyId: agency._id,
      fullName: 'Real Uncle',
      phoneE164: '+919800001111',
      isDemo: false,
    });

    const demoLoaded = await ensureDemoWeddingForAgency(String(agency._id));
    assert.ok(demoLoaded?._id, 'Demo wedding must be created');
    assert.equal(demoLoaded.isDemo, true);

    const [ceremonies, households, rooms, batches, issues, rules, demoContacts, mediaCount, gameCount, crewCount] =
      await Promise.all([
        Ceremony.find({ weddingId: demoLoaded._id }).lean(),
        Household.find({ weddingId: demoLoaded._id }).lean(),
        Room.find({ weddingId: demoLoaded._id }).lean(),
        TravelBatch.find({ weddingId: demoLoaded._id }).lean(),
        Issue.find({ weddingId: demoLoaded._id }).lean(),
        AutomationRule.find({ weddingId: demoLoaded._id }).lean(),
        Contact.find({ agencyId: agency._id, isDemo: true }).lean(),
        MediaPost.countDocuments({ weddingId: demoLoaded._id }),
        WeddingGame.countDocuments({ weddingId: demoLoaded._id }),
        CrewPass.countDocuments({ weddingId: demoLoaded._id }),
      ]);

    assert.equal(ceremonies.length, 5, 'Expected 5 demo ceremonies');
    assert.equal(ceremonies.filter((c: any) => c.state === 'completed').length, 1);
    assert.equal(ceremonies.filter((c: any) => c.state === 'live').length, 1);
    assert.equal(ceremonies.filter((c: any) => c.state === 'scheduled').length, 3);

    assert.equal(households.length, 40, 'Expected 40 demo households');
    assert.equal(
      households.filter((h: any) => h.rsvpStatus === 'partial' || h.rsvpStatus === 'maybe').length,
      0,
      'Zero partial/maybe demo households allowed'
    );
    assert.equal(rooms.length, 16, 'Expected 16 demo rooms');
    assert.equal(rooms.some((r: any) => r.visibility === 'maintenance'), true);
    assert.equal(rooms.some((r: any) => r.visibility === 'checked_in' && r.keyHandedOver), true);
    assert.equal(batches.length, 6, 'Expected 6 demo pickup batches');
    assert.equal(issues.length, 4, 'Expected 4 demo guest issues');
    assert.equal(mediaCount, 0, 'Zero retired MediaPost docs allowed');
    assert.equal(gameCount, 0, 'Zero retired WeddingGame docs allowed');
    assert.equal(crewCount, 0, 'Zero retired CrewPass docs allowed');
    assert.ok(demoContacts.length > 0, 'Demo contacts must be seeded');
    assert.ok(rules.length >= 6, 'Active automation rules must be seeded');
    assert.equal(
      rules.some((r: any) => r.triggerType === 'host_daily_digest'),
      false,
      'Retired host_daily_digest must not be seeded'
    );
    console.log('✅ 2. Track B Demo Load assertions passed');

    // Reset must preserve real wedding & real contact, rebuild demo cleanly
    const demoReset = await resetDemoWeddingForAgency(String(agency._id));
    assert.ok(demoReset?._id);
    assert.equal(await Wedding.countDocuments({ _id: realWedding._id }), 1, 'Real wedding survived reset');
    assert.equal(await Contact.countDocuments({ _id: realContact._id }), 1, 'Real contact survived reset');

    // Clear must delete demo wedding & demo records cleanly while keeping real data
    const cleared = await clearDemoWeddingForAgency(String(agency._id));
    assert.ok(cleared.clearedWeddings >= 1);
    assert.equal(await Wedding.countDocuments({ agencyId: agency._id, isDemo: true }), 0);
    assert.equal(await Ceremony.countDocuments({ weddingId: demoReset._id }), 0);
    assert.equal(await Household.countDocuments({ weddingId: demoReset._id }), 0);
    assert.equal(await Room.countDocuments({ weddingId: demoReset._id }), 0);
    assert.equal(await Contact.countDocuments({ agencyId: agency._id, isDemo: true }), 0);
    assert.equal(await Wedding.countDocuments({ _id: realWedding._id }), 1, 'Real wedding survived clear');
    assert.equal(await Contact.countDocuments({ _id: realContact._id }), 1, 'Real contact survived clear');

    const refreshedPlanner = await WeddingUser.findById(planner._id).lean();
    assert.ok(refreshedPlanner, 'Planner user survived clear');
    console.log('✅ 3. Track B Demo Reset & Clear isolation assertions passed');
  } finally {
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

main()
  .then(() => {
    console.log('ALL STAGE 2 CANONICAL & DEMO ASSERTIONS PASSED');
    process.exit(0);
  })
  .catch((err) => {
    console.error('STAGE 2 TEST FAILED:', err);
    process.exit(1);
  });
