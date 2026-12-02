'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Compass, Printer } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  AreaMeasureUnit,
  CostSheetBreakdown,
  DirectoryCategory,
  DirectoryScope,
  IArchitecturalSpec,
  IProximityItem,
  IndianStateTaxPresetCode,
  NaStatus,
  ParkingType,
  RealEstateDirectory,
  RealEstateProject,
  RealEstateProperty,
  RealEstateSettings,
  RealEstateUnit,
  UnitStatus
} from '@/types/realEstate';
import { MediaAssetEditor } from './MediaAssetEditor';
import { RE_BTN_PRIMARY, RE_BTN_SECONDARY, RE_INPUT, ReModal } from './RealEstatePrimitives';
import { ReSelect } from './ReSelect';
import { escapeHtml, extractErrorMessage, formatCompactMoney, formatMoney, openPrintableHtml } from './realEstateUtils';

const RE_LABEL = 'block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1';
const CATEGORY_OPTIONS: DirectoryCategory[] = ['Residential', 'Corporate', 'Agricultural'];

// ── 1. Folder Form Modal ──────────────────────────────────────────────────────

export const FolderFormModal: React.FC<{
  open: boolean;
  scope: DirectoryScope;
  parentId: string | null;
  defaultCategory: DirectoryCategory;
  editingFolder: RealEstateDirectory | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ open, scope, parentId, defaultCategory, editingFolder, onClose, onSaved, showToast }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DirectoryCategory>(defaultCategory);
  const [description, setDescription] = useState('');
  const [isPublicHidden, setIsPublicHidden] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (editingFolder) {
        setName(editingFolder.name);
        setCategory(editingFolder.category);
        setDescription(editingFolder.description || '');
        setIsPublicHidden(Boolean(editingFolder.isPublicHidden));
      } else {
        setName('');
        setCategory(defaultCategory);
        setDescription('');
        setIsPublicHidden(false);
      }
    });
    return () => {
      active = false;
    };
  }, [open, editingFolder, defaultCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setSaving(true);
      if (editingFolder) {
        await apiClient(`/api/real-estate/directories/${editingFolder._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            category,
            description: description.trim(),
            isPublicHidden
          })
        });
        showToast(`Updated folder "${name.trim()}"`);
      } else {
        await apiClient('/api/real-estate/directories', {
          method: 'POST',
          body: JSON.stringify({
            scope,
            name: name.trim(),
            kind: 'folder',
            category,
            parentId,
            description: description.trim(),
            isPublicHidden
          })
        });
        showToast(`Created folder "${name.trim()}"`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save folder'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={editingFolder ? `Rename Folder: ${editingFolder.name}` : 'New Folder'}
      subtitle="Organize units or listings into nested folders"
      maxWidthClass="max-w-md"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>
            Cancel
          </button>
          <button type="submit" form="explorer-folder-form" disabled={saving} className={RE_BTN_PRIMARY}>
            {saving ? 'Saving' : editingFolder ? 'Save Folder' : 'Create Folder'}
          </button>
        </>
      }
    >
      <form id="explorer-folder-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className={RE_LABEL}>Folder Name</label>
          <input
            type="text"
            required
            placeholder="e.g. North Wing Suites, Riverfront Plots"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={RE_INPUT}
          />
        </div>
        <div>
          <label className={RE_LABEL}>Category</label>
          <ReSelect
            value={category}
            onChange={(val) => setCategory(val as DirectoryCategory)}
            options={CATEGORY_OPTIONS.map((c) => ({ value: c, label: c }))}
          />
        </div>
        <div>
          <label className={RE_LABEL}>Short Note (Optional)</label>
          <input
            type="text"
            placeholder="Shown at top when folder is shared"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={RE_INPUT}
          />
        </div>
        <label className="flex items-center gap-2 pt-1 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublicHidden}
            onChange={(e) => setIsPublicHidden(e.target.checked)}
            className="w-4 h-4 rounded"
          />
          <span>Hide folder from public share links</span>
        </label>
      </form>
    </ReModal>
  );
};

// ── 2. Project Form Modal (Residential / Corporate / Agricultural) ────────────

export const ProjectFormModal: React.FC<{
  open: boolean;
  editingProject: RealEstateProject | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ open, editingProject, onClose, onSaved, showToast }) => {
  const [name, setName] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [category, setCategory] = useState<DirectoryCategory>('Residential');
  const [city, setCity] = useState('Mumbai');
  const [location, setLocation] = useState('');
  const [developerName, setDeveloperName] = useState('Horizon Developments');
  const [reraNumber, setReraNumber] = useState('P51900051284');
  const [status, setStatus] = useState<RealEstateProject['status']>('Under Construction');
  const [totalUnits, setTotalUnits] = useState(80);
  const [availableUnits, setAvailableUnits] = useState(64);
  const [gdv, setGdv] = useState(3200000000);
  const [constCost, setConstCost] = useState(1800000000);
  const [towersCsv, setTowersCsv] = useState('Tower A, Tower B');
  const [fsi, setFsi] = useState(2.5);
  const [buildablePct, setBuildablePct] = useState(30);
  const [openSpacePct, setOpenSpacePct] = useState(70);
  const [circleRate, setCircleRate] = useState(0);
  const [isPublicHidden, setIsPublicHidden] = useState(false);

  // Corporate fields
  const [corpGrade, setCorpGrade] = useState('Grade A');
  const [corpCam, setCorpCam] = useState(16);
  const [corpYield, setCorpYield] = useState(7.8);
  const [corpLockIn, setCorpLockIn] = useState(36);

  // Agricultural fields
  const [agroAcres, setAgroAcres] = useState(25);
  const [agroSurvey, setAgroSurvey] = useState('');
  const [agroNaStatus, setAgroNaStatus] = useState<NaStatus>('Agricultural');
  const [agroWater, setAgroWater] = useState('Borewell & Canal');
  const [agroRoad, setAgroRoad] = useState('12m Tar Road');

  // Public Showcase Media & Landmarks
  const [photos, setPhotos] = useState<string[]>([]);
  const [videoWalkthroughUrl, setVideoWalkthroughUrl] = useState('');
  const [virtualTour360Url, setVirtualTour360Url] = useState('');
  const [mapLat, setMapLat] = useState('');
  const [mapLng, setMapLng] = useState('');
  const [proximityMatrix, setProximityMatrix] = useState<IProximityItem[]>([]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (editingProject) {
        const p = editingProject;
        const mappedCat: DirectoryCategory =
          p.projectType === 'Agricultural' || p.projectType === 'Plotted'
            ? 'Agricultural'
            : p.projectType === 'Corporate' || p.projectType === 'Commercial'
            ? 'Corporate'
            : 'Residential';
        setName(p.name);
        setProjectCode(p.projectCode);
        setCategory(mappedCat);
        setCity(p.city);
        setLocation(p.location);
        setDeveloperName(p.developerName || 'Horizon Developments');
        setReraNumber(p.reraNumber || '');
        setStatus(p.status);
        setTotalUnits(p.totalUnits);
        setAvailableUnits(p.availableUnits);
        setGdv(p.grossDevelopmentValue || 0);
        setConstCost(p.estimatedConstructionCost || 0);
        setTowersCsv((p.phases || []).map((ph) => ph.towerName).filter(Boolean).join(', ') || 'Phase 1');
        setFsi(p.permissibleFsi ?? 2.5);
        setBuildablePct(p.buildableLandPct ?? 30);
        setOpenSpacePct(p.openSpacePct ?? 70);
        setCircleRate(p.taxOverrides?.circleRatePerSqFt ?? 0);
        setIsPublicHidden(Boolean(p.isPublicHidden));
        setCorpGrade(p.corporateMeta?.grade || 'Grade A');
        setCorpCam(p.corporateMeta?.avgCamPerSqFt ?? 16);
        setCorpYield(p.corporateMeta?.leaseYieldPct ?? 7.8);
        setCorpLockIn(p.corporateMeta?.lockInMonths ?? 36);
        setAgroAcres(p.agriculturalMeta?.totalAcres ?? p.totalLandAreaAcres ?? 25);
        setAgroSurvey(p.agriculturalMeta?.surveyOrGatNo || '');
        setAgroNaStatus(p.agriculturalMeta?.naStatus || 'Agricultural');
        setAgroWater(p.agriculturalMeta?.waterSource || 'Borewell & Canal');
        setAgroRoad(p.agriculturalMeta?.roadAccess || '12m Tar Road');
        const combinedPhotos = Array.from(
          new Set(
            [p.heroImage, ...(p.masterAssets?.sitePhotos || [])].filter(
              (src): src is string => Boolean(src && src.trim())
            )
          )
        );
        setPhotos(combinedPhotos);
        setVideoWalkthroughUrl(p.masterAssets?.videoWalkthroughUrl || '');
        setVirtualTour360Url(p.masterAssets?.virtualTour360Url || '');
        setMapLat(
          typeof p.locationCoordinates?.lat === 'number' && Number.isFinite(p.locationCoordinates.lat)
            ? String(p.locationCoordinates.lat)
            : ''
        );
        setMapLng(
          typeof p.locationCoordinates?.lng === 'number' && Number.isFinite(p.locationCoordinates.lng)
            ? String(p.locationCoordinates.lng)
            : ''
        );
        setProximityMatrix(Array.isArray(p.proximityMatrix) ? p.proximityMatrix : []);
      } else {
        setName('');
        setProjectCode(`PRJ-${Math.floor(100 + Math.random() * 900)}`);
        setCategory('Residential');
        setCity('Mumbai');
        setLocation('');
        setDeveloperName('Horizon Developments');
        setReraNumber('P51900051284');
        setStatus('Under Construction');
        setTotalUnits(80);
        setAvailableUnits(64);
        setGdv(3200000000);
        setConstCost(1800000000);
        setTowersCsv('Tower A, Tower B');
        setFsi(2.5);
        setBuildablePct(30);
        setOpenSpacePct(70);
        setCircleRate(0);
        setIsPublicHidden(false);
        setCorpGrade('Grade A');
        setCorpCam(16);
        setCorpYield(7.8);
        setCorpLockIn(36);
        setAgroAcres(25);
        setAgroSurvey('');
        setAgroNaStatus('Agricultural');
        setAgroWater('Borewell & Canal');
        setAgroRoad('12m Tar Road');
        setPhotos([]);
        setVideoWalkthroughUrl('');
        setVirtualTour360Url('');
        setMapLat('');
        setMapLng('');
        setProximityMatrix([]);
      }
    });
    return () => {
      active = false;
    };
  }, [open, editingProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      showToast('Project name and location are required', 'error');
      return;
    }
    try {
      setSaving(true);
      const towerList = towersCsv
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const effectiveTowers = towerList.length > 0 ? towerList : [category === 'Agricultural' ? 'Zone A' : 'Wing A'];
      const phases = effectiveTowers.map((towerName, idx) => ({
        phaseName: category === 'Agricultural' ? `Zone ${idx + 1}` : `Phase ${idx + 1}`,
        towerName,
        totalFloors: category === 'Agricultural' ? 1 : 20,
        unitsCount: Math.max(1, Math.round(Math.max(1, totalUnits) / effectiveTowers.length)),
        completionTarget: 'Dec 2027'
      }));
      const profit = Math.max(0, gdv - constCost);
      const margin = gdv > 0 ? Number(((profit / gdv) * 100).toFixed(1)) : 25;

      const parsedLat = mapLat.trim() ? Number(mapLat.trim()) : NaN;
      const parsedLng = mapLng.trim() ? Number(mapLng.trim()) : NaN;
      const hasCoords = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
      const cleanLandmarks = proximityMatrix.filter(
        (item) => item.name.trim() && item.distance.trim()
      );

      const payload: Record<string, unknown> = {
        name: name.trim(),
        projectCode: projectCode.trim() || `PRJ-${Math.floor(100 + Math.random() * 900)}`,
        developerName: developerName.trim(),
        country: editingProject?.country === 'AE' ? 'AE' : 'IN',
        city: city.trim() || 'Mumbai',
        location: location.trim(),
        reraNumber: reraNumber.trim() || 'P51900051284',
        projectType: category,
        status,
        totalUnits: Math.max(1, totalUnits),
        availableUnits: Math.min(Math.max(0, availableUnits), Math.max(1, totalUnits)),
        totalLandAreaAcres: category === 'Agricultural' ? agroAcres : undefined,
        grossDevelopmentValue: Math.max(0, gdv),
        estimatedConstructionCost: Math.max(0, constCost),
        projectedProfitMargin: margin,
        permissibleFsi: category === 'Agricultural' ? 0.5 : fsi,
        buildableLandPct: buildablePct,
        openSpacePct,
        isPublicHidden,
        heroImage: photos[0] || undefined,
        locationCoordinates: hasCoords ? { lat: parsedLat, lng: parsedLng } : undefined,
        proximityMatrix: cleanLandmarks,
        masterAssets: {
          sharedAmenities: editingProject?.masterAssets?.sharedAmenities || [],
          masterLayoutPlanUrl: editingProject?.masterAssets?.masterLayoutPlanUrl,
          sitePhotos: photos,
          videoWalkthroughUrl: videoWalkthroughUrl.trim() || undefined,
          virtualTour360Url: virtualTour360Url.trim() || undefined
        },
        taxOverrides: {
          ...(editingProject?.taxOverrides || {}),
          circleRatePerSqFt: Math.max(0, circleRate)
        },
        corporateMeta:
          category === 'Corporate'
            ? { grade: corpGrade, avgCamPerSqFt: corpCam, leaseYieldPct: corpYield, lockInMonths: corpLockIn }
            : undefined,
        agriculturalMeta:
          category === 'Agricultural'
            ? {
                totalAcres: agroAcres,
                gunthaArea: Math.round(agroAcres * 40),
                surveyOrGatNo: agroSurvey.trim(),
                naStatus: agroNaStatus,
                waterSource: agroWater.trim(),
                roadAccess: agroRoad.trim()
              }
            : undefined,
        phases
      };

      if (editingProject) {
        await apiClient(`/api/real-estate/projects/${editingProject._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showToast(`Updated project "${name.trim()}"`);
      } else {
        await apiClient('/api/real-estate/projects', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showToast(`Created ${category.toLowerCase()} project folder "${name.trim()}"`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save project'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={editingProject ? `Edit Project: ${editingProject.name}` : 'New Project Folder'}
      subtitle="Creates a top-level folder with subfolders ready for units"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>
            Cancel
          </button>
          <button type="submit" form="explorer-project-form" disabled={saving} className={RE_BTN_PRIMARY}>
            {saving ? 'Saving' : editingProject ? 'Save Project' : 'Create Project'}
          </button>
        </>
      }
    >
      <form id="explorer-project-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {/* Category Switch */}
        <div>
          <label className={RE_LABEL}>Project Category</label>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  if (!editingProject) {
                    setTowersCsv(
                      cat === 'Residential'
                        ? 'Tower A, Tower B'
                        : cat === 'Corporate'
                        ? 'East Wing, West Wing'
                        : 'Zone A, Zone B'
                    );
                  }
                }}
                className={`py-2 px-3 rounded-xl border font-semibold text-xs cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#1C1C22] text-slate-700 dark:text-zinc-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className={RE_LABEL}>Project Name *</label>
            <input
              type="text"
              required
              placeholder={
                category === 'Corporate'
                  ? 'e.g. Horizon Business Park'
                  : category === 'Agricultural'
                  ? 'e.g. Sahyadri Farm Valley'
                  : 'e.g. Skyline Residences'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={RE_INPUT}
            />
          </div>
          <div>
            <label className={RE_LABEL}>Project Code</label>
            <input type="text" value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className={RE_INPUT} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={RE_LABEL}>City *</label>
            <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Area / Locality *</label>
            <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>{category === 'Agricultural' ? 'Survey / Registration Ref' : 'State RERA ID'}</label>
            <input type="text" value={reraNumber} onChange={(e) => setReraNumber(e.target.value)} className={RE_INPUT} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={RE_LABEL}>Status</label>
            <ReSelect
              value={status}
              onChange={(val) => setStatus(val as RealEstateProject['status'])}
              options={[
                { value: 'Pre-Launch', label: 'Pre-Launch' },
                { value: 'Under Construction', label: 'Under Construction' },
                { value: 'Ready to Move', label: 'Ready to Move' }
              ]}
            />
          </div>
          <div>
            <label className={RE_LABEL}>Total Units / Plots</label>
            <input type="number" min={1} value={totalUnits} onChange={(e) => setTotalUnits(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Available</label>
            <input type="number" min={0} value={availableUnits} onChange={(e) => setAvailableUnits(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Circle Rate / SqFt (₹)</label>
            <input type="number" min={0} value={circleRate} onChange={(e) => setCircleRate(Number(e.target.value))} className={RE_INPUT} />
          </div>
        </div>

        {/* Category-specific fields */}
        {category === 'Residential' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <label className={RE_LABEL}>Permissible FSI</label>
              <input type="number" step={0.1} min={0.2} max={25} value={fsi} onChange={(e) => setFsi(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Buildable %</label>
              <input
                type="number"
                min={5}
                max={95}
                value={buildablePct}
                onChange={(e) => {
                  const v = Math.max(5, Math.min(95, Number(e.target.value)));
                  setBuildablePct(v);
                  setOpenSpacePct(100 - v);
                }}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Open Space %</label>
              <input
                type="number"
                min={5}
                max={95}
                value={openSpacePct}
                onChange={(e) => {
                  const v = Math.max(5, Math.min(95, Number(e.target.value)));
                  setOpenSpacePct(v);
                  setBuildablePct(100 - v);
                }}
                className={RE_INPUT}
              />
            </div>
          </div>
        )}

        {category === 'Corporate' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <label className={RE_LABEL}>Building Grade</label>
              <ReSelect
                value={corpGrade}
                onChange={setCorpGrade}
                options={[
                  { value: 'Grade A+', label: 'Grade A+' },
                  { value: 'Grade A', label: 'Grade A' },
                  { value: 'Business Park', label: 'Business Park' },
                  { value: 'IT / Logistics', label: 'IT / Logistics' }
                ]}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Avg CAM / SqFt (₹)</label>
              <input type="number" min={0} value={corpCam} onChange={(e) => setCorpCam(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Lease Yield (%)</label>
              <input type="number" step={0.1} min={0} max={35} value={corpYield} onChange={(e) => setCorpYield(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Lock-in (Months)</label>
              <input type="number" min={0} max={240} value={corpLockIn} onChange={(e) => setCorpLockIn(Number(e.target.value))} className={RE_INPUT} />
            </div>
          </div>
        )}

        {category === 'Agricultural' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <label className={RE_LABEL}>Total Acres</label>
              <input type="number" step={0.25} min={0.1} value={agroAcres} onChange={(e) => setAgroAcres(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Survey / Gat No.</label>
              <input type="text" placeholder="Gat 42 / A" value={agroSurvey} onChange={(e) => setAgroSurvey(e.target.value)} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>NA Conversion</label>
              <ReSelect
                value={agroNaStatus}
                onChange={(val) => setAgroNaStatus(val as NaStatus)}
                options={[
                  { value: 'Agricultural', label: 'Agricultural' },
                  { value: 'NA Applied', label: 'NA Applied' },
                  { value: 'NA Approved', label: 'NA Approved' }
                ]}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Water &amp; Road</label>
              <input type="text" value={agroWater} onChange={(e) => setAgroWater(e.target.value)} className={RE_INPUT} />
            </div>
          </div>
        )}

        <div>
          <label className={RE_LABEL}>
            {category === 'Agricultural' ? 'Zone / Sector Folders (comma separated)' : 'Tower / Wing Subfolders (comma separated)'}
          </label>
          <input type="text" value={towersCsv} onChange={(e) => setTowersCsv(e.target.value)} className={RE_INPUT} />
        </div>

        <MediaAssetEditor
          photos={photos}
          onPhotosChange={setPhotos}
          videoWalkthroughUrl={videoWalkthroughUrl}
          onVideoWalkthroughChange={setVideoWalkthroughUrl}
          virtualTour360Url={virtualTour360Url}
          onVirtualTour360Change={setVirtualTour360Url}
          lat={mapLat}
          lng={mapLng}
          onCoordsChange={(nextLat, nextLng) => {
            setMapLat(nextLat);
            setMapLng(nextLng);
          }}
          proximityMatrix={proximityMatrix}
          onProximityChange={setProximityMatrix}
          showFloorPlan={false}
          showVideoAnd360
          showLocationAndLandmarks
          showRoomSpecs={false}
          onUploadError={(msg) => showToast(msg, 'error')}
        />

        <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublicHidden}
            onChange={(e) => setIsPublicHidden(e.target.checked)}
            className="w-4 h-4 rounded"
          />
          <span>Hide this project folder from public sharing</span>
        </label>
      </form>
    </ReModal>
  );
};

// ── 3. Adaptive Unit / Property Modal ─────────────────────────────────────────

const RESIDENTIAL_UNIT_TYPES = ['1RK / Studio', '1BHK', '2BHK', '3BHK', '4BHK', 'Duplex', 'Triplex', 'Penthouse', 'Row House', 'Plot'] as const;
const CORPORATE_UNIT_TYPES = ['Office Suite', 'Bare-Shell Office', 'Warm-Shell Office', 'Retail Shop', 'Showroom', 'Warehouse'] as const;
const AGRO_UNIT_TYPES = ['Agricultural Land', 'Farm Plot', 'Orchard / Estate', 'Farmhouse Plot', 'Plot'] as const;

const RESIDENTIAL_PROP_TYPES = ['1RK / Studio', 'Apartment', 'Villa', 'Townhouse', 'Duplex', 'Triplex', 'Penthouse', 'Row House', 'Plot'] as const;
const CORPORATE_PROP_TYPES = ['Office', 'Bare-Shell Office', 'Warm-Shell Office', 'Retail', 'Showroom', 'Warehouse', 'Industrial'] as const;
const AGRO_PROP_TYPES = ['Agricultural Land', 'Farm Plot', 'Orchard / Estate', 'Farmhouse Plot', 'Plot'] as const;

export const ItemFormModal: React.FC<{
  open: boolean;
  scope: DirectoryScope;
  itemKind?: 'unit' | 'property';
  activeCategory: DirectoryCategory;
  activeFolder: RealEstateDirectory | null;
  projects: RealEstateProject[];
  directories?: RealEstateDirectory[];
  reSettings: RealEstateSettings | null;
  editingUnit: RealEstateUnit | null;
  editingProperty: RealEstateProperty | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  open,
  scope,
  itemKind,
  activeCategory,
  activeFolder,
  projects,
  directories,
  reSettings,
  editingUnit,
  editingProperty,
  onClose,
  onSaved,
  showToast
}) => {
  const router = useRouter();
  const isUnitMode = itemKind ? itemKind === 'unit' : scope === 'developer' || Boolean(editingUnit);
  const [category, setCategory] = useState<DirectoryCategory>(activeCategory);
  // Developer Unit fields
  const [projectId, setProjectId] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [tower, setTower] = useState('Tower A');
  const [floor, setFloor] = useState(1);
  const [unitType, setUnitType] = useState<string>('3BHK');
  const [facing, setFacing] = useState<RealEstateUnit['facing']>('East');
  const [carpetAreaSqFt, setCarpetAreaSqFt] = useState(1200);
  const [baseRatePerSqFt, setBaseRatePerSqFt] = useState(25000);
  const [floorRisePerSqFt, setFloorRisePerSqFt] = useState(100);
  const [plcCharge, setPlcCharge] = useState(0);
  const [carParkingCost, setCarParkingCost] = useState(500000);
  const [parkingType, setParkingType] = useState<ParkingType>('Stilt');
  const [parkingSlotsCount, setParkingSlotsCount] = useState(1);
  const [circleRatePerSqFt, setCircleRatePerSqFt] = useState(0);
  const [isOcReceived, setIsOcReceived] = useState(false);

  // Adaptive fields (Corporate & Agricultural)
  const [areaUnit, setAreaUnit] = useState<AreaMeasureUnit>('Sq.Ft');
  const [landAreaValue, setLandAreaValue] = useState(1);
  const [surveyNumber, setSurveyNumber] = useState('');
  const [naStatus, setNaStatus] = useState<NaStatus>('Agricultural');
  const [camPerSqFt, setCamPerSqFt] = useState(15);
  const [monthlyLeaseRent, setMonthlyLeaseRent] = useState(0);

  // Broker Property fields
  const [propTitle, setPropTitle] = useState('');
  const [propCity, setPropCity] = useState('Mumbai');
  const [propCommunity, setPropCommunity] = useState('');
  const [propAddress, setPropAddress] = useState('');
  const [propType, setPropType] = useState<string>('Apartment');
  const [propListingType, setPropListingType] = useState<'Sale' | 'Rent' | 'Off-Plan'>('Sale');
  const [propCategory, setPropCategory] = useState<'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network'>('Resale Direct');
  const [propBedrooms, setPropBedrooms] = useState(3);
  const [propPrice, setPropPrice] = useState(25000000);
  const [isPublicHidden, setIsPublicHidden] = useState(false);

  // Public Showcase Media, Floor Plan & Landmarks
  const [itemPhotos, setItemPhotos] = useState<string[]>([]);
  const [floorPlanUrl, setFloorPlanUrl] = useState('');
  const [videoWalkthroughUrl, setVideoWalkthroughUrl] = useState('');
  const [virtualTour360Url, setVirtualTour360Url] = useState('');
  const [architecturalSpecs, setArchitecturalSpecs] = useState<IArchitecturalSpec[]>([]);
  const [propMapLat, setPropMapLat] = useState('');
  const [propMapLng, setPropMapLng] = useState('');
  const [propProximityMatrix, setPropProximityMatrix] = useState<IProximityItem[]>([]);

  // Optional Floor-Plan Vastu Workflow State
  const [includeVastu, setIncludeVastu] = useState(false);
  const [vastuShowOnPublic, setVastuShowOnPublic] = useState(true);
  const [clearVastu, setClearVastu] = useState(false);
  const [launchingVastu, setLaunchingVastu] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isUnitMode) {
        if (editingUnit) {
          const derivedCat: DirectoryCategory = AGRO_UNIT_TYPES.includes(editingUnit.unitType as never)
            ? 'Agricultural'
            : CORPORATE_UNIT_TYPES.includes(editingUnit.unitType as never)
            ? 'Corporate'
            : 'Residential';
          setCategory(derivedCat);
          setProjectId(editingUnit.projectId);
          setUnitNumber(editingUnit.unitNumber);
          setTower(editingUnit.tower);
          setFloor(editingUnit.floor);
          setUnitType(editingUnit.unitType);
          setFacing(editingUnit.facing);
          setCarpetAreaSqFt(editingUnit.carpetAreaSqFt);
          setBaseRatePerSqFt(editingUnit.baseRatePerSqFt);
          setFloorRisePerSqFt(editingUnit.floorRisePerSqFt);
          setPlcCharge(editingUnit.plcCharge);
          setCarParkingCost(editingUnit.carParkingCost);
          setParkingType(editingUnit.parkingType || 'Stilt');
          setParkingSlotsCount(editingUnit.parkingSlotsCount ?? 1);
          setCircleRatePerSqFt(editingUnit.circleRatePerSqFt || 0);
          setIsOcReceived(Boolean(editingUnit.isOcReceived));
          setAreaUnit(editingUnit.areaUnit || 'Sq.Ft');
          setLandAreaValue(editingUnit.landAreaValue || 1);
          setSurveyNumber(editingUnit.surveyNumber || '');
          setNaStatus(editingUnit.naStatus || 'Agricultural');
          setCamPerSqFt(editingUnit.camPerSqFt || 0);
          setMonthlyLeaseRent(editingUnit.monthlyLeaseRent || 0);
          setIsPublicHidden(Boolean(editingUnit.isPublicHidden));
          const combined = Array.from(
            new Set(
              [editingUnit.assets?.heroImage, ...(editingUnit.assets?.galleryImages || [])].filter(
                (src): src is string => Boolean(src && src.trim())
              )
            )
          );
          setItemPhotos(combined);
          setFloorPlanUrl(editingUnit.assets?.floorPlanUrl || '');
          setVideoWalkthroughUrl('');
          setVirtualTour360Url(editingUnit.assets?.virtualTourUrl || '');
          setArchitecturalSpecs(
            Array.isArray(editingUnit.assets?.architecturalSpecs)
              ? editingUnit.assets.architecturalSpecs
              : []
          );
          setPropMapLat('');
          setPropMapLng('');
          setPropProximityMatrix([]);
          const hasVastu = Boolean(editingUnit.vastu && typeof editingUnit.vastu.complianceScore === 'number');
          setIncludeVastu(hasVastu);
          setVastuShowOnPublic(editingUnit.vastu?.showOnPublic !== false);
          setClearVastu(false);
        } else {
          const prj =
            (activeFolder?.projectId && projects.find((p) => p._id === activeFolder.projectId)) || projects[0];
          const initCat = activeFolder?.category || activeCategory;
          setCategory(initCat);
          setProjectId(prj ? (scope === 'broker' ? prj._id : prj.projectCode) : '');
          setUnitNumber('');
          setTower(activeFolder?.kind === 'tower' ? activeFolder.name : prj?.phases?.[0]?.towerName || 'Wing A');
          setFloor(initCat === 'Agricultural' ? 0 : 12);
          setUnitType(
            initCat === 'Corporate'
              ? 'Office Suite'
              : initCat === 'Agricultural'
              ? 'Agricultural Land'
              : '3BHK'
          );
          setFacing(initCat === 'Agricultural' ? 'Open Farm View' : 'East');
          setCarpetAreaSqFt(initCat === 'Agricultural' ? 43560 : 1450);
          setBaseRatePerSqFt(initCat === 'Agricultural' ? 500 : 28000);
          setFloorRisePerSqFt(initCat === 'Agricultural' ? 0 : 120);
          setPlcCharge(0);
          setCarParkingCost(initCat === 'Agricultural' ? 0 : 600000);
          setParkingType(initCat === 'Agricultural' ? 'None' : 'Stilt');
          setParkingSlotsCount(initCat === 'Agricultural' ? 0 : 1);
          setCircleRatePerSqFt(prj?.taxOverrides?.circleRatePerSqFt ?? reSettings?.taxProfile?.defaultCircleRatePerSqFt ?? 0);
          setIsOcReceived(Boolean(prj?.statutoryApprovals?.ocVerified || prj?.status === 'Ready to Move'));
          setAreaUnit(initCat === 'Agricultural' ? 'Acres' : 'Sq.Ft');
          setLandAreaValue(1);
          setSurveyNumber('');
          setNaStatus('Agricultural');
          setCamPerSqFt(16);
          setMonthlyLeaseRent(0);
          setIsPublicHidden(false);
          setItemPhotos([]);
          setFloorPlanUrl('');
          setVideoWalkthroughUrl('');
          setVirtualTour360Url('');
          setArchitecturalSpecs([]);
          setPropMapLat('');
          setPropMapLng('');
          setPropProximityMatrix([]);
          setIncludeVastu(false);
          setVastuShowOnPublic(true);
          setClearVastu(false);
        }
      } else if (editingProperty) {
        setCategory(editingProperty.category || 'Residential');
        setPropTitle(editingProperty.title);
        setPropCity(editingProperty.city);
        setPropCommunity(editingProperty.community);
        setPropAddress(editingProperty.address);
        setPropType(editingProperty.propertyType);
        setPropListingType(editingProperty.listingType);
        setPropCategory(editingProperty.inventoryCategory || 'Resale Direct');
        setPropBedrooms(editingProperty.bedrooms);
        setPropPrice(editingProperty.price);
        setCarpetAreaSqFt(editingProperty.carpetAreaSqFt || editingProperty.builtUpAreaSqFt || 1200);
        setParkingType(editingProperty.parkingType || 'Stilt');
        setParkingSlotsCount(editingProperty.parkingSlotsCount ?? 1);
        setCircleRatePerSqFt(editingProperty.circleRatePerSqFt || 0);
        setIsOcReceived(Boolean(editingProperty.isOcReceived));
        setAreaUnit(editingProperty.areaUnit || 'Sq.Ft');
        setLandAreaValue(editingProperty.landAreaValue || 1);
        setSurveyNumber(editingProperty.surveyNumber || '');
        setNaStatus(editingProperty.naStatus || 'Agricultural');
        setCamPerSqFt(editingProperty.camPerSqFt || 0);
        setIsPublicHidden(Boolean(editingProperty.isPublicHidden));
        setItemPhotos(Array.isArray(editingProperty.images) ? editingProperty.images : []);
        setFloorPlanUrl(editingProperty.floorPlanUrl || '');
        setVideoWalkthroughUrl(editingProperty.videoWalkthroughUrl || '');
        setVirtualTour360Url(editingProperty.virtualTour360Url || '');
        setArchitecturalSpecs(
          Array.isArray(editingProperty.architecturalSpecs)
            ? editingProperty.architecturalSpecs
            : []
        );
        setPropMapLat(
          typeof editingProperty.locationCoordinates?.lat === 'number' &&
            Number.isFinite(editingProperty.locationCoordinates.lat)
            ? String(editingProperty.locationCoordinates.lat)
            : ''
        );
        setPropMapLng(
          typeof editingProperty.locationCoordinates?.lng === 'number' &&
            Number.isFinite(editingProperty.locationCoordinates.lng)
            ? String(editingProperty.locationCoordinates.lng)
            : ''
        );
        setPropProximityMatrix(
          Array.isArray(editingProperty.proximityMatrix) ? editingProperty.proximityMatrix : []
        );
        const hasVastu = Boolean(editingProperty.vastu && typeof editingProperty.vastu.complianceScore === 'number');
        setIncludeVastu(hasVastu);
        setVastuShowOnPublic(editingProperty.vastu?.showOnPublic !== false);
        setClearVastu(false);
      } else {
        const initCat = activeFolder?.category || activeCategory;
        setCategory(initCat);
        setPropTitle('');
        setPropCity('Mumbai');
        setPropCommunity('');
        setPropAddress('');
        setPropType(
          initCat === 'Corporate'
            ? 'Office'
            : initCat === 'Agricultural'
            ? 'Agricultural Land'
            : 'Apartment'
        );
        setPropListingType('Sale');
        setPropCategory('Resale Direct');
        setPropBedrooms(initCat === 'Residential' ? 3 : 0);
        setPropPrice(25000000);
        setCarpetAreaSqFt(initCat === 'Agricultural' ? 43560 : 1200);
        setParkingType(initCat === 'Agricultural' ? 'None' : 'Stilt');
        setParkingSlotsCount(initCat === 'Agricultural' ? 0 : 1);
        setCircleRatePerSqFt(reSettings?.taxProfile?.defaultCircleRatePerSqFt ?? 0);
        setIsOcReceived(false);
        setAreaUnit(initCat === 'Agricultural' ? 'Acres' : 'Sq.Ft');
        setLandAreaValue(1);
        setSurveyNumber('');
        setNaStatus('Agricultural');
        setCamPerSqFt(15);
        setIsPublicHidden(false);
        setItemPhotos([]);
        setFloorPlanUrl('');
        setVideoWalkthroughUrl('');
        setVirtualTour360Url('');
        setArchitecturalSpecs([]);
        setPropMapLat('');
        setPropMapLng('');
        setPropProximityMatrix([]);
        setIncludeVastu(false);
        setVastuShowOnPublic(true);
        setClearVastu(false);
      }
    });
    return () => {
      active = false;
    };
  }, [open, scope, isUnitMode, activeCategory, activeFolder, projects, reSettings, editingUnit, editingProperty]);

  const persistItem = async (): Promise<{ savedId: string; toastMessage: string } | null> => {
    if (isUnitMode) {
      const matchedProj =
        projects.find((p) => p.projectCode === projectId || p._id === projectId) || projects[0];
      if (!unitNumber.trim() || !matchedProj) {
        showToast('Unit number and project are required', 'error');
        return null;
      }
      const sqFtFromAgro =
        category === 'Agricultural' && areaUnit !== 'Sq.Ft'
          ? Math.round(
              landAreaValue *
                (areaUnit === 'Acres' ? 43560 : areaUnit === 'Guntha' ? 1089 : 107639)
            )
          : carpetAreaSqFt;
      const effectiveSqFt = Math.max(50, sqFtFromAgro);
      const agreementValue = Math.round(
        effectiveSqFt * (baseRatePerSqFt + Math.max(0, floor - 1) * floorRisePerSqFt) +
          plcCharge +
          carParkingCost
      );
      const resolveCreatedFolderId = (
        targetProjId?: string,
        targetProjCode?: string,
        targetTowerName?: string
      ): string | null => {
        if (activeFolder && activeFolder.kind !== 'collection') {
          const sameProject =
            (!targetProjId && !targetProjCode) ||
            activeFolder.projectId === targetProjId ||
            activeFolder.projectCode === targetProjCode;
          if (sameProject) {
            if (activeFolder.kind === 'project_root' && targetTowerName && directories?.length) {
              const towerSub = directories.find(
                (d) =>
                  d.parentId === activeFolder._id &&
                  d.name.trim().toLowerCase() === targetTowerName.trim().toLowerCase()
              );
              if (towerSub) return towerSub._id;
            }
            return activeFolder._id;
          }
        }
        if (directories?.length) {
          const projectRoot = directories.find(
            (d) =>
              d.kind === 'project_root' &&
              ((targetProjId && d.projectId === targetProjId) ||
                (targetProjCode && d.projectCode === targetProjCode))
          );
          if (projectRoot) {
            if (targetTowerName) {
              const towerDir = directories.find(
                (d) =>
                  d.parentId === projectRoot._id &&
                  d.name.trim().toLowerCase() === targetTowerName.trim().toLowerCase()
              );
              if (towerDir) return towerDir._id;
            }
            return projectRoot._id;
          }
        }
        return null;
      };

      const resolvedTower = tower.trim() || 'Wing A';
      const resolvedFolderId = editingUnit
        ? editingUnit.folderId
        : resolveCreatedFolderId(matchedProj._id, matchedProj.projectCode, resolvedTower);

      const cleanRoomSpecs = architecturalSpecs.filter(
        (s) => s.spaceName.trim() || s.dimensions.trim()
      );
      const hasExistingSyncedVastu = Boolean(
        editingUnit?.vastu && typeof editingUnit.vastu.complianceScore === 'number'
      );
      const payload: Record<string, unknown> = {
        vertical: scope === 'broker' ? 'broker_os' : 'developer_os',
        projectId: scope === 'broker' ? matchedProj._id : matchedProj.projectCode,
        projectName: matchedProj.name,
        projectSlug: matchedProj.slug,
        folderId: resolvedFolderId,
        unitNumber: unitNumber.trim(),
        tower: resolvedTower,
        floor,
        unitType,
        facing,
        carpetAreaSqFt: effectiveSqFt,
        superBuiltUpSqFt: Math.round(effectiveSqFt * (category === 'Agricultural' ? 1 : 1.3)),
        baseRatePerSqFt,
        floorRisePerSqFt,
        plcCharge,
        carParkingCost,
        parkingType,
        parkingSlotsCount,
        circleRatePerSqFt,
        isOcReceived,
        totalAgreementValue: agreementValue,
        currency: editingUnit?.currency || (matchedProj.country === 'AE' ? 'AED' : 'INR'),
        areaUnit,
        landAreaValue: category === 'Agricultural' ? landAreaValue : undefined,
        surveyNumber: category === 'Agricultural' ? surveyNumber.trim() : undefined,
        naStatus: category === 'Agricultural' ? naStatus : undefined,
        camPerSqFt: category === 'Corporate' ? camPerSqFt : undefined,
        monthlyLeaseRent: category === 'Corporate' ? monthlyLeaseRent : undefined,
        isPublicHidden,
        assets: {
          heroImage: itemPhotos[0] || '',
          galleryImages: itemPhotos.length > 1 ? itemPhotos.slice(1) : [],
          floorPlanUrl: floorPlanUrl.trim(),
          interiorRenders: editingUnit?.assets?.interiorRenders || [],
          virtualTourUrl: virtualTour360Url.trim() || videoWalkthroughUrl.trim() || undefined,
          architecturalSpecs: cleanRoomSpecs
        }
      };

      if (editingUnit) {
        if (clearVastu && hasExistingSyncedVastu) {
          payload.vastu = null;
        } else if (hasExistingSyncedVastu) {
          payload.vastuShowOnPublic = vastuShowOnPublic;
        }
        await apiClient(`/api/real-estate/inventory/${editingUnit._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        return { savedId: editingUnit._id, toastMessage: `Updated Unit ${unitNumber.trim()}` };
      } else {
        const created = await apiClient<{ success: boolean; unit?: RealEstateUnit }>(
          '/api/real-estate/inventory',
          {
            method: 'POST',
            body: JSON.stringify(payload)
          }
        );
        const createdId = created?.unit?._id || '';
        if (activeFolder?.kind === 'collection' && createdId) {
          await apiClient(`/api/real-estate/directories/${activeFolder._id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              linkedUnitIds: Array.from(
                new Set([...(activeFolder.linkedUnitIds || []), createdId])
              )
            })
          });
        }
        return { savedId: createdId, toastMessage: `Added Unit ${unitNumber.trim()}` };
      }
    } else {
      if (!propTitle.trim() || !propCommunity.trim()) {
        showToast('Title and locality are required', 'error');
        return null;
      }
      const sqFtFromAgro =
        category === 'Agricultural' && areaUnit !== 'Sq.Ft'
          ? Math.round(
              landAreaValue *
                (areaUnit === 'Acres' ? 43560 : areaUnit === 'Guntha' ? 1089 : 107639)
            )
          : carpetAreaSqFt;
      const resolvedPropFolderId = editingProperty
        ? editingProperty.folderId
        : activeFolder && activeFolder.kind !== 'collection'
          ? activeFolder._id
          : null;
      const parsedLat = propMapLat.trim() ? Number(propMapLat.trim()) : NaN;
      const parsedLng = propMapLng.trim() ? Number(propMapLng.trim()) : NaN;
      const hasPropCoords = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
      const cleanPropLandmarks = propProximityMatrix.filter(
        (item) => item.name.trim() && item.distance.trim()
      );
      const cleanPropSpecs = architecturalSpecs.filter(
        (s) => s.spaceName.trim() || s.dimensions.trim()
      );
      const hasExistingSyncedVastu = Boolean(
        editingProperty?.vastu && typeof editingProperty.vastu.complianceScore === 'number'
      );
      const payload: Record<string, unknown> = {
        title: propTitle.trim(),
        propertyCode:
          editingProperty?.propertyCode || `PROP-${Math.floor(1000 + Math.random() * 8999)}`,
        folderId: resolvedPropFolderId,
        category,
        country: editingProperty?.country === 'AE' ? 'AE' : 'IN',
        city: propCity.trim() || 'Mumbai',
        community: propCommunity.trim(),
        address: propAddress.trim() || `${propCommunity.trim()}, ${propCity.trim() || 'Mumbai'}`,
        propertyType: propType,
        listingType: propListingType,
        inventoryCategory: propCategory,
        bedrooms: category === 'Residential' ? propBedrooms : 0,
        bathrooms: category === 'Residential' ? Math.max(1, propBedrooms) : 1,
        builtUpAreaSqFt: Math.max(100, sqFtFromAgro),
        carpetAreaSqFt: Math.max(100, sqFtFromAgro),
        price: Math.max(10000, propPrice),
        pricePerSqFt: Math.round(propPrice / Math.max(1, sqFtFromAgro)),
        currency: editingProperty?.currency || (editingProperty?.country === 'AE' ? 'AED' : 'INR'),
        parkingType,
        parkingSlotsCount,
        circleRatePerSqFt,
        isOcReceived,
        areaUnit,
        landAreaValue: category === 'Agricultural' ? landAreaValue : undefined,
        surveyNumber: category === 'Agricultural' ? surveyNumber.trim() : undefined,
        naStatus: category === 'Agricultural' ? naStatus : undefined,
        camPerSqFt: category === 'Corporate' ? camPerSqFt : undefined,
        images: itemPhotos,
        floorPlanUrl: floorPlanUrl.trim() || undefined,
        videoWalkthroughUrl: videoWalkthroughUrl.trim() || undefined,
        virtualTour360Url: virtualTour360Url.trim() || undefined,
        locationCoordinates: hasPropCoords ? { lat: parsedLat, lng: parsedLng } : undefined,
        proximityMatrix: cleanPropLandmarks,
        architecturalSpecs: cleanPropSpecs,
        isPublicHidden
      };

      if (editingProperty) {
        if (clearVastu && hasExistingSyncedVastu) {
          payload.vastu = null;
        } else if (hasExistingSyncedVastu) {
          payload.vastuShowOnPublic = vastuShowOnPublic;
        }
        await apiClient(`/api/real-estate/properties/${editingProperty._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        return {
          savedId: editingProperty._id,
          toastMessage: `Updated property "${propTitle.trim()}"`
        };
      } else {
        const created = await apiClient<{ success: boolean; property?: RealEstateProperty }>(
          '/api/real-estate/properties',
          {
            method: 'POST',
            body: JSON.stringify(payload)
          }
        );
        const createdId = created?.property?._id || '';
        if (activeFolder?.kind === 'collection' && createdId) {
          await apiClient(`/api/real-estate/directories/${activeFolder._id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              linkedPropertyIds: Array.from(
                new Set([...(activeFolder.linkedPropertyIds || []), createdId])
              )
            })
          });
        }
        return {
          savedId: createdId,
          toastMessage: `Added property "${propTitle.trim()}"`
        };
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await persistItem();
      if (!res) return;
      showToast(res.toastMessage);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save record'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndLaunchVastu = async () => {
    try {
      setLaunchingVastu(true);
      const res = await persistItem();
      if (!res?.savedId) return;
      await onSaved();
      onClose();
      const verticalParam = scope === 'developer' ? 'developer_os' : 'broker_os';
      const subtabParam = scope === 'developer' ? 'projects' : 'properties';
      const retParams = new URLSearchParams();
      retParams.set('vertical', verticalParam);
      retParams.set('tab', verticalParam);
      retParams.set('subtab', subtabParam);
      if (activeFolder?._id) retParams.set('folderId', activeFolder._id);
      if (isUnitMode) retParams.set('reopenUnitId', res.savedId);
      else retParams.set('reopenPropId', res.savedId);
      const returnTo = `/?${retParams.toString()}`;

      const studioBase = scope === 'broker' ? '/broker/vastu' : '/developer/vastu';
      const entityParam = isUnitMode
        ? `unitId=${encodeURIComponent(res.savedId)}`
        : `propertyId=${encodeURIComponent(res.savedId)}`;
      const targetUrl = `${studioBase}?mode=analysis&${entityParam}&autoload=1&returnTo=${encodeURIComponent(returnTo)}`;
      router.push(targetUrl);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save and open Vastu Studio'), 'error');
    } finally {
      setLaunchingVastu(false);
    }
  };

  const devTypeList =
    category === 'Corporate'
      ? [...CORPORATE_UNIT_TYPES]
      : category === 'Agricultural'
      ? [...AGRO_UNIT_TYPES]
      : Array.from(new Set([...RESIDENTIAL_UNIT_TYPES, ...(reSettings?.taxonomyConfig?.customUnitTypes || [])]));

  const brokerTypeList =
    category === 'Corporate'
      ? [...CORPORATE_PROP_TYPES]
      : category === 'Agricultural'
      ? [...AGRO_PROP_TYPES]
      : [...RESIDENTIAL_PROP_TYPES];

  const activeExistingVastu =
    !clearVastu
      ? (isUnitMode ? editingUnit?.vastu : editingProperty?.vastu)
      : undefined;
  const hasComputedVastu = Boolean(
    activeExistingVastu && typeof activeExistingVastu.complianceScore === 'number'
  );

  const floorPlanVastuSlot = (
    <div className="mt-2.5 p-3.5 rounded-xl bg-white dark:bg-[#18181D] border border-slate-200/80 dark:border-white/10 space-y-2.5">
      {hasComputedVastu && activeExistingVastu ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Vastu Score: {activeExistingVastu.complianceScore}/100</span>
                  {activeExistingVastu.grade && (
                    <span className="font-normal text-slate-500 dark:text-zinc-400">
                      {activeExistingVastu.grade}
                    </span>
                  )}
                </div>
                {(activeExistingVastu.entranceFacing || activeExistingVastu.kitchenPlacement) && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                    {[
                      activeExistingVastu.entranceFacing,
                      activeExistingVastu.kitchenPlacement
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={saving || launchingVastu}
                onClick={() => void handleSaveAndLaunchVastu()}
                className={RE_BTN_SECONDARY}
              >
                <span>{launchingVastu ? 'Opening Studio...' : 'Re-audit Floor Plan'}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearVastu(true);
                  setIncludeVastu(false);
                }}
                className="px-2.5 min-h-[30px] rounded-lg text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={vastuShowOnPublic}
              onChange={(e) => setVastuShowOnPublic(e.target.checked)}
              className="w-3.5 h-3.5 rounded"
            />
            <span>Show Vastu score on public listing link</span>
          </label>
        </>
      ) : (
        <>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeVastu}
              onChange={(e) => {
                setIncludeVastu(e.target.checked);
                if (e.target.checked) setClearVastu(false);
              }}
              className="w-4 h-4 rounded mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                Add Vastu Score from Floor Plan (Optional)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block mt-0.5">
                {includeVastu
                  ? 'Saves this listing, opens Vastu Studio with your blueprint to calculate real geometry, and returns here with the score.'
                  : 'Leave unchecked to omit Vastu from the public listing link.'}
              </span>
            </div>
          </label>

          {includeVastu && (
            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                disabled={saving || launchingVastu}
                onClick={() => void handleSaveAndLaunchVastu()}
                className={RE_BTN_PRIMARY}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>
                  {launchingVastu ? 'Opening Vastu Studio...' : 'Save & Analyze in Vastu Studio'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={
        isUnitMode
          ? editingUnit
            ? `Edit Unit ${editingUnit.unitNumber}`
            : `Add ${category} Unit`
          : editingProperty
          ? `Edit Property: ${editingProperty.title}`
          : `New ${category} Property`
      }
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>
            Cancel
          </button>
          <button type="submit" form="explorer-item-form" disabled={saving} className={RE_BTN_PRIMARY}>
            {saving ? 'Saving' : 'Save Item'}
          </button>
        </>
      }
    >
      <form id="explorer-item-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-2">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                if (isUnitMode) {
                  setUnitType(
                    cat === 'Corporate'
                      ? 'Office Suite'
                      : cat === 'Agricultural'
                      ? 'Agricultural Land'
                      : '3BHK'
                  );
                } else {
                  setPropType(
                    cat === 'Corporate'
                      ? 'Office'
                      : cat === 'Agricultural'
                      ? 'Agricultural Land'
                      : 'Apartment'
                  );
                }
                setAreaUnit(cat === 'Agricultural' ? 'Acres' : 'Sq.Ft');
              }}
              className={`py-1.5 px-3 rounded-xl border font-semibold cursor-pointer ${
                category === cat
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#1C1C22] text-slate-700 dark:text-zinc-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {isUnitMode ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={RE_LABEL}>Project</label>
                <ReSelect
                  value={projectId || (projects[0] ? (scope === 'broker' ? projects[0]._id : projects[0].projectCode) : '')}
                  onChange={(val) => setProjectId(val)}
                  options={projects.map((p) => ({
                    value: scope === 'broker' ? p._id : p.projectCode,
                    label: p.name
                  }))}
                />
              </div>
              <div>
                <label className={RE_LABEL}>{category === 'Agricultural' ? 'Plot / Gat Code *' : 'Unit Number *'}</label>
                <input type="text" required value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} className={RE_INPUT} />
              </div>
              <div>
                <label className={RE_LABEL}>{category === 'Agricultural' ? 'Zone Folder' : 'Tower / Wing'}</label>
                <input type="text" value={tower} onChange={(e) => setTower(e.target.value)} className={RE_INPUT} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className={RE_LABEL}>Type</label>
                <ReSelect
                  value={unitType}
                  onChange={setUnitType}
                  options={devTypeList.map((t) => ({ value: t, label: t }))}
                />
              </div>
              <div>
                <label className={RE_LABEL}>Floor</label>
                <input type="number" min={0} value={floor} onChange={(e) => setFloor(Number(e.target.value))} className={RE_INPUT} />
              </div>
              <div>
                <label className={RE_LABEL}>Facing</label>
                <ReSelect
                  value={facing}
                  onChange={(val) => setFacing(val as RealEstateUnit['facing'])}
                  options={[
                    { value: 'East', label: 'East' },
                    { value: 'North', label: 'North' },
                    { value: 'West', label: 'West' },
                    { value: 'South', label: 'South' },
                    { value: 'Park Facing', label: 'Park Facing' },
                    { value: 'Garden View', label: 'Garden View' },
                    { value: 'Sea View', label: 'Sea View' },
                    { value: 'Main Road', label: 'Main Road' },
                    { value: 'Open Farm View', label: 'Open Farm View' }
                  ]}
                />
              </div>
              <div>
                <label className={RE_LABEL}>Base Rate / SqFt (₹)</label>
                <input type="number" min={50} value={baseRatePerSqFt} onChange={(e) => setBaseRatePerSqFt(Number(e.target.value))} className={RE_INPUT} />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={RE_LABEL}>Property Title *</label>
                <input type="text" required value={propTitle} onChange={(e) => setPropTitle(e.target.value)} className={RE_INPUT} />
              </div>
              <div>
                <label className={RE_LABEL}>Category Group</label>
                <ReSelect
                  value={propCategory}
                  onChange={(val) => setPropCategory(val as typeof propCategory)}
                  options={[
                    { value: 'Resale Direct', label: 'Resale Direct' },
                    { value: 'Primary Developer', label: 'Primary Developer' },
                    { value: 'Rental', label: 'Rental' },
                    { value: 'Co-Broking Network', label: 'Co-Broking Network' }
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={RE_LABEL}>Property Type</label>
                <ReSelect
                  value={propType}
                  onChange={setPropType}
                  options={brokerTypeList.map((t) => ({ value: t, label: t }))}
                />
              </div>
              <div>
                <label className={RE_LABEL}>Locality / Micro-market *</label>
                <input type="text" required value={propCommunity} onChange={(e) => setPropCommunity(e.target.value)} className={RE_INPUT} />
              </div>
              <div>
                <label className={RE_LABEL}>City *</label>
                <input type="text" required value={propCity} onChange={(e) => setPropCity(e.target.value)} className={RE_INPUT} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className={RE_LABEL}>Price (₹)</label>
                <input type="number" min={10000} value={propPrice} onChange={(e) => setPropPrice(Number(e.target.value))} className={RE_INPUT} />
              </div>
              <div>
                <label className={RE_LABEL}>Listing Intent</label>
                <ReSelect
                  value={propListingType}
                  onChange={(val) => setPropListingType(val as typeof propListingType)}
                  options={[
                    { value: 'Sale', label: 'Sale' },
                    { value: 'Rent', label: 'Rent' },
                    { value: 'Off-Plan', label: 'New Launch' }
                  ]}
                />
              </div>
              {category === 'Residential' && (
                <div>
                  <label className={RE_LABEL}>Bedrooms</label>
                  <input type="number" min={0} max={20} value={propBedrooms} onChange={(e) => setPropBedrooms(Number(e.target.value))} className={RE_INPUT} />
                </div>
              )}
            </div>
          </>
        )}

        {/* Adaptive Area & Valuation Row */}
        {category === 'Agricultural' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <label className={RE_LABEL}>Land Area</label>
              <input type="number" step={0.1} min={0.1} value={landAreaValue} onChange={(e) => setLandAreaValue(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Area Unit</label>
              <ReSelect
                value={areaUnit}
                onChange={(val) => setAreaUnit(val as AreaMeasureUnit)}
                options={[
                  { value: 'Acres', label: 'Acres' },
                  { value: 'Guntha', label: 'Guntha' },
                  { value: 'Hectare', label: 'Hectare' },
                  { value: 'Sq.Ft', label: 'Sq.Ft' }
                ]}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Survey / Gat No.</label>
              <input type="text" placeholder="Gat 88/2" value={surveyNumber} onChange={(e) => setSurveyNumber(e.target.value)} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>NA Status</label>
              <ReSelect
                value={naStatus}
                onChange={(val) => setNaStatus(val as NaStatus)}
                options={[
                  { value: 'Agricultural', label: 'Agricultural' },
                  { value: 'NA Applied', label: 'NA Applied' },
                  { value: 'NA Approved', label: 'NA Approved' }
                ]}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Carpet Sq.Ft</label>
              <input type="number" min={50} value={carpetAreaSqFt} onChange={(e) => setCarpetAreaSqFt(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Parking Type</label>
              <ReSelect
                value={parkingType}
                onChange={(val) => setParkingType(val as ParkingType)}
                options={['Stilt', 'Basement', 'Podium', 'MLCP', 'Tower Parking', 'Open', 'None'].map((p) => ({
                  value: p,
                  label: p
                }))}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Circle Rate / SqFt (₹)</label>
              <input type="number" min={0} value={circleRatePerSqFt} onChange={(e) => setCircleRatePerSqFt(Number(e.target.value))} className={RE_INPUT} />
            </div>
            {category === 'Corporate' ? (
              <div>
                <label className={RE_LABEL}>CAM / SqFt (₹)</label>
                <input type="number" min={0} value={camPerSqFt} onChange={(e) => setCamPerSqFt(Number(e.target.value))} className={RE_INPUT} />
              </div>
            ) : (
              <div>
                <label className={RE_LABEL}>Parking Slots</label>
                <input type="number" min={0} max={10} value={parkingSlotsCount} onChange={(e) => setParkingSlotsCount(Number(e.target.value))} className={RE_INPUT} />
              </div>
            )}
          </div>
        )}

        <MediaAssetEditor
          photos={itemPhotos}
          onPhotosChange={setItemPhotos}
          floorPlanUrl={floorPlanUrl}
          onFloorPlanChange={setFloorPlanUrl}
          videoWalkthroughUrl={!isUnitMode ? videoWalkthroughUrl : undefined}
          onVideoWalkthroughChange={!isUnitMode ? setVideoWalkthroughUrl : undefined}
          virtualTour360Url={virtualTour360Url}
          onVirtualTour360Change={setVirtualTour360Url}
          lat={!isUnitMode ? propMapLat : undefined}
          lng={!isUnitMode ? propMapLng : undefined}
          onCoordsChange={
            !isUnitMode
              ? (nextLat, nextLng) => {
                  setPropMapLat(nextLat);
                  setPropMapLng(nextLng);
                }
              : undefined
          }
          proximityMatrix={!isUnitMode ? propProximityMatrix : undefined}
          onProximityChange={!isUnitMode ? setPropProximityMatrix : undefined}
          architecturalSpecs={architecturalSpecs}
          onArchitecturalSpecsChange={setArchitecturalSpecs}
          showFloorPlan
          showVideoAnd360
          showLocationAndLandmarks={!isUnitMode}
          showRoomSpecs
          vastuSlot={floorPlanVastuSlot}
          onUploadError={(msg) => showToast(msg, 'error')}
        />

        <div className="flex flex-wrap items-center gap-5 pt-1">
          {category !== 'Agricultural' && (
            <div
              onClick={() => setIsOcReceived(!isOcReceived)}
              className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer select-none"
            >
              <TahoeSwitch
                checked={isOcReceived}
                onChange={setIsOcReceived}
                label="OC Received (0% GST)"
                size="mini"
              />
              <span>OC Received (0% GST)</span>
            </div>
          )}
          <div
            onClick={() => setIsPublicHidden(!isPublicHidden)}
            className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer select-none"
          >
            <TahoeSwitch
              checked={isPublicHidden}
              onChange={setIsPublicHidden}
              label="Hide from public share links"
              size="mini"
            />
            <span>Hide from public share links</span>
          </div>
        </div>
      </form>
    </ReModal>
  );
};

// ── 4. Move Items Modal ───────────────────────────────────────────────────────

export const MoveItemsModal: React.FC<{
  open: boolean;
  directories: RealEstateDirectory[];
  selectedFolderIds: string[];
  selectedUnitIds: string[];
  selectedPropertyIds: string[];
  onClose: () => void;
  onMoved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  open,
  directories,
  selectedFolderIds,
  selectedUnitIds,
  selectedPropertyIds,
  onClose,
  onMoved,
  showToast
}) => {
  const [targetFolderId, setTargetFolderId] = useState<string>('__root__');
  const [moving, setMoving] = useState(false);

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setTargetFolderId('__root__');
    });
    return () => {
      active = false;
    };
  }, [open, selectedFolderIds]);

  const byParent = new Map<string, RealEstateDirectory[]>();
  const dirById = new Map<string, RealEstateDirectory>();
  for (const d of directories) {
    dirById.set(d._id, d);
    const parentKey = d.parentId ? String(d.parentId) : '__root__';
    const siblings = byParent.get(parentKey) || [];
    siblings.push(d);
    byParent.set(parentKey, siblings);
  }

  // Exclude selected folders and all of their descendants to prevent cycles
  const excludeSet = new Set(selectedFolderIds);
  const queue = [...selectedFolderIds];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const child of byParent.get(curr) || []) {
      if (!excludeSet.has(child._id)) {
        excludeSet.add(child._id);
        queue.push(child._id);
      }
    }
  }

  const formatDirOptionLabel = (dir: RealEstateDirectory): string => {
    const chain: string[] = [dir.name];
    let cursor = dir.parentId ? dirById.get(String(dir.parentId)) : undefined;
    const seen = new Set<string>([dir._id]);
    while (cursor && !seen.has(cursor._id)) {
      seen.add(cursor._id);
      chain.unshift(cursor.name);
      cursor = cursor.parentId ? dirById.get(String(cursor.parentId)) : undefined;
    }
    const pathText = chain.join(' / ');
    return dir.kind === 'collection'
      ? `${pathText} · Shortlist (${dir.category})`
      : `${pathText} (${dir.category})`;
  };

  const options = [
    { value: '__root__', label: 'Top Level (All Projects / Root)' },
    ...directories
      .filter((d) => !excludeSet.has(d._id) && !(selectedFolderIds.length > 0 && d.kind === 'collection'))
      .map((d) => ({ value: d._id, label: formatDirOptionLabel(d) }))
  ];

  const handleMove = async () => {
    try {
      setMoving(true);
      await apiClient('/api/real-estate/directories/move', {
        method: 'PATCH',
        body: JSON.stringify({
          folderIds: selectedFolderIds,
          unitIds: selectedUnitIds,
          propertyIds: selectedPropertyIds,
          targetFolderId: targetFolderId === '__root__' ? null : targetFolderId
        })
      });
      showToast('Moved selection');
      await onMoved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Move rejected'), 'error');
    } finally {
      setMoving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title="Move to Folder"
      maxWidthClass="max-w-md"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>Cancel</button>
          <button type="button" disabled={moving} onClick={handleMove} className={RE_BTN_PRIMARY}>
            {moving ? 'Moving' : 'Move Here'}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <label className={RE_LABEL}>Destination Folder</label>
        <ReSelect value={targetFolderId} onChange={setTargetFolderId} options={options} searchable />
      </div>
    </ReModal>
  );
};

// ── 5. Unit Cost Sheet Modal ──────────────────────────────────────────────────

export const UnitCostSheetModal: React.FC<{
  unit: RealEstateUnit | null;
  projects: RealEstateProject[];
  reSettings: RealEstateSettings | null;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ unit, projects, reSettings, onClose, showToast }) => {
  const [costSheet, setCostSheet] = useState<CostSheetBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [statePreset, setStatePreset] = useState<IndianStateTaxPresetCode>('MH');
  const [circleRate, setCircleRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [isOc, setIsOc] = useState(false);
  const [isAffordable, setIsAffordable] = useState(false);
  const [isCommercial, setIsCommercial] = useState(false);
  const [femaleBuyer, setFemaleBuyer] = useState(false);

  const computeSheet = async (
    u: RealEstateUnit,
    opts?: {
      preset?: IndianStateTaxPresetCode;
      circle?: number;
      disc?: number;
      oc?: boolean;
      affordable?: boolean;
      commercial?: boolean;
      female?: boolean;
    }
  ) => {
    try {
      setLoading(true);
      const prj = projects.find((p) => p.projectCode === u.projectId || p.name === u.projectName);
      const res = await apiClient<{ success: boolean; costSheet: CostSheetBreakdown }>(
        '/api/real-estate/calculate-cost-sheet',
        {
          method: 'POST',
          body: JSON.stringify({
            projectId: prj?._id,
            unitNumber: u.unitNumber,
            projectName: u.projectName,
            tower: u.tower,
            floor: u.floor,
            carpetAreaSqFt: u.carpetAreaSqFt,
            baseRatePerSqFt: u.baseRatePerSqFt,
            floorRisePerSqFt: u.floorRisePerSqFt,
            plcCharge: u.plcCharge,
            carParkingCost: u.carParkingCost,
            parkingType: u.parkingType || 'Stilt',
            parkingSlotsCount: u.parkingSlotsCount ?? 1,
            discountAmount: opts?.disc ?? discount,
            statePreset: opts?.preset ?? statePreset,
            circleRatePerSqFt: opts?.circle ?? circleRate,
            isOcReceived: opts?.oc ?? isOc,
            isAffordable: opts?.affordable ?? isAffordable,
            isCommercial: opts?.commercial ?? isCommercial,
            femaleBuyer: opts?.female ?? femaleBuyer
          })
        }
      );
      if (res?.costSheet) setCostSheet(res.costSheet);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to compute cost sheet'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!unit) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const prj = projects.find((p) => p.projectCode === unit.projectId || p.name === unit.projectName);
      const initPreset = (prj?.taxOverrides?.statePreset as IndianStateTaxPresetCode) || reSettings?.taxProfile?.activeStatePreset || 'MH';
      const initCircle = unit.circleRatePerSqFt || prj?.taxOverrides?.circleRatePerSqFt || reSettings?.taxProfile?.defaultCircleRatePerSqFt || 0;
      const initOc = Boolean(unit.isOcReceived || prj?.statutoryApprovals?.ocVerified || prj?.status === 'Ready to Move');
      const initCommercial = CORPORATE_UNIT_TYPES.includes(unit.unitType as never);
      setStatePreset(initPreset);
      setCircleRate(initCircle);
      setIsOc(initOc);
      setIsCommercial(initCommercial);
      setIsAffordable(false);
      setFemaleBuyer(false);
      setDiscount(0);
      void computeSheet(unit, {
        preset: initPreset,
        circle: initCircle,
        disc: 0,
        oc: initOc,
        affordable: false,
        commercial: initCommercial,
        female: false
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit]);

  const handlePrint = () => {
    if (!costSheet) return;
    const ok = openPrintableHtml(
      `Cost Sheet: Unit ${costSheet.unitNumber}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">India Unit Cost Sheet</div>
          <div class="doc-sub">${escapeHtml(costSheet.projectName)} · ${escapeHtml(costSheet.tower)} · Unit ${escapeHtml(costSheet.unitNumber)}</div>
        </div>
        <div class="doc-meta"><div>Area: <strong>${escapeHtml(costSheet.carpetAreaSqFt)} Sq.Ft</strong></div></div>
      </div>
      <table>
        <thead><tr><th>Line Item</th><th class="text-right">Amount (${escapeHtml(costSheet.currency)})</th></tr></thead>
        <tbody>
          <tr><td>Base Consideration</td><td class="text-right">${escapeHtml(formatMoney(costSheet.basePrice, costSheet.currency))}</td></tr>
          <tr><td>Floor Rise</td><td class="text-right">${escapeHtml(formatMoney(costSheet.floorRise, costSheet.currency))}</td></tr>
          <tr><td>PLC &amp; Parking</td><td class="text-right">${escapeHtml(formatMoney(costSheet.plcCharge + costSheet.carParkingCost, costSheet.currency))}</td></tr>
          <tr><td><strong>Net Agreement Value</strong></td><td class="text-right"><strong>${escapeHtml(formatMoney(costSheet.netAgreementValue, costSheet.currency))}</strong></td></tr>
          ${costSheet.statutoryCharges.map((c) => `<tr><td>${escapeHtml(c.label)}</td><td class="text-right">${escapeHtml(formatMoney(c.amount, costSheet.currency))}</td></tr>`).join('')}
          ${costSheet.otherCharges.map((c) => `<tr><td>${escapeHtml(c.label)}</td><td class="text-right">${escapeHtml(formatMoney(c.amount, costSheet.currency))}</td></tr>`).join('')}
          <tr class="total-row"><td>Grand Total</td><td class="text-right">${escapeHtml(formatMoney(costSheet.grandTotal, costSheet.currency))}</td></tr>
        </tbody>
      </table>`
    );
    if (!ok) showToast('Allow popups to print cost sheet', 'info');
  };

  return (
    <ReModal
      open={Boolean(unit)}
      onClose={onClose}
      title={`Cost Sheet: Unit ${unit?.unitNumber || ''}`}
      subtitle={unit ? `${unit.projectName} · ${unit.tower} · Floor ${unit.floor}` : undefined}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>Close</button>
          <button type="button" onClick={handlePrint} disabled={!costSheet} className={RE_BTN_PRIMARY}>
            <Printer className="w-3.5 h-3.5" /> Print Cost Sheet
          </button>
        </>
      }
    >
      {unit && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06]">
            <div>
              <label className={RE_LABEL}>State Tax Preset</label>
              <ReSelect
                value={statePreset}
                onChange={(val) => {
                  const p = val as IndianStateTaxPresetCode;
                  setStatePreset(p);
                  void computeSheet(unit, { preset: p });
                }}
                options={[
                  { value: 'MH', label: 'Maharashtra (MH)' },
                  { value: 'KA', label: 'Karnataka (KA)' },
                  { value: 'DL', label: 'Delhi NCR (DL)' },
                  { value: 'HR', label: 'Haryana (HR)' },
                  { value: 'UP', label: 'Uttar Pradesh (UP)' },
                  { value: 'GJ', label: 'Gujarat (GJ)' },
                  { value: 'TN', label: 'Tamil Nadu (TN)' },
                  { value: 'KL', label: 'Kerala (KL)' }
                ]}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Circle Rate / SqFt (₹)</label>
              <input type="number" min={0} value={circleRate} onChange={(e) => setCircleRate(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Waiver (₹)</label>
              <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className={RE_INPUT} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isOc}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIsOc(next);
                    void computeSheet(unit, { oc: next });
                  }}
                />
                <span>OC Ready (0% GST)</span>
              </label>
              <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={femaleBuyer}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setFemaleBuyer(next);
                    void computeSheet(unit, { female: next });
                  }}
                />
                <span>Female Rebate</span>
              </label>
              <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCommercial}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIsCommercial(next);
                    void computeSheet(unit, { commercial: next });
                  }}
                />
                <span>Commercial (12% GST)</span>
              </label>
            </div>
            <button type="button" disabled={loading} onClick={() => void computeSheet(unit)} className={RE_BTN_SECONDARY}>
              {loading ? 'Calculating' : 'Recalculate'}
            </button>
          </div>

          {costSheet && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Net Agreement Value</span>
                <span className="font-bold">{formatMoney(costSheet.netAgreementValue, costSheet.currency)}</span>
              </div>
              {(costSheet.circleRateFloor || 0) > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>Circle Rate Valuation</span>
                  <span>{formatMoney(costSheet.circleRateFloor || 0, costSheet.currency)}</span>
                </div>
              )}
              {[...costSheet.statutoryCharges, ...costSheet.otherCharges].map((c, i) => (
                <div key={i} className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>{c.label}</span>
                  <span>{formatMoney(c.amount, costSheet.currency)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-sm font-bold text-slate-900 dark:text-white">
                <span>All-Inclusive Total</span>
                <span>{formatMoney(costSheet.grandTotal, costSheet.currency)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </ReModal>
  );
};

// ── 6. Unit Status / Hold Lock Modal ──────────────────────────────────────────

export const UnitHoldStatusModal: React.FC<{
  unit: RealEstateUnit | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ unit, onClose, onUpdated, showToast }) => {
  const [nextStatus, setNextStatus] = useState<UnitStatus>('Held');
  const [buyerName, setBuyerName] = useState('');
  const [agentName, setAgentName] = useState('Aarav Mehta');
  const [holdMinutes, setHoldMinutes] = useState(120);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!unit) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setNextStatus(unit.status === 'Available' ? 'Held' : 'Available');
      setBuyerName(unit.heldByBuyerName || '');
      setAgentName(unit.heldByAgentName || 'Aarav Mehta');
      setHoldMinutes(120);
    });
    return () => {
      active = false;
    };
  }, [unit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit) return;
    try {
      setSaving(true);
      await apiClient(`/api/real-estate/inventory/${unit._id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: nextStatus,
          buyerName: buyerName.trim() || 'Walk-in Buyer',
          agentName: agentName.trim() || 'Sales Desk',
          holdDurationMinutes: holdMinutes
        })
      });
      showToast(`Unit ${unit.unitNumber} set to ${nextStatus}`);
      await onUpdated();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update status'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={Boolean(unit)}
      onClose={onClose}
      title={`Status & Hold Lock: Unit ${unit?.unitNumber || ''}`}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>Cancel</button>
          <button type="submit" form="explorer-hold-form" disabled={saving} className={RE_BTN_PRIMARY}>
            {saving ? 'Updating' : 'Apply Status'}
          </button>
        </>
      }
    >
      <form id="explorer-hold-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className={RE_LABEL}>Status</label>
          <ReSelect
            value={nextStatus}
            onChange={(val) => setNextStatus(val as UnitStatus)}
            options={[
              { value: 'Available', label: 'Available' },
              { value: 'Held', label: 'Held (Timed Hold Lock)' },
              { value: 'Reserved', label: 'Reserved' },
              { value: 'Booked', label: 'Booked' },
              { value: 'Sold', label: 'Sold' }
            ]}
          />
        </div>
        {nextStatus !== 'Available' && (
          <>
            <div>
              <label className={RE_LABEL}>Buyer Name</label>
              <input type="text" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className={RE_INPUT} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={RE_LABEL}>Sales Agent</label>
                <input type="text" value={agentName} onChange={(e) => setAgentName(e.target.value)} className={RE_INPUT} />
              </div>
              {nextStatus === 'Held' && (
                <div>
                  <label className={RE_LABEL}>Hold Minutes</label>
                  <input type="number" min={5} max={10080} value={holdMinutes} onChange={(e) => setHoldMinutes(Number(e.target.value))} className={RE_INPUT} />
                </div>
              )}
            </div>
          </>
        )}
      </form>
    </ReModal>
  );
};

// ── 7. Project Feasibility Simulator Modal ────────────────────────────────────

export const FeasibilityModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [plotArea, setPlotArea] = useState(3000);
  const [fsi, setFsi] = useState(3.0);
  const [sellingRate, setSellingRate] = useState(25000);
  const [constRate, setConstRate] = useState(4500);
  const [loadingPct, setLoadingPct] = useState(25);
  const [result, setResult] = useState<{
    saleableAreaSqFt: number;
    grossDevelopmentValue: number;
    totalDevelopmentCost: number;
    projectedProfit: number;
    profitMarginPct: number;
  } | null>(null);
  const [calculating, setCalculating] = useState(false);

  const runCalc = async () => {
    try {
      setCalculating(true);
      const res = await apiClient<{ success: boolean; calculation: typeof result }>(
        '/api/real-estate/calculate-feasibility',
        {
          method: 'POST',
          body: JSON.stringify({
            plotAreaSqMtrs: plotArea,
            permissibleFSI: fsi,
            avgSellingRatePerSqFt: sellingRate,
            constructionCostPerSqFt: constRate,
            loadingPercent: loadingPct
          })
        }
      );
      if (res?.calculation) setResult(res.calculation);
    } finally {
      setCalculating(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void runCalc();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title="Project Feasibility Calculator"
      subtitle="Estimate buildable area, revenue and margin before launch"
      maxWidthClass="max-w-lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={RE_BTN_SECONDARY}>Close</button>
          <button type="button" disabled={calculating} onClick={runCalc} className={RE_BTN_PRIMARY}>
            {calculating ? 'Calculating' : 'Recalculate'}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={RE_LABEL}>Plot Area (Sq. Meters)</label>
            <input type="number" min={50} value={plotArea} onChange={(e) => setPlotArea(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Permissible FSI</label>
            <input type="number" step={0.1} min={0.2} value={fsi} onChange={(e) => setFsi(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Avg Selling Rate (₹/SqFt)</label>
            <input type="number" min={100} value={sellingRate} onChange={(e) => setSellingRate(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Build Cost (₹/SqFt)</label>
            <input type="number" min={100} value={constRate} onChange={(e) => setConstRate(Number(e.target.value))} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Loading Margin (%)</label>
            <input type="number" min={0} max={60} value={loadingPct} onChange={(e) => setLoadingPct(Number(e.target.value))} className={RE_INPUT} />
          </div>
        </div>

        {result && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.08] space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Saleable Area</span>
              <span className="font-semibold">{result.saleableAreaSqFt.toLocaleString('en-IN')} Sq.Ft</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Projected Revenue</span>
              <span className="font-semibold">{formatCompactMoney(result.grossDevelopmentValue, 'INR')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Projected Net Profit</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {formatCompactMoney(result.projectedProfit, 'INR')} ({result.profitMarginPct}%)
              </span>
            </div>
          </div>
        )}
      </div>
    </ReModal>
  );
};
