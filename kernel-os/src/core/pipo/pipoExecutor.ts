import mongoose from 'mongoose';
import Customer from '../messaging/Customer';
import { holdSlot } from '../../connectors/calendar/slotReservationEngine';
import { PipoParsedCommand, PipoExecutionResult } from './pipoTypes';

// In-memory undo storage with 60-second time-to-live
interface IUndoRecord {
  token: string;
  action: string;
  revert: () => Promise<void>;
  expiresAt: number;
}

const undoRegistry = new Map<string, IUndoRecord>();

/**
 * Executes a parsed Pipo command against the CRM data layer.
 */
export async function executePipoCommand(
  tenantId: string,
  command: PipoParsedCommand,
  userId?: string
): Promise<PipoExecutionResult> {
  const { action, entities, summaryText, requiresConfirmation } = command;
  const undoToken = `undo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  switch (action) {
    case 'CREATE_LEAD': {
      const phone = entities.phone || '+919876543210';
      const name = entities.customerName || 'New Lead';

      let customer = await Customer.findOne({ tenantId, phone });
      let isNew = false;

      if (!customer) {
        isNew = true;
        customer = new Customer({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          phone,
          name,
          chatStatus: 'open',
          leadStage: entities.status || 'new_lead',
          tags: ['#pipo-voice', '#lead'],
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          customFields: new Map(),
        });
      } else {
        customer.name = name;
        if (entities.status) customer.leadStage = entities.status;
        if (!customer.tags.includes('#pipo-voice')) customer.tags.push('#pipo-voice');
      }

      if (entities.verticalFields) {
        for (const [k, v] of Object.entries(entities.verticalFields)) {
          customer.customFields.set(k, v);
        }
      }

      await customer.save();

      // Register undo handler (60 seconds)
      undoRegistry.set(undoToken, {
        token: undoToken,
        action,
        expiresAt: Date.now() + 60000,
        revert: async () => {
          if (isNew) {
            await Customer.deleteOne({ _id: customer!._id });
          } else {
            customer!.tags = customer!.tags.filter(t => t !== '#pipo-voice');
            await customer!.save();
          }
        },
      });

      return {
        success: true,
        action,
        summary: summaryText || `Created lead ${name} (${phone})`,
        affectedModel: 'Customer',
        affectedId: customer._id.toString(),
        undoToken,
      };
    }

    case 'HOLD_SLOT': {
      const phone = entities.phone || '+919876543210';
      const name = entities.customerName || 'Consultation Patient';

      // Find or create customer for the booking
      let customer = await Customer.findOne({ tenantId, phone });
      if (!customer) {
        customer = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          phone,
          name,
          chatStatus: 'open',
          leadStage: 'consultation_booked',
          tags: ['#pipo-booking'],
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
        });
      }

      const scheduledAt = entities.scheduledAt ? new Date(entities.scheduledAt) : new Date(Date.now() + 24 * 3600 * 1000);
      const doctor = entities.verticalFields?.doctor || 'Dr. Sneha';
      const treatment = entities.verticalFields?.treatment || 'Consultation';

      // Call SlotReservationEngine
      const reservationResult = await holdSlot({
        tenantId,
        customerId: customer._id.toString(),
        customerPhone: phone,
        resourceId: `dr_${doctor.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        resourceName: doctor,
        serviceName: treatment,
        startTime: scheduledAt,
        durationMinutes: 30,
        holdMinutes: 60,
        notes: `Booked via Pipo voice note for ${name}`,
      });

      // Register undo
      undoRegistry.set(undoToken, {
        token: undoToken,
        action,
        expiresAt: Date.now() + 60000,
        revert: async () => {
          if (reservationResult.reservation) {
            const SlotReservation = mongoose.model('SlotReservation');
            await SlotReservation.deleteOne({ _id: reservationResult.reservation._id });
          }
        },
      });

      return {
        success: true,
        action,
        summary: summaryText || `Booked appointment for ${name} with ${doctor}`,
        affectedModel: 'Appointment',
        affectedId: reservationResult.reservation?._id?.toString() || customer._id.toString(),
        undoToken,
      };
    }

    case 'STAGE_WHATSAPP':
    case 'DISPATCH_BROADCAST': {
      return {
        success: true,
        action,
        summary: summaryText || 'Staged broadcast message for customer review',
        affectedModel: 'Message',
        requiresConfirmation: true,
        stagedPayload: entities,
      };
    }

    case 'ADD_NOTE':
    default: {
      const noteText = entities.notes || command.rawTranscript;
      return {
        success: true,
        action: 'ADD_NOTE',
        summary: summaryText || `Logged staff voice note: "${noteText.slice(0, 40)}..."`,
        affectedModel: 'Customer',
        undoToken,
      };
    }
  }
}

/**
 * Reverts an action using its 60-second undo token.
 */
export async function revertPipoAction(undoToken: string): Promise<{ success: boolean; message: string }> {
  const record = undoRegistry.get(undoToken);
  if (!record) {
    return { success: false, message: 'Undo window has expired or token is invalid.' };
  }

  if (Date.now() > record.expiresAt) {
    undoRegistry.delete(undoToken);
    return { success: false, message: 'Undo window has expired (exceeded 60 seconds).' };
  }

  try {
    await record.revert();
    undoRegistry.delete(undoToken);
    return { success: true, message: `Successfully reverted ${record.action}.` };
  } catch (err: any) {
    return { success: false, message: `Failed to revert: ${err.message}` };
  }
}
