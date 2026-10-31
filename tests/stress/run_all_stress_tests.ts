/**
 * tests/stress/run_all_stress_tests.ts
 *
 * Master Empirical Stress Test Runner for Challenger 1
 * Executes and aggregates results across all 5 assigned challenge dimensions:
 * 1. 100k Bulk Broadcast Surge vs Transactional Starvation
 * 2. 200 Voice Notes/sec Surge vs Webhook Streaming & Worker Bottlenecks
 * 3. MongoDB Compound Hashed Sharding ({ tenantId: "hashed", _id: 1 })
 * 4. Redis Failover, Topology Conflicts & Offline Queue Behavior
 * 5. Slot Hold Mutex (Redlock) Race Conditions & Interval Overlap Bug
 */

import { execSync } from 'child_process';

interface TestSuite {
  challengeId: number;
  name: string;
  scriptPath: string;
}

const suites: TestSuite[] = [
  {
    challengeId: 1,
    name: '100k Bulk Broadcast Surge vs Transactional Starvation (BullMQ Topology)',
    scriptPath: 'tests/stress/test_broadcast_starvation.ts'
  },
  {
    challengeId: 2,
    name: '200 Voice Notes/sec Surge vs Ingress OOM & Downstream Quotas',
    scriptPath: 'tests/stress/test_voice_surge_benchmark.ts'
  },
  {
    challengeId: 3,
    name: 'MongoDB Compound Hashed Sharding ({ tenantId: "hashed", _id: 1 })',
    scriptPath: 'tests/stress/test_mongodb_sharding_simulation.ts'
  },
  {
    challengeId: 4,
    name: 'Redis Failover, Offline Queue Loss & Topology Contradictions',
    scriptPath: 'tests/stress/test_redis_failover.ts'
  },
  {
    challengeId: 5,
    name: 'Slot Hold Mutex (Redlock) Race Conditions & Overlap Query Flaws',
    scriptPath: 'tests/stress/test_slot_race_conditions.ts'
  }
];

console.log('========================================================================');
console.log('THARO CORE ENTERPRISE ROADMAP - EMPIRICAL STRESS TEST HARNESS (CHALLENGER 1)');
console.log('========================================================================\n');

const results: { challengeId: number; name: string; status: 'FAILURES_FOUND' | 'PASSED'; summary: string }[] = [];

for (const suite of suites) {
  console.log(`>>> Running Suite ${suite.challengeId}: ${suite.name}...`);
  try {
    const output = execSync(`node ${suite.scriptPath}`, { stdio: 'pipe' }).toString();
    console.log(output);
    results.push({
      challengeId: suite.challengeId,
      name: suite.name,
      status: 'PASSED',
      summary: 'No critical defects reproduced under baseline conditions.'
    });
  } catch (err: any) {
    const stdout = err.stdout?.toString() || '';
    const stderr = err.stderr?.toString() || '';
    console.log(stdout);
    if (stderr) console.error(stderr);
    results.push({
      challengeId: suite.challengeId,
      name: suite.name,
      status: 'FAILURES_FOUND',
      summary: 'Critical failure modes and architectural deficiencies reproduced.'
    });
  }
  console.log('------------------------------------------------------------------------\n');
}

console.log('========================================================================');
console.log('FINAL CHALLENGER 1 EMPIRICAL SCORECARD');
console.log('========================================================================');
results.forEach(r => {
  const icon = r.status === 'FAILURES_FOUND' ? '🚨 DEFECTS FOUND' : '✅ ROBUST';
  console.log(`[Challenge ${r.challengeId}] ${icon} - ${r.name}`);
});
console.log('========================================================================');
