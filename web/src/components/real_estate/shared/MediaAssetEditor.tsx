'use client';

import React, { useRef, useState } from 'react';
import {
  Camera,
  Film,
  Layers,
  MapPin,
  Plus,
  Trash2,
  Upload
} from 'lucide-react';
import { getAuthToken, getStoredTenantId } from '@/lib/api';
import { IArchitecturalSpec, IProximityItem } from '@/types/realEstate';
import { RE_BTN_SECONDARY, RE_INPUT } from './RealEstatePrimitives';

type LandmarkCategory = IProximityItem['category'];

const LANDMARK_CATEGORIES: LandmarkCategory[] = [
  'Transit',
  'Airport',
  'Highway',
  'Education',
  'Healthcare',
  'Business',
  'Leisure'
];

interface MediaAssetEditorProps {
  photos: string[];
  onPhotosChange: (next: string[]) => void;
  floorPlanUrl?: string;
  onFloorPlanChange?: (next: string) => void;
  videoWalkthroughUrl?: string;
  onVideoWalkthroughChange?: (next: string) => void;
  virtualTour360Url?: string;
  onVirtualTour360Change?: (next: string) => void;
  lat?: string;
  lng?: string;
  onCoordsChange?: (lat: string, lng: string) => void;
  proximityMatrix?: IProximityItem[];
  onProximityChange?: (next: IProximityItem[]) => void;
  architecturalSpecs?: IArchitecturalSpec[];
  onArchitecturalSpecsChange?: (next: IArchitecturalSpec[]) => void;
  showFloorPlan?: boolean;
  showVideoAnd360?: boolean;
  showLocationAndLandmarks?: boolean;
  showRoomSpecs?: boolean;
  vastuSlot?: React.ReactNode;
  onUploadError?: (msg: string) => void;
}

const SECTION_LABEL = 'block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1';

export const MediaAssetEditor: React.FC<MediaAssetEditorProps> = ({
  photos,
  onPhotosChange,
  floorPlanUrl = '',
  onFloorPlanChange,
  videoWalkthroughUrl = '',
  onVideoWalkthroughChange,
  virtualTour360Url = '',
  onVirtualTour360Change,
  lat = '',
  lng = '',
  onCoordsChange,
  proximityMatrix = [],
  onProximityChange,
  architecturalSpecs = [],
  onArchitecturalSpecsChange,
  showFloorPlan = false,
  showVideoAnd360 = true,
  showLocationAndLandmarks = false,
  showRoomSpecs = false,
  vastuSlot,
  onUploadError
}) => {
  const [activeSection, setActiveSection] = useState<'media' | 'map' | 'specs'>('media');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingPlan, setUploadingPlan] = useState(false);

  const photoFileRef = useRef<HTMLInputElement | null>(null);
  const floorPlanFileRef = useRef<HTMLInputElement | null>(null);

  const uploadSingleFile = async (file: File): Promise<string> => {
    const token = await getAuthToken();
    const tenantId = getStoredTenantId();
    const formData = new FormData();
    formData.append('file', file);

    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (tenantId) headers['x-tenant-id'] = tenantId;

    const res = await fetch('/api/real-estate/media/upload', {
      method: 'POST',
      headers,
      body: formData
    });
    const json = await res.json();
    if (!res.ok || !json.success || !json.url) {
      throw new Error(json.error || 'Failed to upload file');
    }
    return String(json.url);
  };

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      setUploadingPhotos(true);
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 10)) {
        const url = await uploadSingleFile(file);
        uploadedUrls.push(url);
      }
      onPhotosChange(Array.from(new Set([...photos, ...uploadedUrls])));
    } catch (err) {
      onUploadError?.(err instanceof Error ? err.message : 'Unable to upload photos');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleFloorPlanFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onFloorPlanChange) return;
    try {
      setUploadingPlan(true);
      const url = await uploadSingleFile(file);
      onFloorPlanChange(url);
    } catch (err) {
      onUploadError?.(err instanceof Error ? err.message : 'Unable to upload floor plan');
    } finally {
      setUploadingPlan(false);
    }
  };

  const handleAddPhotoUrl = () => {
    const clean = photoUrlInput.trim();
    if (!clean) return;
    if (!photos.includes(clean)) {
      onPhotosChange([...photos, clean]);
    }
    setPhotoUrlInput('');
  };

  const makeCoverPhoto = (idx: number) => {
    if (idx <= 0 || idx >= photos.length) return;
    const chosen = photos[idx];
    const rest = photos.filter((_, i) => i !== idx);
    onPhotosChange([chosen, ...rest]);
  };

  const removePhoto = (idx: number) => {
    onPhotosChange(photos.filter((_, i) => i !== idx));
  };

  const tabs: Array<{ id: 'media' | 'map' | 'specs'; label: string }> = [
    { id: 'media', label: 'Photos & Media' },
    ...(showLocationAndLandmarks ? [{ id: 'map' as const, label: 'Map & Landmarks' }] : []),
    ...(showRoomSpecs ? [{ id: 'specs' as const, label: 'Room Specs' }] : [])
  ];

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#111216] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
          Public Showcase Media & Specs
        </span>
        <div className="flex items-center gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                activeSection === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeSection === 'media' && (
        <div className="space-y-3">
          {/* Gallery Photos */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>Gallery Photos ({photos.length})</span>
              </label>
              <div>
                <input
                  ref={photoFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={handlePhotoFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhotos}
                  onClick={() => photoFileRef.current?.click()}
                  className={RE_BTN_SECONDARY}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhotos ? 'Uploading' : 'Upload Photos'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="url"
                placeholder="Or paste photo URL (https://...)"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPhotoUrl();
                  }
                }}
                className={`${RE_INPUT} flex-1`}
              />
              <button type="button" onClick={handleAddPhotoUrl} className={RE_BTN_SECONDARY}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {photos.map((src, idx) => (
                  <div
                    key={`${src}-${idx}`}
                    className="group relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18191F]"
                  >
                    <img src={src} alt={`Asset ${idx + 1}`} className="w-full h-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 p-1 bg-black/65 flex items-center justify-between gap-1 text-[10px] text-white">
                      {idx === 0 ? (
                        <span className="font-medium px-1">Cover</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => makeCoverPhoto(idx)}
                          className="px-1 hover:underline cursor-pointer"
                        >
                          Make Cover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="p-0.5 text-rose-300 hover:text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Floor Plan Blueprint */}
          {showFloorPlan && onFloorPlanChange && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Floor Plan Blueprint</span>
                </label>
                <div>
                  <input
                    ref={floorPlanFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleFloorPlanFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPlan}
                    onClick={() => floorPlanFileRef.current?.click()}
                    className={RE_BTN_SECONDARY}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPlan ? 'Uploading' : 'Upload Blueprint'}</span>
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Floor plan image URL or uploaded path"
                  value={floorPlanUrl}
                  onChange={(e) => onFloorPlanChange(e.target.value)}
                  className={`${RE_INPUT} flex-1`}
                />
                {floorPlanUrl && (
                  <button
                    type="button"
                    onClick={() => onFloorPlanChange('')}
                    className={RE_BTN_SECONDARY}
                  >
                    Clear
                  </button>
                )}
              </div>
              {vastuSlot}
            </div>
          )}

          {/* Video Walkthrough & 360 Tour */}
          {showVideoAnd360 && (onVideoWalkthroughChange || onVirtualTour360Change) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
              {onVideoWalkthroughChange && (
                <div>
                  <label className={`${SECTION_LABEL} flex items-center gap-1.5`}>
                    <Film className="w-3.5 h-3.5" />
                    <span>Walkthrough Video URL (YouTube / MP4)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://youtube.com/watch?v=..."
                    value={videoWalkthroughUrl}
                    onChange={(e) => onVideoWalkthroughChange(e.target.value)}
                    className={RE_INPUT}
                  />
                </div>
              )}
              {onVirtualTour360Change && (
                <div>
                  <label className={`${SECTION_LABEL} flex items-center gap-1.5`}>
                    <Film className="w-3.5 h-3.5" />
                    <span>360° Virtual Tour URL (Matterport / Embed)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://my.matterport.com/show/?m=..."
                    value={virtualTour360Url}
                    onChange={(e) => onVirtualTour360Change(e.target.value)}
                    className={RE_INPUT}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeSection === 'map' && showLocationAndLandmarks && (
        <div className="space-y-3">
          {onCoordsChange && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={SECTION_LABEL}>Map Latitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 19.0176"
                    value={lat}
                    onChange={(e) => onCoordsChange(e.target.value, lng)}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={SECTION_LABEL}>Map Longitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 72.8169"
                    value={lng}
                    onChange={(e) => onCoordsChange(lat, e.target.value)}
                    className={RE_INPUT}
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Leave blank to pin from Locality & City in Google Maps automatically
              </p>
            </div>
          )}

          {onProximityChange && (
            <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Nearest Landmarks ({proximityMatrix.length})</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onProximityChange([
                      ...proximityMatrix,
                      { category: 'Transit', name: '', distance: '' }
                    ])
                  }
                  className={RE_BTN_SECONDARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Landmark</span>
                </button>
              </div>

              {proximityMatrix.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={row.category}
                    onChange={(e) => {
                      const next = [...proximityMatrix];
                      next[idx] = { ...row, category: e.target.value as LandmarkCategory };
                      onProximityChange(next);
                    }}
                    className={`${RE_INPUT} col-span-3`}
                  >
                    {LANDMARK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Landmark name"
                    value={row.name}
                    onChange={(e) => {
                      const next = [...proximityMatrix];
                      next[idx] = { ...row, name: e.target.value };
                      onProximityChange(next);
                    }}
                    className={`${RE_INPUT} col-span-5`}
                  />
                  <input
                    type="text"
                    placeholder="e.g. 1.2 km · 5 mins"
                    value={row.distance}
                    onChange={(e) => {
                      const next = [...proximityMatrix];
                      next[idx] = { ...row, distance: e.target.value };
                      onProximityChange(next);
                    }}
                    className={`${RE_INPUT} col-span-3`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onProximityChange(proximityMatrix.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove landmark"
                    className="col-span-1 p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSection === 'specs' && showRoomSpecs && onArchitecturalSpecsChange && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-200">
              Room & Finish Schedule ({architecturalSpecs.length})
            </label>
            <button
              type="button"
              onClick={() =>
                onArchitecturalSpecsChange([
                  ...architecturalSpecs,
                  { spaceName: '', dimensions: '', flooring: '', fixtures: '' }
                ])
              }
              className={RE_BTN_SECONDARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Room</span>
            </button>
          </div>

          {architecturalSpecs.map((spec, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                placeholder="Space (Living)"
                value={spec.spaceName}
                onChange={(e) => {
                  const next = [...architecturalSpecs];
                  next[idx] = { ...spec, spaceName: e.target.value };
                  onArchitecturalSpecsChange(next);
                }}
                className={`${RE_INPUT} col-span-3`}
              />
              <input
                type="text"
                placeholder="Size (18x12 ft)"
                value={spec.dimensions}
                onChange={(e) => {
                  const next = [...architecturalSpecs];
                  next[idx] = { ...spec, dimensions: e.target.value };
                  onArchitecturalSpecsChange(next);
                }}
                className={`${RE_INPUT} col-span-3`}
              />
              <input
                type="text"
                placeholder="Flooring"
                value={spec.flooring}
                onChange={(e) => {
                  const next = [...architecturalSpecs];
                  next[idx] = { ...spec, flooring: e.target.value };
                  onArchitecturalSpecsChange(next);
                }}
                className={`${RE_INPUT} col-span-3`}
              />
              <input
                type="text"
                placeholder="Fittings"
                value={spec.fixtures || ''}
                onChange={(e) => {
                  const next = [...architecturalSpecs];
                  next[idx] = { ...spec, fixtures: e.target.value };
                  onArchitecturalSpecsChange(next);
                }}
                className={`${RE_INPUT} col-span-2`}
              />
              <button
                type="button"
                onClick={() =>
                  onArchitecturalSpecsChange(architecturalSpecs.filter((_, i) => i !== idx))
                }
                aria-label="Remove room spec"
                className="col-span-1 p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer flex justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
