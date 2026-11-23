'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Folder,
  MapPin,
  MessageCircle,
  Search,
  Share2,
  Sprout,
  X
} from 'lucide-react';
import { PublicDirectoryItem, PublicDirectoryResponse, RealEstateProject } from '@/types/realEstate';
import { PublicAnimatedCheckmark } from './PublicAnimatedCheckmark';
import { FALLBACK_HERO_IMAGE, formatMoneyCompact } from './publicFormatters';
import styles from './publicShowcase.module.css';

interface PublicDirectoryViewProps {
  slugOrToken: string;
  initialSubId?: string;
}

interface DirectoryListingCardProps {
  item: PublicDirectoryItem;
  href: string;
  fallbackCover?: string;
  project?: RealEstateProject | null;
  hidePrice: boolean;
  hideLegalDocs: boolean;
}

const TAB_SPRING = { type: 'spring' as const, stiffness: 500, damping: 36 };

const DirectorySkeleton: React.FC = () => (
  <div className="public-scroll-page min-h-screen bg-white dark:bg-[#0D0D10] font-sans">
    <div className="border-b border-black/[0.06] dark:border-white/[0.08] px-4 sm:px-8 py-3.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`${styles.skeletonPulse} w-9 h-9 rounded-[11px] bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
          <div className="space-y-1.5">
            <div className={`${styles.skeletonPulse} h-4 w-48 rounded bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
            <div className={`${styles.skeletonPulse} h-3 w-32 rounded bg-[#F6F5F2] dark:bg-[#16161B]`} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={`${styles.skeletonPulse} h-9 w-20 rounded-xl bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
          <div className={`${styles.skeletonPulse} h-9 w-40 rounded-xl bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        </div>
      </div>
    </div>

    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      <div className="space-y-2.5">
        <div className={`${styles.skeletonPulse} h-8 w-72 max-w-full rounded-lg bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        <div className={`${styles.skeletonPulse} h-4 w-96 max-w-full rounded bg-[#F6F5F2] dark:bg-[#16161B]`} />
      </div>

      <div className={`${styles.skeletonPulse} h-11 w-full rounded-xl bg-[#F6F5F2] dark:bg-[#16161B]`} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-3">
              <div className={`${styles.skeletonPulse} aspect-[4/3] rounded-[20px] bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
              <div className={`${styles.skeletonPulse} h-4 w-3/4 rounded bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
              <div className={`${styles.skeletonPulse} h-3.5 w-1/2 rounded bg-[#F6F5F2] dark:bg-[#16161B]`} />
            </div>
          ))}
        </div>
        <div className="lg:col-span-4">
          <div className={`${styles.skeletonPulse} h-[340px] rounded-[22px] bg-[#F6F5F2] dark:bg-[#16161B]`} />
        </div>
      </div>
    </div>
  </div>
);

const DirectoryListingCard: React.FC<DirectoryListingCardProps> = ({
  item,
  href,
  fallbackCover,
  project,
  hidePrice,
  hideLegalDocs
}) => {
  const [photoIdx, setPhotoIdx] = useState(0);

  const isUnit = item.itemType === 'unit';
  const u = isUnit ? item.data : null;
  const p = !isUnit ? item.data : null;

  const photos = useMemo(() => {
    const raw = isUnit
      ? [
          u!.assets?.heroImage,
          ...(u!.assets?.galleryImages || []),
          project?.heroImage,
          ...(project?.masterAssets?.sitePhotos || [])
        ]
      : [...(p!.images || [])];
    const clean = Array.from(new Set(raw.filter((src): src is string => Boolean(src && src.trim()))));
    if (clean.length === 0) {
      clean.push(fallbackCover || FALLBACK_HERO_IMAGE);
    }
    return clean;
  }, [isUnit, u, p, project, fallbackCover]);

  const clampedIdx = photoIdx < photos.length ? photoIdx : 0;
  const activePhoto = photos[clampedIdx];

  const title = isUnit ? `Unit ${u!.unitNumber} · ${u!.unitType}` : p!.title;
  const subtitle = isUnit
    ? `${u!.tower} · Floor ${u!.floor} · ${u!.facing}`
    : `${p!.community}, ${p!.city}`;
  const areaText = isUnit
    ? u!.areaUnit && u!.areaUnit !== 'Sq.Ft' && u!.landAreaValue
      ? `${u!.landAreaValue} ${u!.areaUnit}`
      : `${u!.carpetAreaSqFt.toLocaleString('en-IN')} sq.ft carpet`
    : p!.areaUnit && p!.areaUnit !== 'Sq.Ft' && p!.landAreaValue
      ? `${p!.landAreaValue} ${p!.areaUnit}`
      : `${(p!.carpetAreaSqFt || p!.builtUpAreaSqFt).toLocaleString('en-IN')} sq.ft`;
  const metaNotes = [
    isUnit ? u!.status : p!.status,
    areaText,
    !hideLegalDocs && (isUnit ? u!.isOcReceived : p?.isOcReceived) ? 'OC Verified' : null,
    isUnit && u!.surveyNumber ? `Survey ${u!.surveyNumber}` : p?.surveyNumber ? `Survey ${p!.surveyNumber}` : null,
    !hideLegalDocs &&
    (isUnit
      ? u!.vastu?.showOnPublic !== false && typeof u!.vastu?.complianceScore === 'number'
      : p?.vastu?.showOnPublic !== false && typeof p?.vastu?.complianceScore === 'number')
      ? `Vastu ${isUnit ? u!.vastu?.complianceScore : p?.vastu?.complianceScore}%`
      : null
  ]
    .filter(Boolean)
    .join(' · ');

  const rawPrice = isUnit ? u!.totalAgreementValue : p!.price;

  return (
    <motion.div layout="position" transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
      <a href={href} className={`${styles.cardSurface} group block space-y-3`}>
        <div className="relative aspect-[4/3] w-full rounded-[20px] overflow-hidden ring-1 ring-black/[0.07] dark:ring-white/10 bg-[#F6F5F2] dark:bg-[#16161B]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.img
              key={activePhoto}
              src={activePhoto}
              alt={title}
              initial={{ opacity: 0.35 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0.35 }}
              transition={{ duration: 0.16 }}
              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
            />
          </AnimatePresence>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPhotoIdx((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
                }}
                className={`${styles.glassMediaControl} ${styles.hoverRevealControl} absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPhotoIdx((prev) => (prev < photos.length - 1 ? prev + 1 : 0));
                }}
                className={`${styles.glassMediaControl} ${styles.hoverRevealControl} absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {photos.length > 5 && (
                <span
                  aria-hidden="true"
                  className={`${styles.hoverRevealControl} absolute top-3 right-3 px-2 py-0.5 rounded-md bg-black/55 text-white text-[12px] font-medium tabular-nums pointer-events-none`}
                >
                  {clampedIdx + 1}/{photos.length}
                </span>
              )}

              <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1">
                {photos.slice(0, 5).map((_, dotIdx) => {
                  const isDotActive = dotIdx === clampedIdx % Math.min(5, photos.length);
                  return (
                    <button
                      key={dotIdx}
                      type="button"
                      aria-label={`View photo ${dotIdx + 1}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setPhotoIdx(dotIdx);
                      }}
                      className="p-1 cursor-pointer"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all ${
                          isDotActive
                            ? 'w-4 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.35)]'
                            : 'w-1.5 bg-white/65 hover:bg-white/90'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="space-y-1 px-0.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] group-hover:underline truncate">
              {title}
            </h3>
            {!hidePrice && (
              <span className="text-[15.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums shrink-0">
                {formatMoneyCompact(rawPrice, isUnit ? u!.currency : p!.currency)}
              </span>
            )}
          </div>
          <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] truncate">{subtitle}</p>
          <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] truncate">{metaNotes}</p>
          {hidePrice && (
            <p className="text-[13.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] pt-0.5">
              Price on Request
            </p>
          )}
        </div>
      </a>
    </motion.div>
  );
};

export const PublicDirectoryView: React.FC<PublicDirectoryViewProps> = ({
  slugOrToken,
  initialSubId
}) => {
  const [data, setData] = useState<PublicDirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSubId, setActiveSubId] = useState<string>(initialSubId || '');

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<'default' | 'price_asc' | 'price_desc'>('default');

  const [copiedLink, setCopiedLink] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Visit request state
  const [visitName, setVisitName] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitDate, setVisitDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [visitMessage, setVisitMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [visitConfirmed, setVisitConfirmed] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);

  const selectSubfolder = useCallback((subId: string) => {
    setActiveSubId(subId);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (subId) url.searchParams.set('sub', subId);
      else url.searchParams.delete('sub');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  const loadDirectory = useCallback(
    async (subId: string) => {
      try {
        setLoading(true);
        setErrorMsg(null);
        const q = subId ? `?sub=${encodeURIComponent(subId)}` : '';
        const res = await fetch(
          `/api/real-estate/public/folders/${encodeURIComponent(slugOrToken)}${q}`
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Shared directory unavailable');
        }
        setData(json as PublicDirectoryResponse);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load shared directory');
      } finally {
        setLoading(false);
      }
    },
    [slugOrToken]
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadDirectory(activeSubId));
  }, [loadDirectory, activeSubId]);

  const itemTypes = useMemo(() => {
    if (!data?.items) return [];
    const set = new Set<string>();
    for (const item of data.items) {
      if (item.itemType === 'unit') set.add(item.data.unitType);
      else set.add(item.data.propertyType);
    }
    return Array.from(set);
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = data.items.filter((item) => {
      if (item.itemType === 'unit') {
        const u = item.data;
        if (typeFilter !== 'all' && u.unitType !== typeFilter) return false;
        if (statusFilter !== 'all' && u.status !== statusFilter) return false;
        if (q) {
          const hay = `${u.unitNumber} ${u.unitType} ${u.tower} ${u.facing} ${u.surveyNumber || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }
      const p = item.data;
      if (typeFilter !== 'all' && p.propertyType !== typeFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.propertyCode} ${p.community} ${p.city} ${p.propertyType} ${p.surveyNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortOrder === 'default') return list;
    return [...list].sort((a, b) => {
      const pa = a.itemType === 'unit' ? a.data.totalAgreementValue : a.data.price;
      const pb = b.itemType === 'unit' ? b.data.totalAgreementValue : b.data.price;
      return sortOrder === 'price_asc' ? pa - pb : pb - pa;
    });
  }, [data, searchQuery, typeFilter, statusFilter, sortOrder]);

  const hasActiveFilters = Boolean(searchQuery.trim() || typeFilter !== 'all' || statusFilter !== 'all');

  const clearAllFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setStatusFilter('all');
  };

  const handleCopyShareLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleWhatsApp = () => {
    const title = data?.directory?.name || 'Property Showcase';
    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    const msg = `Hello, I am interested in "${title}". Please share availability and viewing slots:\n${currentUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleRequestVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitPhone.trim()) return;
    try {
      setSubmitting(true);
      setVisitError(null);
      const res = await fetch(
        `/api/real-estate/public/folders/${encodeURIComponent(slugOrToken)}/inquire`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: visitName.trim() || 'Directory Visitor',
            phone: visitPhone.trim(),
            preferredDate: visitDate,
            message: visitMessage.trim()
          })
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Unable to submit tour request right now.');
      }
      setVisitConfirmed(true);
    } catch (err) {
      setVisitError(
        err instanceof Error ? err.message : 'Unable to submit tour request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getItemHref = (item: PublicDirectoryItem): string => {
    const dirParam = activeSubId
      ? `?dir=${encodeURIComponent(slugOrToken)}&sub=${encodeURIComponent(activeSubId)}`
      : `?dir=${encodeURIComponent(slugOrToken)}`;
    if (item.itemType === 'property') {
      return `/p/property/${encodeURIComponent(item.data.propertyCode || item.data._id)}${dirParam}`;
    }
    const projectSlug = data?.project?.slug || item.data.projectSlug || 'project';
    const unitKey = item.data.slug || item.data.unitNumber || item.data._id;
    return `/p/${encodeURIComponent(projectSlug)}/${encodeURIComponent(unitKey)}${dirParam}`;
  };

  if (loading && !data) {
    return <DirectorySkeleton />;
  }

  if (errorMsg || !data) {
    return (
      <div className="public-scroll-page min-h-screen flex flex-col items-center justify-center bg-white dark:bg-[#0D0D10] text-[#181715] dark:text-[#F5F4F2] font-sans p-6 text-center">
        <Building2 className="w-10 h-10 text-[#4A4642] dark:text-[#B5B0AA] mb-3" />
        <h1 className="text-xl font-semibold">Directory Link Unavailable</h1>
        <p className="text-[14px] text-[#4A4642] dark:text-[#B5B0AA] mt-1 max-w-md">
          {errorMsg || 'This shared folder is hidden, expired, or no longer active'}
        </p>
      </div>
    );
  }

  const { directory, activeFolder, breadcrumbs, subfolders, project, visibilityPolicy } = data;
  const isContactHidden = Boolean(visibilityPolicy.hideContactOwner);

  return (
    <MotionConfig reducedMotion="user">
      <div className="public-scroll-page min-h-screen bg-white dark:bg-[#0D0D10] text-[#181715] dark:text-[#F5F4F2] font-sans">
        {/* Tahoe Optical Liquid Glass Top Navigation Header */}
        <header
          className={`${styles.glassHeader} ${
            headerScrolled ? styles.glassHeaderScrolled : ''
          } sticky top-0 z-30`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-[#C8410B] text-white shadow-[0_2px_8px_rgba(200,65,11,0.28)] flex items-center justify-center shrink-0">
                {directory.category === 'Corporate' ? (
                  <Briefcase className="w-4 h-4" />
                ) : directory.category === 'Agricultural' ? (
                  <Sprout className="w-4 h-4" />
                ) : (
                  <Building2 className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] sm:text-[15.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] truncate">
                  {directory.name}
                </div>
                <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] truncate flex items-center gap-1.5">
                  {project?.location ? (
                    <>
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>{project.location}</span>
                      <span>·</span>
                    </>
                  ) : null}
                  <span>{directory.category}</span>
                  {project?.reraNumber && !visibilityPolicy.hideLegalDocs && (
                    <>
                      <span>·</span>
                      <span>RERA {project.reraNumber}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className={`${styles.tactileButton} px-3.5 min-h-[36px] rounded-xl bg-black/[0.045] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.14] text-[#181715] dark:text-[#F5F4F2] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer`}
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Copied' : 'Share'}</span>
              </button>
              {!isContactHidden && (
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className={`${styles.whatsappSolid} ${styles.tactileButton} px-4 min-h-[36px] rounded-xl text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">Enquire on WhatsApp</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main
          className={`max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-9 transition-opacity ${
            loading ? 'opacity-65 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Editorial Header & Breadcrumbs */}
          <section className="space-y-4">
            {breadcrumbs.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA]">
                {breadcrumbs.map((crumb, idx) => {
                  const isRoot = idx === 0;
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={crumb._id}>
                      {idx > 0 && <span>/</span>}
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => selectSubfolder(isRoot ? '' : crumb._id)}
                        className={`cursor-pointer ${
                          isLast
                            ? 'font-semibold text-[#181715] dark:text-white'
                            : 'hover:text-[#181715] dark:hover:text-white'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <h1 className="text-[26px] sm:text-[32px] leading-tight font-semibold text-[#181715] dark:text-[#F5F4F2]">
                  {activeFolder._id === directory._id ? directory.name : activeFolder.name}
                </h1>
                {(directory.subtitle || activeFolder.description) && (
                  <p className="text-[14.5px] text-[#4A4642] dark:text-[#B5B0AA] leading-relaxed">
                    {activeFolder.description || directory.subtitle}
                  </p>
                )}
                <p className="text-[13.5px] font-medium text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
                  {filteredItems.length} {filteredItems.length === 1 ? 'listing' : 'listings'}
                  {subfolders.length > 0 ? ` · ${subfolders.length} folders` : ''}
                </p>
              </div>

              {activeSubId && (
                <button
                  type="button"
                  onClick={() => selectSubfolder('')}
                  className={`${styles.tactileButton} inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] cursor-pointer self-start md:self-auto`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to All Folders</span>
                </button>
              )}
            </div>
          </section>

          {/* Subfolders Grid */}
          {subfolders.length > 0 && (
            <section className="space-y-3.5">
              <h2 className="text-[16px] font-semibold text-[#181715] dark:text-[#F5F4F2]">Folders</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {subfolders.map((sub) => (
                  <button
                    key={sub._id}
                    type="button"
                    onClick={() => selectSubfolder(sub._id)}
                    className={`${styles.interactiveCard} ${styles.tactileButton} text-left p-3.5 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] border border-transparent hover:border-black/[0.06] dark:hover:border-white/[0.08] flex items-center gap-3 cursor-pointer`}
                  >
                    {sub.coverImage ? (
                      <img
                        src={sub.coverImage}
                        alt={sub.name}
                        className="w-11 h-11 rounded-xl object-cover shrink-0 ring-1 ring-black/[0.06] dark:ring-white/10"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#1E1F26] shadow-[0_1px_3px_rgba(24,23,21,0.06)] flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5 text-[#181715] dark:text-[#F5F4F2]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] truncate">
                        {sub.name}
                      </p>
                      <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5 truncate">
                        {sub.description || `${sub.category} folder`}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Inline Category Text Tabs & Search Bar */}
          <section className="space-y-4">
            {itemTypes.length > 1 && (
              <div className="flex items-center gap-6 overflow-x-auto border-b border-black/[0.06] dark:border-white/10 text-[14px]">
                <button
                  type="button"
                  onClick={() => setTypeFilter('all')}
                  className={`relative pb-2.5 font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    typeFilter === 'all'
                      ? 'text-[#181715] dark:text-white font-semibold'
                      : 'text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white'
                  }`}
                >
                  All Configurations
                  {typeFilter === 'all' && (
                    <motion.span
                      layoutId="dir-cat-underline"
                      transition={TAB_SPRING}
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#C8410B] dark:bg-[#FB923C]"
                    />
                  )}
                </button>
                {itemTypes.map((t) => {
                  const active = typeFilter === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`relative pb-2.5 font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'text-[#181715] dark:text-white font-semibold'
                          : 'text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white'
                      }`}
                    >
                      {t}
                      {active && (
                        <motion.span
                          layoutId="dir-cat-underline"
                          transition={TAB_SPRING}
                          className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#C8410B] dark:bg-[#FB923C]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#4A4642] dark:text-[#B5B0AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search unit, title, tower, survey or facing"
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] text-[14px] text-[#181715] dark:text-[#F5F4F2] placeholder:text-[#4A4642]/75 dark:placeholder:text-[#B5B0AA] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] text-[14px] text-[#181715] dark:text-[#F5F4F2] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:outline-none transition-colors"
              >
                <option value="all">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Active">Active</option>
                {!visibilityPolicy.hideHeldUnits && <option value="Held">Held</option>}
                {!visibilityPolicy.hideHeldUnits && <option value="Reserved">Reserved</option>}
              </select>
              {!visibilityPolicy.hideExactPrice && (
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'default' | 'price_asc' | 'price_desc')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] text-[14px] text-[#181715] dark:text-[#F5F4F2] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:outline-none transition-colors"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className={`${styles.tactileButton} px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] whitespace-nowrap cursor-pointer`}
                >
                  Clear Filters
                </button>
              )}
            </div>
          </section>

          {/* Airbnb Listing Grid + Sticky Tour Sheet */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              {filteredItems.length === 0 ? (
                <div className="p-12 rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B] text-center space-y-3">
                  <p className="text-[16px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                    No listings match your filters
                  </p>
                  <p className="text-[14px] text-[#4A4642] dark:text-[#B5B0AA]">
                    Try clearing your search text or selecting another folder above
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className={`${styles.tactileButton} inline-flex items-center justify-center px-4 min-h-[38px] rounded-xl bg-[#181715] dark:bg-[#F5F4F2] text-white dark:text-[#181715] text-[13.5px] font-semibold cursor-pointer mt-1`}
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-8">
                  {filteredItems.map((item) => {
                    const key = item.itemType === 'unit' ? item.data._id : item.data._id;
                    const isItemPriceHidden = Boolean(
                      visibilityPolicy.hideExactPrice || item.data.priceMasked
                    );
                    return (
                      <DirectoryListingCard
                        key={key}
                        item={item}
                        href={getItemHref(item)}
                        fallbackCover={directory.coverImage}
                        project={project}
                        hidePrice={isItemPriceHidden}
                        hideLegalDocs={Boolean(visibilityPolicy.hideLegalDocs)}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Inquiry Sheet */}
            <aside className="lg:col-span-4 lg:sticky lg:top-20">
              <div className={`${styles.bookingSheet} p-6 rounded-[22px] space-y-4`}>
                <div className="space-y-1">
                  <h3 className="text-[16.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#4A4642] dark:text-[#B5B0AA]" />
                    <span>Book a Site Visit</span>
                  </h3>
                  <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] leading-relaxed">
                    Request a private tour or ask for complete details on any listing in {directory.name}
                  </p>
                </div>

                <AnimatePresence mode="wait">
                  {visitConfirmed ? (
                    <motion.div
                      key="dir-visit-confirmed"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="p-5 rounded-2xl bg-[#F6F5F2] dark:bg-[#121318] space-y-2 text-center"
                    >
                      <PublicAnimatedCheckmark />
                      <p className="text-[14.5px] font-semibold text-[#181715] dark:text-white">
                        Visit Request Received
                      </p>
                      <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA]">
                        Our advisory team will reach out shortly to confirm {visitDate}
                      </p>
                      <button
                        type="button"
                        onClick={() => setVisitConfirmed(false)}
                        className="text-[13px] font-medium text-[#C8410B] dark:text-[#FB923C] hover:underline pt-1 cursor-pointer"
                      >
                        Send another request
                      </button>
                    </motion.div>
                  ) : (
                    <motion.form
                      key="dir-visit-form"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      onSubmit={handleRequestVisit}
                      className="space-y-3 text-[14px]"
                    >
                      {visitError && (
                        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800/50 bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-200 text-[13px]">
                          {visitError}
                        </div>
                      )}
                      <input
                        type="text"
                        placeholder="Your Full Name"
                        value={visitName}
                        onChange={(e) => setVisitName(e.target.value)}
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] placeholder:text-[#4A4642]/75 dark:placeholder:text-[#B5B0AA] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                      />
                      <input
                        type="tel"
                        placeholder="Phone or WhatsApp Number"
                        value={visitPhone}
                        onChange={(e) => setVisitPhone(e.target.value)}
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] placeholder:text-[#4A4642]/75 dark:placeholder:text-[#B5B0AA] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                      />
                      <input
                        type="date"
                        value={visitDate}
                        onChange={(e) => setVisitDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                      />
                      <textarea
                        rows={2}
                        placeholder="Notes or specific units you want to inspect"
                        value={visitMessage}
                        onChange={(e) => setVisitMessage(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] placeholder:text-[#4A4642]/75 dark:placeholder:text-[#B5B0AA] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none resize-none transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className={`${styles.tactileButton} w-full min-h-[44px] py-2.5 rounded-xl bg-[#C8410B] hover:bg-[#9A3412] text-white font-semibold shadow-[0_4px_14px_rgba(200,65,11,0.28)] cursor-pointer disabled:opacity-50`}
                      >
                        {submitting ? 'Submitting' : 'Request Site Tour'}
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </aside>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
};
