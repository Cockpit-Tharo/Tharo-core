import { z } from 'zod';
import { BrokerToolDefinition } from '../types';

const SUB_TAB_LABELS: Record<string, string> = {
  dashboard: 'Cockpit & AI Triage',
  leads: 'Clients, Leads & Calling',
  properties: 'Properties, Mandates & Matchmaker',
  site_visits: 'Site Visits & Tasks',
  deals: 'Deals, Offers & Legal 360°',
  rental_mgmt: 'Assets, NRI, Snags & Leases',
  commissions: 'Brokerage Ledger, GST/TDS & Payouts',
  marketing: 'Growth, Portals & Campaigns'
};

const ALIAS_MAP: Record<string, string> = {
  clients: 'leads',
  assets: 'rental_mgmt',
  finance: 'commissions',
  growth: 'marketing'
};

export const navigationTools: BrokerToolDefinition[] = [
  {
    name: 'workspace.navigate',
    domain: 'NAVIGATION',
    title: 'Open Workspace Tab',
    description: 'Switches the Channel Partner OS screen directly to a requested module tab.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    handbookHint: '{ subTab: "dashboard"|"leads"|"properties"|"site_visits"|"deals"|"rental_mgmt"|"commissions"|"marketing", entityId?: string }',
    inputSchema: z.object({
      subTab: z.enum([
        'dashboard',
        'leads',
        'clients',
        'properties',
        'site_visits',
        'deals',
        'rental_mgmt',
        'assets',
        'commissions',
        'finance',
        'marketing',
        'growth'
      ]),
      entityId: z.string().optional()
    }),
    execute: async (args) => {
      const normalized = ALIAS_MAP[args.subTab] || args.subTab;
      const label = SUB_TAB_LABELS[normalized] || normalized;
      return {
        success: true,
        summary: `Opening ${label}.`,
        deepLinkTab: normalized,
        data: {
          navigateTo: {
            subTab: normalized,
            entityId: args.entityId,
            label
          }
        }
      };
    }
  }
];
