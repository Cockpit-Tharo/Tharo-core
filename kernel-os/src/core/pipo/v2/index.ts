import { registerBrokerTools, registerSalonTools, listBrokerTools, listSalonTools, listToolsForVertical } from './toolRegistry';
import { PipoV2Vertical } from './types';
import { navigationTools } from './tools/navigationTools';
import { cockpitTools } from './tools/cockpitTools';
import { clientsTools } from './tools/clientsTools';
import { requirementsTools } from './tools/requirementsTools';
import { cpTagsPartnersTools } from './tools/cpTagsPartnersTools';
import { propertiesTools } from './tools/propertiesTools';
import { visitsTasksTools } from './tools/visitsTasksTools';
import { dealsLegalTools } from './tools/dealsLegalTools';
import { assetsFinanceTools } from './tools/assetsFinanceTools';
import { growthWhatsappTools } from './tools/growthWhatsappTools';
import { salonNavigationTools } from './tools/salon/salonNavigationTools';
import { salonCockpitTools } from './tools/salon/salonCockpitTools';
import { salonScheduleWaitlistTools } from './tools/salon/salonScheduleWaitlistTools';
import { salonClientsLoyaltyFormsTools } from './tools/salon/salonClientsLoyaltyFormsTools';
import { salonCatalogInventoryTools } from './tools/salon/salonCatalogInventoryTools';
import { salonFinanceStaffTools } from './tools/salon/salonFinanceStaffTools';
import { salonWhatsappTools } from './tools/salon/salonWhatsappTools';

let brokerInitialized = false;
let salonInitialized = false;

export function ensureBrokerPipoV2Initialized(): void {
  if (brokerInitialized) return;
  registerBrokerTools([
    ...navigationTools,
    ...cockpitTools,
    ...clientsTools,
    ...requirementsTools,
    ...cpTagsPartnersTools,
    ...propertiesTools,
    ...visitsTasksTools,
    ...dealsLegalTools,
    ...assetsFinanceTools,
    ...growthWhatsappTools
  ]);
  brokerInitialized = true;
}

export function ensureSalonPipoV2Initialized(): void {
  if (salonInitialized) return;
  registerSalonTools([
    ...salonNavigationTools,
    ...salonCockpitTools,
    ...salonScheduleWaitlistTools,
    ...salonClientsLoyaltyFormsTools,
    ...salonCatalogInventoryTools,
    ...salonFinanceStaffTools,
    ...salonWhatsappTools
  ]);
  salonInitialized = true;
}

export function ensurePipoV2Initialized(vertical?: PipoV2Vertical | 'all'): void {
  if (vertical === 'salon') {
    ensureSalonPipoV2Initialized();
    return;
  }
  if (vertical === 'broker_os') {
    ensureBrokerPipoV2Initialized();
    return;
  }
  ensureBrokerPipoV2Initialized();
  ensureSalonPipoV2Initialized();
}

export {
  handlePipoV2Command,
  handleBrokerPipoV2Command,
  confirmBrokerStagedAction,
  cancelBrokerStagedAction,
  undoBrokerPipoV2Step
} from './orchestrator';

export {
  confirmBrokerStagedAction as confirmPipoStagedAction,
  cancelBrokerStagedAction as cancelPipoStagedAction,
  undoBrokerPipoV2Step as undoPipoV2Step
} from './orchestrator';

export {
  listBrokerTools,
  listSalonTools,
  listToolsForVertical,
  setToolEnabled,
  setGlobalWriteKillSwitch
} from './toolRegistry';
