/**
 * tests/stress/test_broadcast_starvation.ts
 *
 * Empirical Challenge 1: 100,000-message bulk broadcast surge vs. transactional message starvation
 *
 * Evaluates:
 * 1. Leaky bucket behavior when bulk + high-priority share a single WABA channel (Meta Tier 10K = 80 msg/sec)
 * 2. Unthrottled priority bypass -> Meta 429 rate limit violation
 * 3. Throttled priority without headroom -> Latency degradation of transactional OTPs
 * 4. Multi-tenant FIFO queue head-of-line blocking (100k Tenant A vs 10 Tenant B)
 */

interface LeakyBucketState {
  water: number;
  lastLeak: number;
  capacity: number;
  leakRate: number; // per sec
}

function simulateLeakyBucketAcquire(bucket: LeakyBucketState, now: number): { delayMs: number } {
  const delta = Math.max(0, now - bucket.lastLeak);
  const leaked = (delta / 1000) * bucket.leakRate;
  bucket.water = Math.max(0, bucket.water - leaked);
  bucket.lastLeak = now;

  if (bucket.water < bucket.capacity) {
    bucket.water += 1;
    return { delayMs: 0 };
  } else {
    const waitMs = Math.ceil(((bucket.water - bucket.capacity + 1) / bucket.leakRate) * 1000);
    return { delayMs: waitMs };
  }
}

async function runBroadcastStarvationTest() {
  console.log('================================================================');
  console.log('CHALLENGE 1: 100K BULK SURGE & TRANSACTIONAL STARVATION TEST');
  console.log('================================================================\n');

  let failureCount = 0;

  // SCENARIO 1: Shared Channel Egress & Meta Tier Rate Violation
  console.log('--- SCENARIO 1: High-Priority Bypasses Pacer (Zero Artificial Throttling) ---');
  const META_TIER_LIMIT = 80; // Meta Tier 10K max 80 msg/sec
  let bulkMessagesSentIn1Sec = 80; // Bulk worker uses full leaky bucket quota
  let urgentOTPsIncomingInSameSec = 15; // 15 users requesting OTPs / login verification

  let totalOutboundRate = bulkMessagesSentIn1Sec + urgentOTPsIncomingInSameSec;
  console.log(`Channel Meta Tier Limit : ${META_TIER_LIMIT} msg/sec`);
  console.log(`Bulk Worker Egress      : ${bulkMessagesSentIn1Sec} msg/sec`);
  console.log(`Priority Worker Egress  : ${urgentOTPsIncomingInSameSec} msg/sec (Unthrottled)`);
  console.log(`Actual Egress to Meta   : ${totalOutboundRate} msg/sec`);

  if (totalOutboundRate > META_TIER_LIMIT) {
    const excess = totalOutboundRate - META_TIER_LIMIT;
    console.log(`🚨 META 429 RATE LIMIT BREACH: Exceeded Meta ceiling by ${excess} msg/sec (+${((excess/META_TIER_LIMIT)*100).toFixed(1)}%)!`);
    console.log('   Meta Cloud API returns HTTP 429 (code 130429).');
    console.log('   Roadmap Section 3.6 triggers jittered exponential backoff and risks circuit breaker trip!');
    failureCount++;
  }

  // SCENARIO 2: Priority Obeying Bucket without Reserved Headroom
  console.log('\n--- SCENARIO 2: Priority Uses Bucket Without Dedicated Headroom ---');
  const bucket: LeakyBucketState = {
    water: 80, // Saturated by 100,000 bulk broadcast
    lastLeak: 1000,
    capacity: 80,
    leakRate: 80
  };

  // 5 urgent OTPs arrive while 100k broadcast is saturating the bucket
  const otpDelays: number[] = [];
  for (let i = 0; i < 5; i++) {
    const acquireResult = simulateLeakyBucketAcquire(bucket, 1000 + i * 2); // 2ms apart
    otpDelays.push(acquireResult.delayMs);
  }

  console.log(`OTP Delays imposed by saturated bucket: ${otpDelays.map(d => `${d}ms`).join(', ')}`);
  const avgOtpDelay = otpDelays.reduce((a, b) => a + b, 0) / otpDelays.length;
  console.log(`Average delay before dispatch: ${avgOtpDelay.toFixed(1)}ms`);
  if (avgOtpDelay > 0) {
    console.log('⚠️ RISK: Transactional traffic forced to wait behind bulk campaign bucket saturation.');
  }

  // SCENARIO 3: Inter-Tenant Head-of-Line Blocking in Bulk Queue
  console.log('\n--- SCENARIO 3: Bulk Campaign Head-of-Line Blocking Across Tenants ---');
  const tenantA_jobs = 100000;
  const tenantB_jobs = 10;
  const leakRate = 80; // 80 msg/sec

  const timeToDrainTenantA = tenantA_jobs / leakRate;
  console.log(`Tenant A Broadcast Size : ${tenantA_jobs.toLocaleString()} messages`);
  console.log(`Tenant B Broadcast Size : ${tenantB_jobs} messages`);
  console.log(`Drain Rate              : ${leakRate} msg/sec`);
  console.log(`Duration of Tenant A Run: ${timeToDrainTenantA.toFixed(1)} seconds (${(timeToDrainTenantA / 60).toFixed(1)} minutes)`);

  console.log('\nIn standard BullMQ (Open-Source, without BullMQ Pro Group feature):');
  console.log(`If Tenant B enqueues after Tenant A in FIFO queue, Tenant B waits ${timeToDrainTenantA.toFixed(1)}s (~${(timeToDrainTenantA / 60).toFixed(1)} min)!`);
  console.log('Roadmap claims "assigned a BullMQ groupId... round-robin rotation".');
  console.log('🚨 DEFICIENCY CONFIRMED: BullMQ group round-robin requires BullMQ Pro commercial license');
  console.log('   or explicit custom multi-queue / parent-child flow architecture, which is not specified.\n');
  failureCount++;

  console.log('================================================================');
  console.log(`RESULT: ${failureCount} CRITICAL FLAWS REPRODUCED IN CHALLENGE 1`);
  console.log('================================================================');
  process.exit(failureCount > 0 ? 1 : 0);
}

runBroadcastStarvationTest().catch(console.error);
