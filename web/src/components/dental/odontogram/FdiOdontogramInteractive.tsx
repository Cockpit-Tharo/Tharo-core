'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  DentalToothRecord,
  ToothSurfaceState,
  ToothClinicalCondition,
  DentalService,
  DentalClinicalMedia,
  DentalTreatmentPlan,
  DentalTreatmentPhaseStatus,
  DentalPatientEMR,
  PosPrefillPayload
} from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  TAB_SPRING,
  useEscapeKey
} from '@/components/dental/shared/DentalMotionAndUI';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import {
  Stethoscope,
  Info,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  X,
  RotateCcw,
  Image as ImageIcon,
  Send,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  ExternalLink,
  CalendarDays,
  CreditCard,
  Search
} from 'lucide-react';

export interface OdontogramPatient {
  customerId: string;
  patientName: string;
  patientPhone: string;
  doctorName?: string;
}

interface FdiOdontogramInteractiveProps {
  records: Record<number, DentalToothRecord>;
  onUpdateTooth: (toothNumber: number, data: Partial<DentalToothRecord>) => Promise<void> | void;
  onAddToTreatmentTray?: (procedure: {
    code: string;
    description: string;
    toothNumbers: number[];
    price: number;
  }) => void;
  readOnly?: boolean;
  activePatient?: OdontogramPatient;
  queuedPatients?: OdontogramPatient[];
  patients?: Array<DentalPatientEMR | OdontogramPatient>;
  onSelectPatient?: (patient: OdontogramPatient) => void;
  branchId?: string;
  services?: DentalService[];
  treatmentPlans?: DentalTreatmentPlan[];
  onRefreshTreatmentPlans?: () => Promise<void> | void;
  onConvertedToInvoice?: (invoice: unknown) => void;
  onSchedulePlanVisit?: (payload: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    serviceName: string;
    toothNumbers?: number[];
    doctorName?: string;
  }) => void;
  onSendPlanToPos?: (payload: PosPrefillPayload) => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

type ToothInspectorTab = 'chart' | 'plan' | 'scans';

const PHASE_STEPS: Array<{ id: DentalTreatmentPhaseStatus; label: string }> = [
  { id: 'proposed', label: 'Proposed' },
  { id: 'approved', label: 'Approved' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' }
];

const CONDITION_OPTIONS: Array<{
  id: ToothClinicalCondition;
  label: string;
  shortLabel: string;
  activeClass: string;
}> = [
  {
    id: 'healthy',
    label: 'Sound / Healthy',
    shortLabel: 'Sound',
    activeClass: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border-teal-500'
  },
  {
    id: 'caries',
    label: 'Dental Caries',
    shortLabel: 'Caries',
    activeClass: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border-red-500'
  },
  {
    id: 'rct_active',
    label: 'RCT (In-Progress)',
    shortLabel: 'RCT Active',
    activeClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-500'
  },
  {
    id: 'rct_done',
    label: 'RCT (Completed)',
    shortLabel: 'RCT Done',
    activeClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500'
  },
  {
    id: 'crown',
    label: 'Crown / Cap',
    shortLabel: 'Crown',
    activeClass: 'text-yellow-700 dark:text-yellow-300 bg-yellow-50 dark:bg-yellow-950/60 border-yellow-500'
  },
  {
    id: 'implant',
    label: 'Implant Fixture',
    shortLabel: 'Implant',
    activeClass: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border-purple-500'
  },
  {
    id: 'missing',
    label: 'Missing / Extracted',
    shortLabel: 'Missing',
    activeClass: 'text-slate-900 dark:text-zinc-100 bg-slate-100 dark:bg-[#24242B] border-slate-600'
  }
];

function formatSurfaceStateLabel(state: ToothSurfaceState): string {
  switch (state) {
    case 'caries':
      return 'Caries';
    case 'restoration_composite':
      return 'Composite';
    case 'restoration_amalgam':
      return 'Amalgam';
    case 'fracture':
      return 'Fracture';
    case 'sound':
    default:
      return 'Sound';
  }
}

function formatSurfaceKeyLabel(key: 'buccal' | 'lingual' | 'mesial' | 'distal' | 'occlusal'): string {
  switch (key) {
    case 'buccal':
      return 'Buccal';
    case 'lingual':
      return 'Lingual';
    case 'mesial':
      return 'Mesial';
    case 'distal':
      return 'Distal';
    case 'occlusal':
    default:
      return 'Occlusal';
  }
}

function formatConditionLabel(cond: ToothClinicalCondition): string {
  switch (cond) {
    case 'healthy':
      return 'Sound';
    case 'caries':
      return 'Caries';
    case 'rct_active':
      return 'RCT Active';
    case 'rct_done':
      return 'RCT Done';
    case 'crown':
      return 'Crown';
    case 'implant':
      return 'Implant';
    case 'missing':
      return 'Missing';
    case 'impacted':
      return 'Impacted';
    case 'bridge_abutment':
      return 'Bridge';
    default:
      return 'Sound';
  }
}

function formatPhaseLabel(status: DentalTreatmentPhaseStatus): string {
  const found = PHASE_STEPS.find(s => s.id === status);
  return found ? found.label : status;
}

export const getToothFdiName = (toothNum: number): string => {
  const names: Record<number, string> = {
    18: 'Upper Right 3rd Molar (Wisdom)',
    17: 'Upper Right 2nd Molar',
    16: 'Upper Right 1st Molar',
    15: 'Upper Right 2nd Premolar',
    14: 'Upper Right 1st Premolar',
    13: 'Upper Right Canine',
    12: 'Upper Right Lateral Incisor',
    11: 'Upper Right Central Incisor',
    21: 'Upper Left Central Incisor',
    22: 'Upper Left Lateral Incisor',
    23: 'Upper Left Canine',
    24: 'Upper Left 1st Premolar',
    25: 'Upper Left 2nd Premolar',
    26: 'Upper Left 1st Molar',
    27: 'Upper Left 2nd Molar',
    28: 'Upper Left 3rd Molar (Wisdom)',
    31: 'Lower Left Central Incisor',
    32: 'Lower Left Lateral Incisor',
    33: 'Lower Left Canine',
    34: 'Lower Left 1st Premolar',
    35: 'Lower Left 2nd Premolar',
    36: 'Lower Left 1st Molar',
    37: 'Lower Left 2nd Molar',
    38: 'Lower Left 3rd Molar (Wisdom)',
    41: 'Lower Right Central Incisor',
    42: 'Lower Right Lateral Incisor',
    43: 'Lower Right Canine',
    44: 'Lower Right 1st Premolar',
    45: 'Lower Right 2nd Premolar',
    46: 'Lower Right 1st Molar',
    47: 'Lower Right 2nd Molar',
    48: 'Lower Right 3rd Molar (Wisdom)',
    55: 'Upper Right 2nd Primary Molar',
    54: 'Upper Right 1st Primary Molar',
    53: 'Upper Right Primary Canine',
    52: 'Upper Right Primary Lateral',
    51: 'Upper Right Primary Central',
    61: 'Upper Left Primary Central',
    62: 'Upper Left Primary Lateral',
    63: 'Upper Left Primary Canine',
    64: 'Upper Left 1st Primary Molar',
    65: 'Upper Left 2nd Primary Molar',
    71: 'Lower Left Primary Central',
    72: 'Lower Left Primary Lateral',
    73: 'Lower Left Primary Canine',
    74: 'Lower Left 1st Primary Molar',
    75: 'Lower Left 2nd Primary Molar',
    81: 'Lower Right Primary Central',
    82: 'Lower Right Primary Lateral',
    83: 'Lower Right Primary Canine',
    84: 'Lower Right 1st Primary Molar',
    85: 'Lower Right 2nd Primary Molar'
  };
  return names[toothNum] || `FDI Tooth #${toothNum}`;
};

export const getToothShortName = (toothNum: number): string => {
  const lastDigit = toothNum % 10;
  switch (lastDigit) {
    case 1:
      return 'Central Inc';
    case 2:
      return 'Lateral Inc';
    case 3:
      return 'Canine';
    case 4:
      return '1st Pre';
    case 5:
      return '2nd Pre';
    case 6:
      return '1st Molar';
    case 7:
      return '2nd Molar';
    case 8:
      return '3rd Molar';
    default:
      return 'Tooth';
  }
};

export const getToothQuadrantDesc = (toothNum: number): string => {
  if (toothNum >= 11 && toothNum <= 18) return 'Maxilla · Upper Right Quad 1';
  if (toothNum >= 21 && toothNum <= 28) return 'Maxilla · Upper Left Quad 2';
  if (toothNum >= 31 && toothNum <= 38) return 'Mandible · Lower Left Quad 3';
  if (toothNum >= 41 && toothNum <= 48) return 'Mandible · Lower Right Quad 4';
  if (toothNum >= 51 && toothNum <= 55) return 'Maxilla Deciduous · Quad 5';
  if (toothNum >= 61 && toothNum <= 65) return 'Maxilla Deciduous · Quad 6';
  if (toothNum >= 71 && toothNum <= 75) return 'Mandible Deciduous · Quad 7';
  if (toothNum >= 81 && toothNum <= 85) return 'Mandible Deciduous · Quad 8';
  return 'Dentition';
};

export const getToothSurfaceSummary = (surfaces?: DentalToothRecord['surfaces']): string | null => {
  if (!surfaces) return null;
  const affected: string[] = [];
  if (surfaces.mesial && surfaces.mesial !== 'sound') affected.push('M');
  if (surfaces.occlusal && surfaces.occlusal !== 'sound') affected.push('O');
  if (surfaces.distal && surfaces.distal !== 'sound') affected.push('D');
  if (surfaces.buccal && surfaces.buccal !== 'sound') affected.push('B');
  if (surfaces.lingual && surfaces.lingual !== 'sound') affected.push('L');
  return affected.length > 0 ? affected.join('') : null;
};

export const FdiOdontogramInteractive: React.FC<FdiOdontogramInteractiveProps> = ({
  records,
  onUpdateTooth,
  onAddToTreatmentTray,
  readOnly = false,
  activePatient,
  queuedPatients = [],
  patients: propPatients,
  onSelectPatient,
  branchId: propBranchId,
  services: propServices,
  treatmentPlans: propTreatmentPlans,
  onRefreshTreatmentPlans,
  onConvertedToInvoice,
  onSchedulePlanVisit,
  onSendPlanToPos
}) => {
  const { selectedBranchId, currentBranch } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || 'branch_calicut';

  const [archMode, setArchMode] = useState<'permanent' | 'pediatric'>('permanent');
  const [selectedTooth, setSelectedTooth] = useState<number | null>(36);
  const [mobileArchTab, setMobileArchTab] = useState<'upper' | 'lower'>('lower');
  const [mobileViewMode, setMobileViewMode] = useState<'spacious' | 'compact'>('spacious');
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);
  const [activeSurfaceMode, setActiveSurfaceMode] = useState<ToothSurfaceState>('caries');
  const [editingNotes, setEditingNotes] = useState<string>('');
  const [inspectorTab, setInspectorTab] = useState<ToothInspectorTab>('chart');
  const [isPatientDropdownOpen, setIsPatientDropdownOpen] = useState(false);
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [traySuccessMsg, setTraySuccessMsg] = useState<string | null>(null);
  const [isMobileInspectorOpen, setIsMobileInspectorOpen] = useState(false);

  const mobilePatientMenuRef = useRef<HTMLDivElement>(null);
  const desktopPatientMenuRef = useRef<HTMLDivElement>(null);

  const activeCustomerId = activePatient?.customerId || '';

  // Live Services, Clinical Imaging & Persisted Treatment Plans
  const [fetchedServices, setFetchedServices] = useState<DentalService[]>([]);
  const liveServices = propServices && propServices.length > 0 ? propServices : fetchedServices;
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [itemDiscount, setItemDiscount] = useState<string>('0');
  const [imagingState, setImagingState] = useState<{
    customerId: string;
    media: DentalClinicalMedia[];
  }>({ customerId: '', media: [] });
  const [imagingLoading, setImagingLoading] = useState(false);
  const [showAllPatientImaging, setShowAllPatientImaging] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<DentalClinicalMedia | null>(null);

  const [planOverride, setPlanOverride] = useState<{
    customerId: string;
    plans: DentalTreatmentPlan[];
    sourcePropRef?: DentalTreatmentPlan[];
  } | null>(null);
  const [plansLoading, setPlansLoading] = useState(false);
  const [planBusyId, setPlanBusyId] = useState<string | null>(null);
  const [planNotice, setPlanNotice] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);

  const patientImaging = useMemo(
    () => (activeCustomerId && imagingState.customerId === activeCustomerId ? imagingState.media : []),
    [activeCustomerId, imagingState]
  );

  const treatmentPlans = useMemo(() => {
    if (!activeCustomerId) return [];
    if (
      planOverride &&
      planOverride.customerId === activeCustomerId &&
      planOverride.sourcePropRef === propTreatmentPlans
    ) {
      return planOverride.plans;
    }
    if (propTreatmentPlans) {
      return propTreatmentPlans.filter(p => p.customerId === activeCustomerId);
    }
    if (planOverride && planOverride.customerId === activeCustomerId) {
      return planOverride.plans;
    }
    return [];
  }, [activeCustomerId, planOverride, propTreatmentPlans]);

  const setTreatmentPlansForActive = useCallback(
    (updater: DentalTreatmentPlan[] | ((prev: DentalTreatmentPlan[]) => DentalTreatmentPlan[])) => {
      if (!activeCustomerId) return;
      setPlanOverride(prev => {
        const base =
          prev && prev.customerId === activeCustomerId
            ? prev.plans
            : (propTreatmentPlans || []).filter(p => p.customerId === activeCustomerId);
        const nextPlans = typeof updater === 'function' ? updater(base) : updater;
        return {
          customerId: activeCustomerId,
          plans: nextPlans,
          sourcePropRef: propTreatmentPlans
        };
      });
    },
    [activeCustomerId, propTreatmentPlans]
  );

  const showPlanNotice = useCallback((type: 'success' | 'error', text: string, url?: string) => {
    setPlanNotice({ type, text, url });
    setTimeout(() => {
      setPlanNotice(prev => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Merge queued patients + full clinic patient directory, deduplicated by customerId or phone
  const mergedPatients = useMemo(() => {
    const result: Array<OdontogramPatient & { isQueued: boolean }> = [];
    const seenIds = new Set<string>();
    const seenPhones = new Set<string>();

    const normalizePhone = (phone?: string) => (phone || '').replace(/[^0-9]/g, '');

    const pushUnique = (raw: DentalPatientEMR | OdontogramPatient, isQueued: boolean) => {
      const customerId = raw.customerId || ('_id' in raw && raw._id ? raw._id : '') || '';
      const patientName = 'patientName' in raw ? raw.patientName : raw.name;
      const patientPhone = 'patientPhone' in raw ? raw.patientPhone : raw.phone;
      const doctorName = 'doctorName' in raw ? raw.doctorName : undefined;
      const phoneKey = normalizePhone(patientPhone);

      if (!customerId && !patientName) return;
      if (customerId && seenIds.has(customerId)) return;
      if (phoneKey && seenPhones.has(phoneKey)) return;

      if (customerId) seenIds.add(customerId);
      if (phoneKey) seenPhones.add(phoneKey);

      result.push({
        customerId: customerId || phoneKey || patientName,
        patientName: patientName || 'Unnamed Patient',
        patientPhone: patientPhone || '',
        doctorName,
        isQueued
      });
    };

    queuedPatients.forEach(p => pushUnique(p, true));
    (propPatients || []).forEach(p => pushUnique(p, false));
    if (activePatient?.customerId && activePatient?.patientName) {
      pushUnique(activePatient, false);
    }

    return result;
  }, [queuedPatients, propPatients, activePatient]);

  const filteredSwitchPatients = useMemo(() => {
    const q = patientSearchQuery.toLowerCase().trim();
    if (!q) return mergedPatients;
    return mergedPatients.filter(
      p =>
        p.patientName.toLowerCase().includes(q) ||
        (p.patientPhone || '').toLowerCase().includes(q)
    );
  }, [mergedPatients, patientSearchQuery]);

  // Escape key closes topmost active overlay cleanly
  useEscapeKey(() => setLightboxMedia(null), Boolean(lightboxMedia));
  useEscapeKey(() => setIsZoomModalOpen(false), Boolean(!lightboxMedia && isZoomModalOpen));
  useEscapeKey(
    () => {
      setIsPatientDropdownOpen(false);
      setPatientSearchQuery('');
    },
    Boolean(!lightboxMedia && !isZoomModalOpen && isPatientDropdownOpen)
  );
  useEscapeKey(
    () => setIsMobileInspectorOpen(false),
    Boolean(!lightboxMedia && !isZoomModalOpen && !isPatientDropdownOpen && isMobileInspectorOpen)
  );

  // Close patient switcher dropdown on outside click
  useEffect(() => {
    if (!isPatientDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideMobile = mobilePatientMenuRef.current?.contains(target);
      const insideDesktop = desktopPatientMenuRef.current?.contains(target);
      if (!insideMobile && !insideDesktop) {
        setIsPatientDropdownOpen(false);
        setPatientSearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isPatientDropdownOpen]);

  useEffect(() => {
    if (propServices && propServices.length > 0) return;
    let mounted = true;
    apiClient('/api/dental/services')
      .then(res => {
        const list: DentalService[] = (res?.services || []).filter(
          (s: DentalService) => s.isActive !== false
        );
        if (mounted && list.length > 0) {
          setFetchedServices(list);
          setSelectedServiceId(prev => prev || list[0]._id || list[0].code || '');
        }
      })
      .catch(() => {
        // Keep empty catalog cleanly
      });
    return () => {
      mounted = false;
    };
  }, [propServices]);

  useEffect(() => {
    if (!activeCustomerId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setImagingLoading(true);
    });
    apiClient(`/api/dental/imaging?customerId=${encodeURIComponent(activeCustomerId)}`)
      .then(res => {
        if (active) {
          setImagingState({ customerId: activeCustomerId, media: res?.media || [] });
        }
      })
      .catch(() => {
        if (active) {
          setImagingState({ customerId: activeCustomerId, media: [] });
        }
      })
      .finally(() => {
        if (active) setImagingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeCustomerId]);

  const loadTreatmentPlansForPatient = useCallback(async () => {
    if (!activeCustomerId) return;
    setPlansLoading(true);
    try {
      const params = new URLSearchParams({ customerId: activeCustomerId });
      if (activeBranchId && activeBranchId !== 'all') params.set('branchId', activeBranchId);
      const res = await apiClient(`/api/dental/treatment-plans?${params.toString()}`);
      setTreatmentPlansForActive(res?.plans || []);
    } catch {
      // Fallback to props if present
    } finally {
      setPlansLoading(false);
    }
  }, [activeCustomerId, activeBranchId, setTreatmentPlansForActive]);

  useEffect(() => {
    if (!activeCustomerId) return;
    let active = true;
    const params = new URLSearchParams({ customerId: activeCustomerId });
    if (activeBranchId && activeBranchId !== 'all') params.set('branchId', activeBranchId);
    apiClient(`/api/dental/treatment-plans?${params.toString()}`)
      .then(res => {
        if (active) {
          setPlanOverride({
            customerId: activeCustomerId,
            plans: res?.plans || [],
            sourcePropRef: propTreatmentPlans
          });
        }
      })
      .catch(() => {
        // Fallback to propTreatmentPlans cleanly
      });
    return () => {
      active = false;
    };
  }, [activeCustomerId, activeBranchId, propTreatmentPlans]);

  const toothImaging = useMemo(() => {
    if (!selectedTooth || showAllPatientImaging) return patientImaging;
    return patientImaging.filter(
      m => m.toothNumbers?.includes(selectedTooth) || m.toothNumber === selectedTooth
    );
  }, [patientImaging, selectedTooth, showAllPatientImaging]);

  // Permanent teeth quadrants
  const quad1 = [18, 17, 16, 15, 14, 13, 12, 11];
  const quad2 = [21, 22, 23, 24, 25, 26, 27, 28];
  const quad4 = [48, 47, 46, 45, 44, 43, 42, 41];
  const quad3 = [31, 32, 33, 34, 35, 36, 37, 38];

  // 4-in-a-row groups for adult teeth
  const quad1Posterior = [18, 17, 16, 15];
  const quad1Anterior = [14, 13, 12, 11];
  const quad2Anterior = [21, 22, 23, 24];
  const quad2Posterior = [25, 26, 27, 28];

  const quad4Posterior = [48, 47, 46, 45];
  const quad4Anterior = [44, 43, 42, 41];
  const quad3Anterior = [31, 32, 33, 34];
  const quad3Posterior = [35, 36, 37, 38];

  // Pediatric teeth quadrants
  const pedQuad1 = [55, 54, 53, 52, 51];
  const pedQuad2 = [61, 62, 63, 64, 65];
  const pedQuad4 = [85, 84, 83, 82, 81];
  const pedQuad3 = [71, 72, 73, 74, 75];

  const currentQuad1 = archMode === 'permanent' ? quad1 : pedQuad1;
  const currentQuad2 = archMode === 'permanent' ? quad2 : pedQuad2;
  const currentQuad4 = archMode === 'permanent' ? quad4 : pedQuad4;
  const currentQuad3 = archMode === 'permanent' ? quad3 : pedQuad3;

  // Selected tooth record
  const currentRecord: DentalToothRecord =
    selectedTooth && records[selectedTooth]
      ? records[selectedTooth]
      : {
          tenantId: '',
          customerId: '',
          toothNumber: selectedTooth || 11,
          surfaces: {
            mesial: 'sound',
            distal: 'sound',
            occlusal: 'sound',
            buccal: 'sound',
            lingual: 'sound'
          },
          condition: 'healthy',
          notes: ''
        };

  const getConditionColor = (cond: ToothClinicalCondition) => {
    switch (cond) {
      case 'caries':
        return '#ef4444';
      case 'rct_active':
        return '#f59e0b';
      case 'rct_done':
        return '#10b981';
      case 'crown':
        return '#d97706';
      case 'implant':
        return '#8b5cf6';
      case 'missing':
        return '#1C1C22';
      case 'impacted':
        return '#64748b';
      case 'bridge_abutment':
        return '#06b6d4';
      case 'healthy':
      default:
        return '#0d9488';
    }
  };

  const getSurfaceColor = (state: ToothSurfaceState) => {
    switch (state) {
      case 'caries':
        return '#ef4444';
      case 'restoration_composite':
        return '#3b82f6';
      case 'restoration_amalgam':
        return '#475569';
      case 'fracture':
        return '#ea580c';
      case 'sound':
      default:
        return '#f1f5f9';
    }
  };

  const handleToothSelect = (toothNum: number, openMobileSheet: boolean = true) => {
    setSelectedTooth(toothNum);
    const rec = records[toothNum];
    setEditingNotes(rec?.notes || '');
    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    setMobileArchTab(isUpper ? 'upper' : 'lower');
    if (openMobileSheet) {
      setIsMobileInspectorOpen(true);
    }
  };

  const handleSurfaceClick = (surface: 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual') => {
    if (readOnly || !selectedTooth) return;

    const currentSurfaces = { ...currentRecord.surfaces };
    const nextState = currentSurfaces[surface] === activeSurfaceMode ? 'sound' : activeSurfaceMode;
    currentSurfaces[surface] = nextState;

    onUpdateTooth(selectedTooth, {
      toothNumber: selectedTooth,
      surfaces: currentSurfaces
    });
  };

  const handleResetAllSurfaces = () => {
    if (readOnly || !selectedTooth) return;
    onUpdateTooth(selectedTooth, {
      toothNumber: selectedTooth,
      surfaces: {
        mesial: 'sound',
        distal: 'sound',
        occlusal: 'sound',
        buccal: 'sound',
        lingual: 'sound'
      }
    });
  };

  const handleConditionSelect = (condition: ToothClinicalCondition) => {
    if (readOnly || !selectedTooth) return;
    onUpdateTooth(selectedTooth, {
      toothNumber: selectedTooth,
      condition
    });
  };

  // Canonical single-write procedure persistence (no double-write with onAddToTreatmentTray)
  const handleAddProcedureToPlan = async (
    serviceOrCustom: { _id?: string; code?: string; name: string; price: number },
    discountAmount: number = 0
  ) => {
    if (!selectedTooth) return;

    const surfaceSummary = getToothSurfaceSummary(currentRecord.surfaces);
    const affectedSurfaces = surfaceSummary ? surfaceSummary.split('') : [];
    const safeDiscount = Math.max(0, Math.min(Number(discountAmount || 0), serviceOrCustom.price));

    if (!activePatient?.customerId) {
      if (onAddToTreatmentTray) {
        onAddToTreatmentTray({
          code: serviceOrCustom.code || 'PROC',
          description: `${serviceOrCustom.name} (Tooth #${selectedTooth})`,
          toothNumbers: [selectedTooth],
          price: Math.max(0, serviceOrCustom.price - safeDiscount)
        });
        setTraySuccessMsg(`Added #${selectedTooth} to Treatment Plan`);
        setTimeout(() => setTraySuccessMsg(null), 2400);
        setItemDiscount('0');
        return;
      }
      showPlanNotice('error', 'Select an active patient to save procedures to a treatment plan');
      return;
    }

    const newItem = {
      toothNumber: selectedTooth,
      surfaces: affectedSurfaces,
      serviceId: serviceOrCustom._id,
      procedureCode: serviceOrCustom.code || 'PROC',
      description: serviceOrCustom.name,
      unitPrice: Number(serviceOrCustom.price || 0),
      discount: safeDiscount,
      phaseStatus: 'proposed' as DentalTreatmentPhaseStatus
    };

    setPlanBusyId('creating');
    try {
      const existingDraft =
        treatmentPlans.find(p => p.status !== 'completed') || treatmentPlans[0];

      if (existingDraft && existingDraft._id && existingDraft.status !== 'completed') {
        const res = await apiClient(`/api/dental/treatment-plans/${existingDraft._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            items: [...(existingDraft.items || []), newItem]
          })
        });
        if (res?.plan) {
          setTreatmentPlansForActive(prev =>
            prev.map(p => (p._id === res.plan._id ? res.plan : p))
          );
        }
      } else {
        const res = await apiClient('/api/dental/treatment-plans', {
          method: 'POST',
          body: JSON.stringify({
            branchId:
              activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'branch_calicut',
            customerId: activePatient.customerId,
            patientName: activePatient.patientName,
            patientPhone: activePatient.patientPhone || '+91 00000 00000',
            doctorName: activePatient.doctorName || 'Attending Dentist',
            items: [newItem],
            status: 'proposed',
            notes: currentRecord.notes || undefined
          })
        });
        if (res?.plan) {
          setTreatmentPlansForActive(prev => [res.plan, ...prev]);
        }
      }

      setTraySuccessMsg(`Saved #${selectedTooth} to Treatment Plan`);
      setTimeout(() => setTraySuccessMsg(null), 2400);
      setItemDiscount('0');
      await onRefreshTreatmentPlans?.();
    } catch (err: unknown) {
      showPlanNotice('error', getErrorMessage(err, 'Failed to save treatment plan'));
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleTransitionPhase = async (
    planId: string,
    phaseStatus: DentalTreatmentPhaseStatus,
    itemIndex?: number
  ) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/phase`, {
        method: 'PATCH',
        body: JSON.stringify({
          phaseStatus,
          ...(itemIndex !== undefined ? { itemIndex } : {})
        })
      });
      if (res?.plan) {
        setTreatmentPlansForActive(prev => prev.map(p => (p._id === planId ? res.plan : p)));
      }
      await onRefreshTreatmentPlans?.();
    } catch (err: unknown) {
      showPlanNotice('error', getErrorMessage(err, 'Could not update treatment phase'));
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleSendEstimatePdf = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/send-estimate`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      showPlanNotice(
        'success',
        res?.dispatchedLive
          ? 'Treatment estimate PDF sent via WhatsApp'
          : 'Treatment estimate PDF generated and queued',
        res?.pdfUrl
      );
    } catch (err: unknown) {
      showPlanNotice('error', getErrorMessage(err, 'Failed to send estimate PDF'));
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleConvertPlanToInvoice = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/convert-invoice`, {
        method: 'POST',
        body: JSON.stringify({
          branchId:
            activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'branch_calicut'
        })
      });
      if (res?.plan) {
        setTreatmentPlansForActive(prev => prev.map(p => (p._id === planId ? res.plan : p)));
      }
      if (res?.invoice) {
        onConvertedToInvoice?.(res.invoice);
        showPlanNotice(
          'success',
          `Converted to Invoice ${res.invoice.invoiceNumber || ''} (₹${Number(res.invoice.grandTotal || 0).toLocaleString('en-IN')})`
        );
      }
      await onRefreshTreatmentPlans?.();
    } catch (err: unknown) {
      showPlanNotice('error', getErrorMessage(err, 'Failed to convert treatment plan to invoice'));
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleDeleteTreatmentPlan = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      await apiClient(`/api/dental/treatment-plans/${planId}`, { method: 'DELETE' });
      setTreatmentPlansForActive(prev => prev.filter(p => p._id !== planId));
      showPlanNotice('success', 'Treatment plan removed');
      await onRefreshTreatmentPlans?.();
    } catch (err: unknown) {
      showPlanNotice('error', getErrorMessage(err, 'Failed to delete treatment plan'));
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleTriggerPosCheckout = (plan: DentalTreatmentPlan) => {
    if (!onSendPlanToPos) return;
    const pendingPhases = plan.items.filter(i => i.phaseStatus !== 'completed' && !i.invoiceId);
    const targetPhases = pendingPhases.length > 0 ? pendingPhases : plan.items;
    onSendPlanToPos({
      customerId: plan.customerId,
      patientName: plan.patientName,
      patientPhone: plan.patientPhone || '',
      doctorId: plan.doctorId,
      doctorName: plan.doctorName,
      treatmentPlanId: plan._id,
      treatmentPlanItemIds: targetPhases.map(i => i._id || i.id || '').filter(Boolean),
      notes: plan.notes,
      items: targetPhases.map(i => ({
        procedureCode: i.procedureCode || 'PLAN',
        procedureName: i.description,
        toothNumbers:
          i.toothNumbers && i.toothNumbers.length > 0
            ? i.toothNumbers
            : i.toothNumber
            ? [i.toothNumber]
            : [],
        unitPrice: i.unitPrice,
        discount: i.discount || 0,
        quantity: 1
      }))
    });
  };

  const renderPatientSwitcherDropdown = (alignRight: boolean = false) => (
    <div
      className={`absolute ${alignRight ? 'right-0' : 'left-0'} mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#1E1E24] border border-slate-200 dark:border-white/12 shadow-xl p-2 z-50 space-y-2`}
      onClick={e => e.stopPropagation()}
    >
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          autoFocus
          value={patientSearchQuery}
          onChange={e => setPatientSearchQuery(e.target.value)}
          placeholder="Search registered patients"
          className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
        />
      </div>

      <div className="max-h-60 overflow-y-auto space-y-0.5">
        {mergedPatients.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
            No registered clinic patients found yet. Add a patient in the Patient Directory to chart them here
          </div>
        ) : filteredSwitchPatients.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
            No patients match that search
          </div>
        ) : (
          filteredSwitchPatients.map(p => {
            const isActive =
              Boolean(activePatient?.customerId) && activePatient?.customerId === p.customerId;
            return (
              <button
                key={`${p.customerId}-${p.patientPhone}`}
                type="button"
                onClick={() => {
                  onSelectPatient?.(p);
                  setIsPatientDropdownOpen(false);
                  setPatientSearchQuery('');
                }}
                className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  isActive
                    ? 'font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50'
                    : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{p.patientName}</div>
                  <div className="text-[11px] text-slate-400 dark:text-zinc-400 tabular-nums truncate">
                    {p.patientPhone || 'No phone'}
                  </div>
                </div>
                <span className="text-[11px] font-medium shrink-0 text-teal-600 dark:text-teal-400">
                  {isActive ? 'Active' : p.isQueued ? 'Queued' : ''}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  const renderToothImagingSection = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>
            {showAllPatientImaging
              ? `All Patient Scans (${patientImaging.length})`
              : `Tooth #${selectedTooth} Scans (${toothImaging.length})`}
          </span>
        </span>
        {patientImaging.length > 0 && (
          <button
            type="button"
            onClick={() => setShowAllPatientImaging(prev => !prev)}
            className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
          >
            {showAllPatientImaging ? `Tooth #${selectedTooth}` : `Show All (${patientImaging.length})`}
          </button>
        )}
      </div>

      {!activePatient?.customerId ? (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
          Select a registered patient from the chart switcher above to inspect X-Rays and intraoral scans
        </div>
      ) : imagingLoading ? (
        <div className="text-xs text-slate-400 py-3">Loading X-Ray scans...</div>
      ) : toothImaging.length === 0 ? (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-1.5">
          <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
            No scans linked to Tooth #{selectedTooth}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            Open the Patients directory and select {activePatient.patientName} to upload IOPA, OPG, or CBCT scans to the Imaging Vault
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {toothImaging.slice(0, 9).map(scan => {
            const src = scan.url || scan.fileUrl || '';
            const isPdf = scan.mimeType?.includes('pdf') || src.toLowerCase().endsWith('.pdf');
            return (
              <button
                key={scan._id}
                type="button"
                onClick={() =>
                  isPdf ? window.open(src, '_blank', 'noopener,noreferrer') : setLightboxMedia(scan)
                }
                className="relative h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#121216] group cursor-pointer"
                title={scan.caption || scan.category}
              >
                {isPdf ? (
                  <div className="w-full h-full flex items-center justify-center text-[11px] font-semibold text-slate-300">
                    PDF
                  </div>
                ) : (
                  <img
                    src={src}
                    alt={scan.caption || scan.category}
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-[#121216]/85 text-[11px] font-medium text-white truncate">
                  {scan.category}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderTreatmentPlanSection = () => {
    const chosenService =
      liveServices.find(s => (s._id || s.code) === selectedServiceId) || liveServices[0];

    const toothSpecificPlans = treatmentPlans.flatMap(plan =>
      (plan.items || [])
        .filter(
          item =>
            item.toothNumber === selectedTooth ||
            (selectedTooth !== null && item.toothNumbers?.includes(selectedTooth))
        )
        .map(item => ({
          id: item._id || item.id || `${plan._id}-${item.description}`,
          description: item.description,
          phaseStatus: item.phaseStatus,
          net: Math.max(0, Number(item.unitPrice || 0) - Number(item.discount || 0))
        }))
    );

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Procedures for Tooth #{selectedTooth}
          </span>
          {traySuccessMsg && (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {traySuccessMsg}
            </span>
          )}
        </div>

        {liveServices.length === 0 ? (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
            Configure procedures under the Procedures tab to add items here
          </div>
        ) : (
          <div className="space-y-2.5">
            <select
              value={chosenService ? chosenService._id || chosenService.code : ''}
              onChange={e => setSelectedServiceId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500"
            >
              {liveServices.map(s => (
                <option key={s._id || s.code} value={s._id || s.code}>
                  {s.name} · ₹{Number(s.price || 0).toLocaleString('en-IN')}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                value={itemDiscount}
                onChange={e => setItemDiscount(e.target.value)}
                placeholder="Discount ₹"
                className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white text-xs tabular-nums focus:outline-none focus:border-teal-500"
              />
              <button
                type="button"
                disabled={!chosenService || planBusyId === 'creating'}
                onClick={() =>
                  chosenService &&
                  handleAddProcedureToPlan(chosenService, Number(itemDiscount || 0))
                }
                className="flex-1 py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to Plan (#{selectedTooth})</span>
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                Quick Add Procedures
              </span>
              {liveServices.slice(0, 3).map(svc => (
                <button
                  key={svc._id || svc.code}
                  type="button"
                  disabled={planBusyId === 'creating'}
                  onClick={() => handleAddProcedureToPlan(svc, 0)}
                  className="w-full py-2 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#24242B] dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 text-[11px] font-medium flex items-center justify-between border border-slate-200/80 dark:border-white/10 transition cursor-pointer"
                >
                  <span className="truncate pr-2">+ {svc.name}</span>
                  <span className="font-semibold text-teal-600 dark:text-teal-400 tabular-nums shrink-0">
                    ₹{Number(svc.price || 0).toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>

            {toothSpecificPlans.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-white/10 space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                  Planned on Tooth #{selectedTooth}
                </span>
                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  {toothSpecificPlans.map(item => (
                    <div
                      key={item.id}
                      className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-slate-700 dark:text-zinc-200 truncate">
                        {item.description}
                      </span>
                      <span className="text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                        {formatPhaseLabel(item.phaseStatus)} · ₹{item.net.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // RENDER: Spacious Mobile Tooth Card (4-in-a-row)
  const renderMobileToothCard = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || {
      mesial: 'sound',
      distal: 'sound',
      occlusal: 'sound',
      buccal: 'sound',
      lingual: 'sound'
    };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);
    const surfaceSummary = getToothSurfaceSummary(surfaces);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant =
      (toothNum >= 11 && toothNum <= 18) ||
      (toothNum >= 41 && toothNum <= 48) ||
      (toothNum >= 51 && toothNum <= 55) ||
      (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        className={`w-full min-w-0 p-2 rounded-xl flex flex-col items-center justify-between text-center transition cursor-pointer select-none min-h-[96px] ${
          isSelected
            ? 'bg-teal-50 dark:bg-teal-950/60 border-2 border-teal-600 dark:border-teal-400 shadow-sm'
            : 'bg-white dark:bg-[#24242B] border border-slate-200/90 dark:border-white/10 hover:border-teal-400'
        }`}
      >
        <div className="w-full flex items-center justify-between gap-1">
          <span
            className={`font-bold text-xs tabular-nums ${
              isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-900 dark:text-white'
            }`}
          >
            #{toothNum}
          </span>
          {surfaceSummary ? (
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              {surfaceSummary}
            </span>
          ) : (
            <span
              className="w-2 h-2 rounded-xs bg-teal-500/40 shrink-0"
              title="All surfaces sound"
              aria-label="Sound"
            />
          )}
        </div>

        <div className="relative w-8 h-8 my-1 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
            {cond === 'crown' && (
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="none"
                stroke="#d97706"
                strokeWidth="2.5"
                strokeDasharray="3,2"
              />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon
              points="6,6 34,6 26,14 14,14"
              fill={getSurfaceColor(topSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="14,26 26,26 34,34 6,34"
              fill={getSurfaceColor(bottomSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="6,6 14,14 14,26 6,34"
              fill={getSurfaceColor(leftSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="34,6 26,14 26,26 34,34"
              fill={getSurfaceColor(rightSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <rect
              x="14"
              y="14"
              width="12"
              height="12"
              fill={getSurfaceColor(surfaces.occlusal)}
              stroke="#94a3b8"
              strokeWidth="0.75"
            />

            {cond === 'missing' && (
              <g stroke="#1C1C22" strokeWidth="3" strokeLinecap="round" className="dark:stroke-zinc-200">
                <line x1="8" y1="8" x2="32" y2="32" />
                <line x1="32" y1="8" x2="8" y2="32" />
              </g>
            )}

            {cond === 'rct_done' && (
              <g stroke="#10b981" strokeWidth="2.5" strokeLinecap="round">
                <line x1="20" y1="14" x2="20" y2="26" />
                <circle cx="20" cy="20" r="2" fill="#10b981" />
              </g>
            )}

            {cond === 'caries' && <circle cx="20" cy="20" r="4" fill="#ef4444" />}
          </svg>
        </div>

        <div className="w-full space-y-0.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {getToothShortName(toothNum)}
          </div>
          <div className="text-[11px] font-semibold truncate" style={{ color: condColor }}>
            {formatConditionLabel(cond)}
          </div>
        </div>
      </div>
    );
  };

  // RENDER: Compact 8-in-a-row Tooth Thumbnail
  const renderCompactToothSvg = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || {
      mesial: 'sound',
      distal: 'sound',
      occlusal: 'sound',
      buccal: 'sound',
      lingual: 'sound'
    };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);
    const condLabel = formatConditionLabel(cond);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant =
      (toothNum >= 11 && toothNum <= 18) ||
      (toothNum >= 41 && toothNum <= 48) ||
      (toothNum >= 51 && toothNum <= 55) ||
      (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        title={`#${toothNum} ${getToothFdiName(toothNum)} · ${condLabel}`}
        className={`w-full min-w-0 flex flex-col items-center justify-between rounded-lg cursor-pointer transition-all duration-150 select-none p-1 min-h-[54px] ${
          isSelected
            ? 'bg-teal-50 dark:bg-teal-950/60 border-2 border-teal-600 dark:border-teal-400 shadow-sm'
            : 'bg-white dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 hover:border-slate-300'
        }`}
      >
        <span
          className={`text-[11px] font-bold tabular-nums leading-none ${
            isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {toothNum}
        </span>

        <div className="relative w-6 h-6 my-0.5 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-6 h-6 overflow-visible">
            {cond === 'crown' && (
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="none"
                stroke="#d97706"
                strokeWidth="2.5"
                strokeDasharray="3,2"
              />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon
              points="6,6 34,6 26,14 14,14"
              fill={getSurfaceColor(topSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="14,26 26,26 34,34 6,34"
              fill={getSurfaceColor(bottomSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="6,6 14,14 14,26 6,34"
              fill={getSurfaceColor(leftSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="34,6 26,14 26,26 34,34"
              fill={getSurfaceColor(rightSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <rect
              x="14"
              y="14"
              width="12"
              height="12"
              fill={getSurfaceColor(surfaces.occlusal)}
              stroke="#94a3b8"
              strokeWidth="0.75"
            />

            {cond === 'missing' && (
              <g stroke="#1C1C22" strokeWidth="3" strokeLinecap="round" className="dark:stroke-zinc-200">
                <line x1="8" y1="8" x2="32" y2="32" />
                <line x1="32" y1="8" x2="8" y2="32" />
              </g>
            )}

            {cond === 'rct_done' && (
              <g stroke="#10b981" strokeWidth="2.5" strokeLinecap="round">
                <line x1="20" y1="14" x2="20" y2="26" />
                <circle cx="20" cy="20" r="2" fill="#10b981" />
              </g>
            )}

            {cond === 'caries' && <circle cx="20" cy="20" r="4" fill="#ef4444" />}
          </svg>
        </div>

        <span
          className="w-full h-1.5 rounded-xs"
          style={{ backgroundColor: cond === 'healthy' ? 'rgba(13, 148, 136, 0.25)' : condColor }}
          aria-label={condLabel}
        />
      </div>
    );
  };

  // RENDER: High-Definition Zoomed Interactive Tooth Canvas
  const renderZoomedToothSvg = (toothNum: number, size: number = 195) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || {
      mesial: 'sound',
      distal: 'sound',
      occlusal: 'sound',
      buccal: 'sound',
      lingual: 'sound'
    };

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant =
      (toothNum >= 11 && toothNum <= 18) ||
      (toothNum >= 41 && toothNum <= 48) ||
      (toothNum >= 51 && toothNum <= 55) ||
      (toothNum >= 81 && toothNum <= 85);

    const leftSurfaceKey = isRightQuadrant ? 'distal' : 'mesial';
    const rightSurfaceKey = isRightQuadrant ? 'mesial' : 'distal';
    const topSurfaceKey = isUpper ? 'buccal' : 'lingual';
    const bottomSurfaceKey = isUpper ? 'lingual' : 'buccal';

    const leftSurface = surfaces[leftSurfaceKey];
    const rightSurface = surfaces[rightSurfaceKey];
    const topSurface = surfaces[topSurfaceKey];
    const bottomSurface = surfaces[bottomSurfaceKey];

    const getTextColor = (state: ToothSurfaceState) => (state === 'sound' ? '#334155' : '#ffffff');

    return (
      <div
        className="relative flex items-center justify-center select-none"
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible drop-shadow-sm">
          {cond === 'crown' && (
            <circle
              cx="100"
              cy="100"
              r="95"
              fill="none"
              stroke="#d97706"
              strokeWidth="5"
              strokeDasharray="6,4"
            />
          )}
          {cond === 'implant' && (
            <circle cx="100" cy="100" r="96" fill="none" stroke="#8b5cf6" strokeWidth="4" />
          )}

          {/* Top Surface (Buccal / Lingual) */}
          <polygon
            points="20,20 180,20 135,65 65,65"
            fill={getSurfaceColor(topSurface)}
            stroke="#94a3b8"
            strokeWidth="1.5"
            className="cursor-pointer transition-colors duration-150 active:opacity-70 hover:brightness-105"
            onClick={() => handleSurfaceClick(topSurfaceKey)}
          />
          <text
            x="100"
            y="40"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={getTextColor(topSurface)}
            className="pointer-events-none"
          >
            {formatSurfaceKeyLabel(topSurfaceKey)}
          </text>
          <text
            x="100"
            y="54"
            textAnchor="middle"
            fontSize="11"
            fontWeight="500"
            fill={getTextColor(topSurface)}
            className="pointer-events-none opacity-85"
          >
            {formatSurfaceStateLabel(topSurface)}
          </text>

          {/* Bottom Surface (Lingual / Buccal) */}
          <polygon
            points="65,135 135,135 180,180 20,180"
            fill={getSurfaceColor(bottomSurface)}
            stroke="#94a3b8"
            strokeWidth="1.5"
            className="cursor-pointer transition-colors duration-150 active:opacity-70 hover:brightness-105"
            onClick={() => handleSurfaceClick(bottomSurfaceKey)}
          />
          <text
            x="100"
            y="156"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={getTextColor(bottomSurface)}
            className="pointer-events-none"
          >
            {formatSurfaceKeyLabel(bottomSurfaceKey)}
          </text>
          <text
            x="100"
            y="170"
            textAnchor="middle"
            fontSize="11"
            fontWeight="500"
            fill={getTextColor(bottomSurface)}
            className="pointer-events-none opacity-85"
          >
            {formatSurfaceStateLabel(bottomSurface)}
          </text>

          {/* Left Surface */}
          <polygon
            points="20,20 65,65 65,135 20,180"
            fill={getSurfaceColor(leftSurface)}
            stroke="#94a3b8"
            strokeWidth="1.5"
            className="cursor-pointer transition-colors duration-150 active:opacity-70 hover:brightness-105"
            onClick={() => handleSurfaceClick(leftSurfaceKey)}
          />
          <text
            x="42"
            y="96"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={getTextColor(leftSurface)}
            className="pointer-events-none"
          >
            {formatSurfaceKeyLabel(leftSurfaceKey)}
          </text>
          <text
            x="42"
            y="111"
            textAnchor="middle"
            fontSize="11"
            fontWeight="500"
            fill={getTextColor(leftSurface)}
            className="pointer-events-none opacity-85"
          >
            {formatSurfaceStateLabel(leftSurface)}
          </text>

          {/* Right Surface */}
          <polygon
            points="180,20 135,65 135,135 180,180"
            fill={getSurfaceColor(rightSurface)}
            stroke="#94a3b8"
            strokeWidth="1.5"
            className="cursor-pointer transition-colors duration-150 active:opacity-70 hover:brightness-105"
            onClick={() => handleSurfaceClick(rightSurfaceKey)}
          />
          <text
            x="158"
            y="96"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={getTextColor(rightSurface)}
            className="pointer-events-none"
          >
            {formatSurfaceKeyLabel(rightSurfaceKey)}
          </text>
          <text
            x="158"
            y="111"
            textAnchor="middle"
            fontSize="11"
            fontWeight="500"
            fill={getTextColor(rightSurface)}
            className="pointer-events-none opacity-85"
          >
            {formatSurfaceStateLabel(rightSurface)}
          </text>

          {/* Center Surface (Occlusal / Incisal) */}
          <rect
            x="65"
            y="65"
            width="70"
            height="70"
            fill={getSurfaceColor(surfaces.occlusal)}
            stroke="#64748b"
            strokeWidth="1.5"
            className="cursor-pointer transition-colors duration-150 active:opacity-70 hover:brightness-105"
            onClick={() => handleSurfaceClick('occlusal')}
          />
          <text
            x="100"
            y="96"
            textAnchor="middle"
            fontSize="12"
            fontWeight="800"
            fill={getTextColor(surfaces.occlusal)}
            className="pointer-events-none"
          >
            Occlusal
          </text>
          <text
            x="100"
            y="112"
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill={getTextColor(surfaces.occlusal)}
            className="pointer-events-none opacity-90"
          >
            {formatSurfaceStateLabel(surfaces.occlusal)}
          </text>

          {cond === 'missing' && (
            <g stroke="#1C1C22" strokeWidth="6" strokeLinecap="round" className="dark:stroke-zinc-200">
              <line x1="30" y1="30" x2="170" y2="170" />
              <line x1="170" y1="30" x2="30" y2="170" />
            </g>
          )}

          {cond === 'rct_done' && (
            <g stroke="#10b981" strokeWidth="5" strokeLinecap="round">
              <line x1="100" y1="65" x2="100" y2="135" />
              <circle cx="100" cy="100" r="5" fill="#10b981" />
            </g>
          )}

          {cond === 'caries' && (
            <circle cx="100" cy="100" r="8" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
          )}
        </svg>
      </div>
    );
  };

  // Surface status button helper
  const renderSurfaceStatusButton = (
    surfaceKey: 'buccal' | 'lingual' | 'mesial' | 'distal' | 'occlusal',
    label: string
  ) => {
    const currentState = currentRecord.surfaces[surfaceKey];
    const color = getSurfaceColor(currentState);
    return (
      <button
        key={surfaceKey}
        type="button"
        onClick={() => handleSurfaceClick(surfaceKey)}
        className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] flex items-center justify-between hover:border-teal-500 transition cursor-pointer text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-xs shrink-0 border border-black/10"
            style={{ backgroundColor: color }}
          />
          <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
            {label}
          </span>
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 shrink-0 ml-1">
          {formatSurfaceStateLabel(currentState)}
        </span>
      </button>
    );
  };

  // Desktop individual tooth svg renderer
  const renderDesktopToothSvg = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || {
      mesial: 'sound',
      distal: 'sound',
      occlusal: 'sound',
      buccal: 'sound',
      lingual: 'sound'
    };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);
    const condLabel = formatConditionLabel(cond);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant =
      (toothNum >= 11 && toothNum <= 18) ||
      (toothNum >= 41 && toothNum <= 48) ||
      (toothNum >= 51 && toothNum <= 55) ||
      (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        title={`#${toothNum} ${getToothFdiName(toothNum)} · ${condLabel}`}
        className={`w-full min-w-0 flex flex-col items-center justify-between rounded-xl cursor-pointer transition-all duration-150 select-none p-1 xl:p-1.5 ${
          isSelected
            ? 'bg-teal-50 dark:bg-teal-950/40 border-2 border-teal-600 dark:border-teal-400 shadow-sm z-10'
            : 'hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/60 dark:border-white/10'
        }`}
      >
        <span
          className={`text-[11px] font-bold tabular-nums leading-none ${
            isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {toothNum}
        </span>

        <div className="relative w-5 h-5 md:w-6 md:h-6 xl:w-7 xl:h-7 my-1 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-full h-full overflow-visible">
            {cond === 'crown' && (
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="none"
                stroke="#d97706"
                strokeWidth="2.5"
                strokeDasharray="3,2"
              />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon
              points="6,6 34,6 26,14 14,14"
              fill={getSurfaceColor(topSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="14,26 26,26 34,34 6,34"
              fill={getSurfaceColor(bottomSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="6,6 14,14 14,26 6,34"
              fill={getSurfaceColor(leftSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <polygon
              points="34,6 26,14 26,26 34,34"
              fill={getSurfaceColor(rightSurface)}
              stroke="#cbd5e1"
              strokeWidth="0.75"
            />
            <rect
              x="14"
              y="14"
              width="12"
              height="12"
              fill={getSurfaceColor(surfaces.occlusal)}
              stroke="#94a3b8"
              strokeWidth="0.75"
            />

            {cond === 'missing' && (
              <g stroke="#1C1C22" strokeWidth="3" strokeLinecap="round" className="dark:stroke-zinc-200">
                <line x1="8" y1="8" x2="32" y2="32" />
                <line x1="32" y1="8" x2="8" y2="32" />
              </g>
            )}

            {cond === 'rct_done' && (
              <g stroke="#10b981" strokeWidth="2.5" strokeLinecap="round">
                <line x1="20" y1="14" x2="20" y2="26" />
                <circle cx="20" cy="20" r="2" fill="#10b981" />
              </g>
            )}

            {cond === 'caries' && <circle cx="20" cy="20" r="4" fill="#ef4444" />}
          </svg>
        </div>

        <span
          className="w-full h-1.5 rounded-xs"
          style={{ backgroundColor: cond === 'healthy' ? 'rgba(13, 148, 136, 0.25)' : condColor }}
          aria-label={condLabel}
        />
      </div>
    );
  };

  // Shared Inspector Subview Segmented Bar
  const renderInspectorSegmentedTabs = (scope: 'mobile' | 'desktop') => {
    const tabs: Array<{ id: ToothInspectorTab; label: string }> = [
      { id: 'chart', label: 'Chart' },
      { id: 'plan', label: 'Plan' },
      {
        id: 'scans',
        label: toothImaging.length > 0 ? `Scans (${toothImaging.length})` : 'Scans'
      }
    ];

    return (
      <div className="grid grid-cols-3 p-0.5 rounded-xl bg-slate-100 dark:bg-[#24242B]">
        {tabs.map(tab => {
          const isActive = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`relative py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                isActive
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`odontogram-inspector-tab-${scope}`}
                  transition={TAB_SPRING}
                  className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] shadow-2xs"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  // Shared Inspector Subview Content (Chart | Plan | Scans)
  const renderInspectorTabContent = (svgSize: number) => {
    if (!selectedTooth) return null;

    if (inspectorTab === 'plan') {
      return renderTreatmentPlanSection();
    }

    if (inspectorTab === 'scans') {
      return renderToothImagingSection();
    }

    return (
      <div className="space-y-4">
        {/* Clinical Condition Grid */}
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
            Clinical Condition
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {CONDITION_OPTIONS.map(item => {
              const isActive = currentRecord.condition === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleConditionSelect(item.id)}
                  className={`py-1.5 px-2 text-[11px] font-semibold rounded-xl text-left transition border cursor-pointer ${
                    isActive
                      ? item.activeClass
                      : 'border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5-Surface Interactive Diagram */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              5-Surface Diagram
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveSurfaceMode('caries')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  activeSurfaceMode === 'caries'
                    ? 'bg-red-500 text-white'
                    : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300'
                }`}
              >
                Caries
              </button>
              <button
                type="button"
                onClick={() => setActiveSurfaceMode('restoration_composite')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  activeSurfaceMode === 'restoration_composite'
                    ? 'bg-blue-500 text-white'
                    : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300'
                }`}
              >
                Fill
              </button>
              <button
                type="button"
                onClick={() => setActiveSurfaceMode('sound')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  activeSurfaceMode === 'sound'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300'
                }`}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-[#121216] p-3 rounded-2xl border border-slate-200/70 dark:border-white/10 flex flex-col items-center space-y-2.5">
            {renderZoomedToothSvg(selectedTooth, svgSize)}

            <div className="w-full grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
              {renderSurfaceStatusButton('buccal', 'Buccal')}
              {renderSurfaceStatusButton('lingual', 'Lingual')}
              {renderSurfaceStatusButton('mesial', 'Mesial')}
              {renderSurfaceStatusButton('distal', 'Distal')}
              <div className="col-span-2">
                {renderSurfaceStatusButton('occlusal', 'Occlusal / Incisal')}
              </div>
            </div>

            <div className="w-full flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-zinc-400">
              <span>
                Paint:{' '}
                <strong className="text-slate-700 dark:text-zinc-200">
                  {formatSurfaceStateLabel(activeSurfaceMode)}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleResetAllSurfaces}
                className="text-slate-500 hover:text-rose-500 flex items-center gap-1 transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Sound</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tooth Clinical Notes */}
        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Tooth Clinical Notes
          </label>
          <textarea
            value={editingNotes}
            onChange={e => setEditingNotes(e.target.value)}
            onBlur={() => {
              if (selectedTooth && editingNotes !== currentRecord.notes) {
                onUpdateTooth(selectedTooth, { toothNumber: selectedTooth, notes: editingNotes });
              }
            }}
            placeholder="Deep caries involving pulp, single-visit RCT advised"
            rows={2}
            className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#24242B] focus:outline-none focus:border-teal-500 resize-none text-slate-800 dark:text-slate-200"
          />
        </div>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-4">
        {/* ========================================================================= */}
        {/* 1. MOBILE PHONE LAYOUT (lg:hidden)                                        */}
        {/* ========================================================================= */}
        <div className="lg:hidden space-y-3 pb-8">
          {/* Mobile Header Card */}
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  FDI Odontogram
                </h3>
              </div>

              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-[#24242B] rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setArchMode('permanent')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition cursor-pointer ${
                    archMode === 'permanent'
                      ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Adult (32)
                </button>
                <button
                  type="button"
                  onClick={() => setArchMode('pediatric')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition cursor-pointer ${
                    archMode === 'pediatric'
                      ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Pediatric (20)
                </button>
              </div>
            </div>

            {/* Registered Patient Switcher (Mobile) */}
            {(activePatient || onSelectPatient) && (
              <div
                ref={mobilePatientMenuRef}
                className="relative pt-1.5 border-t border-slate-100 dark:border-white/10"
              >
                <button
                  type="button"
                  onClick={() => setIsPatientDropdownOpen(prev => !prev)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#24242B] text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between cursor-pointer hover:border-teal-500 transition"
                >
                  <span className="truncate">
                    {activePatient?.patientName
                      ? `Patient: ${activePatient.patientName}`
                      : 'Select Registered Patient'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>

                {isPatientDropdownOpen && renderPatientSwitcherDropdown(false)}
              </div>
            )}

            {/* Legend & Mobile Density Mode Toggle */}
            <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-white/10 gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                  <span>Caries</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                  <span>Fill</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                  <span>RCT</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                  <span>Crown</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-purple-500" />
                  <span>Implant</span>
                </span>
              </div>

              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-[#24242B] rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileViewMode('spacious')}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition cursor-pointer ${
                    mobileViewMode === 'spacious'
                      ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  4/Row
                </button>
                <button
                  type="button"
                  onClick={() => setMobileViewMode('compact')}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition cursor-pointer ${
                    mobileViewMode === 'compact'
                      ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  8/Row
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Arch Switcher Tabs */}
          <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-[#24242B] rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMobileArchTab('upper')}
              className={`py-2 px-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileArchTab === 'upper'
                  ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <span>Upper Arch</span>
              <span className="text-[11px] font-normal opacity-75 tabular-nums">
                ({archMode === 'permanent' ? '18-28' : '55-65'})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileArchTab('lower')}
              className={`py-2 px-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileArchTab === 'lower'
                  ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <span>Lower Arch</span>
              <span className="text-[11px] font-normal opacity-75 tabular-nums">
                ({archMode === 'permanent' ? '48-38' : '85-75'})
              </span>
            </button>
          </div>

          {/* Mobile Arch Grid */}
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-3 shadow-2xs space-y-3.5">
            {archMode === 'permanent' && mobileViewMode === 'spacious' ? (
              mobileArchTab === 'upper' ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 px-0.5">
                      <span>Upper Right (Quad 1)</span>
                      <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                        18 to 11
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Posterior (Molars & Premolars)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad1Posterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Anterior (Canine & Incisors)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad1Anterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                  </div>

                  <div className="my-2 border-t border-slate-200 dark:border-white/10" />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 px-0.5">
                      <span>Upper Left (Quad 2)</span>
                      <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                        21 to 28
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Anterior (Incisors & Canine)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad2Anterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Posterior (Premolars & Molars)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad2Posterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 px-0.5">
                      <span>Lower Right (Quad 4)</span>
                      <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                        48 to 41
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Posterior (Molars & Premolars)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad4Posterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Anterior (Canine & Incisors)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad4Anterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                  </div>

                  <div className="my-2 border-t border-slate-200 dark:border-white/10" />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 px-0.5">
                      <span>Lower Left (Quad 3)</span>
                      <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                        31 to 38
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Anterior (Incisors & Canine)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad3Anterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-500 mb-1 px-0.5">
                        Posterior (Premolars & Molars)
                      </div>
                      <div className="grid grid-cols-4 gap-2 w-full">
                        {quad3Posterior.map(renderMobileToothCard)}
                      </div>
                    </div>
                  </div>
                </>
              )
            ) : mobileArchTab === 'upper' ? (
              <>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Upper Right (Quad {archMode === 'permanent' ? '1' : '5'})</span>
                    <span className="text-teal-600 dark:text-teal-400">Towards Midline →</span>
                  </div>
                  <div
                    className={`grid ${
                      archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                    } gap-1 w-full bg-slate-50/70 dark:bg-[#121216] p-1.5 rounded-xl border border-slate-200/60 dark:border-white/10`}
                  >
                    {currentQuad1.map(renderCompactToothSvg)}
                  </div>
                </div>

                <div className="relative flex items-center justify-center my-0.5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200 dark:border-white/10" />
                  </div>
                  <div className="relative px-2 bg-white dark:bg-[#1C1C22] text-[11px] font-medium text-teal-600 dark:text-teal-400">
                    Center Incisors Midline
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span className="text-teal-600 dark:text-teal-400">← From Midline</span>
                    <span>Upper Left (Quad {archMode === 'permanent' ? '2' : '6'})</span>
                  </div>
                  <div
                    className={`grid ${
                      archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                    } gap-1 w-full bg-slate-50/70 dark:bg-[#121216] p-1.5 rounded-xl border border-slate-200/60 dark:border-white/10`}
                  >
                    {currentQuad2.map(renderCompactToothSvg)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Lower Right (Quad {archMode === 'permanent' ? '4' : '8'})</span>
                    <span className="text-teal-600 dark:text-teal-400">Towards Midline →</span>
                  </div>
                  <div
                    className={`grid ${
                      archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                    } gap-1 w-full bg-slate-50/70 dark:bg-[#121216] p-1.5 rounded-xl border border-slate-200/60 dark:border-white/10`}
                  >
                    {currentQuad4.map(renderCompactToothSvg)}
                  </div>
                </div>

                <div className="relative flex items-center justify-center my-0.5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200 dark:border-white/10" />
                  </div>
                  <div className="relative px-2 bg-white dark:bg-[#1C1C22] text-[11px] font-medium text-teal-600 dark:text-teal-400">
                    Center Incisors Midline
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span className="text-teal-600 dark:text-teal-400">← From Midline</span>
                    <span>Lower Left (Quad {archMode === 'permanent' ? '3' : '7'})</span>
                  </div>
                  <div
                    className={`grid ${
                      archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                    } gap-1 w-full bg-slate-50/70 dark:bg-[#121216] p-1.5 rounded-xl border border-slate-200/60 dark:border-white/10`}
                  >
                    {currentQuad3.map(renderCompactToothSvg)}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Mobile Bottom Sheet Tooth Inspector */}
          <AnimatePresence>
            {isMobileInspectorOpen && selectedTooth && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setIsMobileInspectorOpen(false)}
                className="lg:hidden fixed inset-0 z-50 bg-black/25 backdrop-blur-xs flex items-end justify-center"
              >
                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={SHEET_SPRING}
                  onClick={e => e.stopPropagation()}
                  className="w-full max-h-[86dvh] bg-white dark:bg-[#1C1C22] rounded-t-3xl border-t border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                    <div className="w-10 h-1 rounded-xs bg-slate-300 dark:bg-slate-700" />
                  </div>

                  {/* Mobile Sheet Header */}
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/10 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                            Tooth #{selectedTooth}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {getToothFdiName(selectedTooth)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {getToothQuadrantDesc(selectedTooth)} ·{' '}
                          {formatConditionLabel(currentRecord.condition)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsZoomModalOpen(true)}
                          className="px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Zoom Surfaces</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsMobileInspectorOpen(false)}
                          className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#24242B] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                          aria-label="Close tooth inspector"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {renderInspectorSegmentedTabs('mobile')}
                  </div>

                  {/* Mobile Sheet Body */}
                  <div className="flex-1 overflow-y-auto p-4 overscroll-contain">
                    {renderInspectorTabContent(185)}
                  </div>

                  <div className="p-3 border-t border-slate-100 dark:border-white/10 bg-slate-50/60 dark:bg-[#121216] shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsMobileInspectorOpen(false)}
                      className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer"
                    >
                      Done Charting Tooth #{selectedTooth}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sticky Bottom Trigger on Mobile when Sheet is Closed */}
          {!isMobileInspectorOpen && selectedTooth && (
            <div className="lg:hidden fixed bottom-4 inset-x-3 z-40">
              <button
                type="button"
                onClick={() => setIsMobileInspectorOpen(true)}
                className="w-full bg-[#1C1C22] dark:bg-[#24242B] text-white rounded-2xl py-2.5 px-4 shadow-xl border border-white/10 flex items-center justify-between font-semibold text-xs cursor-pointer transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate">
                    Tooth #{selectedTooth} · {getToothShortName(selectedTooth)}
                  </span>
                  <span
                    className="text-[11px] font-semibold shrink-0"
                    style={{ color: getConditionColor(currentRecord.condition) }}
                  >
                    {formatConditionLabel(currentRecord.condition)}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-teal-400 text-xs shrink-0 pl-2">
                  <span>Inspect / Chart</span>
                  <ChevronUp className="w-4 h-4" />
                </div>
              </button>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* 2. DESKTOP & TABLET LAYOUT (hidden lg:flex)                               */}
        {/* ========================================================================= */}
        <div className="hidden lg:flex flex-col xl:flex-row gap-4 h-full min-w-0">
          {/* Left Column: Interactive Dental Arch Chart */}
          <div className="flex-1 min-w-0 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 flex flex-col justify-between overflow-y-auto overflow-x-auto">
            <div>
              {/* Odontogram Header & Arch Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      FDI 2-Digit Odontogram Chart
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click any tooth to inspect anatomical surfaces, record caries, RCT, or crown treatments
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {(activePatient || onSelectPatient) && (
                    <div ref={desktopPatientMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setIsPatientDropdownOpen(prev => !prev)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#24242B] text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2 cursor-pointer hover:border-teal-500 transition"
                      >
                        <span className="truncate max-w-[170px]">
                          {activePatient?.patientName
                            ? `Chart: ${activePatient.patientName}`
                            : 'Select Patient'}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                      {isPatientDropdownOpen && renderPatientSwitcherDropdown(true)}
                    </div>
                  )}

                  <div className="flex items-center p-0.5 bg-slate-100 dark:bg-[#24242B] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setArchMode('permanent')}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                        archMode === 'permanent'
                          ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Adult Permanent (32)
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchMode('pediatric')}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                        archMode === 'pediatric'
                          ? 'bg-white dark:bg-[#1C1C22] text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Pediatric Deciduous (20)
                    </button>
                  </div>
                </div>
              </div>

              {/* Clinical Marker Legend Strip */}
              <div className="flex flex-wrap items-center gap-3 py-2.5 px-3 my-3 bg-slate-50 dark:bg-[#121216] rounded-xl text-[11px] border border-slate-200/60 dark:border-white/10">
                <span className="font-semibold text-slate-600 dark:text-zinc-300 mr-1">
                  Markers:
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                  <span>Caries</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                  <span>Composite</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                  <span>RCT Done</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                  <span>Crown / Cap</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-purple-500" />
                  <span>Implant</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 dark:bg-slate-200" />
                  <span>Missing (X)</span>
                </span>
              </div>

              {/* Dental Arch Grid */}
              <div className="space-y-4 my-2 w-full min-w-0">
                {/* UPPER ARCH */}
                <div className="w-full min-w-0">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Upper Right (Quad {archMode === 'permanent' ? '1' : '5'})</span>
                    <span className="text-xs text-teal-600 dark:text-teal-400">
                      Midline (Incisors)
                    </span>
                    <span>Upper Left (Quad {archMode === 'permanent' ? '2' : '6'})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50/70 dark:bg-[#121216] p-2 rounded-2xl border border-slate-200/70 dark:border-white/10 w-full min-w-0">
                    <div
                      className={`grid ${
                        archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                      } gap-1 w-full min-w-0`}
                    >
                      {currentQuad1.map(renderDesktopToothSvg)}
                    </div>
                    <div
                      className={`grid ${
                        archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                      } gap-1 w-full min-w-0 border-l border-slate-200 dark:border-white/10 pl-2`}
                    >
                      {currentQuad2.map(renderDesktopToothSvg)}
                    </div>
                  </div>
                </div>

                {/* LOWER ARCH */}
                <div className="w-full min-w-0">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Lower Right (Quad {archMode === 'permanent' ? '4' : '8'})</span>
                    <span className="text-xs text-teal-600 dark:text-teal-400">
                      Midline (Incisors)
                    </span>
                    <span>Lower Left (Quad {archMode === 'permanent' ? '3' : '7'})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50/70 dark:bg-[#121216] p-2 rounded-2xl border border-slate-200/70 dark:border-white/10 w-full min-w-0">
                    <div
                      className={`grid ${
                        archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                      } gap-1 w-full min-w-0`}
                    >
                      {currentQuad4.map(renderDesktopToothSvg)}
                    </div>
                    <div
                      className={`grid ${
                        archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'
                      } gap-1 w-full min-w-0 border-l border-slate-200 dark:border-white/10 pl-2`}
                    >
                      {currentQuad3.map(renderDesktopToothSvg)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Odontogram Status Bar */}
            <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5 min-w-0">
                <Info className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">
                  FDI Two-Digit Dental Chart conforms to Indian Dental Council & FDI World Dental Federation specifications
                </span>
              </div>
              <div className="text-[11px] shrink-0 tabular-nums">
                Selected:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  #{selectedTooth || 'None'}
                </strong>
              </div>
            </div>
          </div>

          {/* Right Column: Selected Tooth Progressive Disclosure Inspector */}
          <div className="w-full xl:w-80 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 flex flex-col shrink-0 min-w-0">
            {selectedTooth ? (
              <div className="space-y-3.5">
                <div className="space-y-2.5 pb-3 border-b border-slate-100 dark:border-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                          Tooth #{selectedTooth}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-700 dark:text-zinc-200 truncate">
                        {getToothFdiName(selectedTooth)}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                        {getToothQuadrantDesc(selectedTooth)} ·{' '}
                        {formatConditionLabel(currentRecord.condition)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsZoomModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Zoom Surfaces</span>
                    </button>
                  </div>

                  {renderInspectorSegmentedTabs('desktop')}
                </div>

                {renderInspectorTabContent(170)}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center p-4 text-slate-400 space-y-2">
                <Stethoscope className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                <p className="text-xs">
                  Click any tooth on the odontogram chart to inspect its surfaces and clinical conditions
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. PERSISTED PATIENT TREATMENT PLANS & ESTIMATE ACTIONS                    */}
        {/* ========================================================================= */}
        {activePatient?.customerId && (
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Patient Treatment Plans & Cost Estimates ({activePatient.patientName})
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track clinical phases from proposal to completion, dispatch estimates, or checkout in POS
                </p>
              </div>
              <button
                type="button"
                onClick={loadTreatmentPlansForPatient}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                {plansLoading ? 'Syncing' : 'Refresh Plans'}
              </button>
            </div>

            <AnimatePresence>
              {planNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                    planNotice.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {planNotice.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{planNotice.text}</span>
                    {planNotice.url && (
                      <a
                        href={planNotice.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline font-semibold ml-1"
                      >
                        <span>Open Estimate PDF</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlanNotice(null)}
                    className="p-1 cursor-pointer"
                    aria-label="Dismiss notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {treatmentPlans.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                No treatment plans saved yet for {activePatient.patientName}. Select a tooth and switch to the Plan inspector tab to add a procedure
              </div>
            ) : (
              <div className="space-y-3">
                {treatmentPlans.map(plan => {
                  const isBusy = planBusyId === plan._id;
                  const menuItems: DentalActionMenuItem[] = [
                    {
                      id: 'send-estimate',
                      label: 'Send Estimate PDF',
                      icon: <Send className="w-3.5 h-3.5" />,
                      disabled: isBusy,
                      onClick: () => handleSendEstimatePdf(plan._id)
                    },
                    {
                      id: 'schedule-visit',
                      label: 'Schedule Visit',
                      icon: <CalendarDays className="w-3.5 h-3.5" />,
                      hidden: !onSchedulePlanVisit,
                      disabled: isBusy,
                      onClick: () => {
                        if (!onSchedulePlanVisit) return;
                        const nextItem =
                          plan.items.find(
                            i => i.phaseStatus === 'approved' || i.phaseStatus === 'in_progress'
                          ) || plan.items[0];
                        onSchedulePlanVisit({
                          customerId: plan.customerId,
                          patientName: plan.patientName,
                          patientPhone: plan.patientPhone || '',
                          serviceName: nextItem?.description || 'Dental Treatment Visit',
                          toothNumbers:
                            nextItem?.toothNumbers ||
                            (nextItem?.toothNumber ? [nextItem.toothNumber] : []),
                          doctorName: plan.doctorName
                        });
                      }
                    },
                    {
                      id: 'delete-plan',
                      label: 'Delete Plan',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      variant: 'danger',
                      requireConfirm: true,
                      confirmLabel: 'Confirm Delete',
                      disabled: isBusy,
                      onClick: () => handleDeleteTreatmentPlan(plan._id)
                    }
                  ];

                  return (
                    <div
                      key={plan._id}
                      className="p-4 rounded-2xl bg-slate-50/70 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            Estimate #{String(plan._id || '').slice(-6)}
                          </span>
                          <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
                            {plan.items?.length || 0} procedures · Total ₹
                            {Number(plan.totalEstimate || 0).toLocaleString('en-IN')}
                          </span>
                        </div>

                        {/* Segmented Phase Control */}
                        <div className="inline-flex flex-wrap items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-[#24242B]">
                          {PHASE_STEPS.map(step => {
                            const isActivePhase = plan.status === step.id;
                            return (
                              <button
                                key={step.id}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTransitionPhase(plan._id, step.id)}
                                className={`relative px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                  isActivePhase
                                    ? 'text-teal-700 dark:text-teal-300'
                                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                                }`}
                              >
                                {isActivePhase && (
                                  <motion.span
                                    layoutId={`plan-phase-${plan._id}`}
                                    transition={TAB_SPRING}
                                    className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] shadow-2xs"
                                  />
                                )}
                                <span className="relative z-10">{step.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Flat Procedure Rows */}
                      <div className="divide-y divide-slate-200/70 dark:divide-white/10 border-t border-slate-200/70 dark:border-white/10">
                        {(plan.items || []).map((item, idx) => {
                          const net = Math.max(
                            0,
                            Number(item.unitPrice || 0) - Number(item.discount || 0)
                          );
                          return (
                            <div
                              key={item._id || idx}
                              className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {item.description}
                                </span>
                                {item.toothNumber && (
                                  <span className="ml-2 text-teal-600 dark:text-teal-400 font-semibold tabular-nums">
                                    Tooth #{item.toothNumber}
                                  </span>
                                )}
                                {item.surfaces && item.surfaces.length > 0 && (
                                  <span className="ml-1.5 text-slate-500 dark:text-zinc-400 text-[11px]">
                                    ({item.surfaces.join('')})
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                  {formatPhaseLabel(item.phaseStatus)}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                  ₹{net.toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Concise Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          {onSendPlanToPos && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTriggerPosCheckout(plan)}
                              className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 cursor-pointer transition"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Checkout in POS</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConvertPlanToInvoice(plan._id)}
                            className={`px-3.5 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition ${
                              onSendPlanToPos
                                ? 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-slate-700 dark:text-zinc-200'
                                : 'bg-teal-600 hover:bg-teal-700 text-white'
                            }`}
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>Convert to Invoice</span>
                          </button>
                        </div>

                        <DentalActionMenu
                          items={menuItems}
                          ariaLabel={`More actions for Estimate ${String(plan._id || '').slice(-6)}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. DEDICATED ZOOM SURFACES MODAL (Desktop + Mobile)                       */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {isZoomModalOpen && selectedTooth && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setIsZoomModalOpen(false)}
              className="fixed inset-0 z-50 bg-black/25 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 w-full max-w-md max-h-[92vh] overflow-y-auto p-5 shadow-2xl space-y-4"
              >
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                        Tooth #{selectedTooth}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {getToothFdiName(selectedTooth)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {getToothQuadrantDesc(selectedTooth)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsZoomModalOpen(false)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#24242B] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                    aria-label="Close zoom modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Surface Paint Mode Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Paint Surface Condition
                    </span>
                    <button
                      type="button"
                      onClick={handleResetAllSurfaces}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-500 flex items-center gap-1 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Sound</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('caries')}
                      className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                        activeSurfaceMode === 'caries'
                          ? 'bg-red-500 text-white border-red-600'
                          : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border-red-200 dark:border-red-900/60'
                      }`}
                    >
                      Caries
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('restoration_composite')}
                      className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                        activeSurfaceMode === 'restoration_composite'
                          ? 'bg-blue-500 text-white border-blue-600'
                          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-900/60'
                      }`}
                    >
                      Composite
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('restoration_amalgam')}
                      className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                        activeSurfaceMode === 'restoration_amalgam'
                          ? 'bg-slate-700 text-white border-slate-800'
                          : 'bg-slate-100 text-slate-700 dark:bg-[#24242B] dark:text-slate-300 border-slate-200 dark:border-white/15'
                      }`}
                    >
                      Amalgam
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('sound')}
                      className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                        activeSurfaceMode === 'sound'
                          ? 'bg-teal-600 text-white border-teal-700'
                          : 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200 dark:border-teal-900/60'
                      }`}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Zoomed Interactive Tooth Canvas */}
                <div className="flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-[#121216] rounded-2xl border border-slate-200/70 dark:border-white/10">
                  {renderZoomedToothSvg(selectedTooth, 220)}
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-2.5 text-center">
                    Click any surface above to paint{' '}
                    <strong className="text-slate-700 dark:text-zinc-200">
                      {formatSurfaceStateLabel(activeSurfaceMode)}
                    </strong>
                  </p>
                </div>

                {/* Surface Status Matrix */}
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {renderSurfaceStatusButton('buccal', 'Buccal (Facial)')}
                  {renderSurfaceStatusButton('lingual', 'Lingual (Tongue)')}
                  {renderSurfaceStatusButton('mesial', 'Mesial (Front)')}
                  {renderSurfaceStatusButton('distal', 'Distal (Back)')}
                  <div className="col-span-2">
                    {renderSurfaceStatusButton('occlusal', 'Occlusal (Chewing Surface)')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsZoomModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  Done Marking Surfaces
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ========================================================================= */}
        {/* 5. LINKED X-RAY LIGHTBOX PREVIEW                                          */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {lightboxMedia && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[60] bg-black/25 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setLightboxMedia(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-[#121216]/95 backdrop-blur-2xl rounded-2xl border border-white/15 max-w-2xl w-full p-4 space-y-3 shadow-2xl text-white"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-sm">
                      {lightboxMedia.category} Scan
                      {lightboxMedia.toothNumbers && lightboxMedia.toothNumbers.length > 0
                        ? ` · ${lightboxMedia.toothNumbers.map(t => `#${t}`).join(', ')}`
                        : ''}
                    </div>
                    {lightboxMedia.caption && (
                      <div className="text-slate-400 text-xs">{lightboxMedia.caption}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxMedia(null)}
                    className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                    aria-label="Close lightbox"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-[68vh] rounded-xl bg-black flex items-center justify-center overflow-hidden">
                  <img
                    src={lightboxMedia.url || lightboxMedia.fileUrl}
                    alt={lightboxMedia.caption || 'Dental scan'}
                    className="max-h-[65vh] w-auto object-contain"
                  />
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default FdiOdontogramInteractive;
