import mongoose from 'mongoose';
import ConversationSession, { IConversationSession } from './ConversationSession';

export interface IStartSessionParams {
  tenantId: string;
  customerId: string;
  flowId: string;
  initialStep: string;
  channelPhoneNumberId?: string;
  ttlMinutes?: number;
  initialData?: Record<string, any>;
  metadata?: any;
}

/**
 * Retrieves the currently active conversational session for a customer, if one exists and is not expired.
 */
export async function getActiveSession(tenantId: string, customerId: string): Promise<IConversationSession | null> {
  const session = await ConversationSession.findOne({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    customerId: new mongoose.Types.ObjectId(customerId),
    status: 'active',
    expiresAt: { $gt: new Date() }
  });

  return session;
}

/**
 * Initializes a new multi-step conversation session.
 * Automatically marks any previously dangling active session for this customer as 'cancelled'.
 */
export async function startSession(params: IStartSessionParams): Promise<IConversationSession> {
  const {
    tenantId,
    customerId,
    flowId,
    initialStep,
    channelPhoneNumberId,
    ttlMinutes = 30,
    initialData = {},
    metadata
  } = params;

  // Cancel any stale active sessions for this customer to prevent state collision
  await ConversationSession.updateMany(
    {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: new mongoose.Types.ObjectId(customerId),
      status: 'active'
    },
    { $set: { status: 'cancelled' } }
  );

  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
  const stepDataMap = new Map<string, any>(Object.entries(initialData));

  const session = await ConversationSession.create({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    customerId: new mongoose.Types.ObjectId(customerId),
    channelPhoneNumberId,
    flowId,
    currentStep: initialStep,
    stepData: stepDataMap,
    status: 'active',
    lastInteractionAt: new Date(),
    expiresAt,
    metadata
  });

  return session;
}

/**
 * Advances the session to the next step, appending or updating stepData.
 */
export async function advanceSessionStep(
  sessionId: string,
  nextStep: string,
  stepDataUpdates?: Record<string, any>,
  extendTtlMinutes = 30
): Promise<IConversationSession | null> {
  const session = await ConversationSession.findById(sessionId);
  if (!session || session.status !== 'active') return null;

  session.currentStep = nextStep;
  session.lastInteractionAt = new Date();
  session.expiresAt = new Date(Date.now() + extendTtlMinutes * 60 * 1000);

  if (stepDataUpdates) {
    if (!session.stepData) session.stepData = new Map();
    for (const [k, v] of Object.entries(stepDataUpdates)) {
      session.stepData.set(k, v);
    }
  }

  await session.save();
  return session;
}

/**
 * Concludes the multi-step session as completed.
 */
export async function completeSession(
  sessionId: string,
  finalData?: Record<string, any>
): Promise<IConversationSession | null> {
  const session = await ConversationSession.findById(sessionId);
  if (!session) return null;

  session.status = 'completed';
  session.lastInteractionAt = new Date();

  if (finalData) {
    if (!session.stepData) session.stepData = new Map();
    for (const [k, v] of Object.entries(finalData)) {
      session.stepData.set(k, v);
    }
  }

  await session.save();
  return session;
}

/**
 * Explicitly terminates a session as cancelled.
 */
export async function cancelSession(
  sessionId: string,
  reason?: string
): Promise<IConversationSession | null> {
  const session = await ConversationSession.findById(sessionId);
  if (!session) return null;

  session.status = 'cancelled';
  session.lastInteractionAt = new Date();
  if (reason) {
    session.metadata = { ...(session.metadata || {}), cancelReason: reason };
  }

  await session.save();
  return session;
}
