import assert from 'assert';

function applyQueueScoping(user: any, requestedQueue: any) {
  const query: any = {};
  if (user?.role === 'AGENT' && user.assignedQueues && user.assignedQueues.length > 0) {
    const allowedQueues = user.assignedQueues;
    if (requestedQueue && requestedQueue !== 'all') {
      const requested = Array.isArray(requestedQueue) ? requestedQueue.map(String) : [String(requestedQueue)];
      const matched = requested.filter(q => allowedQueues.includes(q));
      if (matched.length === 1) {
        query.chatQueue = matched[0];
      } else if (matched.length > 1) {
        query.chatQueue = { $in: matched };
      } else {
        query.chatQueue = { $in: [] };
      }
    } else {
      query.chatQueue = { $in: allowedQueues };
    }
  } else if (requestedQueue && requestedQueue !== 'all') {
    if (Array.isArray(requestedQueue)) {
      query.chatQueue = { $in: requestedQueue.map(String) };
    } else {
      query.chatQueue = requestedQueue;
    }
  }
  return query;
}

function runQueueTests() {
  console.log('🧪 Starting Agent Queue Isolation Test Suite...\n');

  // Test 1: Agent with assignedQueues, no queue specified
  const q1 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental'] }, undefined);
  assert.deepStrictEqual(q1.chatQueue, { $in: ['Support', 'Dental'] });

  // Test 2: Agent with assignedQueues, 'all' specified
  const q2 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental'] }, 'all');
  assert.deepStrictEqual(q2.chatQueue, { $in: ['Support', 'Dental'] });

  // Test 3: Agent requesting an assigned queue
  const q3 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental'] }, 'Support');
  assert.strictEqual(q3.chatQueue, 'Support');

  // Test 4: Agent requesting an unassigned queue
  const q4 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental'] }, 'Billing');
  assert.deepStrictEqual(q4.chatQueue, { $in: [] });

  // Test 5: Agent requesting mixed queues (array)
  const q5 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental'] }, ['Support', 'Billing']);
  assert.strictEqual(q5.chatQueue, 'Support');

  // Test 6: Agent requesting multiple valid queues (array)
  const q6 = applyQueueScoping({ role: 'AGENT', assignedQueues: ['Support', 'Dental', 'VIP'] }, ['Support', 'VIP']);
  assert.deepStrictEqual(q6.chatQueue, { $in: ['Support', 'VIP'] });

  // Test 7: Agent with empty assignedQueues -> general access
  const q7 = applyQueueScoping({ role: 'AGENT', assignedQueues: [] }, undefined);
  assert.strictEqual(q7.chatQueue, undefined);

  // Test 8: Non-agent requesting a specific queue
  const q8 = applyQueueScoping({ role: 'TENANT_ADMIN', assignedQueues: [] }, 'Billing');
  assert.strictEqual(q8.chatQueue, 'Billing');

  console.log('🎉 ALL AGENT QUEUE SCOPING TESTS PASSED SUCCESSFULLY!\n');
}

runQueueTests();
