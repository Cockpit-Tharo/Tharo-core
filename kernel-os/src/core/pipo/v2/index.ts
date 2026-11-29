import { registerBrokerTools, listBrokerTools } from './toolRegistry';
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

let initialized = false;

export function ensureBrokerPipoV2Initialized(): void {
  if (initialized) return;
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
  initialized = true;
}

export {
  handleBrokerPipoV2Command,
  confirmBrokerStagedAction,
  cancelBrokerStagedAction,
  undoBrokerPipoV2Step
} from './orchestrator';

export { listBrokerTools, setToolEnabled, setGlobalWriteKillSwitch } from './toolRegistry';
