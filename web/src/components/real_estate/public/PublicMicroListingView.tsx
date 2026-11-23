'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  Compass,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  Phone,
  Share2,
  ShieldCheck,
  Sprout,
  X
} from 'lucide-react';
import {
  DirectoryCategory,
  DirectorySharePolicy,
  PublicTaxContext,
  RealEstateProject,
  RealEstateUnit
} from '@/types/realEstate';
import {
  FALLBACK_HERO_IMAGE,
  formatMoneyCompact,
  inferListingCategory,
  isPdfUrl
} from './publicFormatters';
import { PublicFinancialCalculators } from './PublicFinancialCalculators';
import { PublicAnimatedCheckmark } from './PublicAnimatedCheckmark';
import { PublicMapLandmarks } from './PublicMapLandmarks';
import { PublicMediaGallery } from './PublicMediaGallery';
import { PublicMobileAccordion } from './PublicMobileAccordion';
import { PublicSpecBreakdownTable } from './PublicSpecBreakdownTable';
import { PublicUnitComparison } from './PublicUnitComparison';
import styles from './publicShowcase.module.css';

interface PublicMicroListingViewProps {
  unitIdOrSlug: string;
  projectSlug?: string;
  targetType?: 'unit' | 'property';
  dirSlug?: string;
  subSlug?: string;
}

type ExtendedPublicUnit = RealEstateUnit & {
  category?: DirectoryCategory;
};

const TAB_SPRING = { type: 'spring' as const, stiffness: 500, damping: 36 };
const BLUEPRINT_ZOOM_LEVELS = [1, 1.75, 2.5] as const;

const ListingSkeleton: React.FC = () => (
  <div className="public-scroll-page min-h-screen bg-white dark:bg-[#0D0D10] font-sans">
    <div className="border-b border-black/[0.06] dark:border-white/[0.08] px-4 sm:px-8 py-3.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`${styles.skeletonPulse} w-9 h-9 rounded-[11px] bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
          <div className="space-y-1.5">
            <div className={`${styles.skeletonPulse} h-4 w-44 rounded bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
            <div className={`${styles.skeletonPulse} h-3 w-28 rounded bg-[#F6F5F2] dark:bg-[#16161B]`} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={`${styles.skeletonPulse} h-9 w-20 rounded-xl bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
          <div className={`${styles.skeletonPulse} h-9 w-28 rounded-xl bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        </div>
      </div>
    </div>

    <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-8">
      <div className="space-y-2.5">
        <div className={`${styles.skeletonPulse} h-8 w-80 max-w-full rounded-lg bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        <div className={`${styles.skeletonPulse} h-4 w-96 max-w-full rounded bg-[#F6F5F2] dark:bg-[#16161B]`} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 h-[320px] sm:h-[420px] md:h-[460px] rounded-[20px] overflow-hidden">
        <div className={`${styles.skeletonPulse} md:col-span-2 md:row-span-2 bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        <div className={`${styles.skeletonPulse} hidden md:block bg-[#F6F5F2] dark:bg-[#16161B]`} />
        <div className={`${styles.skeletonPulse} hidden md:block bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
        <div className={`${styles.skeletonPulse} hidden md:block bg-[#F6F5F2] dark:bg-[#16161B]`} />
        <div className={`${styles.skeletonPulse} hidden md:block bg-[#ECEAE5] dark:bg-[#1E1F26]`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-6">
          <div className={`${styles.skeletonPulse} h-20 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B]`} />
          <div className={`${styles.skeletonPulse} h-52 rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B]`} />
        </div>
        <div className="lg:col-span-4">
          <div className={`${styles.skeletonPulse} h-[380px] rounded-[22px] bg-[#F6F5F2] dark:bg-[#16161B]`} />
        </div>
      </div>
    </div>
  </div>
);

export const PublicMicroListingView: React.FC<PublicMicroListingViewProps> = ({
  unitIdOrSlug,
  projectSlug,
  targetType = 'unit',
  dirSlug,
  subSlug
}) => {
  const [data, setData] = useState<{
    unit: ExtendedPublicUnit;
    project: RealEstateProject;
    similarUnits?: ExtendedPublicUnit[];
    comparisonUnits?: ExtendedPublicUnit[];
    taxContext?: PublicTaxContext | null;
    visibilityPolicy?: DirectorySharePolicy | null;
    backDirectory?: { name: string; shareSlug: string } | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isFloorPlanZoomed, setIsFloorPlanZoomed] = useState(false);
  const [blueprintZoom, setBlueprintZoom] = useState<(typeof BLUEPRINT_ZOOM_LEVELS)[number]>(1);
  const [isSaved, setIsSaved] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('sec-overview');

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Site Visit Booking Form
  const [visitName, setVisitName] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitDate, setVisitDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [visitTime, setVisitTime] = useState('11:30 AM - 01:00 PM');
  const [needCab, setNeedCab] = useState(false);
  const [isSubmittingVisit, setIsSubmittingVisit] = useState(false);
  const [visitSuccess, setVisitSuccess] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFloorPlanZoomed && !isShareModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFloorPlanZoomed(false);
        setIsShareModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFloorPlanZoomed, isShareModalOpen]);

  useEffect(() => {
    const fetchUnit = async () => {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams();
        if (dirSlug) params.set('dir', dirSlug);
        if (subSlug) params.set('sub', subSlug);
        if (targetType === 'unit' && projectSlug && projectSlug !== 'project') {
          params.set('project', projectSlug);
        }
        const qs = params.toString() ? `?${params.toString()}` : '';
        const endpoint =
          targetType === 'property'
            ? `/api/real-estate/public/properties/${encodeURIComponent(unitIdOrSlug)}${qs}`
            : `/api/real-estate/public/units/${encodeURIComponent(unitIdOrSlug)}${qs}`;
        const res = await fetch(endpoint);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to load listing details');
        }
        setData(json);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Listing not available');
      } finally {
        setLoading(false);
      }
    };

    if (unitIdOrSlug) {
      void fetchUnit();
    }
  }, [unitIdOrSlug, projectSlug, targetType, dirSlug, subSlug]);

  // Deterministic Scroll-Spy for Tahoe Glass Navigation Capsule
  useEffect(() => {
    if (!data || typeof window === 'undefined') return;
    const ids = [
      'sec-overview',
      'sec-floor-plan',
      'sec-specs',
      'sec-compare',
      'sec-calculators',
      'sec-map',
      'sec-other-listings'
    ];

    let rafId = 0;
    const updateActiveSection = () => {
      rafId = 0;
      const present = ids
        .map((id) => ({ id, el: document.getElementById(id) }))
        .filter((item): item is { id: string; el: HTMLElement } => Boolean(item.el));
      if (present.length === 0) return;

      if (window.scrollY < 140) {
        setActiveSection(present[0].id);
        return;
      }

      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveSection(present[present.length - 1].id);
        return;
      }

      const activationOffset = 148;
      let currentId = present[0].id;
      for (const item of present) {
        const rect = item.el.getBoundingClientRect();
        if (rect.top <= activationOffset) {
          currentId = item.id;
        } else {
          break;
        }
      }
      setActiveSection(currentId);
    };

    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateActiveSection);
    };

    updateActiveSection();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [data]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitPhone.trim() || !visitName.trim()) {
      setVisitError('Please provide your name and phone number to request a visit.');
      return;
    }

    try {
      setIsSubmittingVisit(true);
      setVisitError(null);
      const inquireUrl =
        targetType === 'property'
          ? `/api/real-estate/public/properties/${encodeURIComponent(unitIdOrSlug)}/inquire`
          : `/api/real-estate/public/units/${encodeURIComponent(unitIdOrSlug)}/inquire`;
      const res = await fetch(inquireUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: visitName.trim(),
          phone: visitPhone.trim(),
          type: 'site_visit',
          preferredDate: visitDate,
          preferredTime: visitTime,
          projectSlug,
          message: `Private viewing request for ${
            targetType === 'property' ? data?.project.name || unitIdOrSlug : `Unit ${data?.unit.unitNumber}`
          }. Pickup requested: ${needCab ? 'Yes' : 'No'}`
        })
      });
      const resJson = await res.json();
      if (!res.ok || !resJson.success) {
        throw new Error(resJson.error || 'Unable to schedule visit right now.');
      }
      setVisitSuccess(true);
    } catch (err: unknown) {
      setVisitError(err instanceof Error ? err.message : 'Unable to schedule visit right now.');
    } finally {
      setIsSubmittingVisit(false);
    }
  };

  const handleDirectWhatsApp = () => {
    if (!data) return;
    const rawPhone = data.unit.salesContact?.agentPhone || '';
    const phone = rawPhone.replace(/\D/g, '');
    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    const listingTitle =
      targetType === 'property'
        ? data.project.name
        : `Unit ${data.unit.unitNumber} (${data.unit.unitType}) at ${data.unit.projectName}`;
    const message = encodeURIComponent(
      `Hello, I am interested in viewing ${listingTitle}. Please share available viewing slots and details:\n${currentUrl}`
    );
    const waUrl = phone ? `https://wa.me/${phone}?text=${message}` : `https://wa.me/?text=${message}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  if (loading) {
    return <ListingSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="public-scroll-page min-h-screen flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-[#0D0D10] text-[#181715] dark:text-[#F5F4F2] font-sans">
        <Building2 className="w-10 h-10 text-[#4A4642] dark:text-[#B5B0AA] mb-3" />
        <h2 className="text-xl font-semibold mb-1">Listing Unavailable</h2>
        <p className="text-[14px] text-[#4A4642] dark:text-[#B5B0AA] max-w-md mb-6">
          {error || 'This link may have expired or is currently hidden.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={`${styles.tactileButton} px-5 min-h-[40px] rounded-xl bg-[#181715] text-white dark:bg-[#F5F4F2] dark:text-[#181715] text-[13.5px] font-semibold cursor-pointer`}
        >
          Refresh Page
        </button>
      </div>
    );
  }

  const {
    unit,
    project,
    similarUnits = [],
    comparisonUnits,
    taxContext,
    visibilityPolicy,
    backDirectory
  } = data;

  const category = inferListingCategory(unit, project);
  const isPriceHidden = Boolean(visibilityPolicy?.hideExactPrice || unit.priceMasked);
  const isCostSheetHidden = Boolean(visibilityPolicy?.hideCostSheet || isPriceHidden);
  const isLegalHidden = Boolean(visibilityPolicy?.hideLegalDocs);
  const isContactHidden = Boolean(visibilityPolicy?.hideContactOwner);
  const isBrokerProperty = targetType === 'property';

  const rawPhotos = [
    unit.assets?.heroImage,
    ...(unit.assets?.galleryImages || []),
    ...(unit.assets?.interiorRenders || []),
    project.heroImage,
    ...(project.masterAssets?.sitePhotos || [])
  ].filter((src): src is string => Boolean(src && src.trim()));

  const uniquePhotos = Array.from(new Set(rawPhotos));
  if (uniquePhotos.length === 0) {
    uniquePhotos.push(FALLBACK_HERO_IMAGE);
  }

  const formattedPrice = isPriceHidden
    ? 'Price on Request'
    : formatMoneyCompact(unit.totalAgreementValue, unit.currency);

  const areaLabel =
    unit.areaUnit && unit.areaUnit !== 'Sq.Ft' && unit.landAreaValue
      ? `${unit.landAreaValue} ${unit.areaUnit}`
      : `${(unit.carpetAreaSqFt || unit.superBuiltUpSqFt || 0).toLocaleString('en-IN')} sq.ft`;

  const pageHeading = isBrokerProperty
    ? project.name
    : `${unit.unitType} · Unit ${unit.unitNumber}`;

  const facingLabel = unit.facing
    ? /facing|view|road/i.test(unit.facing)
      ? unit.facing
      : `${unit.facing} Facing`
    : null;

  const primaryMeta = [
    category,
    areaLabel,
    !isBrokerProperty && unit.tower ? unit.tower : null,
    !isBrokerProperty && category !== 'Agricultural' ? `Floor ${unit.floor}` : null,
    facingLabel
  ]
    .filter(Boolean)
    .join(' · ');

  const secondaryMeta = [
    unit.status,
    !isLegalHidden && unit.isOcReceived ? 'OC Verified' : null,
    !isLegalHidden && project.reraNumber && project.reraNumber !== 'Verified Upon Inquiry'
      ? `RERA ${project.reraNumber}`
      : null
  ]
    .filter(Boolean)
    .join(' · ');

  const highlightItems: Array<{ title: string; subtitle: string; kind: 'orientation' | 'space' | 'verified' }> = [
    ...(facingLabel || unit.orientation
      ? [
          {
            kind: 'orientation' as const,
            title: facingLabel || unit.orientation || 'Natural Light Orientation',
            subtitle:
              (Array.isArray(unit.scenicViews) && unit.scenicViews[0]) ||
              `${unit.orientation || 'Balanced'} exposure with cross-ventilated living zones`
          }
        ]
      : []),
    {
      kind: 'space' as const,
      title: `${areaLabel} ${category === 'Agricultural' ? 'Demarcated Land' : 'Usable Layout'}`,
      subtitle:
        category === 'Agricultural'
          ? unit.surveyNumber
            ? `Survey ${unit.surveyNumber} · ${unit.naStatus || 'Agricultural'}`
            : unit.naStatus || 'Clear contiguous land parcel'
          : unit.parkingType && unit.parkingType !== 'None'
            ? `${unit.parkingSlotsCount || 1} ${unit.parkingType} parking · ${
                unit.superBuiltUpSqFt > 0
                  ? `${unit.superBuiltUpSqFt.toLocaleString('en-IN')} sq.ft built-up`
                  : unit.unitType
              }`
            : unit.superBuiltUpSqFt > 0
              ? `${unit.superBuiltUpSqFt.toLocaleString('en-IN')} sq.ft built-up footprint`
              : `${unit.unitType} architectural configuration`
    },
    ...(unit.isOcReceived ||
    (unit.vastu && unit.vastu.showOnPublic !== false && typeof unit.vastu.complianceScore === 'number') ||
    (!isLegalHidden && project.reraNumber)
      ? [
          {
            kind: 'verified' as const,
            title: unit.isOcReceived
              ? 'Occupancy Certificate Ready'
              : unit.vastu && unit.vastu.showOnPublic !== false && typeof unit.vastu.complianceScore === 'number'
                ? `${unit.vastu.complianceScore}% Vastu Score`
                : 'RERA Registered Project',
            subtitle: unit.isOcReceived
              ? 'Zero GST applicable on ready-to-move handover'
              : (unit.vastu && unit.vastu.showOnPublic !== false ? unit.vastu.grade : undefined) ||
                (!isLegalHidden && project.reraNumber
                  ? `Statutory Reg. ${project.reraNumber}`
                  : 'Verified documentation')
          }
        ]
      : [])
  ];

  const videoWalkthroughUrl = project.masterAssets?.videoWalkthroughUrl;
  const virtualTour360Url = unit.assets?.virtualTourUrl || project.masterAssets?.virtualTour360Url;
  const hasFloorPlan = Boolean(unit.assets?.floorPlanUrl);
  const floorPlanIsPdf = isPdfUrl(unit.assets?.floorPlanUrl);
  const hasAmenities =
    Array.isArray(project.masterAssets?.sharedAmenities) &&
    project.masterAssets.sharedAmenities.length > 0;
  const hasDeveloperProfile =
    !isBrokerProperty && !isContactHidden && Boolean(project.developerName);
  const compareCandidates =
    comparisonUnits && comparisonUnits.length > 0 ? comparisonUnits : similarUnits;
  const otherListings = compareCandidates.filter((c) => c._id !== unit._id);

  const linkQuery = (() => {
    const p = new URLSearchParams();
    if (dirSlug) p.set('dir', dirSlug);
    if (subSlug) p.set('sub', subSlug);
    return p.toString() ? `?${p.toString()}` : '';
  })();

  const buildUnitHref = (u: ExtendedPublicUnit) => {
    if (isBrokerProperty || u.projectSlug === 'property') {
      return `/p/property/${encodeURIComponent(u.slug || u.unitNumber || u._id)}${linkQuery}`;
    }
    const key = u.slug || u.unitNumber || u._id;
    return `/p/${encodeURIComponent(u.projectSlug || project.slug || 'project')}/${encodeURIComponent(key)}${linkQuery}`;
  };

  const jumpLinks = [
    { id: 'sec-overview', label: 'Gallery' },
    ...(hasFloorPlan ? [{ id: 'sec-floor-plan', label: 'Floor Plan' }] : []),
    { id: 'sec-specs', label: 'Specs' },
    ...(compareCandidates.length > 0 ? [{ id: 'sec-compare', label: 'Compare' }] : []),
    { id: 'sec-calculators', label: 'Calculators' },
    { id: 'sec-map', label: 'Location' },
    ...(otherListings.length > 0 || backDirectory
      ? [{ id: 'sec-other-listings', label: 'Other Listings' }]
      : [])
  ];

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openFloorPlanModal = () => {
    setBlueprintZoom(1);
    setIsFloorPlanZoomed(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="public-scroll-page min-h-screen bg-white dark:bg-[#0D0D10] text-[#181715] dark:text-[#F5F4F2] font-sans pb-24 md:pb-16">
        {/* Tahoe Optical Liquid Glass Top Navigation Header + Scroll-Spy & Reading Hairline */}
        <header
          className={`${styles.glassHeader} ${
            headerScrolled ? styles.glassHeaderScrolled : ''
          } sticky top-0 z-40 px-4 sm:px-8 py-3 relative`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {backDirectory && (
                <a
                  href={`/p/folder/${encodeURIComponent(backDirectory.shareSlug)}${
                    subSlug ? `?sub=${encodeURIComponent(subSlug)}` : ''
                  }`}
                  className={`${styles.tactileButton} px-3 min-h-[36px] rounded-xl bg-black/[0.045] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.14] text-[13px] font-medium text-[#181715] dark:text-[#F5F4F2] inline-flex items-center gap-1 shrink-0`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="max-w-[140px] truncate">{backDirectory.name}</span>
                </a>
              )}
              <div className="w-9 h-9 rounded-[11px] bg-[#C8410B] text-white shadow-[0_2px_8px_rgba(200,65,11,0.28)] flex items-center justify-center shrink-0">
                {category === 'Corporate' ? (
                  <Briefcase className="w-4 h-4" />
                ) : category === 'Agricultural' ? (
                  <Sprout className="w-4 h-4" />
                ) : (
                  <Building2 className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-[14.5px] text-[#181715] dark:text-[#F5F4F2] truncate">
                  {project.name}
                </div>
                <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] truncate flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{project.location}</span>
                </p>
              </div>
            </div>

            <nav
              aria-label="Listing sections"
              className={`${styles.segmentedTrack} hidden lg:inline-flex items-center p-1 rounded-xl shrink-0`}
            >
              {jumpLinks.map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    aria-current={active ? 'location' : undefined}
                    className={`${styles.tactileButton} relative px-3 min-h-[30px] rounded-lg text-[12.5px] font-medium cursor-pointer`}
                  >
                    {active && (
                      <motion.span
                        layoutId="listing-active-section"
                        transition={TAB_SPRING}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-[#23242C] shadow-[0_1px_4px_rgba(24,23,21,0.1)]"
                      />
                    )}
                    <span
                      className={`relative z-10 transition-colors ${
                        active
                          ? 'text-[#181715] dark:text-white font-semibold'
                          : 'text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className={`${styles.tactileButton} px-3.5 min-h-[36px] rounded-xl bg-black/[0.045] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.14] text-[#181715] dark:text-[#F5F4F2] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
              <button
                type="button"
                onClick={() => setIsSaved((prev) => !prev)}
                aria-label={isSaved ? 'Saved listing' : 'Save listing'}
                aria-pressed={isSaved}
                title={isSaved ? 'Saved listing' : 'Save listing'}
                className={`${styles.tactileButton} w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                  isSaved
                    ? 'bg-[#C8410B] text-white shadow-[0_2px_8px_rgba(200,65,11,0.24)]'
                    : 'bg-black/[0.045] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.14] text-[#4A4642] dark:text-[#B5B0AA]'
                }`}
              >
                <motion.span
                  key={isSaved ? 'saved' : 'unsaved'}
                  initial={isSaved ? { scale: 0.78 } : false}
                  animate={{ scale: isSaved ? [1, 1.22, 1] : 1 }}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex"
                >
                  <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                </motion.span>
              </button>
              {!isContactHidden && (
                <button
                  type="button"
                  onClick={handleDirectWhatsApp}
                  className={`${styles.whatsappSolid} ${styles.tactileButton} px-3.5 min-h-[36px] rounded-xl text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span className="hidden sm:inline">WhatsApp</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-10">
          {/* Title, Inline Metadata & Airbnb Photo Gallery */}
          <section id="sec-overview" className="scroll-mt-24 space-y-6">
            <div className="space-y-2">
              <h1 className="text-[26px] sm:text-[32px] leading-tight font-semibold text-[#181715] dark:text-[#F5F4F2]">
                {pageHeading}
              </h1>
              <p className="text-[14.5px] leading-relaxed">
                <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">{primaryMeta}</span>
                {secondaryMeta && (
                  <span className="text-[#4A4642] dark:text-[#B5B0AA]"> · {secondaryMeta}</span>
                )}
              </p>
            </div>

            <PublicMediaGallery
              key={unit._id}
              title={pageHeading}
              photos={uniquePhotos}
              videoWalkthroughUrl={videoWalkthroughUrl}
              virtualTour360Url={virtualTour360Url}
            />
          </section>

          {/* Editorial 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start pt-2">
            {/* Left Narrative, Highlights, Floor Plan, Specs & Vastu */}
            <div className="lg:col-span-8 space-y-9">
              {/* Presenter Row (only when contact isn't hidden) */}
              {!isContactHidden && unit.salesContact?.agentName && (
                <div className="pb-6 border-b border-black/[0.06] dark:border-white/10 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {unit.salesContact.agentAvatar ? (
                      <img
                        src={unit.salesContact.agentAvatar}
                        alt={unit.salesContact.agentName}
                        className="w-12 h-12 rounded-full object-cover ring-1 ring-black/[0.08] dark:ring-white/15 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#F6F5F2] dark:bg-[#1A1A20] text-[#181715] dark:text-[#F5F4F2] flex items-center justify-center font-semibold text-sm shrink-0">
                        {unit.salesContact.agentName.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-semibold text-[16px] text-[#181715] dark:text-[#F5F4F2] truncate">
                        Presented by {unit.salesContact.agentName}
                      </h2>
                      <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] truncate">
                        {unit.salesContact.agentTitle ||
                          (isBrokerProperty ? 'Advisory Mandate' : 'Sales Desk')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDirectWhatsApp}
                    className={`${styles.whatsappTinted} ${styles.tactileButton} px-4 min-h-[38px] rounded-xl text-[13.5px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer`}
                  >
                    <MessageCircle className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                    <span>Message</span>
                  </button>
                </div>
              )}

              {/* Airbnb Architectural Key Highlights */}
              {highlightItems.length > 0 && (
                <div className="pb-6 border-b border-black/[0.06] dark:border-white/10 space-y-5">
                  {highlightItems.map((hi, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.24, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                      className="flex items-start gap-4"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] text-[#181715] dark:text-[#F5F4F2] flex items-center justify-center shrink-0">
                        {hi.kind === 'orientation' ? (
                          <Compass className="w-4 h-4 text-[#C8410B] dark:text-[#FB923C]" />
                        ) : hi.kind === 'space' ? (
                          <Maximize2 className="w-4 h-4" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-[#C8410B] dark:text-[#FB923C]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {hi.title}
                        </h3>
                        <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5 leading-relaxed">
                          {hi.subtitle}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}

              {/* Floor Plan Blueprint Section */}
              {hasFloorPlan && (
                <PublicMobileAccordion
                  id="sec-floor-plan"
                  title="Floor Plan Blueprint"
                  subtitle={`${areaLabel} layout plan for ${isBrokerProperty ? project.name : `Unit ${unit.unitNumber}`}`}
                  summary={`${areaLabel} · Tap to view & zoom blueprint`}
                  defaultOpenMobile={false}
                  headerAction={
                    <div className="flex items-center gap-2">
                      {floorPlanIsPdf && (
                        <a
                          href={unit.assets!.floorPlanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.tactileButton} px-3.5 min-h-[38px] rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] inline-flex items-center gap-1.5`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open PDF</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={openFloorPlanModal}
                        className={`${styles.tactileButton} px-3.5 min-h-[38px] rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] flex items-center gap-1.5 cursor-pointer`}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Zoom Blueprint</span>
                      </button>
                    </div>
                  }
                >
                  <div
                    role={floorPlanIsPdf ? undefined : 'button'}
                    tabIndex={floorPlanIsPdf ? undefined : 0}
                    aria-label={floorPlanIsPdf ? undefined : 'Zoom architectural floor plan'}
                    onClick={floorPlanIsPdf ? undefined : openFloorPlanModal}
                    onKeyDown={
                      floorPlanIsPdf
                        ? undefined
                        : (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openFloorPlanModal();
                            }
                          }
                    }
                    className={`${styles.interactiveCard} rounded-[20px] overflow-hidden bg-[#F6F5F2] dark:bg-[#16161B] border border-transparent hover:border-black/[0.06] dark:hover:border-white/[0.08] p-5 ${
                      floorPlanIsPdf ? '' : 'cursor-pointer group'
                    }`}
                  >
                    {floorPlanIsPdf ? (
                      <iframe
                        src={unit.assets!.floorPlanUrl}
                        title="Architectural Floor Plan PDF"
                        className="w-full h-72 sm:h-96 rounded-xl border-0 bg-white"
                      />
                    ) : (
                      <img
                        src={unit.assets!.floorPlanUrl}
                        alt="Architectural Floor Plan"
                        className="w-full h-64 sm:h-80 object-contain mx-auto rounded-xl transition-transform duration-300 group-hover:scale-[1.015]"
                      />
                    )}
                  </div>
                </PublicMobileAccordion>
              )}

              {/* Complete Spec Breakdown Table */}
              <div id="sec-specs" className="scroll-mt-24">
                <PublicSpecBreakdownTable
                  unit={unit}
                  project={project}
                  category={category}
                  isPriceHidden={isPriceHidden}
                  isLegalHidden={isLegalHidden}
                  isBrokerProperty={isBrokerProperty}
                />
              </div>

              {/* Vastu Assessment (Preserves data-testid="public-vastu-data-card") */}
              {unit.vastu &&
                unit.vastu.showOnPublic !== false &&
                typeof unit.vastu.complianceScore === 'number' && (
                <div data-testid="public-vastu-data-card" className="pt-2">
                  <PublicMobileAccordion
                    title="Vastu Geometry Assessment"
                    subtitle={`${unit.vastu.grade ? `${unit.vastu.grade} · ` : ''}Directional alignment and zone balance`}
                    summary={`${unit.vastu.complianceScore}/100${unit.vastu.grade ? ` · ${unit.vastu.grade}` : ''}`}
                    defaultOpenMobile={false}
                    headerAction={
                      <div className="flex items-center gap-3 text-[13.5px] tabular-nums">
                        {typeof (unit.vastu.harmoniousZones ?? unit.vastu.harmoniousZoneCount) === 'number' &&
                          typeof (unit.vastu.totalZones ?? unit.vastu.totalZoneCount) === 'number' && (
                            <span className="text-[#4A4642] dark:text-[#B5B0AA] font-medium">
                              {unit.vastu.harmoniousZones ?? unit.vastu.harmoniousZoneCount}/
                              {unit.vastu.totalZones ?? unit.vastu.totalZoneCount} Zones Balanced
                            </span>
                          )}
                        <span className="px-3.5 py-1.5 rounded-xl bg-[#181715] dark:bg-[#F5F4F2] text-white dark:text-[#181715] font-semibold">
                          {unit.vastu.complianceScore}/100
                        </span>
                      </div>
                    }
                  >
                    <div className="space-y-5">

                  {unit.vastu.summary && (
                    <p className="text-[14.5px] text-[#4A4642] dark:text-[#D4D4D8] leading-[1.65]">
                      {unit.vastu.summary}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {unit.vastu.entranceFacing && (
                      <div className="p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B]">
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">
                          Main Entrance
                        </span>
                        <span className="font-semibold text-[14px] text-[#181715] dark:text-[#F5F4F2] block mt-1">
                          {unit.vastu.entranceFacing}
                        </span>
                      </div>
                    )}
                    {unit.vastu.kitchenPlacement && (
                      <div className="p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B]">
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">
                          Kitchen Placement
                        </span>
                        <span className="font-semibold text-[14px] text-[#181715] dark:text-[#F5F4F2] block mt-1">
                          {unit.vastu.kitchenPlacement}
                        </span>
                      </div>
                    )}
                    {unit.vastu.masterBedroomPlacement && (
                      <div className="p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B]">
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">
                          Master Bedroom
                        </span>
                        <span className="font-semibold text-[14px] text-[#181715] dark:text-[#F5F4F2] block mt-1">
                          {unit.vastu.masterBedroomPlacement}
                        </span>
                      </div>
                    )}
                  </div>

                  {Array.isArray(unit.vastu.lifeBenefits) && unit.vastu.lifeBenefits.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {unit.vastu.lifeBenefits.map((pillar, idx) => {
                        const targetPct = Math.min(100, Math.max(0, pillar.supportScore));
                        return (
                          <div
                            key={pillar.id || idx}
                            className="p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[14px]">
                              <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                                {pillar.label || pillar.pillar}
                              </span>
                              <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                                {pillar.supportScore}%
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-black/[0.08] dark:bg-white/10 overflow-hidden">
                              <motion.div
                                className="h-full rounded-full bg-[#C8410B] dark:bg-[#F97316]"
                                initial={{ width: 0 }}
                                whileInView={{ width: `${targetPct}%` }}
                                viewport={{ once: true, amount: 0.4 }}
                                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                              />
                            </div>
                            {pillar.highlights?.[0] && (
                              <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] leading-snug">
                                {pillar.highlights[0]}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {Array.isArray(unit.vastu.roomAlignments) && unit.vastu.roomAlignments.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 text-[14px] pt-1">
                      {unit.vastu.roomAlignments.slice(0, 6).map((rm, rIdx) => (
                        <div
                          key={rIdx}
                          className="flex items-center justify-between gap-3 py-2.5 border-b border-black/[0.05] dark:border-white/[0.06]"
                        >
                          <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                            {rm.room} ({rm.zone})
                          </span>
                          <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] shrink-0">
                            {rm.alignmentLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                    </div>
                  </PublicMobileAccordion>
                </div>
              )}
            </div>

            {/* Right Sticky Airbnb Reservation Sheet */}
            <aside id="public-tour-booking-card" className="lg:col-span-4 lg:sticky lg:top-20 scroll-mt-24">
              <div className={`${styles.bookingSheet} p-6 rounded-[22px] space-y-5`}>
                <div className="space-y-1">
                  <span className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] block">
                    {isPriceHidden ? 'Pricing' : 'Agreement Value'}
                  </span>
                  <div className="text-[28px] leading-tight font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                    {formattedPrice}
                  </div>
                  {!isPriceHidden && unit.baseRatePerSqFt > 0 && category !== 'Agricultural' && (
                    <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
                      {unit.currency === 'AED' ? 'AED ' : '₹'}
                      {unit.baseRatePerSqFt.toLocaleString('en-IN')} / sq.ft
                    </p>
                  )}
                </div>

                {isCostSheetHidden ? (
                  <div className="p-4 rounded-2xl bg-[#F6F5F2] dark:bg-white/[0.05] text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] leading-relaxed">
                    Detailed cost sheet, statutory duties, and payment schedule are shared upon inquiry.
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-[#F6F5F2] dark:bg-white/[0.05] space-y-2 text-[13.5px] tabular-nums">
                    <div className="flex justify-between text-[#4A4642] dark:text-[#B5B0AA]">
                      <span>Agreement Value</span>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(unit.totalAgreementValue, unit.currency)}
                      </span>
                    </div>
                    {unit.carParkingCost > 0 && (
                      <div className="flex justify-between text-[#4A4642] dark:text-[#B5B0AA]">
                        <span>Parking Allocation</span>
                        <span className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                          {formatMoneyCompact(unit.carParkingCost, unit.currency)}
                        </span>
                      </div>
                    )}
                    {unit.plcCharge > 0 && (
                      <div className="flex justify-between text-[#4A4642] dark:text-[#B5B0AA]">
                        <span>Preferred Location Charge</span>
                        <span className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                          {formatMoneyCompact(unit.plcCharge, unit.currency)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Site Visit Request Form */}
                <div className="space-y-3 pt-1">
                  <h3 className="font-semibold text-[15.5px] text-[#181715] dark:text-[#F5F4F2] flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#4A4642] dark:text-[#B5B0AA]" />
                    <span>Request a Site Visit</span>
                  </h3>

                  <AnimatePresence mode="wait">
                    {visitSuccess ? (
                      <motion.div
                        key="visit-confirmed"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="p-5 rounded-2xl bg-[#F6F5F2] dark:bg-[#121318] text-center space-y-2"
                      >
                        <PublicAnimatedCheckmark />
                        <p className="font-semibold text-[14.5px] text-[#181715] dark:text-white">
                          Visit Request Received
                        </p>
                        <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA]">
                          Our advisory team will reach out shortly to confirm {visitDate}
                        </p>
                        <button
                          type="button"
                          onClick={() => setVisitSuccess(false)}
                          className="text-[13px] font-medium text-[#C8410B] dark:text-[#FB923C] hover:underline pt-1 cursor-pointer"
                        >
                          Request another slot
                        </button>
                      </motion.div>
                    ) : (
                      <motion.form
                        key="visit-form"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        onSubmit={handleScheduleVisit}
                        className="space-y-2.5 text-[14px]"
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
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="date"
                            value={visitDate}
                            onChange={(e) => setVisitDate(e.target.value)}
                            className="px-3 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                          />
                          <select
                            value={visitTime}
                            onChange={(e) => setVisitTime(e.target.value)}
                            className="px-3 py-2.5 rounded-xl bg-[#F6F5F2] dark:bg-white/[0.06] text-[#181715] dark:text-[#F5F4F2] border border-transparent focus:border-[#C8410B]/50 dark:focus:border-[#FB923C]/50 focus:bg-white dark:focus:bg-[#1C1C22] focus:outline-none transition-colors"
                          >
                            <option value="10:00 AM - 11:30 AM">10:00 AM</option>
                            <option value="11:30 AM - 01:00 PM">11:30 AM</option>
                            <option value="02:30 PM - 04:00 PM">02:30 PM</option>
                            <option value="04:30 PM - 06:00 PM">04:30 PM</option>
                          </select>
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer pt-0.5 text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA]">
                          <input
                            type="checkbox"
                            checked={needCab}
                            onChange={(e) => setNeedCab(e.target.checked)}
                            className="w-4 h-4 rounded accent-[#C8410B]"
                          />
                          <span>Request pickup assistance for the tour</span>
                        </label>

                        <button
                          type="submit"
                          disabled={isSubmittingVisit}
                          className={`${styles.tactileButton} w-full min-h-[44px] py-2.5 rounded-xl bg-[#C8410B] hover:bg-[#9A3412] text-white font-semibold cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(200,65,11,0.28)]`}
                        >
                          <span>{isSubmittingVisit ? 'Submitting' : 'Confirm Site Tour'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </motion.form>
                    )}
                  </AnimatePresence>
                </div>

                {!isContactHidden && (
                  <div className="pt-1 space-y-2">
                    <button
                      type="button"
                      onClick={handleDirectWhatsApp}
                      className={`${styles.whatsappTinted} ${styles.tactileButton} w-full min-h-[42px] py-2 rounded-xl font-semibold text-[13.5px] flex items-center justify-center gap-2 cursor-pointer`}
                    >
                      <MessageCircle className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                      <span>Enquire on WhatsApp</span>
                    </button>

                    {unit.salesContact?.agentPhone && (
                      <a
                        href={`tel:${unit.salesContact.agentPhone}`}
                        className={`${styles.tactileButton} w-full min-h-[38px] py-2 rounded-xl bg-transparent hover:bg-[#F6F5F2] dark:hover:bg-white/[0.06] text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-[#F5F4F2] font-medium text-[13.5px] flex items-center justify-center gap-2`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call {unit.salesContact.agentName || 'Advisory Desk'}</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] text-center flex items-center justify-center gap-1.5 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isBrokerProperty ? 'Verified Advisory Listing' : 'Verified Inventory'}</span>
                </div>
              </div>
            </aside>
          </div>

          {/* Full-Width Interactive Comparison, Calculators, Map & Project Highlights */}
          <div className="space-y-4 md:space-y-12 pt-2 md:pt-4">
            {/* Same-Project / Folder Interactive Comparison Table */}
            {compareCandidates.length > 0 && (
              <div id="sec-compare" className="scroll-mt-24">
                <PublicUnitComparison
                  key={unit._id}
                  currentUnit={unit}
                  candidates={compareCandidates}
                  project={project}
                  category={category}
                  isPriceHidden={isPriceHidden}
                  isBrokerProperty={isBrokerProperty}
                  dirSlug={dirSlug}
                  subSlug={subSlug}
                  scopeTitle={backDirectory?.name || project.name}
                />
              </div>
            )}

            {/* Loan EMI, Cost Estimator & Commercial Lease Yield Calculators */}
            <div id="sec-calculators" className="scroll-mt-24">
              <PublicFinancialCalculators
                key={unit._id}
                unit={unit}
                project={project}
                category={category}
                taxContext={taxContext}
                isPriceHidden={isPriceHidden}
                isCostSheetHidden={isCostSheetHidden}
              />
            </div>

            {/* Google Map & Nearest Landmarks */}
            <div id="sec-map" className="scroll-mt-24">
              <PublicMapLandmarks
                key={project._id}
                project={project}
                locationLabel={project.location}
              />
            </div>

            {/* Project Shared Amenities */}
            {hasAmenities && (
              <PublicMobileAccordion
                title="Amenities & Features"
                summary={`${project.masterAssets!.sharedAmenities!.length} project amenities`}
                defaultOpenMobile={false}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {project.masterAssets!.sharedAmenities!.map((amenity, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-4 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B]"
                    >
                      <Check className="w-4 h-4 text-[#181715] dark:text-[#F5F4F2] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-semibold text-[14px] text-[#181715] dark:text-[#F5F4F2]">
                          {amenity.title}
                        </h3>
                        {amenity.description && (
                          <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5 leading-snug">
                            {amenity.description}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </PublicMobileAccordion>
            )}

            {/* Developer Profile */}
            {hasDeveloperProfile && (
              <PublicMobileAccordion
                title="Developer"
                subtitle={project.developerName}
                summary={`${project.developerName}${project.status ? ` · ${project.status}` : ''}`}
                defaultOpenMobile={false}
              >
                <div className="p-6 sm:p-7 rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B] space-y-3">
                  <h3 className="text-[18px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                    {project.developerName}
                  </h3>
                  {project.developerContext?.developerStory && (
                    <p className="text-[14.5px] text-[#4A4642] dark:text-[#D4D4D8] leading-[1.65] max-w-4xl">
                      {project.developerContext.developerStory}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-8 pt-3 text-[14px]">
                    {project.developerContext?.totalDeliveredSqFt && (
                      <div>
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">Delivered</span>
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                          {project.developerContext.totalDeliveredSqFt}
                        </span>
                      </div>
                    )}
                    {!isLegalHidden && project.reraNumber && project.reraNumber !== 'Verified Upon Inquiry' && (
                      <div>
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">RERA Registration</span>
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                          {project.reraNumber}
                        </span>
                      </div>
                    )}
                    {project.status && (
                      <div>
                        <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] block">Project Status</span>
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {project.status}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </PublicMobileAccordion>
            )}

            {/* Other Available Listings in Project or Folder */}
            {(otherListings.length > 0 || backDirectory) && (
              <PublicMobileAccordion
                id="sec-other-listings"
                title="Explore Other Listings"
                subtitle={
                  backDirectory
                    ? `Available configurations and inventory in ${backDirectory.name}`
                    : `More available inventory in ${project.name}`
                }
                summary={
                  otherListings.length > 0
                    ? `${otherListings.length} other ${isBrokerProperty ? 'listings' : 'units'} available`
                    : `Browse ${backDirectory?.name || project.name}`
                }
                defaultOpenMobile={true}
                headerAction={
                  backDirectory ? (
                    <a
                      href={`/p/folder/${encodeURIComponent(backDirectory.shareSlug)}${
                        subSlug ? `?sub=${encodeURIComponent(subSlug)}` : ''
                      }`}
                      className={`${styles.tactileButton} inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[#F6F5F2] dark:bg-[#16161B] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26] text-[13.5px] font-medium text-[#181715] dark:text-[#F5F4F2] transition-colors cursor-pointer`}
                    >
                      <span>View All in {backDirectory.name}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  ) : undefined
                }
              >

                {otherListings.length > 0 ? (
                  <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 sm:-mx-8 sm:px-8 md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {otherListings.slice(0, 6).map((other) => {
                      const otherCategory = inferListingCategory(other, project);
                      const otherArea =
                        other.areaUnit && other.areaUnit !== 'Sq.Ft' && other.landAreaValue
                          ? `${other.landAreaValue} ${other.areaUnit}`
                          : `${(other.carpetAreaSqFt || other.superBuiltUpSqFt || 0).toLocaleString('en-IN')} sq.ft`;
                      const otherPrice =
                        isPriceHidden || other.priceMasked
                          ? 'Price on Request'
                          : formatMoneyCompact(other.totalAgreementValue, other.currency || unit.currency);
                      const otherRate =
                        !isPriceHidden &&
                        !other.priceMasked &&
                        other.baseRatePerSqFt > 0 &&
                        otherCategory !== 'Agricultural'
                          ? `${other.currency === 'AED' ? 'AED ' : '₹'}${other.baseRatePerSqFt.toLocaleString('en-IN')} / sq.ft`
                          : null;
                      const otherPhoto =
                        other.assets?.heroImage ||
                        other.assets?.galleryImages?.[0] ||
                        project.heroImage ||
                        FALLBACK_HERO_IMAGE;
                      const otherTitle = isBrokerProperty
                        ? other.unitType || 'Verified Property'
                        : `${other.unitType} · Unit ${other.unitNumber}`;
                      const otherSub = [
                        other.tower ? other.tower : null,
                        other.floor !== undefined && other.floor !== null && otherCategory !== 'Agricultural'
                          ? `Floor ${other.floor}`
                          : null,
                        other.facing || project.location
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <a
                          key={other._id}
                          href={buildUnitHref(other)}
                          className={`${styles.cardSurface} ${styles.interactiveCard} w-[78vw] max-w-[300px] shrink-0 snap-start md:w-auto md:max-w-none group block p-3.5 rounded-[22px] bg-[#F6F5F2] dark:bg-[#16161B] border border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/20 transition-all duration-200 cursor-pointer`}
                        >
                          <div className="relative aspect-[16/10] w-full rounded-[16px] overflow-hidden bg-black/[0.04] dark:bg-white/[0.04]">
                            <img
                              src={otherPhoto}
                              alt={otherTitle}
                              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                            />
                          </div>

                          <div className="pt-3 pb-1 px-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-semibold text-[15px] text-[#181715] dark:text-[#F5F4F2] truncate group-hover:text-[#C8410B] dark:group-hover:text-[#FB923C] transition-colors">
                                {otherTitle}
                              </h3>
                              <ArrowUpRight className="w-4 h-4 text-[#4A4642] dark:text-[#B5B0AA] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5" />
                            </div>

                            <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] truncate">
                              {otherSub}
                            </p>

                            <p className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA]">
                              {otherArea} · {other.status || 'Available'}
                            </p>

                            <div className="pt-1.5 flex items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-2">
                                <span className="font-semibold text-[15.5px] text-[#181715] dark:text-white tabular-nums">
                                  {otherPrice}
                                </span>
                                {otherRate && (
                                  <span className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
                                    {otherRate}
                                  </span>
                                )}
                              </div>

                              {!isLegalHidden && other.isOcReceived && (
                                <span className="text-[12.5px] font-medium text-[#15803D] dark:text-[#4ADE80]">
                                  OC Ready
                                </span>
                              )}
                            </div>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-[#F6F5F2] dark:bg-[#16161B] text-center space-y-3">
                    <p className="text-[14.5px] text-[#4A4642] dark:text-[#B5B0AA]">
                      You are viewing the featured unit for this showcase. Return to the directory to explore full collections and upcoming phases.
                    </p>
                    {backDirectory && (
                      <a
                        href={`/p/folder/${encodeURIComponent(backDirectory.shareSlug)}${
                          subSlug ? `?sub=${encodeURIComponent(subSlug)}` : ''
                        }`}
                        className={`${styles.tactileButton} inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[#181715] dark:bg-white text-white dark:text-[#181715] text-[13.5px] font-semibold cursor-pointer`}
                      >
                        <span>Open {backDirectory.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </PublicMobileAccordion>
            )}
          </div>
        </main>

        {/* Mobile Sticky Bottom Bar */}
        <div className={`${styles.glassBottomBar} fixed bottom-0 inset-x-0 z-40 md:hidden p-3 px-4 flex items-center justify-between gap-3`}>
          <div>
            <span className="text-[12px] text-[#4A4642] dark:text-[#B5B0AA] block">Price</span>
            <span className="font-semibold text-[15px] text-[#181715] dark:text-white tabular-nums">
              {formattedPrice}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isContactHidden && (
              <button
                type="button"
                onClick={handleDirectWhatsApp}
                className={`${styles.whatsappSolid} ${styles.tactileButton} px-3.5 min-h-[44px] rounded-xl font-semibold text-[13px] flex items-center gap-1.5 cursor-pointer`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('public-tour-booking-card')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className={`${styles.tactileButton} px-4 min-h-[44px] rounded-xl bg-[#C8410B] hover:bg-[#9A3412] text-white font-semibold text-[13px] shadow-[0_2px_10px_rgba(200,65,11,0.28)] cursor-pointer`}
            >
              Book Visit
            </button>
          </div>
        </div>

        {/* Floor Plan Fullscreen Modal with Interactive Zoom Controls */}
        <AnimatePresence>
          {isFloorPlanZoomed && hasFloorPlan && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-black/92 flex flex-col p-4 backdrop-blur-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 text-white mb-2">
                <div>
                  <h3 className="font-semibold text-[15px]">Floor Plan · {pageHeading}</h3>
                  <p className="text-[13px] text-[#B5B0AA]">Area: {areaLabel}</p>
                </div>

                <div className="flex items-center gap-2">
                  {!floorPlanIsPdf && (
                    <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15">
                      {BLUEPRINT_ZOOM_LEVELS.map((z) => {
                        const active = blueprintZoom === z;
                        return (
                          <button
                            key={z}
                            type="button"
                            onClick={() => setBlueprintZoom(z)}
                            className={`relative px-2.5 min-h-[28px] rounded-lg text-[12.5px] font-medium tabular-nums cursor-pointer ${
                              active ? 'bg-white text-[#181715] font-semibold' : 'text-zinc-200 hover:text-white'
                            }`}
                          >
                            {z}x
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsFloorPlanZoomed(false)}
                    aria-label="Close floor plan"
                    className={`${styles.glassOverlayChrome} relative w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div
                onClick={(e) => {
                  if (e.target === e.currentTarget) setIsFloorPlanZoomed(false);
                }}
                className="flex-1 overflow-auto flex items-center justify-center p-4"
              >
                {floorPlanIsPdf ? (
                  <iframe
                    src={unit.assets!.floorPlanUrl}
                    title="Architectural Floor Plan PDF"
                    className="w-full max-w-5xl h-[82vh] rounded-xl bg-white border-0"
                  />
                ) : (
                  <img
                    src={unit.assets!.floorPlanUrl}
                    alt="Floor Plan Fullscreen"
                    onDoubleClick={() =>
                      setBlueprintZoom((prev) => (prev === 1 ? 1.75 : prev === 1.75 ? 2.5 : 1))
                    }
                    style={{
                      transform: `scale(${blueprintZoom})`,
                      transformOrigin: 'center center'
                    }}
                    className="max-h-[82vh] max-w-full object-contain rounded-xl bg-white p-4 transition-transform duration-200 ease-out cursor-zoom-in"
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Share Modal */}
        <AnimatePresence>
          {isShareModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsShareModalOpen(false);
              }}
              className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-xs"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#1A1A20] border border-black/[0.08] dark:border-white/12 shadow-2xl relative space-y-4"
              >
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  aria-label="Close share dialog"
                  className={`${styles.tactileButton} absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white hover:bg-[#F6F5F2] dark:hover:bg-white/10 cursor-pointer`}
                >
                  <X className="w-4 h-4" />
                </button>

                <div>
                  <h3 className="font-semibold text-[16px] text-[#181715] dark:text-white">
                    Share Listing
                  </h3>
                  <p className="text-[13.5px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5">
                    Copy the public link or send it directly to a client
                  </p>
                </div>

                <div className="space-y-3">
                  {!isContactHidden && (
                    <button
                      type="button"
                      onClick={handleDirectWhatsApp}
                      className={`${styles.whatsappSolid} ${styles.tactileButton} w-full min-h-[42px] py-2 rounded-xl font-semibold text-[13.5px] flex items-center justify-center gap-2 cursor-pointer`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Share via WhatsApp</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={typeof window !== 'undefined' ? window.location.href : ''}
                      className="flex-1 px-3 py-2.5 rounded-xl border border-black/[0.08] dark:border-white/12 bg-[#F6F5F2] dark:bg-[#121216] text-[13px] text-[#181715] dark:text-[#F5F4F2] select-all outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className={`${styles.tactileButton} px-3.5 min-h-[40px] py-2 rounded-xl border border-black/[0.09] dark:border-white/15 bg-white dark:bg-[#23242C] text-[#181715] dark:text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
