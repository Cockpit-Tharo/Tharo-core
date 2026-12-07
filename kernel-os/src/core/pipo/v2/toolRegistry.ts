import { BrokerRole, BrokerToolDefinition, PipoBrokerDomain, PipoDomain, PipoV2Vertical } from './types';

const ROLE_RANK: Record<BrokerRole, number> = {
  advisor: 1,
  finance: 2,
  manager: 3,
  principal: 4
};

const brokerRegistry = new Map<string, BrokerToolDefinition>();
const salonRegistry = new Map<string, BrokerToolDefinition>();
const disabledTools = new Set<string>();
let globalWriteKillSwitch = false;

function getRegistryForVertical(vertical: PipoV2Vertical): Map<string, BrokerToolDefinition> {
  return vertical === 'salon' ? salonRegistry : brokerRegistry;
}

export function normalizeBrokerRole(rawRole?: string | null): BrokerRole {
  const r = String(rawRole || '').trim().toUpperCase();
  if (r === 'SUPER_ADMIN' || r === 'TENANT_ADMIN' || r === 'OWNER' || r === 'PRINCIPAL' || r === 'PRINCIPAL_BROKER') {
    return 'principal';
  }
  if (r === 'MANAGER' || r === 'SALES_MANAGER' || r === 'BRANCH_MANAGER' || r === 'TEAM_LEAD') {
    return 'manager';
  }
  if (r === 'FINANCE' || r === 'ACCOUNTANT' || r === 'ACCOUNTS') {
    return 'finance';
  }
  // In local non-production dev mode when no JWT role is attached, default to principal so solo dev/testing works smoothly
  if (!r && process.env.NODE_ENV !== 'production') {
    return 'principal';
  }
  return 'advisor';
}

export function normalizeSalonRole(rawRole?: string | null): BrokerRole {
  const r = String(rawRole || '').trim().toUpperCase();
  if (r === 'SUPER_ADMIN' || r === 'TENANT_ADMIN' || r === 'OWNER') {
    return 'principal';
  }
  if (
    r === 'SALON_DIRECTOR' ||
    r === 'SALON_LEAD' ||
    r === 'MANAGER' ||
    r === 'BRANCH_MANAGER' ||
    r === 'ROLE_SALON_DIRECTOR'
  ) {
    return 'manager';
  }
  if (r === 'ACCOUNTANT' || r === 'ACCOUNTS' || r === 'FINANCE' || r === 'ROLE_ACCOUNTANT') {
    return 'finance';
  }
  if (!r && process.env.NODE_ENV !== 'production') {
    return 'principal';
  }
  return 'advisor';
}

export function normalizeRoleForVertical(vertical: PipoV2Vertical, rawRole?: string | null): BrokerRole {
  return vertical === 'salon' ? normalizeSalonRole(rawRole) : normalizeBrokerRole(rawRole);
}

export function roleSatisfiesMinRole(userRole: BrokerRole, minRole: BrokerRole): boolean {
  if (userRole === 'principal') return true;
  if (minRole === 'finance') {
    return userRole === 'finance' || userRole === 'manager';
  }
  return ROLE_RANK[userRole] >= ROLE_RANK[minRole];
}

export function registerBrokerTool(tool: BrokerToolDefinition): void {
  brokerRegistry.set(tool.name, { ...tool, vertical: 'broker_os' });
}

export function registerBrokerTools(tools: BrokerToolDefinition[]): void {
  for (const t of tools) {
    brokerRegistry.set(t.name, { ...t, vertical: 'broker_os' });
  }
}

export function registerSalonTool(tool: BrokerToolDefinition): void {
  salonRegistry.set(tool.name, { ...tool, vertical: 'salon' });
}

export function registerSalonTools(tools: BrokerToolDefinition[]): void {
  for (const t of tools) {
    salonRegistry.set(t.name, { ...t, vertical: 'salon' });
  }
}

const BROKER_TOOL_ALIASES: Record<string, string> = {
  'tasks.create': 'tasks.create_or_update',
  'tasks.update': 'tasks.create_or_update',
  'mandates.list': 'mandates.list_or_create',
  'mandates.create': 'mandates.list_or_create',
  'cobroking.share': 'cobroking.toggle_share',
  'cobroking.toggle': 'cobroking.toggle_share',
  'imports.stage': 'imports.stage_or_review',
  'imports.review': 'imports.stage_or_review',
  'visits.reschedule': 'visits.reschedule_or_cancel',
  'visits.cancel': 'visits.reschedule_or_cancel',
  'visits.verify_otp': 'visits.verify_otp_or_feedback',
  'visits.feedback': 'visits.verify_otp_or_feedback',
  'visits.convert': 'visits.convert_to_deal',
  'assets.create': 'assets.create_or_convert',
  'assets.convert': 'assets.create_or_convert',
  'assets.update_keys': 'assets.update_keys_or_snag',
  'assets.add_snag': 'assets.update_keys_or_snag',
  'leases.list': 'leases.list_or_create',
  'leases.create': 'leases.list_or_create',
  'leases.record_rent': 'leases.record_rent_or_renewal',
  'leases.renewal': 'leases.record_rent_or_renewal',
  'leases.convert_resale': 'leases.convert_to_resale',
  'finance.split': 'finance.calculate_split',
  'finance.commission': 'finance.manage_commission',
  'growth.campaigns': 'growth.campaigns_list_or_create',
  'growth.create_campaign': 'growth.campaigns_list_or_create',
  'sub_brokers.create': 'sub_brokers.manage',
  'sub_brokers.list': 'sub_brokers.manage'
};

const SALON_TOOL_ALIASES: Record<string, string> = {
  'salon.appointments.list': 'salon.schedule.list',
  'salon.appointments.book': 'salon.schedule.book',
  'salon.appointments.update_status': 'salon.schedule.update_status',
  'salon.clients.add_note': 'salon.clients.update_profile_or_note',
  'salon.services.create': 'salon.services.create_or_update',
  'salon.services.update': 'salon.services.create_or_update',
  'salon.inventory.list_low_stock': 'salon.inventory.list',
  'salon.staff.list': 'salon.staff.list_status',
  'salon.whatsapp.send': 'salon.whatsapp.send_approved_template',
  'workspace.navigate': 'salon.navigate'
};

export function getBrokerTool(name: string): BrokerToolDefinition | undefined {
  const resolved = BROKER_TOOL_ALIASES[name] || name;
  return brokerRegistry.get(resolved);
}

export function getSalonTool(name: string): BrokerToolDefinition | undefined {
  const resolved = SALON_TOOL_ALIASES[name] || name;
  return salonRegistry.get(resolved);
}

export function getToolForVertical(vertical: PipoV2Vertical, name: string): BrokerToolDefinition | undefined {
  if (vertical === 'salon') return getSalonTool(name);
  return getBrokerTool(name);
}

export function listBrokerTools(): BrokerToolDefinition[] {
  return Array.from(brokerRegistry.values());
}

export function listSalonTools(): BrokerToolDefinition[] {
  return Array.from(salonRegistry.values());
}

export function listToolsForVertical(vertical: PipoV2Vertical): BrokerToolDefinition[] {
  return Array.from(getRegistryForVertical(vertical).values());
}

export function getToolsByDomain(domain: PipoBrokerDomain): BrokerToolDefinition[] {
  return Array.from(brokerRegistry.values()).filter((t) => t.domain === domain);
}

export function getToolsByDomains(domains: PipoBrokerDomain[]): BrokerToolDefinition[] {
  const set = new Set(domains);
  return Array.from(brokerRegistry.values()).filter((t) => set.has(t.domain as PipoBrokerDomain));
}

export function getToolsByDomainsForVertical(vertical: PipoV2Vertical, domains: PipoDomain[]): BrokerToolDefinition[] {
  const set = new Set(domains);
  return Array.from(getRegistryForVertical(vertical).values()).filter((t) => set.has(t.domain));
}

export function setToolEnabled(toolName: string, enabled: boolean): void {
  if (enabled) disabledTools.delete(toolName);
  else disabledTools.add(toolName);
}

export function setGlobalWriteKillSwitch(killed: boolean): void {
  globalWriteKillSwitch = killed;
}

export function isToolBlockedByKillSwitch(tool: BrokerToolDefinition): string | null {
  if (disabledTools.has(tool.name)) {
    return `Tool "${tool.name}" is temporarily disabled by workspace admin.`;
  }
  if (globalWriteKillSwitch && tool.riskTier !== 'T0') {
    return 'Pipo AI write actions are currently paused by workspace kill-switch.';
  }
  return null;
}

export function buildDomainToolsHandbook(domains: PipoBrokerDomain[]): string {
  return buildDomainToolsHandbookForVertical('broker_os', domains);
}

export function buildDomainToolsHandbookForVertical(vertical: PipoV2Vertical, domains: PipoDomain[]): string {
  const tools = getToolsByDomainsForVertical(vertical, domains);
  if (tools.length === 0) return 'No tools available in selected domains.';
  return tools
    .map(
      (t) =>
        `- ${t.name} [${t.domain} | ${t.riskTier} | minRole:${t.minRole}]: ${t.description}\n  Args: ${t.handbookHint}`
    )
    .join('\n');
}
