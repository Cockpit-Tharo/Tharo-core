import { z } from 'zod';
import { BrokerToolDefinition } from '../../types';

const SALON_SUB_TAB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard & Floor Pulse',
  schedule: 'Schedule & Appointments',
  waitlist: 'Walk-In Waitlist',
  clients: 'Clients & Formula CRM',
  loyalty: 'Loyalty & Prepaid Packages',
  forms: 'Digital Consent Forms',
  services: 'Service Menu & Pricing',
  pos: 'Point of Sale (POS)',
  invoices: 'Invoices & GST Ledgers',
  expenses: 'Operating Expenses',
  staff: 'Staff, Shifts & Commissions',
  payroll: 'Payroll & Payslips',
  inventory: 'Retail & Backbar Inventory',
  reviews: 'Google Reviews & Reputation'
};

const SALON_ALIAS_MAP: Record<string, string> = {
  appointments: 'schedule',
  calendar: 'schedule',
  bookings: 'schedule',
  queue: 'waitlist',
  customers: 'clients',
  packages: 'loyalty',
  consent: 'forms',
  allergies: 'forms',
  treatments: 'services',
  menu: 'services',
  checkout: 'pos',
  billing: 'invoices',
  bills: 'invoices',
  stylists: 'staff',
  attendance: 'staff',
  commissions: 'staff',
  salary: 'payroll',
  products: 'inventory',
  stock: 'inventory',
  google: 'reviews',
  reputation: 'reviews',
  ratings: 'reviews',
  feedback: 'reviews'
};

export const salonNavigationTools: BrokerToolDefinition[] = [
  {
    name: 'salon.navigate',
    vertical: 'salon',
    domain: 'SALON_NAVIGATION',
    title: 'Open Salon Tab',
    description: 'Switches the Salon & Spa OS screen directly to a requested module tab.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    handbookHint:
      '{ subTab: "dashboard"|"schedule"|"waitlist"|"clients"|"loyalty"|"forms"|"services"|"pos"|"invoices"|"expenses"|"staff"|"payroll"|"inventory"|"reviews", entityId?: string }',
    inputSchema: z.object({
      subTab: z.string().min(1),
      entityId: z.string().optional()
    }),
    execute: async (args) => {
      const raw = String(args.subTab || '').trim().toLowerCase();
      const normalized = SALON_ALIAS_MAP[raw] || (SALON_SUB_TAB_LABELS[raw] ? raw : 'dashboard');
      const label = SALON_SUB_TAB_LABELS[normalized] || normalized;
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
