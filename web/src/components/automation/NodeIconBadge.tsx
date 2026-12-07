'use client';

import React from 'react';
import {
  Megaphone,
  Hash,
  MessageSquare,
  Tag,
  CreditCard,
  Play,
  Send,
  Image as ImageIcon,
  FileText,
  MousePointerClick,
  List,
  Sparkles,
  GitBranch,
  Split,
  Clock,
  Hourglass,
  CalendarClock,
  SunMoon,
  OctagonX,
  UserCheck,
  ArrowUpRight,
  StickyNote,
  Target,
  Webhook,
  CalendarCheck,
  CalendarX,
  ClipboardCheck,
  PackageX,
  FileWarning,
  UserPlus,
  Table2,
  MapPin,
  ShoppingBag,
  PhoneCall,
  UserX,
  Receipt,
  CalendarPlus,
  Star,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import { getPaletteDef } from './AutomationTypes';

interface NodeIconBadgeProps {
  type: string;
  size?: 'sm' | 'md';
}

export function renderNodeLucideIcon(type: string, className = 'w-4 h-4 text-white') {
  switch (type) {
    case 'trigger_ctwa':
      return <Megaphone className={className} />;
    case 'trigger_keyword':
      return <Hash className={className} />;
    case 'trigger_message':
      return <MessageSquare className={className} />;
    case 'trigger_interactive_reply':
    case 'interactive_reply':
      return <MousePointerClick className={className} />;
    case 'trigger_new_contact':
    case 'new_contact_created':
      return <UserPlus className={className} />;
    case 'trigger_conversation_assigned':
    case 'conversation_assigned':
      return <UserCheck className={className} />;
    case 'trigger_tag_added':
      return <Tag className={className} />;
    case 'trigger_payment':
      return <CreditCard className={className} />;
    case 'trigger_inactive':
      return <Clock className={className} />;
    case 'trigger_manual':
      return <Play className={className} />;
    case 'appointment_booked':
    case 'trigger_appointment_booked':
      return <CalendarCheck className={className} />;
    case 'appointment_noshow':
    case 'trigger_appointment_noshow':
      return <CalendarX className={className} />;
    case 'appointment_completed':
    case 'trigger_appointment_completed':
      return <ClipboardCheck className={className} />;
    case 'low_stock':
    case 'trigger_low_stock':
      return <PackageX className={className} />;
    case 'claim_overdue':
    case 'trigger_claim_overdue':
      return <FileWarning className={className} />;
    case 'send_text':
      return <Send className={className} />;
    case 'send_media':
      return <ImageIcon className={className} />;
    case 'send_template':
      return <FileText className={className} />;
    case 'send_interactive':
      return <MousePointerClick className={className} />;
    case 'send_list':
      return <List className={className} />;
    case 'ai_response':
    case 'ai_reply':
      return <Sparkles className={className} />;
    case 'condition':
      return <GitBranch className={className} />;
    case 'multi_switch':
      return <Split className={className} />;
    case 'working_hours':
      return <SunMoon className={className} />;
    case 'time_delay':
    case 'delay':
      return <Clock className={className} />;
    case 'wait_reply':
      return <Hourglass className={className} />;
    case 'wait_till':
      return <CalendarClock className={className} />;
    case 'stop_flow':
      return <OctagonX className={className} />;
    case 'add_tag':
      return <Tag className={className} />;
    case 'update_status':
    case 'update_stage':
      return <ArrowUpRight className={className} />;
    case 'assign_agent':
      return <UserCheck className={className} />;
    case 'internal_note':
      return <StickyNote className={className} />;
    case 'payment_razorpay':
    case 'payment_link':
      return <CreditCard className={className} />;
    case 'capi_milestone':
    case 'capi_event':
      return <Target className={className} />;
    case 'webhook_http':
    case 'trigger_inbound_webhook':
      return <Webhook className={className} />;
    case 'trigger_google_sheets_row':
    case 'google_sheets_action':
      return <Table2 className={className} />;
    case 'send_location':
      return <MapPin className={className} />;
    case 'send_catalogue':
    case 'send_carousel':
      return <ShoppingBag className={className} />;
    case 'send_whatsapp_flow':
    case 'trigger_flow_submitted':
      return <WorkflowIcon className={className} />;
    case 'send_interactive_cta':
      return <MousePointerClick className={className} />;
    case 'ring_call':
    case 'trigger_incoming_call':
      return <PhoneCall className={className} />;
    case 'opt_out_contact':
    case 'remove_attribute':
      return <UserX className={className} />;
    case 'collect_payment':
      return <CreditCard className={className} />;
    case 'send_gst_invoice_pdf':
      return <Receipt className={className} />;
    case 'book_slot_action':
      return <CalendarPlus className={className} />;
    case 'send_review_request':
      return <Star className={className} />;
    case 'branch_router':
      return <GitBranch className={className} />;
    default:
      return <Play className={className} />;
  }
}

export const NodeIconBadge: React.FC<NodeIconBadgeProps> = ({ type, size = 'md' }) => {
  const def = getPaletteDef(type);
  const dim = size === 'sm' ? 'w-7 h-7 rounded-[7px]' : 'w-8 h-8 rounded-[9px]';
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5 text-white' : 'w-4 h-4 text-white';

  return (
    <div
      className={`${dim} ${def.accentBg} flex items-center justify-center shrink-0 shadow-sm`}
    >
      {renderNodeLucideIcon(type, iconCls)}
    </div>
  );
};
