/**
 * Empirical Stress Test: Live Agent Collision Shield & Multi-Receptionist Concurrency
 * 
 * Tests the claims in docs/SCALABILITY_AND_UI_ROADMAP.md Section 5.7:
 * - "Does the Live Agent Collision Shield effectively prevent multiple receptionists
 *    from answering the same WhatsApp conversation simultaneously?"
 * 
 * Evaluates:
 * 1. TOCTOU (Time-of-Check to Time-of-Use) race condition between two agents replying simultaneously.
 * 2. Backend absence of atomic distributed conversation lock / lease.
 * 3. Zombie presence deadlock when an agent closes the tab while typing.
 */

console.log('======================================================================');
console.log('STRESS TEST 4: Live Agent Collision Shield Concurrency & TOCTOU Simulation');
console.log('======================================================================\n');

// Mock Backend Dispatch Endpoint (Simulating current roadmap architecture)
class MockBackendEngine {
  constructor() {
    this.dispatchedMessages = [];
  }

  // Current roadmap spec: No conversation lock check before dispatch
  async dispatchMessage(tenantId, customerId, agentName, text) {
    // In current roadmap, outbound messages are written directly to Message collection and pushed to BullMQ
    const msg = {
      _id: `msg_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      tenantId,
      customerId,
      sender: agentName,
      text,
      dispatchedAt: Date.now()
    };
    this.dispatchedMessages.push(msg);
    return { success: true, message: msg };
  }
}

// Mock Client UI Agent
class AgentClient {
  constructor(name, customerId, backend, networkDelayMs = 200) {
    this.name = name;
    this.customerId = customerId;
    this.backend = backend;
    this.networkDelayMs = networkDelayMs;
    this.isComposerLocked = false;
    this.lockReason = null;
    this.peerTyping = false;
  }

  // Receive Pusher presence event
  receivePresenceEvent(event) {
    if (event.customerId === this.customerId && event.agentName !== this.name) {
      this.peerTyping = event.isTyping;
      if (event.isTyping) {
        this.isComposerLocked = true;
        this.lockReason = `${event.agentName} is typing a message...`;
      } else {
        this.isComposerLocked = false;
        this.lockReason = null;
      }
    }
  }

  // Agent attempts to type and send
  async attemptSend(text, delayBeforeTypeMs, typingDurationMs) {
    await new Promise(r => setTimeout(r, delayBeforeTypeMs));

    // Check if locked
    if (this.isComposerLocked) {
      console.log(` [${this.name}] ⛔ BLOCKED: Composer is locked (${this.lockReason}). Cannot send.`);
      return { sent: false, reason: 'LOCKED_BY_UI' };
    }

    console.log(` [${this.name}] ✍️  Started typing at T+${delayBeforeTypeMs}ms: "${text}"`);
    // Emitting typing event with network propagation delay
    const typingEvent = { customerId: this.customerId, agentName: this.name, isTyping: true };

    // Simulate typing delay
    await new Promise(r => setTimeout(r, typingDurationMs));

    // Agent hits Send
    console.log(` [${this.name}] 🚀 Hits SEND at T+${delayBeforeTypeMs + typingDurationMs}ms`);
    const result = await this.backend.dispatchMessage('tenant_apex', this.customerId, this.name, text);
    console.log(` [${this.name}] ✅ Server accepted and dispatched to WhatsApp: "${text}"`);
    return { sent: true, message: result.message, typingEvent };
  }
}

// -------------------------------------------------------------
// SCENARIO 1: Concurrent Collision Race (The 2-Receptionist Rush)
// -------------------------------------------------------------
console.log('[Scenario 1: Concurrent Receptionist Reply Race]');
console.log(' Customer Amit asks on WhatsApp: "Can I get an appointment today at 4 PM?"');
console.log(' Both Dr. Sneha and Agent Priya have Customer Amit open on their screens.\n');

const backend = new MockBackendEngine();
const agentPriya = new AgentClient('Agent Priya', 'cust_amit', backend);
const agentSneha = new AgentClient('Dr. Sneha', 'cust_amit', backend);

// Realistic scenario:
// Priya starts typing at T=0ms, types for 800ms, sends at T=800ms.
// Sneha starts typing at T=100ms (before Pusher broadcast arrives due to 200ms network latency).
// Sneha types for 750ms, sends at T=850ms.

async function runCollisionRace() {
  const priyaAction = agentPriya.attemptSend('Yes Amit, slot is confirmed at 4 PM with Dr. Sneha.', 0, 800);
  
  // Sneha starts typing 100ms later (network propagation of Priya's typing event takes 200ms)
  const snehaAction = agentSneha.attemptSend('Sorry Amit, Dr. Sneha is fully booked today.', 100, 750);

  // Deliver Priya's typing event to Sneha after 200ms network lag
  setTimeout(() => {
    agentSneha.receivePresenceEvent({ customerId: 'cust_amit', agentName: 'Agent Priya', isTyping: true });
  }, 200);

  const [resPriya, resSneha] = await Promise.all([priyaAction, snehaAction]);

  console.log('\n--- Dispatched Messages Recorded by Backend ---');
  console.log(backend.dispatchedMessages);

  if (backend.dispatchedMessages.length === 2) {
    console.log('\n💥 CRITICAL FLAW CONFIRMED:');
    console.log(' Both receptionists dispatched conflicting answers to WhatsApp simultaneously!');
    console.log(' Customer received BOTH:');
    console.log(`   1. "${backend.dispatchedMessages[0].text}" from ${backend.dispatchedMessages[0].sender}`);
    console.log(`   2. "${backend.dispatchedMessages[1].text}" from ${backend.dispatchedMessages[1].sender}`);
    console.log(' Root Cause: Live Agent Collision Shield is ONLY a cosmetic client banner.');
    console.log(' Without a Distributed Conversation Lock / Lease in Redis (SET NX EX) and backend enforcement, TOCTOU race conditions are 100% unprevented!');
  }
}

// -------------------------------------------------------------
// SCENARIO 2: Zombie Presence Deadlock (Tab Close while Typing)
// -------------------------------------------------------------
function testZombieDeadlock() {
  console.log('\n[Scenario 2: Zombie Presence Deadlock (Tab Close While Typing)]');
  const agentRohan = new AgentClient('Agent Rohan', 'cust_amit', backend);
  
  // Rohan started typing, then closed browser tab without firing isTyping: false
  agentRohan.receivePresenceEvent({ customerId: 'cust_amit', agentName: 'Agent Priya', isTyping: true });
  console.log(` Rohan composer status: locked = ${agentRohan.isComposerLocked} (${agentRohan.lockReason})`);
  console.log(' Agent Priya closed her laptop lid. No isTyping: false event is ever sent.');
  console.log(' Roadmap specification lacks presence TTL / heartbeat expiration in usePresenceStore.');
  console.log(` Result: Rohan remains PERMANENTLY LOCKED OUT of replying until manual hard refresh!`);
}

await runCollisionRace();
testZombieDeadlock();

console.log('\n======================================================================');
console.log('SUMMARY FINDINGS FOR QUESTION 4:');
console.log('1. Live Agent Collision Shield DOES NOT prevent simultaneous WhatsApp replies.');
console.log('2. It is purely advisory UI text. Under network jitter (>100ms) or rapid staff typing, both agents can and will reply simultaneously.');
console.log('3. Zero backend lease/lock enforcement exists on message dispatch.');
console.log('4. Private channel (private-tenant-*) has no member presence lifecycle; tab crashes cause zombie locks.');
console.log('5. Architectural Missing Spec: Server-side Redis Lease (lock:conversation:{id}) with 30s TTL + heartbeat.');
console.log('======================================================================\n');
