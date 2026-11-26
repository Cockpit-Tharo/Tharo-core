'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Calendar, Briefcase, AlertTriangle } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DeveloperStaffMember, RealEstateLead, RealEstateProject } from '@/types/realEstate';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { extractErrorMessage } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  FIELD_LABEL_CLASS
} from './clientHelpers';

function getTomorrow11Am(): string {
  const d = new Date(Date.now() + 86400000);
  d.setHours(11, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T11:00`;
}

interface QuickSiteVisitModalProps {
  open: boolean;
  lead: RealEstateLead | null;
  vertical?: 'developer_os' | 'broker_os';
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onCreated: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const QuickSiteVisitModal: React.FC<QuickSiteVisitModalProps> = ({
  open,
  lead,
  vertical = 'developer_os',
  staffList,
  onClose,
  onCreated,
  onNotify
}) => {
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [projectNameOrProperty, setProjectNameOrProperty] = useState('');
  const [agentName, setAgentName] = useState('');
  const [scheduledAt, setScheduledAt] = useState(getTomorrow11Am());
  const [cabPickupLocation, setCabPickupLocation] = useState('');
  const [driverAssigned, setDriverAssigned] = useState('');
  const [saving, setSaving] = useState(false);

  const leadId = lead?._id || '';

  useEffect(() => {
    if (!open || !leadId) return;
    let mounted = true;
    const t = setTimeout(() => {
      setProjectNameOrProperty(lead?.interestedProject || 'Experience Centre');
      setAgentName(lead?.assignedAgentName || staffList[0]?.name || '');
      setScheduledAt(getTomorrow11Am());
      setCabPickupLocation('');
      setDriverAssigned('');

      apiClient<{ success: boolean; projects?: RealEstateProject[] }>('/api/real-estate/projects')
        .then((res) => {
          if (!mounted || !Array.isArray(res?.projects)) return;
          setProjects(res.projects);
          if (!lead?.interestedProject && res.projects[0]?.name) {
            setProjectNameOrProperty(`${res.projects[0].name} Experience Centre`);
          }
        })
        .catch(() => {});
    }, 0);
    return () => {
      mounted = false;
      clearTimeout(t);
    };
  }, [open, leadId, lead?.interestedProject, lead?.assignedAgentName, staffList]);

  if (!lead) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient('/api/real-estate/site-visits', {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          leadId: lead._id,
          vertical,
          clientName: lead.name,
          clientPhone: lead.phone,
          projectNameOrProperty: projectNameOrProperty.trim() || 'Experience Centre',
          agentName: agentName.trim() || 'Relationship Manager',
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : new Date(Date.now() + 86400000).toISOString(),
          cabPickupLocation: cabPickupLocation.trim() || undefined,
          driverAssigned: driverAssigned.trim() || undefined,
          status: 'Booked'
        })
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCreated();
      onNotify(`Site visit booked for ${lead.name} and WhatsApp confirmation queued.`);
      onClose();
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not book site visit.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={`Book Site Visit · ${lead.name}`}
      subtitle={`${lead.phone} · Automatically syncs stage to Site Visit Scheduled`}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
            Cancel
          </button>
          <button type="submit" form="quick-site-visit-form" disabled={saving} className={CLEAN_BTN_PRIMARY}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
            <span>Confirm Site Visit</span>
          </button>
        </div>
      }
    >
      <form id="quick-site-visit-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className={FIELD_LABEL_CLASS}>Project / Experience Centre *</label>
          <input
            type="text"
            required
            list="quick-visit-projects"
            value={projectNameOrProperty}
            onChange={(e) => setProjectNameOrProperty(e.target.value)}
            className={CLEAN_INPUT_CLASS}
          />
          <datalist id="quick-visit-projects">
            {projects.map((p) => (
              <option key={p._id} value={`${p.name} Experience Centre`} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Visit Date &amp; Time *</label>
            <div className="grid grid-cols-2 gap-2">
              <SalonDatePicker
                aria-label="Visit Date"
                value={scheduledAt ? scheduledAt.slice(0, 10) : ''}
                onValueChange={(dateStr) => {
                  const timePart =
                    scheduledAt && scheduledAt.includes('T')
                      ? scheduledAt.slice(11, 16)
                      : '11:00';
                  setScheduledAt(dateStr ? `${dateStr}T${timePart || '11:00'}` : '');
                }}
                className={CLEAN_INPUT_CLASS}
              />
              <SalonTimePicker
                aria-label="Visit Time"
                value={
                  scheduledAt && scheduledAt.includes('T')
                    ? scheduledAt.slice(11, 16)
                    : '11:00'
                }
                onValueChange={(timeStr) => {
                  const datePart = scheduledAt
                    ? scheduledAt.slice(0, 10)
                    : new Date().toISOString().slice(0, 10);
                  setScheduledAt(`${datePart}T${timeStr}`);
                }}
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Host Relationship Manager</label>
            <ReSelect
              ariaLabel="Host Relationship Manager"
              value={agentName}
              onChange={setAgentName}
              placeholder="Select Staff"
              options={[
                { value: '', label: 'Select Staff' },
                ...staffList.map((s) => ({ value: s.name, label: s.name }))
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Pickup Location (Optional)</label>
            <input
              type="text"
              value={cabPickupLocation}
              onChange={(e) => setCabPickupLocation(e.target.value)}
              placeholder="Client office or residence"
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Chauffeur / Cab (Optional)</label>
            <input
              type="text"
              value={driverAssigned}
              onChange={(e) => setDriverAssigned(e.target.value)}
              placeholder="e.g. Fleet Sedan"
              className={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>
      </form>
    </ReModal>
  );
};

interface QuickConvertDealModalProps {
  open: boolean;
  lead: RealEstateLead | null;
  vertical?: 'developer_os' | 'broker_os';
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onCreated: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const QuickConvertDealModal: React.FC<QuickConvertDealModalProps> = ({
  open,
  lead,
  vertical = 'developer_os',
  staffList,
  onClose,
  onCreated,
  onNotify
}) => {
  const [dealNumber, setDealNumber] = useState('');
  const [projectName, setProjectName] = useState('');
  const [propertyOrUnitTitle, setPropertyOrUnitTitle] = useState('');
  const [agentName, setAgentName] = useState('');
  const [dealValue, setDealValue] = useState('42000000');
  const [tokenAmount, setTokenAmount] = useState('500000');
  const [stage, setStage] = useState<'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won'>('Token Received');
  const [complianceWarnings, setComplianceWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const leadId = lead?._id || '';

  useEffect(() => {
    if (!open || !leadId) return;
    const t = setTimeout(() => {
      setDealNumber(`DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`);
      const proj = lead?.interestedProject || 'Skyline Elysium Towers';
      setProjectName(proj);
      setPropertyOrUnitTitle(`${proj} · ${lead?.preferredType || 'Apartment'}`);
      setAgentName(lead?.assignedAgentName || staffList[0]?.name || '');
      setDealValue(String(lead?.budgetMax || lead?.budgetMin || 42000000));
      setTokenAmount(String(lead?.eoiAmount || 500000));
      setStage('Token Received');
      setComplianceWarnings([]);
    }, 0);
    return () => clearTimeout(t);
  }, [open, leadId, lead, staffList]);

  if (!lead) return null;

  const submitDeal = async (confirmOverride: boolean) => {
    setSaving(true);
    try {
      const numericDealValue = Math.max(1000, Number(dealValue || 42000000));
      const numericToken = Math.max(0, Number(tokenAmount || 0));
      await apiClient('/api/real-estate/deals', {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          leadId: lead._id,
          vertical,
          dealNumber: dealNumber.trim(),
          clientName: lead.name,
          clientPhone: lead.phone,
          clientEmail: lead.email || undefined,
          agentName: agentName.trim() || 'Relationship Manager',
          projectName: projectName.trim(),
          propertyOrUnitTitle: propertyOrUnitTitle.trim() || projectName.trim(),
          dealType: 'Off-Plan Booking',
          dealValue: numericDealValue,
          totalPaid: numericToken,
          tokenAmount: numericToken,
          commissionPercentage: 2,
          grossCommission: Math.round(numericDealValue * 0.02),
          currency: lead.currency || 'INR',
          country: lead.country || 'IN',
          stage,
          bbaStatus: 'Draft',
          expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString(),
          ...(confirmOverride ? { confirmOverride: true } : {})
        })
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onCreated();
      onNotify(`Booking deal ${dealNumber} created and synced with ${lead.name}.`);
      onClose();
    } catch (err: unknown) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[] } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        setComplianceWarnings(
          apiErr.data?.complianceWarnings?.length
            ? apiErr.data.complianceWarnings
            : [extractErrorMessage(err, 'Compliance guard blocked creation.')]
        );
      } else {
        onNotify(extractErrorMessage(err, 'Could not create booking deal.'), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={`Convert to Booking · ${lead.name}`}
      subtitle={`${lead.phone} · Automatically syncs stage and EOI to Clients & Chats`}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submitDeal(false)}
            disabled={saving}
            className={CLEAN_BTN_PRIMARY}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Briefcase className="w-3.5 h-3.5" />}
            <span>Create Booking Deal</span>
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Deal Reference #</label>
            <input
              type="text"
              value={dealNumber}
              onChange={(e) => setDealNumber(e.target.value)}
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Booking Stage</label>
            <ReSelect
              ariaLabel="Booking Stage"
              value={stage}
              onChange={(val) =>
                setStage(
                  val as
                    | 'Negotiation'
                    | 'Token Received'
                    | 'Agreement Executed'
                    | 'Closed Won'
                )
              }
              options={[
                { value: 'Negotiation', label: 'Negotiation' },
                { value: 'Token Received', label: 'Token Received' },
                { value: 'Agreement Executed', label: 'Agreement Executed' },
                { value: 'Closed Won', label: 'Closed Won' }
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className={FIELD_LABEL_CLASS}>Project &amp; Unit Title</label>
          <input
            type="text"
            value={propertyOrUnitTitle}
            onChange={(e) => setPropertyOrUnitTitle(e.target.value)}
            className={CLEAN_INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Deal Value ({lead.currency || 'INR'})</label>
            <input
              type="number"
              min={1000}
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Token / EOI Amount</label>
            <input
              type="number"
              min={0}
              value={tokenAmount}
              onChange={(e) => setTokenAmount(e.target.value)}
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Closing Advisor</label>
            <ReSelect
              ariaLabel="Closing Advisor"
              value={agentName}
              onChange={setAgentName}
              placeholder="Select Staff"
              options={[
                { value: '', label: 'Select Staff' },
                ...staffList.map((s) => ({ value: s.name, label: s.name }))
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        {complianceWarnings.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Compliance Check Warning</span>
            </div>
            <ul className="list-disc pl-5 text-[11px] space-y-0.5">
              {complianceWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void submitDeal(true)}
              disabled={saving}
              className={CLEAN_BTN_PRIMARY}
            >
              Override &amp; Save Booking
            </button>
          </div>
        )}
      </div>
    </ReModal>
  );
};
