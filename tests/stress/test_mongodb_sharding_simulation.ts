/**
 * tests/stress/test_mongodb_sharding_simulation.ts
 *
 * Empirical Challenge 3: MongoDB Compound Hashed Sharding Scheme ({ tenantId: "hashed", _id: 1 })
 *
 * Evaluates:
 * 1. Single-tenant query targeting vs. Cross-tenant scatter-gather overhead
 * 2. Mega-tenant write skew & hotspotting analysis
 * 3. Failure of queries without tenantId in sharded collections (e.g. ScheduledMessage scans)
 */

import crypto from 'crypto';

// MongoDB uses Murmur3/MD5 to hash fields in hashed indexes
function mongoHash(value: string): bigint {
  const md5 = crypto.createHash('md5').update(value).digest();
  return md5.readBigInt64BE(0); // 64-bit integer hash representation
}

interface Shard {
  id: string;
  minRange: bigint;
  maxRange: bigint;
  queriesHandled: number;
  writesHandled: number;
}

function initializeCluster(shardCount: number): Shard[] {
  const shards: Shard[] = [];
  const minBigInt = -9223372036854775808n;
  const maxBigInt = 9223372036854775807n;
  const totalRange = maxBigInt - minBigInt;
  const step = totalRange / BigInt(shardCount);

  let currentMin = minBigInt;
  for (let i = 0; i < shardCount; i++) {
    const nextMax = (i === shardCount - 1) ? maxBigInt : currentMin + step;
    shards.push({
      id: `shard_${i + 1}`,
      minRange: currentMin,
      maxRange: nextMax,
      queriesHandled: 0,
      writesHandled: 0
    });
    currentMin = nextMax + 1n;
  }
  return shards;
}

function routeQuery(shards: Shard[], queryFilter: { tenantId?: string; [key: string]: any }): { targetedShards: Shard[]; isScatterGather: boolean } {
  if (queryFilter.tenantId) {
    const hash = mongoHash(queryFilter.tenantId);
    const target = shards.find(s => hash >= s.minRange && hash <= s.maxRange) || shards[0];
    target.queriesHandled += 1;
    return { targetedShards: [target], isScatterGather: false };
  } else {
    // Cross-tenant query without tenantId -> SCATTER-GATHER to ALL shards
    shards.forEach(s => s.queriesHandled += 1);
    return { targetedShards: shards, isScatterGather: true };
  }
}

function routeInsert(shards: Shard[], doc: { tenantId: string; _id: string }): Shard {
  const hash = mongoHash(doc.tenantId);
  const target = shards.find(s => hash >= s.minRange && hash <= s.maxRange) || shards[0];
  target.writesHandled += 1;
  return target;
}

async function runShardingSimulation() {
  console.log('================================================================');
  console.log('CHALLENGE 3: MONGODB SHARDING SCHEME EMPIRICAL ANALYSIS');
  console.log('Shard Key: { tenantId: "hashed", _id: 1 }');
  console.log('================================================================\n');

  const SHARD_COUNT = 4;
  const shards = initializeCluster(SHARD_COUNT);

  // SCENARIO 1: Single-Tenant Query vs Cross-Tenant Query
  console.log('--- SCENARIO 1: Single-Tenant Scans vs Cross-Tenant Queries ---');
  
  // A. Single-tenant scan:
  const singleTenantQuery = { tenantId: 'tenant_clinic_bandra_123', customerId: 'cust_999' };
  const resSingle = routeQuery(shards, singleTenantQuery);
  console.log(`Query: db.messages.find({ tenantId, customerId })`);
  console.log(`Shards Targeted  : ${resSingle.targetedShards.map(s => s.id).join(', ')} (${resSingle.targetedShards.length} of ${SHARD_COUNT})`);
  console.log(`Scatter-Gather   : ${resSingle.isScatterGather ? 'YES' : 'NO (Targeted Routing - 0% Overhead)'}`);

  // B. Cross-tenant scan (e.g., ScheduledMessage or Super-Admin query without tenantId):
  const crossTenantQuery = { status: 'pending', scheduledAt: { $lte: new Date() } };
  const resCross = routeQuery(shards, crossTenantQuery);
  console.log(`\nQuery: db.scheduledmessages.find({ status: "pending", scheduledAt: { $lte: now } }) [NO tenantId]`);
  console.log(`Shards Targeted  : ${resCross.targetedShards.map(s => s.id).join(', ')} (${resCross.targetedShards.length} of ${SHARD_COUNT})`);
  console.log(`Scatter-Gather   : ${resCross.isScatterGather ? 'YES (100% Scatter-Gather to ALL shards!)' : 'NO'}`);

  // SCENARIO 2: Hot-Tenant Write Skew
  console.log('\n--- SCENARIO 2: Hot-Tenant Write Distribution Analysis ---');
  console.log('Roadmap claim in Section 4.1 line 666:');
  console.log('"Hashing tenantId guarantees that chunks are distributed uniformly across all shard nodes,');
  console.log('preventing hotspotting on a single physical server even if one tenant generates 10x the traffic."\n');

  // Reset write counters
  shards.forEach(s => s.writesHandled = 0);

  // 100 normal tenants write 100 messages each = 10,000 writes
  for (let t = 0; t < 100; t++) {
    const tid = `tenant_standard_${t}`;
    for (let w = 0; w < 100; w++) {
      routeInsert(shards, { tenantId: tid, _id: `msg_${t}_${w}` });
    }
  }

  // 1 Mega-Tenant generates 50,000 writes (bulk broadcast surge)
  const megaTenantId = 'tenant_mega_hospital_chain';
  for (let w = 0; w < 50000; w++) {
    routeInsert(shards, { tenantId: megaTenantId, _id: `bulk_msg_${w}` });
  }

  console.log('Write Distribution across shards:');
  let maxWrites = 0;
  let minWrites = Infinity;
  shards.forEach(s => {
    console.log(`  ${s.id}: ${s.writesHandled.toLocaleString()} writes (${((s.writesHandled / 60000) * 100).toFixed(1)}% of total)`);
    if (s.writesHandled > maxWrites) maxWrites = s.writesHandled;
    if (s.writesHandled < minWrites) minWrites = s.writesHandled;
  });

  const writeSkew = maxWrites / minWrites;
  console.log(`\nWrite Skew Ratio: ${writeSkew.toFixed(1)}x difference between hottest and coldest shard!`);
  
  let failureCount = 0;
  if (writeSkew > 5) {
    console.log('🚨 CLAIM REFUTED: Hashing tenantId DOES NOT prevent write hotspotting for a mega-tenant!');
    console.log('   All 50,000 writes from the mega-tenant map to the exact same hash value,');
    console.log('   saturating a single shard while other shards remain idle.');
    failureCount++;
  }

  console.log('\n================================================================');
  console.log(`RESULT: Single-tenant targeted (OK), but Scatter-Gather on un-scoped queries`);
  console.log(`and Severe Write Skew (${failureCount} architectural vulnerabilities identified)`);
  console.log('================================================================');
  process.exit(failureCount > 0 ? 1 : 0);
}

runShardingSimulation().catch(console.error);
