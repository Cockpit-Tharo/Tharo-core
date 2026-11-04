'use client';

import React, { useState } from 'react';
import { 
  DentalToothRecord, 
  ToothSurfaceState, 
  ToothClinicalCondition 
} from '@/types/dental';
import { 
  Stethoscope,
  Info,
  ChevronDown,
  ChevronUp,
  Check,
  ZoomIn,
  X,
  RotateCcw,
  Sparkles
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
  onAddToTreatmentTray?: (procedure: { code: string; description: string; toothNumbers: number[]; price: number }) => void;
  readOnly?: boolean;
  activePatient?: OdontogramPatient;
  queuedPatients?: OdontogramPatient[];
  onSelectPatient?: (patient: OdontogramPatient) => void;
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
    85: 'Lower Right 2nd Primary Molar',
  };
  return names[toothNum] || `FDI Tooth #${toothNum}`;
};

export const getToothShortName = (toothNum: number): string => {
  const lastDigit = toothNum % 10;
  switch (lastDigit) {
    case 1: return 'Central Inc';
    case 2: return 'Lateral Inc';
    case 3: return 'Canine';
    case 4: return '1st Pre';
    case 5: return '2nd Pre';
    case 6: return '1st Molar';
    case 7: return '2nd Molar';
    case 8: return '3rd Molar';
    default: return 'Tooth';
  }
};

export const getToothQuadrantDesc = (toothNum: number): string => {
  if (toothNum >= 11 && toothNum <= 18) return 'Maxilla • Upper Right Quad 1';
  if (toothNum >= 21 && toothNum <= 28) return 'Maxilla • Upper Left Quad 2';
  if (toothNum >= 31 && toothNum <= 38) return 'Mandible • Lower Left Quad 3';
  if (toothNum >= 41 && toothNum <= 48) return 'Mandible • Lower Right Quad 4';
  if (toothNum >= 51 && toothNum <= 55) return 'Maxilla Deciduous • Quad 5';
  if (toothNum >= 61 && toothNum <= 65) return 'Maxilla Deciduous • Quad 6';
  if (toothNum >= 71 && toothNum <= 75) return 'Mandible Deciduous • Quad 7';
  if (toothNum >= 81 && toothNum <= 85) return 'Mandible Deciduous • Quad 8';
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
  onSelectPatient
}) => {
  const [archMode, setArchMode] = useState<'permanent' | 'pediatric'>('permanent');
  const [selectedTooth, setSelectedTooth] = useState<number | null>(36);
  const [mobileArchTab, setMobileArchTab] = useState<'upper' | 'lower'>('lower');
  const [mobileViewMode, setMobileViewMode] = useState<'spacious' | 'compact'>('spacious'); // spacious: 4-in-a-row; compact: 8-in-a-row
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);
  const [activeSurfaceMode, setActiveSurfaceMode] = useState<ToothSurfaceState>('caries');
  const [editingNotes, setEditingNotes] = useState<string>('');
  const [isPatientDropdownOpen, setIsPatientDropdownOpen] = useState(false);
  const [traySuccessMsg, setTraySuccessMsg] = useState<string | null>(null);
  const [isMobileInspectorOpen, setIsMobileInspectorOpen] = useState(false);

  // Permanent teeth quadrants
  const quad1 = [18, 17, 16, 15, 14, 13, 12, 11]; // Upper Right
  const quad2 = [21, 22, 23, 24, 25, 26, 27, 28]; // Upper Left
  const quad4 = [48, 47, 46, 45, 44, 43, 42, 41]; // Lower Right
  const quad3 = [31, 32, 33, 34, 35, 36, 37, 38]; // Lower Left

  // 4-in-a-row groups for adult teeth
  const quad1Posterior = [18, 17, 16, 15]; // Molars & 2nd Premolar
  const quad1Anterior = [14, 13, 12, 11];  // 1st Premolar, Canine, Incisors
  const quad2Anterior = [21, 22, 23, 24];  // Incisors, Canine, 1st Premolar
  const quad2Posterior = [25, 26, 27, 28]; // 2nd Premolar & Molars

  const quad4Posterior = [48, 47, 46, 45]; // Molars & 2nd Premolar
  const quad4Anterior = [44, 43, 42, 41];  // 1st Premolar, Canine, Incisors
  const quad3Anterior = [31, 32, 33, 34];  // Incisors, Canine, 1st Premolar
  const quad3Posterior = [35, 36, 37, 38]; // 2nd Premolar & Molars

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
  const currentRecord: DentalToothRecord = selectedTooth && records[selectedTooth] ? records[selectedTooth] : {
    tenantId: '',
    customerId: '',
    toothNumber: selectedTooth || 11,
    surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' },
    condition: 'healthy',
    notes: ''
  };

  // Color mapping for clinical condition
  const getConditionColor = (cond: ToothClinicalCondition) => {
    switch (cond) {
      case 'caries': return '#ef4444'; // Red
      case 'rct_active': return '#f59e0b'; // Amber
      case 'rct_done': return '#10b981'; // Green
      case 'crown': return '#d97706'; // Gold/Amber
      case 'implant': return '#8b5cf6'; // Purple
      case 'missing': return '#0f172a'; // Black/Navy
      case 'impacted': return '#64748b'; // Slate
      case 'bridge_abutment': return '#06b6d4'; // Cyan
      case 'healthy':
      default:
        return '#0d9488'; // Teal
    }
  };

  const getSurfaceColor = (state: ToothSurfaceState) => {
    switch (state) {
      case 'caries': return '#ef4444'; // Red
      case 'restoration_composite': return '#3b82f6'; // Blue
      case 'restoration_amalgam': return '#475569'; // Dark Slate
      case 'fracture': return '#ea580c'; // Orange
      case 'sound':
      default:
        return '#f1f5f9'; // Clean slate
    }
  };

  const handleToothSelect = (toothNum: number, fromMobile: boolean = true) => {
    setSelectedTooth(toothNum);
    const rec = records[toothNum];
    setEditingNotes(rec?.notes || '');
    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    setMobileArchTab(isUpper ? 'upper' : 'lower');
    if (fromMobile) {
      setIsMobileInspectorOpen(true);
    }
  };

  // Surface click handler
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

  // Reset all 5 surfaces on active tooth to sound
  const handleResetAllSurfaces = () => {
    if (readOnly || !selectedTooth) return;
    onUpdateTooth(selectedTooth, {
      toothNumber: selectedTooth,
      surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' }
    });
  };

  // Condition click handler
  const handleConditionSelect = (condition: ToothClinicalCondition) => {
    if (readOnly || !selectedTooth) return;
    onUpdateTooth(selectedTooth, {
      toothNumber: selectedTooth,
      condition
    });
  };

  // Quick procedure add to tray
  const handleQuickAddProcedure = (code: string, desc: string, price: number) => {
    if (!selectedTooth || !onAddToTreatmentTray) return;
    onAddToTreatmentTray({
      code,
      description: `${desc} (Tooth #${selectedTooth})`,
      toothNumbers: [selectedTooth],
      price
    });
    setTraySuccessMsg(`Added #${selectedTooth} to Billing Tray`);
    setTimeout(() => {
      setTraySuccessMsg(null);
    }, 2200);
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: Spacious Mobile Tooth Card (4-in-a-row with ~85px width)
  // ─────────────────────────────────────────────────────────────────────────────
  const renderMobileToothCard = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);
    const surfaceSummary = getToothSurfaceSummary(surfaces);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant = (toothNum >= 11 && toothNum <= 18) || (toothNum >= 41 && toothNum <= 48) ||
                            (toothNum >= 51 && toothNum <= 55) || (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        className={`w-full min-w-0 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl flex flex-col items-center justify-between text-center transition cursor-pointer select-none min-h-[88px] sm:min-h-[96px] ${
          isSelected
            ? 'bg-teal-50 dark:bg-teal-950/60 border-2 border-teal-600 dark:border-teal-400 shadow-md ring-2 ring-teal-500/20'
            : 'bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-800 hover:border-teal-400'
        }`}
      >
        {/* Top: Tooth Number + Surface Badge */}
        <div className="w-full flex items-center justify-between gap-1">
          <span className={`font-mono font-black text-xs ${isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-900 dark:text-white'}`}>
            #{toothNum}
          </span>
          {surfaceSummary ? (
            <span className="text-[8px] font-mono font-black px-1 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
              {surfaceSummary}
            </span>
          ) : (
            <span className="text-[8px] font-mono text-slate-400 font-bold opacity-60">
              OK
            </span>
          )}
        </div>

        {/* Center: 32x32 SVG thumbnail */}
        <div className="relative w-8 h-8 my-1 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
            {cond === 'crown' && (
              <circle cx="20" cy="20" r="18" fill="none" stroke="#d97706" strokeWidth="2.5" strokeDasharray="3,2" />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon points="6,6 34,6 26,14 14,14" fill={getSurfaceColor(topSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="14,26 26,26 34,34 6,34" fill={getSurfaceColor(bottomSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="6,6 14,14 14,26 6,34" fill={getSurfaceColor(leftSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="34,6 26,14 26,26 34,34" fill={getSurfaceColor(rightSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <rect x="14" y="14" width="12" height="12" fill={getSurfaceColor(surfaces.occlusal)} stroke="#94a3b8" strokeWidth="0.75" />

            {cond === 'missing' && (
              <g stroke="#0f172a" strokeWidth="3" strokeLinecap="round" className="dark:stroke-slate-200">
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

            {cond === 'caries' && (
              <circle cx="20" cy="20" r="4" fill="#ef4444" />
            )}
          </svg>
        </div>

        {/* Bottom: FDI Short Name + Condition Pill */}
        <div className="w-full space-y-0.5">
          <div className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {getToothShortName(toothNum)}
          </div>
          <div 
            className="w-full text-center rounded py-0.5 px-1 text-[8px] font-bold uppercase truncate"
            style={{ 
              color: condColor,
              backgroundColor: `${condColor}18` 
            }}
          >
            {cond === 'healthy' ? 'Sound' : cond === 'rct_active' ? 'RCT Act' : cond === 'rct_done' ? 'RCT Ok' : cond.replace('_', ' ')}
          </div>
        </div>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: Compact 8-in-a-row Tooth Thumbnail (for quick overview)
  // ─────────────────────────────────────────────────────────────────────────────
  const renderCompactToothSvg = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant = (toothNum >= 11 && toothNum <= 18) || (toothNum >= 41 && toothNum <= 48) ||
                            (toothNum >= 51 && toothNum <= 55) || (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div 
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        className={`w-full min-w-0 flex flex-col items-center justify-between rounded-lg sm:rounded-xl cursor-pointer transition-all duration-150 select-none p-0.5 sm:p-1 min-h-[52px] sm:min-h-[56px] ${
          isSelected 
            ? 'bg-teal-50 dark:bg-teal-950/60 border-2 border-teal-600 dark:border-teal-400 shadow-sm' 
            : 'bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
        }`}
      >
        <span className={`text-[9.5px] font-mono font-bold ${
          isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-600 dark:text-slate-400'
        }`}>
          {toothNum}
        </span>

        <div className="relative w-6 h-6 my-0.5 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-6 h-6 overflow-visible">
            {cond === 'crown' && (
              <circle cx="20" cy="20" r="18" fill="none" stroke="#d97706" strokeWidth="2.5" strokeDasharray="3,2" />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon points="6,6 34,6 26,14 14,14" fill={getSurfaceColor(topSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="14,26 26,26 34,34 6,34" fill={getSurfaceColor(bottomSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="6,6 14,14 14,26 6,34" fill={getSurfaceColor(leftSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="34,6 26,14 26,26 34,34" fill={getSurfaceColor(rightSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <rect x="14" y="14" width="12" height="12" fill={getSurfaceColor(surfaces.occlusal)} stroke="#94a3b8" strokeWidth="0.75" />

            {cond === 'missing' && (
              <g stroke="#0f172a" strokeWidth="3" strokeLinecap="round" className="dark:stroke-slate-200">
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

            {cond === 'caries' && (
              <circle cx="20" cy="20" r="4" fill="#ef4444" />
            )}
          </svg>
        </div>

        <span 
          className="w-full text-center rounded text-[7px] py-0.2 px-0.5 font-bold uppercase truncate"
          style={{ 
            color: condColor,
            backgroundColor: `${condColor}18` 
          }}
        >
          {cond === 'healthy' ? 'Sound' : cond === 'rct_active' ? 'RCT Act' : cond === 'rct_done' ? 'RCT Ok' : cond.replace('_', ' ')}
        </span>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER: High-Definition Zoomed Interactive Tooth Canvas (200px+)
  // Giant, touch-friendly 50px+ surface polygons with labels & instant response
  // ─────────────────────────────────────────────────────────────────────────────
  const renderZoomedToothSvg = (toothNum: number, size: number = 195) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' };

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant = (toothNum >= 11 && toothNum <= 18) || (toothNum >= 41 && toothNum <= 48) ||
                            (toothNum >= 51 && toothNum <= 55) || (toothNum >= 81 && toothNum <= 85);

    const leftSurfaceKey = isRightQuadrant ? 'distal' : 'mesial';
    const rightSurfaceKey = isRightQuadrant ? 'mesial' : 'distal';
    const topSurfaceKey = isUpper ? 'buccal' : 'lingual';
    const bottomSurfaceKey = isUpper ? 'lingual' : 'buccal';

    const leftSurface = surfaces[leftSurfaceKey];
    const rightSurface = surfaces[rightSurfaceKey];
    const topSurface = surfaces[topSurfaceKey];
    const bottomSurface = surfaces[bottomSurfaceKey];

    const getTextColor = (state: ToothSurfaceState) => {
      return state === 'sound' ? '#475569' : '#ffffff';
    };

    return (
      <div className="relative flex items-center justify-center select-none" style={{ width: size, height: size }}>
        <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible drop-shadow-sm">
          {cond === 'crown' && (
            <circle cx="100" cy="100" r="95" fill="none" stroke="#d97706" strokeWidth="5" strokeDasharray="6,4" />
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
            y="42" 
            textAnchor="middle" 
            fontSize="10" 
            fontWeight="bold" 
            fill={getTextColor(topSurface)}
            className="pointer-events-none uppercase tracking-wider font-mono"
          >
            {topSurfaceKey}
          </text>
          <text 
            x="100" 
            y="54" 
            textAnchor="middle" 
            fontSize="8" 
            fontWeight="600" 
            fill={getTextColor(topSurface)}
            className="pointer-events-none capitalize opacity-85"
          >
            {topSurface === 'sound' ? 'Sound' : topSurface.replace('restoration_', '')}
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
            y="157" 
            textAnchor="middle" 
            fontSize="10" 
            fontWeight="bold" 
            fill={getTextColor(bottomSurface)}
            className="pointer-events-none uppercase tracking-wider font-mono"
          >
            {bottomSurfaceKey}
          </text>
          <text 
            x="100" 
            y="169" 
            textAnchor="middle" 
            fontSize="8" 
            fontWeight="600" 
            fill={getTextColor(bottomSurface)}
            className="pointer-events-none capitalize opacity-85"
          >
            {bottomSurface === 'sound' ? 'Sound' : bottomSurface.replace('restoration_', '')}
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
            y="98" 
            textAnchor="middle" 
            fontSize="10" 
            fontWeight="bold" 
            fill={getTextColor(leftSurface)}
            className="pointer-events-none uppercase tracking-wider font-mono"
          >
            {leftSurfaceKey}
          </text>
          <text 
            x="42" 
            y="110" 
            textAnchor="middle" 
            fontSize="8" 
            fontWeight="600" 
            fill={getTextColor(leftSurface)}
            className="pointer-events-none capitalize opacity-85"
          >
            {leftSurface === 'sound' ? 'Sound' : leftSurface.replace('restoration_', '')}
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
            y="98" 
            textAnchor="middle" 
            fontSize="10" 
            fontWeight="bold" 
            fill={getTextColor(rightSurface)}
            className="pointer-events-none uppercase tracking-wider font-mono"
          >
            {rightSurfaceKey}
          </text>
          <text 
            x="158" 
            y="110" 
            textAnchor="middle" 
            fontSize="8" 
            fontWeight="600" 
            fill={getTextColor(rightSurface)}
            className="pointer-events-none capitalize opacity-85"
          >
            {rightSurface === 'sound' ? 'Sound' : rightSurface.replace('restoration_', '')}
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
            y="97" 
            textAnchor="middle" 
            fontSize="11" 
            fontWeight="900" 
            fill={getTextColor(surfaces.occlusal)}
            className="pointer-events-none uppercase tracking-wider font-mono"
          >
            OCCLUSAL
          </text>
          <text 
            x="100" 
            y="110" 
            textAnchor="middle" 
            fontSize="8.5" 
            fontWeight="bold" 
            fill={getTextColor(surfaces.occlusal)}
            className="pointer-events-none capitalize opacity-90"
          >
            {surfaces.occlusal === 'sound' ? 'Sound' : surfaces.occlusal.replace('restoration_', '')}
          </text>

          {cond === 'missing' && (
            <g stroke="#0f172a" strokeWidth="6" strokeLinecap="round" className="dark:stroke-slate-200">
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
  const renderSurfaceStatusButton = (surfaceKey: 'buccal' | 'lingual' | 'mesial' | 'distal' | 'occlusal', label: string) => {
    const currentState = currentRecord.surfaces[surfaceKey];
    const color = getSurfaceColor(currentState);
    return (
      <button
        key={surfaceKey}
        type="button"
        onClick={() => handleSurfaceClick(surfaceKey)}
        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between shadow-2xs hover:border-teal-500 transition cursor-pointer text-left"
      >
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: color }} />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">{label}</span>
        </div>
        <span className="text-[10px] font-mono font-bold capitalize text-slate-500">
          {currentState === 'sound' ? 'Sound' : currentState.replace('restoration_', '')}
        </span>
      </button>
    );
  };

  // Desktop individual tooth svg renderer
  const renderDesktopToothSvg = (toothNum: number) => {
    const rec = records[toothNum];
    const cond = rec?.condition || 'healthy';
    const surfaces = rec?.surfaces || { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' };
    const isSelected = selectedTooth === toothNum;
    const condColor = getConditionColor(cond);

    const isUpper = (toothNum >= 11 && toothNum <= 28) || (toothNum >= 51 && toothNum <= 65);
    const isRightQuadrant = (toothNum >= 11 && toothNum <= 18) || (toothNum >= 41 && toothNum <= 48) ||
                            (toothNum >= 51 && toothNum <= 55) || (toothNum >= 81 && toothNum <= 85);

    const leftSurface = isRightQuadrant ? surfaces.distal : surfaces.mesial;
    const rightSurface = isRightQuadrant ? surfaces.mesial : surfaces.distal;
    const topSurface = isUpper ? surfaces.buccal : surfaces.lingual;
    const bottomSurface = isUpper ? surfaces.lingual : surfaces.buccal;

    return (
      <div 
        key={toothNum}
        onClick={() => handleToothSelect(toothNum, true)}
        className={`w-full min-w-0 flex flex-col items-center justify-between rounded-lg sm:rounded-xl cursor-pointer transition-all duration-150 select-none p-0.5 sm:p-1 xl:p-1.5 ${
          isSelected 
            ? 'bg-teal-50 dark:bg-teal-950/40 border-2 border-teal-600 dark:border-teal-400 shadow-md ring-2 ring-teal-500/20 z-10' 
            : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800'
        }`}
      >
        <span className="text-[8.5px] sm:text-[9.5px] xl:text-[10px] font-mono font-bold text-slate-600 dark:text-slate-400 truncate">
          {toothNum}
        </span>

        <div className="relative w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 xl:w-7 xl:h-7 my-0.5 sm:my-1 flex items-center justify-center shrink-0">
          <svg viewBox="0 0 40 40" className="w-full h-full overflow-visible">
            {cond === 'crown' && (
              <circle cx="20" cy="20" r="18" fill="none" stroke="#d97706" strokeWidth="2.5" strokeDasharray="3,2" />
            )}
            {cond === 'implant' && (
              <circle cx="20" cy="20" r="19" fill="none" stroke="#8b5cf6" strokeWidth="2" />
            )}

            <polygon points="6,6 34,6 26,14 14,14" fill={getSurfaceColor(topSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="14,26 26,26 34,34 6,34" fill={getSurfaceColor(bottomSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="6,6 14,14 14,26 6,34" fill={getSurfaceColor(leftSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <polygon points="34,6 26,14 26,26 34,34" fill={getSurfaceColor(rightSurface)} stroke="#cbd5e1" strokeWidth="0.75" />
            <rect x="14" y="14" width="12" height="12" fill={getSurfaceColor(surfaces.occlusal)} stroke="#94a3b8" strokeWidth="0.75" />

            {cond === 'missing' && (
              <g stroke="#0f172a" strokeWidth="3" strokeLinecap="round" className="dark:stroke-slate-200">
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

            {cond === 'caries' && (
              <circle cx="20" cy="20" r="4" fill="#ef4444" />
            )}
          </svg>
        </div>

        <span 
          className="w-full text-center rounded text-[6.5px] sm:text-[7.5px] xl:text-[8px] px-0.5 py-0.5 font-bold uppercase truncate"
          style={{ 
            color: condColor,
            backgroundColor: `${condColor}18` 
          }}
        >
          {cond === 'healthy' ? 'Sound' : cond === 'rct_active' ? 'RCT Act' : cond === 'rct_done' ? 'RCT Ok' : cond.replace('_', ' ')}
        </span>
      </div>
    );
  };

  return (
    <div className="w-full">
      {/* ========================================================================= */}
      {/* 1. MOBILE PHONE LAYOUT (lg:hidden) */}
      {/* 4 teeth in a row, giant zoom surface inspector, zero horizontal scrolling */}
      {/* ========================================================================= */}
      <div className="lg:hidden space-y-3 pb-8">
        {/* Mobile Header Card */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                FDI Odontogram
              </h3>
            </div>

            {/* Adult vs Pediatric Toggle */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setArchMode('permanent')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                  archMode === 'permanent' 
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs' 
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Adult (32)
              </button>
              <button
                type="button"
                onClick={() => setArchMode('pediatric')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                  archMode === 'pediatric' 
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs' 
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pediatric (20)
              </button>
            </div>
          </div>

          {/* Active Patient Pill Selector */}
          {activePatient && (
            <div className="relative pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsPatientDropdownOpen(!isPatientDropdownOpen)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between shadow-2xs cursor-pointer hover:border-teal-500 transition"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">Patient: {activePatient.patientName}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {isPatientDropdownOpen && queuedPatients.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1 z-50 animate-in fade-in">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Switch Patient Chart
                  </div>
                  {queuedPatients.map((p) => (
                    <button
                      key={p.customerId}
                      type="button"
                      onClick={() => {
                        if (onSelectPatient) onSelectPatient(p);
                        setIsPatientDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 ${
                        activePatient.customerId === p.customerId ? 'font-bold text-teal-600 bg-teal-50/50 dark:bg-teal-950/40' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div>{p.patientName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{p.patientPhone}</div>
                      </div>
                      {activePatient.customerId === p.customerId && (
                        <span className="text-[10px] text-teal-600 font-bold">Active</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Legend & Mobile Density Mode Toggle */}
          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                <span>Caries</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Fill</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>RCT</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Crown</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-purple-500" />
                <span>Implant</span>
              </span>
            </div>

            {/* Density switch: 4 in row (Spacious) vs 8 in row (Compact) */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setMobileViewMode('spacious')}
                className={`px-1.5 py-0.5 text-[9.5px] font-bold rounded transition ${
                  mobileViewMode === 'spacious'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                    : 'text-slate-400'
                }`}
              >
                4/Row
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode('compact')}
                className={`px-1.5 py-0.5 text-[9.5px] font-bold rounded transition ${
                  mobileViewMode === 'compact'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                    : 'text-slate-400'
                }`}
              >
                8/Row
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Arch Switcher Tabs: Upper Arch vs Lower Arch */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-bold shadow-2xs">
          <button
            type="button"
            onClick={() => setMobileArchTab('upper')}
            className={`py-2 px-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              mobileArchTab === 'upper'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span>Upper Arch</span>
            <span className="text-[10px] font-mono font-normal opacity-70">
              ({archMode === 'permanent' ? '18-28' : '55-65'})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileArchTab('lower')}
            className={`py-2 px-2 rounded-lg transition flex items-center justify-center gap-1.5 ${
              mobileArchTab === 'lower'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span>Lower Arch</span>
            <span className="text-[10px] font-mono font-normal opacity-70">
              ({archMode === 'permanent' ? '48-38' : '85-75'})
            </span>
          </button>
        </div>

        {/* ── Mobile Arch Grid ── */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 shadow-2xs space-y-3.5">
          {archMode === 'permanent' && mobileViewMode === 'spacious' ? (
            // ─────────────────────────────────────────────────────────────────
            // 4-in-a-row Spacious Mode: ~85px wide cards with tooth name & preview
            // ─────────────────────────────────────────────────────────────────
            mobileArchTab === 'upper' ? (
              <>
                {/* Upper Right Quadrant 1 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 px-0.5">
                    <span>Upper Right (Quad 1)</span>
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono">18 to 11</span>
                  </div>

                  {/* Molars & 2nd Premolar (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Posterior (Molars & Premolars)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad1Posterior.map(renderMobileToothCard)}
                    </div>
                  </div>

                  {/* 1st Premolar, Canine, Incisors (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Anterior (Canine & Incisors)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad1Anterior.map(renderMobileToothCard)}
                    </div>
                  </div>
                </div>

                {/* Midline Visual Separator */}
                <div className="relative flex items-center justify-center my-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-dashed border-teal-500/40" />
                  </div>
                  <div className="relative px-3 py-0.5 bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded-full text-[9.5px] font-mono uppercase tracking-wider font-bold text-teal-700 dark:text-teal-300">
                    Incisor Midline Divider
                  </div>
                </div>

                {/* Upper Left Quadrant 2 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 px-0.5">
                    <span>Upper Left (Quad 2)</span>
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono">21 to 28</span>
                  </div>

                  {/* Incisors, Canine, 1st Premolar (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Anterior (Incisors & Canine)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad2Anterior.map(renderMobileToothCard)}
                    </div>
                  </div>

                  {/* 2nd Premolar & Molars (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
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
                {/* Lower Right Quadrant 4 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 px-0.5">
                    <span>Lower Right (Quad 4)</span>
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono">48 to 41</span>
                  </div>

                  {/* Molars & 2nd Premolar (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Posterior (Molars & Premolars)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad4Posterior.map(renderMobileToothCard)}
                    </div>
                  </div>

                  {/* 1st Premolar, Canine, Incisors (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Anterior (Canine & Incisors)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad4Anterior.map(renderMobileToothCard)}
                    </div>
                  </div>
                </div>

                {/* Midline Visual Separator */}
                <div className="relative flex items-center justify-center my-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-dashed border-teal-500/40" />
                  </div>
                  <div className="relative px-3 py-0.5 bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded-full text-[9.5px] font-mono uppercase tracking-wider font-bold text-teal-700 dark:text-teal-300">
                    Incisor Midline Divider
                  </div>
                </div>

                {/* Lower Left Quadrant 3 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 px-0.5">
                    <span>Lower Left (Quad 3)</span>
                    <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono">31 to 38</span>
                  </div>

                  {/* Incisors, Canine, 1st Premolar (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Anterior (Incisors & Canine)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad3Anterior.map(renderMobileToothCard)}
                    </div>
                  </div>

                  {/* 2nd Premolar & Molars (4 in row) */}
                  <div>
                    <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider mb-1 px-0.5">
                      Posterior (Premolars & Molars)
                    </div>
                    <div className="grid grid-cols-4 gap-2 w-full">
                      {quad3Posterior.map(renderMobileToothCard)}
                    </div>
                  </div>
                </div>
              </>
            )
          ) : (
            // ─────────────────────────────────────────────────────────────────
            // 8-in-a-row Compact Mode or Pediatric Mode (5-in-a-row)
            // ─────────────────────────────────────────────────────────────────
            mobileArchTab === 'upper' ? (
              <>
                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Upper Right (Quad {archMode === 'permanent' ? '1' : '5'})</span>
                    <span className="text-teal-600 dark:text-teal-400 uppercase tracking-wider">Towards Midline →</span>
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-1 w-full bg-slate-50/70 dark:bg-slate-900/40 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60`}>
                    {currentQuad1.map(renderCompactToothSvg)}
                  </div>
                </div>

                <div className="relative flex items-center justify-center my-0.5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-dashed border-teal-500/30" />
                  </div>
                  <div className="relative px-2 bg-white dark:bg-[#0f172a] text-[9.5px] font-mono uppercase tracking-wider font-bold text-teal-600 dark:text-teal-400">
                    Center Incisors Midline
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span className="text-teal-600 dark:text-teal-400 uppercase tracking-wider">← From Midline</span>
                    <span>Upper Left (Quad {archMode === 'permanent' ? '2' : '6'})</span>
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-1 w-full bg-slate-50/70 dark:bg-slate-900/40 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60`}>
                    {currentQuad2.map(renderCompactToothSvg)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span>Lower Right (Quad {archMode === 'permanent' ? '4' : '8'})</span>
                    <span className="text-teal-600 dark:text-teal-400 uppercase tracking-wider">Towards Midline →</span>
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-1 w-full bg-slate-50/70 dark:bg-slate-900/40 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60`}>
                    {currentQuad4.map(renderCompactToothSvg)}
                  </div>
                </div>

                <div className="relative flex items-center justify-center my-0.5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-dashed border-teal-500/30" />
                  </div>
                  <div className="relative px-2 bg-white dark:bg-[#0f172a] text-[9.5px] font-mono uppercase tracking-wider font-bold text-teal-600 dark:text-teal-400">
                    Center Incisors Midline
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                    <span className="text-teal-600 dark:text-teal-400 uppercase tracking-wider">← From Midline</span>
                    <span>Lower Left (Quad {archMode === 'permanent' ? '3' : '7'})</span>
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-1 w-full bg-slate-50/70 dark:bg-slate-900/40 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60`}>
                    {currentQuad3.map(renderCompactToothSvg)}
                  </div>
                </div>
              </>
            )
          )}
        </div>

        {/* ── MOBILE BOTTOM SHEET POPUP FOR TOOTH INSPECTOR & CONDITION CHOOSER ── */}
        {isMobileInspectorOpen && selectedTooth && (
          <>
            {/* Backdrop */}
            <div
              className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-xs z-50 transition-opacity animate-in fade-in duration-200"
              onClick={() => setIsMobileInspectorOpen(false)}
              aria-hidden="true"
            />

            {/* Slide-in Sheet from Bottom */}
            <div
              className="lg:hidden fixed inset-x-0 bottom-0 z-50 max-h-[85vh] bg-white dark:bg-[#0f172a] rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-250 ease-out"
              role="dialog"
              aria-modal="true"
            >
              {/* Grab Handle */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full" />
              </div>

              {/* Popup Header */}
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black font-mono text-teal-600 dark:text-teal-400">
                      Tooth #{selectedTooth}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {getToothFdiName(selectedTooth)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">
                    {getToothQuadrantDesc(selectedTooth)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsZoomModalOpen(true)}
                    className="p-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    title="Full-screen zoom"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMobileInspectorOpen(false)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                    title="Close popup"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </div>

              {/* Popup Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 overscroll-contain">
                {/* 1. Set Clinical Condition */}
                <div>
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1.5">
                    Select Clinical Condition
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: 'healthy', label: 'Sound', color: 'text-teal-700 bg-teal-50 dark:bg-teal-950/60 border-teal-500' },
                      { id: 'caries', label: 'Caries', color: 'text-red-700 bg-red-50 dark:bg-red-950/60 border-red-500' },
                      { id: 'rct_active', label: 'RCT Active', color: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 border-amber-500' },
                      { id: 'rct_done', label: 'RCT Done', color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500' },
                      { id: 'crown', label: 'Crown / Cap', color: 'text-yellow-700 bg-yellow-50 dark:bg-yellow-950/60 border-yellow-500' },
                      { id: 'implant', label: 'Implant', color: 'text-purple-700 bg-purple-50 dark:bg-purple-950/60 border-purple-500' },
                      { id: 'missing', label: 'Missing (X)', color: 'text-slate-800 bg-slate-100 dark:bg-slate-800 border-slate-700' }
                    ].map((item) => {
                      const isActive = currentRecord.condition === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleConditionSelect(item.id as ToothClinicalCondition)}
                          className={`py-2 px-1.5 rounded-xl text-xs font-semibold text-center transition border cursor-pointer ${
                            isActive
                              ? `${item.color} font-bold ring-2 ring-current shadow-2xs`
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-slate-50/50 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Interactive Anatomical 5-Surface Mapper */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      5-Surface Anatomical Chart
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400">Paint:</span>
                      <button
                        type="button"
                        onClick={() => setActiveSurfaceMode('caries')}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          activeSurfaceMode === 'caries' ? 'bg-red-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Caries
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSurfaceMode('restoration_composite')}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          activeSurfaceMode === 'restoration_composite' ? 'bg-blue-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Fill
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSurfaceMode('sound')}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          activeSurfaceMode === 'sound' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-200/60 dark:border-slate-800 flex flex-col items-center">
                    {renderZoomedToothSvg(selectedTooth, 185)}

                    {/* Surface Touch Buttons */}
                    <div className="w-full grid grid-cols-2 gap-1.5 mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-800">
                      {renderSurfaceStatusButton('buccal', 'Buccal (Facial)')}
                      {renderSurfaceStatusButton('lingual', 'Lingual (Tongue)')}
                      {renderSurfaceStatusButton('mesial', 'Mesial (Front)')}
                      {renderSurfaceStatusButton('distal', 'Distal (Back)')}
                      <div className="col-span-2">
                        {renderSurfaceStatusButton('occlusal', 'Occlusal / Chewing')}
                      </div>
                    </div>

                    <div className="w-full flex items-center justify-between pt-2 text-[10px] text-slate-400">
                      <span>Paint: <strong className="capitalize text-slate-700 dark:text-slate-300">{activeSurfaceMode.replace('_', ' ')}</strong></span>
                      <button
                        type="button"
                        onClick={handleResetAllSurfaces}
                        className="text-slate-400 hover:text-red-500 flex items-center gap-1 transition cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset All to Sound</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Quick Procedures Add to Billing Tray */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Add Procedure to Billing Tray
                    </span>
                    {traySuccessMsg && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {traySuccessMsg}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAddProcedure('RCT', 'Single Visit Endodontic RCT', 3500)}
                      className="w-full py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100/80 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center justify-between border border-teal-200 dark:border-teal-800 transition cursor-pointer"
                    >
                      <span>+ Endodontic RCT</span>
                      <span className="font-mono font-bold">₹3,500</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickAddProcedure('CROWN-ZIRC', 'Translucent Zirconia Crown', 8500)}
                      className="w-full py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-between border border-amber-200 dark:border-amber-800 transition cursor-pointer"
                    >
                      <span>+ Zirconia Crown</span>
                      <span className="font-mono font-bold">₹8,500</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickAddProcedure('COMPOSITE', '3-Surface Composite Restoration', 1500)}
                      className="w-full py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center justify-between border border-blue-200 dark:border-blue-800 transition cursor-pointer"
                    >
                      <span>+ Composite Filling</span>
                      <span className="font-mono font-bold">₹1,500</span>
                    </button>
                  </div>
                </div>

                {/* 4. Clinical Diagnosis Notes */}
                <div>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                    Clinical Notes
                  </span>
                  <textarea
                    value={editingNotes}
                    onChange={(e) => setEditingNotes(e.target.value)}
                    onBlur={() => {
                      if (selectedTooth && editingNotes !== currentRecord.notes) {
                        onUpdateTooth(selectedTooth, { toothNumber: selectedTooth, notes: editingNotes });
                      }
                    }}
                    placeholder="e.g. Deep caries involving pulp. Single visit RCT recommended."
                    rows={2}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:border-teal-500 resize-none text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              {/* Popup Sticky Done Button */}
              <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsMobileInspectorOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                >
                  Done Charting Tooth #{selectedTooth}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Floating Sticky Bottom Bar on Mobile when Popup is Closed */}
        {!isMobileInspectorOpen && selectedTooth && (
          <div className="lg:hidden fixed bottom-4 inset-x-3 z-40 animate-in fade-in slide-in-from-bottom duration-200">
            <button
              type="button"
              onClick={() => setIsMobileInspectorOpen(true)}
              className="w-full bg-[#0f172a] dark:bg-slate-800 text-white rounded-2xl py-2.5 px-4 shadow-xl border border-white/10 flex items-center justify-between font-bold text-xs cursor-pointer active:scale-98 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400 shrink-0 animate-pulse" />
                <span className="truncate">Tooth #{selectedTooth} • {getToothShortName(selectedTooth)}</span>
                <span 
                  className="text-[9px] px-1.5 py-0.5 rounded font-mono uppercase"
                  style={{ 
                    color: getConditionColor(currentRecord.condition),
                    backgroundColor: `${getConditionColor(currentRecord.condition)}25`
                  }}
                >
                  {currentRecord.condition.replace('_', ' ')}
                </span>
              </div>
              <div className="flex items-center gap-1 text-teal-400 text-xs shrink-0 pl-2">
                <span>Inspect / Chart</span>
                <ChevronUp className="w-4 h-4" />
              </div>
            </button>
          </div>
        )}

        {/* ── Zoom In Dedicated Modal Dialog ── */}
        {isZoomModalOpen && selectedTooth && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-sm max-h-[92vh] overflow-y-auto p-4 shadow-2xl flex flex-col justify-between space-y-3.5">
              {/* Header */}
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black font-mono text-teal-600 dark:text-teal-400">
                      Tooth #{selectedTooth}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {getToothFdiName(selectedTooth)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {getToothQuadrantDesc(selectedTooth)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsZoomModalOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Surface Paint Mode Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Paint Surface Condition:
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAllSurfaces}
                    className="text-[10px] font-semibold text-slate-400 hover:text-red-500 flex items-center gap-1 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset All to Sound</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setActiveSurfaceMode('caries')}
                    className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                      activeSurfaceMode === 'caries'
                        ? 'bg-red-500 text-white border-red-600 shadow-sm'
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
                        ? 'bg-blue-500 text-white border-blue-600 shadow-sm'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-900/60'
                    }`}
                  >
                    Fill (Comp)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSurfaceMode('restoration_amalgam')}
                    className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                      activeSurfaceMode === 'restoration_amalgam'
                        ? 'bg-slate-700 text-white border-slate-800 shadow-sm'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Amalgam
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSurfaceMode('sound')}
                    className={`py-1.5 px-2 rounded-xl border transition cursor-pointer ${
                      activeSurfaceMode === 'sound'
                        ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                        : 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200 dark:border-teal-900/60'
                    }`}
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Giant Zoomed Interactive Tooth Canvas */}
              <div className="flex flex-col items-center justify-center p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/60 dark:border-slate-800">
                {renderZoomedToothSvg(selectedTooth, 215)}
                <p className="text-[10px] text-slate-400 mt-2 text-center">
                  Tap any quadrant above to paint <span className="font-bold capitalize">{activeSurfaceMode.replace('_', ' ')}</span>
                </p>
              </div>

              {/* Surface Status Matrix Buttons */}
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {renderSurfaceStatusButton('buccal', 'Buccal (Facial)')}
                {renderSurfaceStatusButton('lingual', 'Lingual (Tongue)')}
                {renderSurfaceStatusButton('mesial', 'Mesial (Front)')}
                {renderSurfaceStatusButton('distal', 'Distal (Back)')}
                <div className="col-span-2">
                  {renderSurfaceStatusButton('occlusal', 'Occlusal (Chewing Surface)')}
                </div>
              </div>

              {/* Close Modal Button */}
              <button
                type="button"
                onClick={() => setIsZoomModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                Done Marking Surfaces
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. DESKTOP & TABLET LAYOUT (hidden lg:flex) */}
      {/* Dual panoramic arches with responsive drawer (stacked on tablet, side-by-side on desktop) */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-col xl:flex-row gap-4 h-full min-w-0">
        {/* Left Column: Interactive Dental Arch Chart */}
        <div className="flex-1 min-w-0 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4 flex flex-col justify-between overflow-y-auto overflow-x-auto">
          <div>
            {/* Odontogram Header & Arch Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div>
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    FDI 2-Digit Odontogram Chart
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Click any tooth to inspect anatomical surfaces, record caries, RCT or crown treatments.
                </p>
              </div>

              {/* Active Patient Selector & Adult vs Pediatric Toggle */}
              <div className="flex items-center gap-2">
                {activePatient && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsPatientDropdownOpen(!isPatientDropdownOpen)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 shadow-2xs cursor-pointer hover:border-teal-500 transition"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span className="truncate max-w-[150px]">Chart: {activePatient.patientName}</span>
                      <span className="text-slate-400 text-[10px]">▾</span>
                    </button>
                    {isPatientDropdownOpen && queuedPatients.length > 0 && (
                      <div className="absolute left-0 mt-1 w-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1 z-50 animate-in fade-in">
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Switch Patient Chart
                        </div>
                        {queuedPatients.map((p) => (
                          <button
                            key={p.customerId}
                            type="button"
                            onClick={() => {
                              if (onSelectPatient) onSelectPatient(p);
                              setIsPatientDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 ${
                              activePatient.customerId === p.customerId ? 'font-bold text-teal-600 bg-teal-50/50 dark:bg-teal-950/40' : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div>
                              <div>{p.patientName}</div>
                              <div className="text-[10px] text-slate-400 font-mono">{p.patientPhone}</div>
                            </div>
                            {activePatient.customerId === p.customerId && (
                              <span className="text-[10px] text-teal-600 font-bold">Active</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Adult Permanent vs Pediatric Deciduous Toggle */}
                <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setArchMode('permanent')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                      archMode === 'permanent' 
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs' 
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Adult Permanent (32)
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchMode('pediatric')}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition ${
                      archMode === 'pediatric' 
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs' 
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Pediatric Deciduous (20)
                  </button>
                </div>
              </div>
            </div>

            {/* Clinical Marker Legend Strip */}
            <div className="flex flex-wrap items-center gap-2 py-2.5 px-3 my-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl text-[11px] border border-slate-200/50 dark:border-slate-800/80">
              <span className="font-bold text-slate-500 uppercase text-[9.5px] mr-1">Markers:</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                <span>Caries</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span>Composite</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>RCT Done</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Crown / Cap</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                <span>Implant</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-200" />
                <span>Missing (X)</span>
              </span>
            </div>

            {/* Dental Arch Grid (Desktop Dual Arch) */}
            <div className="space-y-4 my-2 w-full min-w-0">
              {/* UPPER ARCH (Maxilla) */}
              <div className="w-full min-w-0">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                  <span>UPPER RIGHT (Quad {archMode === 'permanent' ? '1' : '5'})</span>
                  <span className="text-[10px] uppercase tracking-wider text-teal-600 dark:text-teal-400">Midline (Incisors)</span>
                  <span>UPPER LEFT (Quad {archMode === 'permanent' ? '2' : '6'})</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2 bg-slate-50/70 dark:bg-slate-900/40 p-1 sm:p-2 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 w-full min-w-0">
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-0.5 sm:gap-1 w-full min-w-0`}>
                    {currentQuad1.map(renderDesktopToothSvg)}
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-0.5 sm:gap-1 w-full min-w-0 border-l border-dashed border-teal-500/40 pl-1 sm:pl-2`}>
                    {currentQuad2.map(renderDesktopToothSvg)}
                  </div>
                </div>
              </div>

              {/* LOWER ARCH (Mandible) */}
              <div className="w-full min-w-0">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 px-1">
                  <span>LOWER RIGHT (Quad {archMode === 'permanent' ? '4' : '8'})</span>
                  <span className="text-[10px] uppercase tracking-wider text-teal-600 dark:text-teal-400">Midline (Incisors)</span>
                  <span>LOWER LEFT (Quad {archMode === 'permanent' ? '3' : '7'})</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2 bg-slate-50/70 dark:bg-slate-900/40 p-1 sm:p-2 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 w-full min-w-0">
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-0.5 sm:gap-1 w-full min-w-0`}>
                    {currentQuad4.map(renderDesktopToothSvg)}
                  </div>
                  <div className={`grid ${archMode === 'permanent' ? 'grid-cols-8' : 'grid-cols-5'} gap-0.5 sm:gap-1 w-full min-w-0 border-l border-dashed border-teal-500/40 pl-1 sm:pl-2`}>
                    {currentQuad3.map(renderDesktopToothSvg)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Clinical Disclaimer & Odontogram Status Bar */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <Info className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">FDI Two-Digit Dental Chart conforms to Indian Dental Council & FDI World Dental Federation specifications.</span>
            </div>
            <div className="font-mono text-[11px] shrink-0">
              Selected: <strong className="text-slate-800 dark:text-slate-200">#{selectedTooth || 'None'}</strong>
            </div>
          </div>
        </div>

        {/* Right Column: Selected Tooth Diagnostic & Surface Inspector Drawer */}
        <div className="w-full xl:w-80 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between shrink-0 shadow-sm min-w-0">
          {selectedTooth ? (
            <div className="space-y-4">
              {/* Header with Tooth Number and FDI description */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black font-mono text-teal-600 dark:text-teal-400">
                      Tooth #{selectedTooth}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {getToothFdiName(selectedTooth)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {getToothQuadrantDesc(selectedTooth)} • Status: {currentRecord.condition}
                  </p>
                </div>
              </div>

              {/* 1. Condition Selector */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5 uppercase tracking-wider">
                  Clinical Condition
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'healthy', label: 'Sound / Healthy', color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/40' },
                    { id: 'caries', label: 'Dental Caries', color: 'text-red-600 bg-red-50 dark:bg-red-950/40' },
                    { id: 'rct_active', label: 'RCT (In-Progress)', color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
                    { id: 'rct_done', label: 'RCT (Completed)', color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
                    { id: 'crown', label: 'Crown / Cap', color: 'text-yellow-600 bg-yellow-50 dark:bg-yellow-950/40' },
                    { id: 'implant', label: 'Implant Fixture', color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40' },
                    { id: 'missing', label: 'Missing / Extracted', color: 'text-slate-900 bg-slate-100 dark:bg-slate-800' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleConditionSelect(item.id as ToothClinicalCondition)}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-lg text-left transition border cursor-pointer ${
                        currentRecord.condition === item.id
                          ? `${item.color} border-current ring-1 ring-current font-bold`
                          : 'border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Interactive 5-Surface Mapper (Desktop Zoom Visual) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    Anatomical Surfaces
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">Paint:</span>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('caries')}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        activeSurfaceMode === 'caries' ? 'bg-red-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Caries
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('restoration_composite')}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        activeSurfaceMode === 'restoration_composite' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Fill
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSurfaceMode('sound')}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        activeSurfaceMode === 'sound' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Surface Interactive Visual Cross */}
                <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => handleSurfaceClick('buccal')}
                    className="w-20 py-1 rounded text-[10px] font-bold border transition text-center uppercase mb-1 shadow-2xs"
                    style={{ 
                      backgroundColor: getSurfaceColor(currentRecord.surfaces.buccal),
                      borderColor: currentRecord.surfaces.buccal === 'sound' ? '#cbd5e1' : getSurfaceColor(currentRecord.surfaces.buccal),
                      color: currentRecord.surfaces.buccal === 'sound' ? '#475569' : '#ffffff'
                    }}
                  >
                    Buccal ({currentRecord.surfaces.buccal})
                  </button>

                  <div className="flex items-center gap-1 my-1">
                    <button
                      type="button"
                      onClick={() => handleSurfaceClick('mesial')}
                      className="w-16 py-3 rounded text-[10px] font-bold border transition text-center uppercase shadow-2xs"
                      style={{ 
                        backgroundColor: getSurfaceColor(currentRecord.surfaces.mesial),
                        borderColor: currentRecord.surfaces.mesial === 'sound' ? '#cbd5e1' : getSurfaceColor(currentRecord.surfaces.mesial),
                        color: currentRecord.surfaces.mesial === 'sound' ? '#475569' : '#ffffff'
                      }}
                    >
                      Mesial
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSurfaceClick('occlusal')}
                      className="w-16 py-3 rounded text-[10px] font-bold border transition text-center uppercase shadow-2xs"
                      style={{ 
                        backgroundColor: getSurfaceColor(currentRecord.surfaces.occlusal),
                        borderColor: currentRecord.surfaces.occlusal === 'sound' ? '#cbd5e1' : getSurfaceColor(currentRecord.surfaces.occlusal),
                        color: currentRecord.surfaces.occlusal === 'sound' ? '#475569' : '#ffffff'
                      }}
                    >
                      Occlusal
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSurfaceClick('distal')}
                      className="w-16 py-3 rounded text-[10px] font-bold border transition text-center uppercase shadow-2xs"
                      style={{ 
                        backgroundColor: getSurfaceColor(currentRecord.surfaces.distal),
                        borderColor: currentRecord.surfaces.distal === 'sound' ? '#cbd5e1' : getSurfaceColor(currentRecord.surfaces.distal),
                        color: currentRecord.surfaces.distal === 'sound' ? '#475569' : '#ffffff'
                      }}
                    >
                      Distal
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSurfaceClick('lingual')}
                    className="w-20 py-1 rounded text-[10px] font-bold border transition text-center uppercase mt-1 shadow-2xs"
                    style={{ 
                      backgroundColor: getSurfaceColor(currentRecord.surfaces.lingual),
                      borderColor: currentRecord.surfaces.lingual === 'sound' ? '#cbd5e1' : getSurfaceColor(currentRecord.surfaces.lingual),
                      color: currentRecord.surfaces.lingual === 'sound' ? '#475569' : '#ffffff'
                    }}
                  >
                    Lingual ({currentRecord.surfaces.lingual})
                  </button>
                </div>
              </div>

              {/* 3. Clinical Treatment Notes */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1 uppercase tracking-wider">
                  Clinical Diagnosis & Plan
                </label>
                <textarea
                  value={editingNotes}
                  onChange={(e) => setEditingNotes(e.target.value)}
                  onBlur={() => {
                    if (selectedTooth && editingNotes !== currentRecord.notes) {
                      onUpdateTooth(selectedTooth, { toothNumber: selectedTooth, notes: editingNotes });
                    }
                  }}
                  placeholder="e.g. Deep caries involving pulp. Single visit RCT recommended followed by Zirconia Crown."
                  rows={2}
                  className="w-full text-xs px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:border-teal-500 resize-none text-slate-800 dark:text-slate-200"
                />
              </div>

              {/* 4. Link Treatment to Unbilled Invoice Tray */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Treatment-to-Billing Linkage
                  </span>
                  {traySuccessMsg && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      {traySuccessMsg}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickAddProcedure('RCT', 'Single Visit Endodontic RCT', 3500)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-teal-50 hover:bg-teal-100/80 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center justify-between border border-teal-200 dark:border-teal-800 transition cursor-pointer"
                  >
                    <span>+ Add RCT to Billing Tray</span>
                    <span className="font-mono font-bold">₹3,500</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickAddProcedure('CROWN-ZIRC', 'Translucent Zirconia Crown', 8500)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-between border border-amber-200 dark:border-amber-800 transition cursor-pointer"
                  >
                    <span>+ Add Zirconia Crown</span>
                    <span className="font-mono font-bold">₹8,500</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickAddProcedure('COMPOSITE', '3-Surface Composite Restoration', 1500)}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center justify-between border border-blue-200 dark:border-blue-800 transition cursor-pointer"
                  >
                    <span>+ Add Composite Filling</span>
                    <span className="font-mono font-bold">₹1,500</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center p-4 text-slate-400 space-y-2">
              <Stethoscope className="w-8 h-8 text-slate-300 dark:text-slate-700" />
              <p className="text-xs">Click any tooth on the odontogram chart to inspect its surfaces and clinical conditions.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FdiOdontogramInteractive;
