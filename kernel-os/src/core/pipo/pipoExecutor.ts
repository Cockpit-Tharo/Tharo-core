import mongoose from 'mongoose';
import Customer from '../messaging/Customer';
import Tenant from '../tenant/Tenant';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonClient from '../../models/salon/SalonClient';
import SalonService from '../../models/salon/SalonService';
import SalonStaff from '../../models/salon/SalonStaff';
import { SalonAdapter } from '../../adapters/salon/SalonAdapter';
import { holdSlot } from '../../connectors/calendar/slotReservationEngine';
import { PipoParsedCommand, PipoExecutionResult } from './pipoTypes';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getSalonTenantScope(tenantId: string): Promise<string[]> {
  if (tenantId === 'tharo-demo') return ['tharo-demo'];
  const tenant = /^[0-9a-fA-F]{24}$/.test(tenantId)
    ? await Tenant.findById(tenantId).select('slug').lean()
    : null;
  if ((tenant as any)?.slug === 'tharo-demo') {
    return [tenantId, 'tharo-demo'];
  }
  return [tenantId];
}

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
  userId?: string,
  vertical: string = 'clinic',
  branchId: string = 'main'
): Promise<PipoExecutionResult> {
  const { action, entities, summaryText } = command;
  const undoToken = `undo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  if (vertical === 'salon') {
    const tenantScope = await getSalonTenantScope(tenantId);

    switch (action) {
      case 'CREATE_LEAD': {
        const rawName = (entities.customerName || 'New Salon Client').trim();
        const phone = entities.phone || `+91 90000 ${String(Date.now()).slice(-5)}`;
        const segment = entities.verticalFields?.segment || entities.status || 'New';

        let client = entities.phone
          ? await SalonClient.findOne({ tenantId: { $in: tenantScope }, phone: entities.phone })
          : await SalonClient.findOne({
              tenantId: { $in: tenantScope },
              name: { $regex: `^${escapeRegex(rawName)}$`, $options: 'i' },
            });

        let isNew = false;
        let previousSnapshot: { segment?: string; generalNotes?: string; preferredStylist?: string; tags?: string[] } | null = null;

        if (!client) {
          isNew = true;
          client = await SalonClient.create({
            tenantId,
            branchId,
            name: rawName,
            phone,
            gender: 'female',
            segment: ['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'].includes(segment) ? segment : 'New',
            membershipTier: segment === 'VIP' ? 'Gold' : 'None',
            preferredStylist: entities.verticalFields?.preferredStylist,
            generalNotes: entities.notes || (!entities.phone ? 'Added via Pipo AI — please confirm WhatsApp number' : 'Added via Pipo AI'),
            tags: ['#pipo-voice', segment],
            loyaltyPoints: 0,
            walletBalance: 0,
            totalVisits: 0,
            totalSpent: 0,
          });
        } else {
          previousSnapshot = {
            segment: client.segment,
            generalNotes: client.generalNotes,
            preferredStylist: client.preferredStylist,
            tags: [...(client.tags || [])],
          };
          if (['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'].includes(segment)) {
            client.segment = segment;
          }
          if (entities.verticalFields?.preferredStylist) {
            client.preferredStylist = entities.verticalFields.preferredStylist;
          }
          if (entities.notes) {
            client.generalNotes = client.generalNotes ? `${client.generalNotes}\n${entities.notes}` : entities.notes;
          }
          if (!client.tags.includes('#pipo-voice')) client.tags.push('#pipo-voice');
          await client.save();
        }

        // Keep shared messaging Customer in sync if a real phone number was supplied
        if (entities.phone && /^[0-9a-fA-F]{24}$/.test(tenantId)) {
          try {
            const existingCustomer = await Customer.findOne({ tenantId, phone: entities.phone });
            if (!existingCustomer) {
              await Customer.create({
                tenantId: new mongoose.Types.ObjectId(tenantId),
                phone: entities.phone,
                name: rawName,
                chatStatus: 'open',
                leadStage: segment.toLowerCase(),
                tags: ['#pipo-voice', '#salon-client'],
                lastInteraction: new Date(),
                slaBreached: false,
                optOut: false,
                customFields: new Map([['vertical', 'salon'], ['segment', segment]]),
              });
            }
          } catch {
            // Non-blocking messaging mirror
          }
        }

        undoRegistry.set(undoToken, {
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            if (isNew) {
              await SalonClient.deleteOne({ _id: client!._id });
            } else if (previousSnapshot) {
              await SalonClient.updateOne(
                { _id: client!._id },
                { $set: previousSnapshot }
              );
            }
          },
        });

        return {
          success: true,
          action,
          summary: summaryText || `Saved ${segment} salon client ${rawName}`,
          affectedModel: 'SalonClient',
          affectedId: client._id.toString(),
          undoToken,
        };
      }

      case 'HOLD_SLOT': {
        const scheduledAt = entities.scheduledAt
          ? new Date(entities.scheduledAt)
          : new Date(Date.now() + 24 * 3600 * 1000);
        const requestedService = entities.verticalFields?.serviceName || entities.verticalFields?.treatment;
        const requestedStylist = entities.verticalFields?.stylistName || entities.verticalFields?.stylist;

        // Resolve Service from MongoDB
        let serviceDoc = requestedService
          ? await SalonService.findOne({
              tenantId: { $in: tenantScope },
              isActive: true,
              name: { $regex: escapeRegex(String(requestedService).split('&')[0].trim()), $options: 'i' },
            }).lean()
          : null;
        if (!serviceDoc) {
          serviceDoc = await SalonService.findOne({ tenantId: { $in: tenantScope }, isActive: true }).sort({ price: 1 }).lean();
        }

        const serviceName = (serviceDoc as any)?.name || requestedService || 'Precision Layer Cut & Blow Dry';
        const serviceCategory = (serviceDoc as any)?.category || 'Hair & Styling';
        const durationMinutes = Number((serviceDoc as any)?.durationMinutes || 45);
        const price = Number((serviceDoc as any)?.price || 950);

        // Resolve Stylist from MongoDB
        let staffDoc = requestedStylist
          ? await SalonStaff.findOne({
              tenantId: { $in: tenantScope },
              isActive: true,
              name: { $regex: escapeRegex(String(requestedStylist)), $options: 'i' },
            }).lean()
          : null;
        if (!staffDoc) {
          const allStaff = await SalonStaff.find({
            tenantId: { $in: tenantScope },
            isActive: true,
            status: { $nin: ['off_duty', 'absent'] },
          })
            .sort({ status: 1, name: 1 })
            .lean();
          const catPrefix = serviceCategory.split('&')[0].trim().toLowerCase();
          staffDoc =
            allStaff.find((s: any) =>
              Array.isArray(s.specialties) &&
              s.specialties.some((sp: string) => sp.toLowerCase().includes(catPrefix) || serviceName.toLowerCase().includes(sp.toLowerCase()))
            ) || allStaff[0] || null;
        }

        const stylistName = (staffDoc as any)?.name || requestedStylist || 'Floor Stylist';
        const chairNumber = (staffDoc as any)?.chairNumber || 'Station 1';

        // Resolve or create SalonClient when client name/phone was specified
        const clientNameInput = entities.customerName?.trim();
        let clientDoc = null;
        let createdClientId: string | null = null;
        if (entities.phone) {
          clientDoc = await SalonClient.findOne({ tenantId: { $in: tenantScope }, phone: entities.phone }).lean();
        }
        if (!clientDoc && clientNameInput) {
          clientDoc = await SalonClient.findOne({
            tenantId: { $in: tenantScope },
            name: { $regex: `^${escapeRegex(clientNameInput)}$`, $options: 'i' },
          }).lean();
        }
        if (!clientDoc && clientNameInput && clientNameInput.toLowerCase() !== 'walk-in client') {
          const createdClient = await SalonClient.create({
            tenantId,
            branchId,
            name: clientNameInput,
            phone: entities.phone || `+91 90000 ${String(Date.now()).slice(-5)}`,
            gender: 'female',
            segment: 'New',
            preferredStylist: stylistName,
            tags: ['#pipo-booking'],
            loyaltyPoints: 0,
            walletBalance: 0,
            totalVisits: 0,
            totalSpent: 0,
          });
          clientDoc = createdClient.toObject();
          createdClientId = createdClient._id.toString();
        }

        const finalClientName = (clientDoc as any)?.name || clientNameInput || 'Walk-in Client';
        const finalClientPhone = (clientDoc as any)?.phone || entities.phone || '+91 98000 00000';
        const endTime = new Date(scheduledAt.getTime() + durationMinutes * 60000);

        const appt = await SalonAppointment.create({
          tenantId,
          branchId,
          clientId: (clientDoc as any)?._id?.toString(),
          clientName: finalClientName,
          clientPhone: finalClientPhone,
          serviceId: (serviceDoc as any)?._id?.toString(),
          serviceName,
          serviceCategory,
          stylistId: (staffDoc as any)?._id?.toString(),
          stylistName,
          chairNumber,
          scheduledTime: scheduledAt,
          endTime,
          durationMinutes,
          price,
          status: 'confirmed',
          notes: `Booked via Pipo AI: ${command.rawTranscript}`,
          source: 'manual',
        });

        undoRegistry.set(undoToken, {
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            await SalonAppointment.deleteOne({ _id: appt._id });
            if (createdClientId) {
              await SalonClient.deleteOne({ _id: createdClientId });
            }
          },
        });

        const formattedTime = scheduledAt.toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        });

        return {
          success: true,
          action,
          summary: `Booked ${serviceName} for ${finalClientName} with ${stylistName} (${chairNumber}) at ${formattedTime}`,
          affectedModel: 'SalonAppointment',
          affectedId: appt._id.toString(),
          undoToken,
        };
      }

      case 'UPDATE_STATUS': {
        const targetStatus = String(entities.status || entities.verticalFields?.status || 'checked_in');
        const apptFilter: any = { tenantId: { $in: tenantScope } };
        if (entities.customerName) {
          apptFilter.clientName = { $regex: escapeRegex(entities.customerName), $options: 'i' };
        }
        const appt = await SalonAppointment.findOne(apptFilter).sort({ scheduledTime: -1 });
        if (!appt) {
          return {
            success: false,
            action,
            summary: `No matching salon appointment found${entities.customerName ? ` for ${entities.customerName}` : ''}`,
            affectedModel: 'SalonAppointment',
          };
        }

        const prevStatus = appt.status;
        appt.status = targetStatus as any;
        await appt.save();

        if (targetStatus === 'completed' && !appt.completionProcessed && appt.clientId && /^[0-9a-fA-F]{24}$/.test(tenantId)) {
          try {
            const clientObj = await SalonClient.findById(appt.clientId);
            if (clientObj) {
              const customer = await Customer.findOne({ tenantId, phone: clientObj.phone });
              if (customer) {
                await new SalonAdapter().onServiceCompleted(tenantId, customer._id.toString(), { stylistName: appt.stylistName });
              }
            }
            appt.completionProcessed = true;
            await appt.save();
          } catch {
            // Non-blocking post-visit follow-up
          }
        }

        undoRegistry.set(undoToken, {
          token: undoToken,
          action,
          expiresAt: Date.now() + 60000,
          revert: async () => {
            await SalonAppointment.updateOne({ _id: appt._id }, { $set: { status: prevStatus } });
          },
        });

        return {
          success: true,
          action,
          summary: `Updated ${appt.clientName}'s ${appt.serviceName} slot to ${targetStatus.replace('_', ' ')}`,
          affectedModel: 'SalonAppointment',
          affectedId: appt._id.toString(),
          undoToken,
        };
      }

      case 'STAGE_WHATSAPP':
      case 'DISPATCH_BROADCAST': {
        return {
          success: true,
          action,
          summary: summaryText || 'Staged salon WhatsApp campaign for staff review',
          affectedModel: 'Message',
          requiresConfirmation: true,
          stagedPayload: entities,
        };
      }

      case 'ADD_NOTE':
      default: {
        const noteText = entities.notes || command.rawTranscript;
        if (entities.customerName) {
          const client = await SalonClient.findOne({
            tenantId: { $in: tenantScope },
            name: { $regex: escapeRegex(entities.customerName), $options: 'i' },
          });
          if (client) {
            const prevNotes = client.generalNotes || '';
            client.generalNotes = prevNotes ? `${prevNotes}\n• ${noteText}` : noteText;
            await client.save();
            undoRegistry.set(undoToken, {
              token: undoToken,
              action: 'ADD_NOTE',
              expiresAt: Date.now() + 60000,
              revert: async () => {
                await SalonClient.updateOne({ _id: client._id }, { $set: { generalNotes: prevNotes } });
              },
            });
            return {
              success: true,
              action: 'ADD_NOTE',
              summary: `Saved voice note to ${client.name}'s salon profile`,
              affectedModel: 'SalonClient',
              affectedId: client._id.toString(),
              undoToken,
            };
          }
        }
        return {
          success: true,
          action: 'ADD_NOTE',
          summary: summaryText || `Logged salon voice note: "${noteText.slice(0, 40)}..."`,
          affectedModel: 'SalonClient',
          undoToken,
        };
      }
    }
  }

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
