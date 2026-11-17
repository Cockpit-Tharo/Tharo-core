import axios from 'axios';
import mongoose from 'mongoose';
import Workflow, { IWorkflow, IWorkflowEdge, IWorkflowNode } from './Workflow';
import WorkflowRun, { IWorkflowRun } from './WorkflowRun';
import Customer, { ICustomer } from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant, { ITenant } from '../tenant/Tenant';
import ScheduledMessage from '../queue/ScheduledMessage';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { createRazorpayPaymentLink } from '../../connectors/payments/razorpayConnector';
import { sendMetaCAPIEvent } from '../../connectors/meta-ads/capiConnector';
import { handleAIAutoReply } from '../ai/aiReplyEngine';

const MAX_EXECUTION_STEPS = 40;

export type WorkflowTriggerEvent =
  | 'ctwa_lead'
  | 'first_message'
  | 'keyword_match'
  | 'tag_added'
  | 'payment_received'
  | 'manual';

export interface WorkflowEventContext {
  incomingText?: string;
  interactiveId?: string;
  interactiveTitle?: string;
  addedTags?: string[];
  campaignName?: string;
  adSetName?: string;
  paymentAmount?: number;
  [key: string]: any;
}

function interpolateText(template: string, customer: Partial<ICustomer>, vars: Record<string, any>): string {
  if (!template || typeof template !== 'string') return '';
  const fullName = (customer.name || 'Customer').trim();
  const firstName = fullName.split(/\s+/)[0] || fullName;

  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key: string) => {
    const k = key.toLowerCase();
    if (k === 'name') return fullName;
    if (k === 'first_name') return firstName;
    if (k === 'phone') return customer.phone || '';
    if (k === 'email') return customer.email || '';
    if (vars[key] !== undefined) return String(vars[key]);
    if (vars[k] !== undefined) return String(vars[k]);
    return `{{${key}}}`;
  });
}

function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
}

function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function findNextEdge(
  edges: IWorkflowEdge[],
  sourceNode: IWorkflowNode,
  preferredHandle?: string
): IWorkflowEdge | undefined {
  const outgoing = edges.filter((e) => e.source === sourceNode.id);
  if (outgoing.length === 0) return undefined;

  if (preferredHandle) {
    const hLower = preferredHandle.toLowerCase();
    const byHandle = outgoing.find((e) => (e.sourceHandle || '').toLowerCase() === hLower);
    if (byHandle) return byHandle;

    const byLabel = outgoing.find((e) => (e.label || '').toLowerCase() === hLower);
    if (byLabel) return byLabel;

    if (sourceNode.type === 'condition') {
      const wantFalse = hLower === 'false' || hLower === 'no';
      const byBoolean = outgoing.find((e) => {
        const lbl = (e.label || e.sourceHandle || '').toLowerCase();
        const isFalse = lbl.includes('false') || lbl.includes('unpaid') || lbl === 'no';
        return wantFalse ? isFalse : !isFalse;
      });
      if (byBoolean) return byBoolean;
    }
  }

  // Fallback to default handle or first edge if not strict condition mismatch
  if (preferredHandle && ['false', 'true', 'timeout'].includes(preferredHandle.toLowerCase())) {
    return outgoing.find((e) => !e.sourceHandle && !e.label);
  }

  return outgoing.find((e) => (e.sourceHandle || '').toLowerCase() === 'default') || outgoing[0];
}

function evaluateCondition(
  node: IWorkflowNode,
  customer: ICustomer,
  vars: Record<string, any>
): boolean {
  const cfg = node.config || {};
  const rule = String(cfg.conditionRule || cfg.field || '').toLowerCase();
  const op = String(cfg.operator || 'equals').toLowerCase();
  const expected = String(cfg.value || '').toLowerCase();

  if (rule === 'window_24h' || rule === 'session_open') {
    const lastInbound = customer.lastMessageReceivedAt
      ? new Date(customer.lastMessageReceivedAt).getTime()
      : 0;
    return Date.now() - lastInbound < 24 * 60 * 60 * 1000;
  }

  if (rule === 'has_tag' || rule === 'tags') {
    const targetTag = normalizeTag(String(cfg.tagName || cfg.value || ''));
    return (customer.tags || []).map((t) => t.toLowerCase()).includes(targetTag);
  }

  if (rule === 'advance_paid' || rule === 'paymentstatus') {
    const actual = String(vars.paymentStatus || customer.customFields?.get?.('paymentStatus') || '').toLowerCase();
    return actual === 'paid' || vars.paymentReceived === true;
  }

  if (rule === 'last_message' || rule === 'incomingtext') {
    const actualText = String(vars.incomingText || '').toLowerCase();
    if (op === 'contains') return actualText.includes(expected);
    if (op === 'not_contains') return !actualText.includes(expected);
    return actualText === expected;
  }

  const customVal = customer.customFields?.get?.(cfg.field || rule);
  const actualVal = String(vars[cfg.field || rule] ?? customVal ?? '').toLowerCase();

  if (op === 'contains') return actualVal.includes(expected);
  if (op === 'not_equals') return actualVal !== expected;
  if (op === 'exists') return Boolean(actualVal);
  return expected ? actualVal === expected : Boolean(actualVal);
}

function evaluateSwitchRoute(node: IWorkflowNode, incomingText: string, interactiveId?: string): string {
  const routes: Array<{ id?: string; keyword?: string; label?: string }> = Array.isArray(node.config?.routes)
    ? node.config.routes
    : [];
  const textLower = (incomingText || '').trim().toLowerCase();
  const idLower = (interactiveId || '').trim().toLowerCase();

  for (let idx = 0; idx < routes.length; idx++) {
    const route = routes[idx];
    const kw = (route.keyword || route.label || '').trim().toLowerCase();
    if (!kw) continue;
    const kwTerms = kw.split(',').map((k) => k.trim()).filter(Boolean);
    if (kwTerms.some((term) => textLower.includes(term) || (idLower && idLower === term))) {
      return route.id || `route_${idx}`;
    }
  }
  return 'default';
}

function isWithinWorkingHours(node: IWorkflowNode, tenant: ITenant): boolean {
  const startStr = node.config?.startTime || tenant.settings?.businessHours?.start || '09:00';
  const endStr = node.config?.endTime || tenant.settings?.businessHours?.end || '20:00';
  const tz = node.config?.timezone || tenant.settings?.businessHours?.timezone || 'Asia/Kolkata';

  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const current = formatter.format(new Date());
    return current >= startStr && current <= endStr;
  } catch {
    return true;
  }
}

function computeDelayDate(node: IWorkflowNode): Date {
  if (node.type === 'wait_till' && node.config?.targetDateTime) {
    const parsed = new Date(node.config.targetDateTime);
    if (!isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
      return parsed;
    }
  }

  const rawDuration = Number(node.config?.duration ?? 15);
  const duration = isNaN(rawDuration) || rawDuration <= 0 ? 1 : rawDuration;
  const unit = String(node.config?.unit || 'minutes').toLowerCase();

  let multiplierMs = 60 * 1000;
  if (unit.startsWith('sec')) multiplierMs = 1000;
  else if (unit.startsWith('hour')) multiplierMs = 60 * 60 * 1000;
  else if (unit.startsWith('day')) multiplierMs = 24 * 60 * 60 * 1000;

  return new Date(Date.now() + duration * multiplierMs);
}

function matchesTriggerNode(
  node: IWorkflowNode,
  eventType: WorkflowTriggerEvent,
  context: WorkflowEventContext
): boolean {
  if (node.category !== 'trigger') return false;

  if (eventType === 'manual') return true;

  if (node.type === 'trigger_ctwa' && eventType === 'ctwa_lead') {
    const filter = String(node.config?.campaign || '').trim().toLowerCase();
    if (!filter || filter === 'all' || filter === 'all campaigns') return true;
    return (context.campaignName || '').toLowerCase().includes(filter);
  }

  if (node.type === 'trigger_keyword' && (eventType === 'keyword_match' || eventType === 'first_message')) {
    const text = (context.incomingText || '').trim().toLowerCase();
    if (!text) return false;
    const rawKeywords = String(node.config?.keywords || '');
    const list = rawKeywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (list.length === 0) return false;
    const mode = String(node.config?.matchMode || 'contains');
    return list.some((kw) => {
      if (mode === 'exact') return text === kw;
      if (mode === 'starts_with') return text.startsWith(kw);
      return text.includes(kw);
    });
  }

  if (node.type === 'trigger_message') {
    if (node.config?.onlyFirstMessage) {
      return eventType === 'first_message';
    }
    return eventType === 'first_message' || eventType === 'keyword_match';
  }

  if (node.type === 'trigger_tag_added' && eventType === 'tag_added') {
    const filterTag = normalizeTag(String(node.config?.tagName || ''));
    if (!filterTag) return true;
    return (context.addedTags || []).map(normalizeTag).includes(filterTag);
  }

  if (node.type === 'trigger_payment' && eventType === 'payment_received') {
    return true;
  }

  return false;
}

async function advanceWorkflowRun(
  workflow: IWorkflow,
  run: IWorkflowRun,
  startNodeId: string,
  tenant: ITenant,
  customer: ICustomer
): Promise<void> {
  if (customer.optOut) {
    run.status = 'cancelled';
    run.errorMessage = 'Customer opted out';
    run.completedAt = new Date();
    await run.save();
    return;
  }

  let currentNode = workflow.nodes.find((n) => n.id === startNodeId);
  let stepsExecuted = 0;

  try {
    while (currentNode && stepsExecuted < MAX_EXECUTION_STEPS) {
      stepsExecuted += 1;
      let preferredHandle: string | undefined = undefined;
      let stepDetail = `Executed ${currentNode.label}`;

      switch (currentNode.type) {
        case 'trigger_ctwa':
        case 'trigger_keyword':
        case 'trigger_message':
        case 'trigger_tag_added':
        case 'trigger_payment':
        case 'trigger_inactive':
        case 'trigger_manual': {
          stepDetail = `Triggered via ${run.triggerEvent}`;
          break;
        }

        case 'send_text': {
          const text = interpolateText(
            currentNode.config?.message || currentNode.config?.text || 'Hello {{name}}, thanks for reaching out.',
            customer,
            run.variables
          );
          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId,
            customText: text
          });
          stepDetail = `Sent text message: "${text.slice(0, 80)}"`;
          break;
        }

        case 'send_media': {
          const mediaUrl = String(currentNode.config?.mediaUrl || '').trim();
          const mediaType = (currentNode.config?.mediaType || 'image') as 'image' | 'video' | 'document';
          const caption = interpolateText(currentNode.config?.caption || '', customer, run.variables);
          if (!mediaUrl) throw new Error('Media node is missing a Media URL.');
          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            mediaUrl,
            mediaType,
            customText: caption || undefined
          });
          stepDetail = `Sent ${mediaType} attachment`;
          break;
        }

        case 'send_template': {
          const tplName = String(currentNode.config?.templateName || '').trim();
          if (!tplName) throw new Error('Send Template node has no template selected.');
          const rawParams: string[] = Array.isArray(currentNode.config?.templateParams)
            ? currentNode.config.templateParams
            : currentNode.config?.param1
            ? [String(currentNode.config.param1)]
            : ['{{name}}'];
          const resolvedParams = rawParams.map((p) => interpolateText(String(p), customer, run.variables));

          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            templateName: tplName,
            templateLanguage: currentNode.config?.language || 'en',
            templateParams: resolvedParams
          });
          stepDetail = `Dispatched template "${tplName}"`;
          break;
        }

        case 'send_interactive': {
          const bodyText = interpolateText(
            currentNode.config?.bodyText || 'Please choose an option below:',
            customer,
            run.variables
          );
          const rawButtons: Array<{ id?: string; title?: string }> = Array.isArray(currentNode.config?.buttons)
            ? currentNode.config.buttons.slice(0, 3)
            : [
                { id: 'btn_0', title: 'Book Appointment' },
                { id: 'btn_1', title: 'View Pricing' }
              ];
          const buttons = rawButtons.map((b, idx) => ({
            id: b.id || `btn_${idx}`,
            title: String(b.title || `Option ${idx + 1}`).slice(0, 20)
          }));

          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            interactive: {
              type: 'button',
              headerText: currentNode.config?.headerText || undefined,
              bodyText,
              footerText: currentNode.config?.footerText || undefined,
              action: { buttons }
            }
          });

          stepDetail = `Sent interactive buttons (${buttons.map((b) => b.title).join(', ')})`;

          const hasButtonBranches = workflow.edges.some(
            (e) => e.source === currentNode!.id && Boolean(e.sourceHandle)
          );
          if (hasButtonBranches) {
            run.steps.push({
              nodeId: currentNode.id,
              nodeLabel: currentNode.label,
              nodeType: currentNode.type,
              status: 'waiting',
              detail: `${stepDetail} — waiting for customer button tap`,
              timestamp: new Date()
            });
            run.status = 'waiting_reply';
            run.currentNodeId = currentNode.id;
            await run.save();
            return;
          }
          break;
        }

        case 'send_list': {
          const bodyText = interpolateText(
            currentNode.config?.bodyText || 'Explore our options:',
            customer,
            run.variables
          );
          const buttonTitle = String(currentNode.config?.buttonTitle || 'View Menu').slice(0, 20);
          const rows = (Array.isArray(currentNode.config?.rows) ? currentNode.config.rows : [
            { id: 'row_0', title: 'Consultation', description: 'Schedule a 1-on-1 visit' }
          ]).slice(0, 10);

          await sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            interactive: {
              type: 'list',
              bodyText,
              action: {
                buttonTitle,
                sections: [{ title: currentNode.config?.sectionTitle || 'Options', rows }]
              }
            }
          });
          stepDetail = `Sent interactive list menu (${rows.length} options)`;
          break;
        }

        case 'ai_response': {
          const incomingText = String(run.variables.incomingText || 'Customer needs assistance.');
          const promptOverride = currentNode.config?.systemPrompt
            ? interpolateText(String(currentNode.config.systemPrompt), customer, run.variables)
            : '';

          if (promptOverride) {
            const customTenant = tenant.toObject ? tenant.toObject() : { ...tenant };
            customTenant.aiConfig = {
              ...(customTenant.aiConfig || {}),
              enabled: true,
              systemPromptOverride: promptOverride,
              model: currentNode.config?.model || customTenant.aiConfig?.model || 'llama-3.3-70b-versatile'
            };
            const aiRes = await handleAIAutoReply({
              tenant: customTenant as ITenant,
              customer,
              incomingText
            });
            if (!aiRes.replied && currentNode.config?.fallbackText) {
              const fb = interpolateText(String(currentNode.config.fallbackText), customer, run.variables);
              await sendWhatsAppSmartMessage({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText: fb
              });
              stepDetail = `AI unavailable (${aiRes.reason}); sent fallback reply`;
            } else {
              stepDetail = aiRes.replied
                ? `AI replied: "${(aiRes.replyText || '').slice(0, 70)}"`
                : `AI skipped: ${aiRes.reason}`;
            }
          } else {
            const aiRes = await handleAIAutoReply({ tenant, customer, incomingText });
            stepDetail = aiRes.replied
              ? `AI replied: "${(aiRes.replyText || '').slice(0, 70)}"`
              : `AI skipped: ${aiRes.reason}`;
          }
          break;
        }

        case 'condition': {
          const passed = evaluateCondition(currentNode, customer, run.variables);
          preferredHandle = passed ? 'true' : 'false';
          stepDetail = `Condition evaluated to ${passed ? 'TRUE' : 'FALSE'}`;
          break;
        }

        case 'multi_switch': {
          const routeId = evaluateSwitchRoute(
            currentNode,
            String(run.variables.incomingText || ''),
            run.variables.interactiveId
          );
          preferredHandle = routeId;
          stepDetail = `Matched switch route "${routeId}"`;
          break;
        }

        case 'working_hours': {
          const open = isWithinWorkingHours(currentNode, tenant);
          preferredHandle = open ? 'true' : 'false';
          stepDetail = open ? 'Inside business hours (TRUE)' : 'Outside business hours (FALSE)';
          break;
        }

        case 'time_delay':
        case 'delay':
        case 'wait_till': {
          const nextEdge = findNextEdge(workflow.edges, currentNode);
          if (!nextEdge) {
            stepDetail = 'Delay reached end of path (no next node)';
            break;
          }
          const resumeAt = computeDelayDate(currentNode);
          await ScheduledMessage.create({
            tenantId: tenant._id,
            customerId: customer._id,
            recipientPhone: customer.phone,
            jobType: 'drip_nurture',
            priority: 3,
            scheduledAt: resumeAt,
            status: 'pending',
            payload: {
              workflowRunId: run._id.toString(),
              nextNodeId: nextEdge.target
            }
          });

          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'scheduled',
            detail: `Scheduled resume at ${resumeAt.toISOString()}`,
            timestamp: new Date()
          });
          run.status = 'scheduled_delay';
          run.currentNodeId = nextEdge.target;
          run.resumeAt = resumeAt;
          await run.save();
          return;
        }

        case 'wait_reply': {
          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'waiting',
            detail: 'Paused waiting for next inbound customer message',
            timestamp: new Date()
          });
          run.status = 'waiting_reply';
          run.currentNodeId = currentNode.id;

          const timeoutEdge = findNextEdge(workflow.edges, currentNode, 'timeout');
          const timeoutMins = Number(currentNode.config?.timeoutMinutes || 0);
          if (timeoutEdge && timeoutMins > 0) {
            const timeoutAt = new Date(Date.now() + timeoutMins * 60 * 1000);
            run.resumeAt = timeoutAt;
            await ScheduledMessage.create({
              tenantId: tenant._id,
              customerId: customer._id,
              recipientPhone: customer.phone,
              jobType: 'custom',
              priority: 4,
              scheduledAt: timeoutAt,
              status: 'pending',
              payload: {
                workflowRunId: run._id.toString(),
                nextNodeId: timeoutEdge.target
              }
            });
          }

          await run.save();
          return;
        }

        case 'add_tag': {
          const mode = currentNode.config?.action === 'remove' ? 'remove' : 'add';
          const rawTags = String(currentNode.config?.tagName || currentNode.config?.tags || '');
          const tagList = rawTags.split(/[,;]/).map(normalizeTag).filter(Boolean);
          if (tagList.length > 0) {
            const existing = new Set((customer.tags || []).map((t) => t.toLowerCase()));
            if (mode === 'add') {
              tagList.forEach((t) => existing.add(t));
              customer.tags = Array.from(existing);
            } else {
              const removeSet = new Set(tagList);
              customer.tags = (customer.tags || []).filter((t) => !removeSet.has(t.toLowerCase()));
            }
            await customer.save();
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `${mode === 'add' ? 'Applied' : 'Removed'} label(s): ${tagList.join(', ')}`;
          } else {
            stepDetail = 'No label specified';
          }
          break;
        }

        case 'update_status':
        case 'update_stage': {
          const nextStatus = currentNode.config?.chatStatus || 'resolved';
          if (['open', 'awaiting_reply', 'resolved', 'expired'].includes(nextStatus)) {
            customer.chatStatus = nextStatus;
            await customer.save();
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `Updated chat status to ${nextStatus}`;
          }
          break;
        }

        case 'assign_agent': {
          const queueName = String(currentNode.config?.chatQueue || '').trim();
          if (queueName) {
            customer.chatQueue = queueName;
            await customer.save();
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `Assigned department queue "${queueName}"`;
          } else {
            stepDetail = 'Queue routing skipped (empty queue name)';
          }
          break;
        }

        case 'internal_note': {
          const noteText = interpolateText(
            currentNode.config?.note || 'Automated workflow alert triggered for this contact.',
            customer,
            run.variables
          );
          await Message.create({
            tenantId: tenant._id,
            customerId: customer._id,
            senderType: 'system',
            senderName: 'Automation Studio',
            direction: 'outbound',
            isInternalNote: true,
            messageType: 'text',
            status: 'sent',
            content: noteText
          });
          stepDetail = `Logged internal staff note`;
          break;
        }

        case 'payment_razorpay':
        case 'payment_link': {
          const numericAmount =
            Number(String(currentNode.config?.amount || '1500').replace(/[^0-9.]/g, '')) || 1500;
          const desc = interpolateText(
            currentNode.config?.description || 'Consultation Advance',
            customer,
            run.variables
          );
          try {
            const link = await createRazorpayPaymentLink({
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              amount: numericAmount,
              description: desc,
              notifyViaWhatsApp: true
            });
            stepDetail = `Dispatched Razorpay link (${link.shortUrl})`;
          } catch (payErr: any) {
            // Fallback text message when gateway keys are not configured yet
            await sendWhatsAppSmartMessage({
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              customText: `Payment request for ${desc}: INR ${numericAmount.toFixed(2)}. Reply PAY to receive assistance.`
            });
            stepDetail = `Razorpay unconfigured (${payErr.message}); sent manual payment notice`;
          }
          break;
        }

        case 'capi_milestone':
        case 'capi_event': {
          const eventName = (currentNode.config?.eventName || 'Lead') as any;
          const val = Number(currentNode.config?.value || 0);
          const pixelId = tenant.integrations?.metaAds?.pixelId || process.env.META_PIXEL_ID;
          const capiToken = tenant.integrations?.metaAds?.accessToken || tenant.channels?.[0]?.accessToken;
          if (pixelId && capiToken) {
            await sendMetaCAPIEvent({
              pixelId,
              accessToken: capiToken,
              eventName,
              userPhone: customer.phone,
              userEmail: customer.email,
              leadId: customer.metaLeadId,
              value: val
            });
            stepDetail = `Sent Meta CAPI "${eventName}" event (INR ${val})`;
          } else {
            stepDetail = `Meta CAPI skipped (Pixel ID / Token not configured)`;
          }
          break;
        }

        case 'webhook_http': {
          const targetUrl = String(currentNode.config?.url || '').trim();
          if (!targetUrl) throw new Error('HTTP Webhook node has no URL.');
          if (!isSafeExternalWebhookUrl(targetUrl)) {
            throw new Error('Blocked unsafe or local webhook URL.');
          }
          await axios.post(
            targetUrl,
            {
              event: 'workflow.webhook',
              workflowId: workflow._id,
              workflowName: workflow.name,
              customer: {
                id: customer._id,
                name: customer.name,
                phone: customer.phone,
                email: customer.email,
                tags: customer.tags
              },
              variables: run.variables
            },
            { timeout: 6000 }
          );
          stepDetail = `Webhook delivered to ${new URL(targetUrl).hostname}`;
          break;
        }

        case 'stop_flow': {
          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'executed',
            detail: 'Flow stopped by Exit node',
            timestamp: new Date()
          });
          currentNode = undefined;
          continue;
        }

        default: {
          stepDetail = `Processed node "${currentNode.label}"`;
          break;
        }
      }

      run.steps.push({
        nodeId: currentNode.id,
        nodeLabel: currentNode.label,
        nodeType: currentNode.type,
        status: 'executed',
        detail: stepDetail,
        timestamp: new Date()
      });

      const nextEdge = findNextEdge(workflow.edges, currentNode, preferredHandle);
      currentNode = nextEdge ? workflow.nodes.find((n) => n.id === nextEdge.target) : undefined;
    }

    run.status = 'completed';
    run.currentNodeId = undefined;
    run.completedAt = new Date();
    await run.save();

    await Workflow.findByIdAndUpdate(workflow._id, {
      $inc: { 'executionStats.totalRuns': 1, 'executionStats.successfulRuns': 1 },
      $set: { 'executionStats.lastRunAt': new Date() }
    });
  } catch (err: any) {
    run.steps.push({
      nodeId: currentNode?.id || 'unknown',
      nodeLabel: currentNode?.label || 'Execution Step',
      nodeType: currentNode?.type || 'unknown',
      status: 'failed',
      detail: err.message,
      timestamp: new Date()
    });
    run.status = 'failed';
    run.errorMessage = err.message;
    run.completedAt = new Date();
    await run.save();

    await Workflow.findByIdAndUpdate(workflow._id, {
      $inc: { 'executionStats.totalRuns': 1, 'executionStats.failedRuns': 1 },
      $set: { 'executionStats.lastRunAt': new Date() }
    });
  }
}

export async function triggerWorkflowsForEvent(
  tenantId: string,
  eventType: WorkflowTriggerEvent,
  customer: ICustomer,
  context: WorkflowEventContext = {}
): Promise<number> {
  if (customer.optOut) return 0;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return 0;

  const workflows = await Workflow.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    enabled: true
  });

  let triggered = 0;
  for (const wf of workflows) {
    const startTrigger = wf.nodes.find((n) => matchesTriggerNode(n, eventType, context));
    if (!startTrigger) continue;

    const run = await WorkflowRun.create({
      tenantId: tenant._id,
      workflowId: wf._id,
      workflowName: wf.name,
      customerId: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone,
      triggerEvent: eventType,
      status: 'running',
      currentNodeId: startTrigger.id,
      variables: {
        incomingText: context.incomingText || '',
        interactiveId: context.interactiveId || '',
        campaignName: context.campaignName || '',
        addedTags: context.addedTags || [],
        paymentReceived: eventType === 'payment_received',
        paymentStatus: eventType === 'payment_received' ? 'paid' : 'unpaid'
      },
      steps: []
    });

    await advanceWorkflowRun(wf, run, startTrigger.id, tenant, customer);
    triggered += 1;
  }

  return triggered;
}

export async function resumeWaitingWorkflows(
  tenantId: string,
  customer: ICustomer,
  incomingText: string,
  interactiveId?: string
): Promise<boolean> {
  if (customer.optOut) return false;

  const waitingRuns = await WorkflowRun.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    customerId: customer._id,
    status: 'waiting_reply'
  }).sort({ updatedAt: -1 });

  if (waitingRuns.length === 0) return false;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return false;

  let handledAny = false;

  for (const run of waitingRuns) {
    const wf = await Workflow.findById(run.workflowId);
    if (!wf || !wf.enabled || !run.currentNodeId) {
      run.status = 'cancelled';
      await run.save();
      continue;
    }

    const pausedNode = wf.nodes.find((n) => n.id === run.currentNodeId);
    if (!pausedNode) continue;

    // Cancel any timeout timer scheduled for this waiting run
    await ScheduledMessage.updateMany(
      { 'payload.workflowRunId': run._id.toString(), status: 'pending' },
      { $set: { status: 'cancelled' } }
    );

    run.variables = {
      ...(run.variables || {}),
      incomingText,
      interactiveId: interactiveId || ''
    };
    run.status = 'running';

    let branchHandle = 'replied';
    if (pausedNode.type === 'send_interactive') {
      const buttons: Array<{ id?: string; title?: string }> = pausedNode.config?.buttons || [];
      const matchedIdx = buttons.findIndex(
        (b, idx) =>
          (interactiveId && (b.id === interactiveId || interactiveId === `btn_${idx}`)) ||
          (b.title && incomingText.trim().toLowerCase() === b.title.trim().toLowerCase())
      );
      if (matchedIdx >= 0) {
        branchHandle = buttons[matchedIdx].id || `btn_${matchedIdx}`;
      } else {
        branchHandle = 'fallback';
      }
    }

    const nextEdge = findNextEdge(wf.edges, pausedNode, branchHandle);
    if (!nextEdge) {
      run.status = 'completed';
      run.completedAt = new Date();
      await run.save();
      handledAny = true;
      continue;
    }

    await advanceWorkflowRun(wf, run, nextEdge.target, tenant, customer);
    handledAny = true;
  }

  return handledAny;
}

export async function resumeDelayedWorkflowStep(
  workflowRunId: string,
  nextNodeId: string
): Promise<void> {
  const run = await WorkflowRun.findById(workflowRunId);
  if (!run || !['scheduled_delay', 'waiting_reply'].includes(run.status)) return;

  const [wf, tenant, customer] = await Promise.all([
    Workflow.findById(run.workflowId),
    Tenant.findById(run.tenantId),
    Customer.findById(run.customerId)
  ]);

  if (!wf || !tenant || !customer) {
    run.status = 'failed';
    run.errorMessage = 'Workflow, tenant, or customer no longer exists.';
    await run.save();
    return;
  }

  run.status = 'running';
  await advanceWorkflowRun(wf, run, nextNodeId, tenant, customer);
}

export async function enrollContactsInWorkflow(
  tenantId: string,
  workflowId: string,
  customerIds: string[]
): Promise<{ enrolledCount: number; skippedCount: number }> {
  const [wf, tenant] = await Promise.all([
    Workflow.findOne({ _id: workflowId, tenantId: new mongoose.Types.ObjectId(tenantId) }),
    Tenant.findById(tenantId)
  ]);

  if (!wf || !tenant) throw new Error('Workflow or tenant not found.');
  if (wf.nodes.length === 0) throw new Error('Workflow has no nodes to run.');

  const startNode = wf.nodes.find((n) => n.category === 'trigger') || wf.nodes[0];
  const validIds = customerIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  const customers = await Customer.find({
    _id: { $in: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
    tenantId: new mongoose.Types.ObjectId(tenantId),
    isDeleted: { $ne: true }
  });

  let enrolledCount = 0;
  let skippedCount = 0;

  for (const customer of customers) {
    if (customer.optOut) {
      skippedCount += 1;
      continue;
    }

    const run = await WorkflowRun.create({
      tenantId: tenant._id,
      workflowId: wf._id,
      workflowName: wf.name,
      customerId: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone,
      triggerEvent: 'manual',
      status: 'running',
      currentNodeId: startNode.id,
      variables: { incomingText: 'Manual enrollment', paymentStatus: 'unpaid' },
      steps: []
    });

    await advanceWorkflowRun(wf, run, startNode.id, tenant, customer);
    enrolledCount += 1;
  }

  return { enrolledCount, skippedCount };
}

export interface SimulatedMessageItem {
  direction: 'inbound' | 'outbound' | 'system';
  sender: string;
  text: string;
  buttons?: string[];
  nodeId: string;
}

export function simulateWorkflowGraph(
  nodes: IWorkflowNode[],
  edges: IWorkflowEdge[],
  options: {
    sampleName?: string;
    sampleText?: string;
    conditionResult?: boolean;
    workingHoursOpen?: boolean;
    buttonIndex?: number;
  } = {}
) {
  const sampleCustomer: Partial<ICustomer> = {
    name: options.sampleName || 'Ananya Sharma',
    phone: '+919876543210',
    email: 'ananya@example.com'
  };
  const vars: Record<string, any> = {
    incomingText: options.sampleText || 'Hi, what are your consultation charges?',
    paymentStatus: options.conditionResult ? 'paid' : 'unpaid'
  };

  const steps: any[] = [];
  const chatPreview: SimulatedMessageItem[] = [
    {
      direction: 'inbound',
      sender: sampleCustomer.name!,
      text: vars.incomingText,
      nodeId: 'inbound-seed'
    }
  ];

  let current: IWorkflowNode | undefined = nodes.find((n) => n.category === 'trigger') || nodes[0];
  let guard = 0;

  while (current && guard < MAX_EXECUTION_STEPS) {
    guard += 1;
    let preferredHandle: string | undefined;
    let note = '';

    if (current.type === 'send_text') {
      const msg = interpolateText(current.config?.message || 'Hello {{name}}', sampleCustomer, vars);
      chatPreview.push({ direction: 'outbound', sender: 'Bot', text: msg, nodeId: current.id });
      note = msg;
    } else if (current.type === 'send_media') {
      const caption = interpolateText(current.config?.caption || 'Media attachment', sampleCustomer, vars);
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: `[${current.config?.mediaType || 'image'}] ${caption}`,
        nodeId: current.id
      });
      note = current.config?.mediaUrl || 'Media sent';
    } else if (current.type === 'send_template') {
      const tplName = current.config?.templateName || 'approved_template';
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: `Template: ${tplName} (for ${sampleCustomer.name})`,
        nodeId: current.id
      });
      note = tplName;
    } else if (current.type === 'send_interactive') {
      const body = interpolateText(current.config?.bodyText || 'Choose an option:', sampleCustomer, vars);
      const btns = (current.config?.buttons || [{ title: 'Confirm Slot' }, { title: 'More Info' }]).map(
        (b: any) => b.title || 'Option'
      );
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: body,
        buttons: btns,
        nodeId: current.id
      });
      const chosenIdx = options.buttonIndex ?? 0;
      if (btns[chosenIdx]) {
        chatPreview.push({
          direction: 'inbound',
          sender: sampleCustomer.name!,
          text: btns[chosenIdx],
          nodeId: current.id
        });
        preferredHandle = current.config?.buttons?.[chosenIdx]?.id || `btn_${chosenIdx}`;
      }
      note = `Buttons: ${btns.join(', ')}`;
    } else if (current.type === 'ai_response') {
      const promptHint = current.config?.systemPrompt ? 'Custom prompt' : 'Tenant AI knowledge base';
      const reply = `AI Draft Reply (${promptHint}) tailored for ${sampleCustomer.name}.`;
      chatPreview.push({ direction: 'outbound', sender: 'AI Assistant', text: reply, nodeId: current.id });
      note = reply;
    } else if (current.type === 'condition') {
      const truthy = options.conditionResult ?? false;
      preferredHandle = truthy ? 'true' : 'false';
      note = `Evaluated to ${truthy ? 'TRUE' : 'FALSE'}`;
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: `${current.label}: ${truthy ? 'TRUE branch' : 'FALSE branch'}`,
        nodeId: current.id
      });
    } else if (current.type === 'working_hours') {
      const isOpen = options.workingHoursOpen ?? true;
      preferredHandle = isOpen ? 'true' : 'false';
      note = isOpen ? 'Inside business hours' : 'Outside business hours';
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: `${current.label}: ${note}`,
        nodeId: current.id
      });
    } else if (current.type === 'multi_switch') {
      preferredHandle = evaluateSwitchRoute(current, vars.incomingText);
      note = `Matched route "${preferredHandle}"`;
      chatPreview.push({ direction: 'system', sender: 'Engine', text: note, nodeId: current.id });
    } else if (current.type === 'time_delay' || current.type === 'delay') {
      note = `Wait ${current.config?.duration || 15} ${current.config?.unit || 'minutes'}`;
      chatPreview.push({ direction: 'system', sender: 'Timer', text: note, nodeId: current.id });
    } else if (current.type === 'wait_reply') {
      preferredHandle = 'replied';
      note = 'Waits for customer reply (simulated reply continues)';
      chatPreview.push({ direction: 'system', sender: 'Engine', text: note, nodeId: current.id });
    } else if (current.type === 'payment_razorpay' || current.type === 'payment_link') {
      const amt = current.config?.amount || '1500';
      const desc = current.config?.description || 'Advance Deposit';
      chatPreview.push({
        direction: 'outbound',
        sender: 'Razorpay',
        text: `Payment Link: ${desc} — INR ${amt}`,
        nodeId: current.id
      });
      note = `INR ${amt}`;
    } else if (current.type === 'stop_flow') {
      steps.push({
        nodeId: current.id,
        nodeLabel: current.label,
        category: current.category,
        type: current.type,
        status: 'executed',
        detail: 'Flow ended cleanly'
      });
      break;
    } else {
      note = `Executed ${current.label}`;
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: note,
        nodeId: current.id
      });
    }

    steps.push({
      nodeId: current.id,
      nodeLabel: current.label,
      category: current.category,
      type: current.type,
      status: 'executed',
      detail: note
    });

    const nextEdge = findNextEdge(edges, current, preferredHandle);
    current = nextEdge ? nodes.find((n) => n.id === nextEdge.target) : undefined;
  }

  return { steps, chatPreview };
}
