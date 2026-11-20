// ═══════════════════════════════════════════════════════
// Core Vastu — Life-Benefit Tagging & Constructive Framing
// Pure functions. No React. No external dependencies.
//
// Translates deterministic 16-zone geometry, Brahmasthan,
// Devta placement, and placed items into positive,
// client-safe life-benefit support scores and tags.
// ═══════════════════════════════════════════════════════

import {
    Point,
    SectorOverlap,
    ZoneResult,
    VastuDirection,
    DIRECTION_LABELS,
} from "@/features/vastuflow/core/geometry/types";
import { VastuItem, PlacementStatus } from "@/features/vastuflow/core/geometry/vastu-rules";
import { DevtaCell } from "@/features/vastuflow/core/geometry/devtas";
import { computePolygonArea, pointInPolygon } from "@/features/vastuflow/core/geometry/polygon";

export type VastuFocusId =
    | "overview"
    | "prosperity"
    | "health"
    | "stability"
    | "growth";

export type LifeBenefitPillarId = Exclude<VastuFocusId, "overview">;

export interface FocusOption {
    id: VastuFocusId;
    icon: string;
    label: string;
    shortLabel: string;
    subtitle: string;
    keyZones: VastuDirection[];
}

export const VASTU_FOCUS_OPTIONS: FocusOption[] = [
    {
        id: "overview",
        icon: "🔮",
        label: "Vastu Harmony Overview",
        shortLabel: "All Benefits",
        subtitle: "Complete home harmony across all 4 life goals",
        keyZones: [],
    },
    {
        id: "prosperity",
        icon: "💰",
        label: "Focus: Prosperity (Entrance)",
        shortLabel: "Prosperity",
        subtitle: "Career momentum, cash flow & new opportunities",
        keyZones: ["N", "NNE", "NE", "E", "SE", "W"],
    },
    {
        id: "health",
        icon: "🌿",
        label: "Focus: Health & Agni",
        shortLabel: "Health & Agni",
        subtitle: "Vitality, kitchen fire harmony & natural energy flow",
        keyZones: ["SE", "SSE", "S", "E", "NNE", "NE"],
    },
    {
        id: "stability",
        icon: "🏡",
        label: "Focus: Stability (Master Bed)",
        shortLabel: "Stability",
        subtitle: "Grounding, restful sleep & strong family bonds",
        keyZones: ["SW", "S", "SSW", "W", "NW"],
    },
    {
        id: "growth",
        icon: "🎓",
        label: "Focus: Children & Growth",
        shortLabel: "Children & Growth",
        subtitle: "Clarity, focus, learning & future growth",
        keyZones: ["NE", "ENE", "E", "WSW", "N"],
    },
];

export interface ClientStatusDisplay {
    label: string;
    shortLabel: string;
    color: string;
    bgColor: string;
    isTunable: boolean;
}

/**
 * Client-safe, zero-dosh presentation labels for placed items.
 * Preserves deterministic rules internally while avoiding alarming fear language.
 */
export function getClientPlacementDisplay(status: PlacementStatus): ClientStatusDisplay {
    switch (status) {
        case "best":
            return {
                label: "★ PRIME ALIGNMENT",
                shortLabel: "Prime Alignment",
                color: "var(--good)",
                bgColor: "var(--good-bg)",
                isTunable: false,
            };
        case "good":
            return {
                label: "✓ STRONG SUPPORT",
                shortLabel: "Strong Support",
                color: "var(--good-soft, #5cb85c)",
                bgColor: "var(--good-bg)",
                isTunable: false,
            };
        case "bad":
            return {
                label: "✦ TUNABLE ZONE",
                shortLabel: "Tunable Zone",
                color: "var(--accent-gold)",
                bgColor: "var(--accent-gold-pale, #FDF5E0)",
                isTunable: true,
            };
        case "worst":
            return {
                label: "✦ EASY HARMONIZATION",
                shortLabel: "Easy Harmonization",
                color: "var(--warning, #B87333)",
                bgColor: "var(--warning-bg, #FDF3E7)",
                isTunable: true,
            };
    }
}

export function getClientZoneDisplay(status: ZoneResult["status"]): {
    label: string;
    color: string;
    badgeClass: string;
} {
    switch (status) {
        case "good":
            return { label: "Harmonious", color: "var(--good)", badgeClass: "badge-good" };
        case "moderate":
            return { label: "Balanced", color: "var(--accent-gold)", badgeClass: "badge-moderate" };
        case "critical":
            return { label: "Tunable", color: "var(--warning, #B87333)", badgeClass: "badge-moderate" };
    }
}

export interface SnapshotPlacedItem {
    id: string;
    type: VastuItem;
    point: Point;
    zone: string;
    devta?: string;
    status: PlacementStatus;
    customName?: string;
}

export interface VastuAnalysisSnapshot {
    polygon: Point[];
    polygonArea: number;
    centroid: Point | null;
    scaleRatio: number;
    scaleUnit: "feet" | "meters";
    sectorOverlaps: SectorOverlap[];
    zoneResults: ZoneResult[];
    devtaZones: DevtaCell[];
    overallScore: number;
    pointerDegree: number | null;
    placedItems: SnapshotPlacedItem[];
}

export interface LifeBenefitPillar {
    id: LifeBenefitPillarId;
    icon: string;
    label: string;
    focusTitle: string;
    tagline: string;
    supportScore: number; // 0-100
    complianceBadge: "Prime Match" | "Strong Support" | "Well Supported" | "Harmonizable";
    keyZones: VastuDirection[];
    benefits: string[];
    enhancementTips: string[];
    matchingItems: Array<{
        item: string;
        zone: string;
        clientStatus: string;
    }>;
}

export interface BrahmasthanSummary {
    centroid: Point | null;
    areaPx: number;
    areaReal: number;
    percentOfTotal: number;
    isOpen: boolean;
    statusText: string;
}

export interface EntranceSummary {
    detected: boolean;
    source: "placed_item" | "pointer_degree" | "none";
    direction?: VastuDirection;
    directionLabel?: string;
    devta?: string;
    degree?: number;
    clientStatus: string;
    benefitNote: string;
}

export interface LifeBenefitProfile {
    overallSupportScore: number;
    overallGrade: string;
    harmoniousZoneCount: number;
    totalZoneCount: number;
    brahmasthan: BrahmasthanSummary;
    entrance: EntranceSummary;
    pillars: LifeBenefitPillar[];
}

interface PillarConfig {
    id: LifeBenefitPillarId;
    icon: string;
    label: string;
    focusTitle: string;
    tagline: string;
    keyZones: VastuDirection[];
    relevantItems: VastuItem[];
    zoneBenefitCopy: Partial<Record<VastuDirection, string>>;
    defaultStrength: string;
    defaultTip: string;
}

const PILLAR_CONFIGS: PillarConfig[] = [
    {
        id: "prosperity",
        icon: "💰",
        label: "Wealth & Prosperity",
        focusTitle: "Prosperity & Entrance Flow",
        tagline: "Career opportunities, cash liquidity & abundant inflow",
        keyZones: ["N", "NNE", "NE", "E", "SE", "W"],
        relevantItems: ["Entrance", "Locker", "Office Desk", "Water Pump/Bore", "Underground Watertank", "Mirror"],
        zoneBenefitCopy: {
            N: "Balanced North (Kuber) sector supports fresh career leads and steady income flow.",
            NE: "Open North-East sector invites clarity and high-value opportunities.",
            E: "Strong East presence nurtures networking, social goodwill, and business reach.",
            SE: "Active South-East zone sustains smooth cash liquidity and financial momentum.",
            W: "Well-proportioned West (Varun) sector encourages long-term gains and savings retention.",
        },
        defaultStrength: "Balanced directional energy creates a welcoming foundation for career and financial growth.",
        defaultTip: "Accentuate the North or entrance foyer with warm lighting, a subtle brass nameplate, or a lush green indoor plant to amplify welcoming energy.",
    },
    {
        id: "health",
        icon: "🌿",
        label: "Health & Vitality",
        focusTitle: "Health, Agni & Well-Being",
        tagline: "Natural vitality, immunity, kitchen fire harmony & freshness",
        keyZones: ["SE", "SSE", "S", "E", "NNE", "NE"],
        relevantItems: ["Kitchen", "Dining Table", "Balcony", "Toilets", "Fridge", "Washing Machine"],
        zoneBenefitCopy: {
            SE: "South-East (Agni) alignment fuels healthy vitality, warmth, and family nourishment.",
            NNE: "North-North-East (Health & Immunity) presence supports restorative wellness.",
            E: "Generous East orientation welcomes refreshing morning energy and natural lightness.",
            SSE: "South-South-East coverage promotes physical stamina and everyday confidence.",
        },
        defaultStrength: "Harmonious spatial proportions encourage fresh circulation and comfortable daily living.",
        defaultTip: "Use breathable natural fabrics, warm ambient kitchen lighting, and indoor air-purifying plants (like peace lily or snake plant) to elevate vitality.",
    },
    {
        id: "stability",
        icon: "🏡",
        label: "Stability & Family Peace",
        focusTitle: "Master Suite, Grounding & Harmony",
        tagline: "Deep restful sleep, emotional security & decisive leadership",
        keyZones: ["SW", "S", "SSW", "W", "NW"],
        relevantItems: ["Master Bedroom", "Family Photo", "Stairs", "Overhead Watertank", "AC", "Dining Table"],
        zoneBenefitCopy: {
            SW: "Grounded South-West (Earth) zone fosters deep family bonding, stability, and long-term security.",
            S: "Balanced South sector encourages relaxation, peaceful sleep, and household recognition.",
            W: "Supportive West geometry strengthens fulfillment and steady life progress.",
            NW: "Harmonious North-West sector attracts helpful relationships and supportive community.",
        },
        defaultStrength: "Steady earth-zone proportions provide a calm, grounded sense of belonging for the household.",
        defaultTip: "Introduce warm earth tones (sand, beige, muted gold) and cozy layered textiles in the master suite to reinforce calm, restorative sleep.",
    },
    {
        id: "growth",
        icon: "🎓",
        label: "Children & Growth",
        focusTitle: "Learning, Focus & Future Growth",
        tagline: "Sharp academic focus, creativity & personal evolution",
        keyZones: ["NE", "ENE", "E", "WSW", "N"],
        relevantItems: ["Kids Bedroom", "Study Table", "Pooja/Mandir", "Trophies and Medals", "Clock", "Office Desk"],
        zoneBenefitCopy: {
            NE: "Clear North-East (Wisdom) sector promotes calm concentration and inspired thinking.",
            WSW: "Well-supported West-South-West (Education & Savings) zone strengthens study habits and retention.",
            ENE: "Cheerful East-North-East sector brings lightness, creativity, and joyful energy.",
            E: "Active East presence boosts curiosity, motivation, and social confidence.",
        },
        defaultStrength: "Open directional balance supports focus, creativity, and steady personal development.",
        defaultTip: "Position study desks facing East or North with bright task lighting and clutter-free shelving to keep focus sharp.",
    },
];

function getComplianceBadge(score: number): LifeBenefitPillar["complianceBadge"] {
    if (score >= 85) return "Prime Match";
    if (score >= 70) return "Strong Support";
    if (score >= 55) return "Well Supported";
    return "Harmonizable";
}

function getOverallGrade(score: number): string {
    if (score >= 85) return "Grade A+ · Prime Vastu Harmony";
    if (score >= 75) return "Grade A · Highly Supportive";
    if (score >= 62) return "Grade B+ · Well Balanced";
    return "Grade B · Easily Harmonizable";
}

export function getItemBenefitCategory(itemType: VastuItem): LifeBenefitPillarId {
    for (const cfg of PILLAR_CONFIGS) {
        if (cfg.relevantItems.includes(itemType)) return cfg.id;
    }
    return "stability";
}

function computeBrahmasthan(state: VastuAnalysisSnapshot): BrahmasthanSummary {
    const brahmaCell = state.devtaZones.find((z) => z.type === "brahmasthan");
    const areaPx = brahmaCell
        ? brahmaCell.polygons.reduce((acc, p) => acc + computePolygonArea(p), 0)
        : 0;
    const areaReal = state.scaleRatio > 0 ? areaPx * state.scaleRatio * state.scaleRatio : 0;
    const percentOfTotal = state.polygonArea > 0 ? (areaPx / state.polygonArea) * 100 : 0;

    let hasOverlap = false;
    if (brahmaCell && state.placedItems.length > 0) {
        for (const item of state.placedItems) {
            if (brahmaCell.polygons.some((poly) => pointInPolygon(item.point, poly))) {
                hasOverlap = true;
                break;
            }
        }
    }

    return {
        centroid: state.centroid ? { x: Number(state.centroid.x.toFixed(1)), y: Number(state.centroid.y.toFixed(1)) } : null,
        areaPx: Number(areaPx.toFixed(1)),
        areaReal: Number(areaReal.toFixed(1)),
        percentOfTotal: Number(percentOfTotal.toFixed(1)),
        isOpen: !hasOverlap,
        statusText: !hasOverlap
            ? "Open & unobstructed center — supports free natural energy circulation across all rooms."
            : "Active central hub — keep lighting bright and uncluttered for optimal energy flow.",
    };
}

function computeEntranceSummary(state: VastuAnalysisSnapshot): EntranceSummary {
    const placedEntrance = state.placedItems.find((i) => i.type === "Entrance");
    if (placedEntrance) {
        const dir = placedEntrance.zone as VastuDirection;
        const display = getClientPlacementDisplay(placedEntrance.status);
        const benefitNote =
            placedEntrance.status === "best" || placedEntrance.status === "good"
                ? `Main entrance in ${DIRECTION_LABELS[dir] || dir}${placedEntrance.devta ? ` (${placedEntrance.devta} pada)` : ""} welcomes positive momentum and auspicious arrival energy.`
                : `Main entrance in ${DIRECTION_LABELS[dir] || dir}${placedEntrance.devta ? ` (${placedEntrance.devta} pada)` : ""} can be effortlessly harmonized with warm foyer lighting, a brass threshold accent, and lush welcome greenery.`;
        return {
            detected: true,
            source: "placed_item",
            direction: dir,
            directionLabel: DIRECTION_LABELS[dir] || dir,
            devta: placedEntrance.devta,
            clientStatus: display.shortLabel,
            benefitNote,
        };
    }

    if (state.pointerDegree !== null && Number.isFinite(state.pointerDegree)) {
        const deg = ((Math.floor(state.pointerDegree) % 360) + 360) % 360;
        const dirs: VastuDirection[] = [
            "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
            "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
        ];
        const idx = Math.floor(((deg + 11.25) % 360) / 22.5);
        const dir = dirs[idx] || "N";
        const favorableDirs: VastuDirection[] = ["N", "NNE", "NE", "ENE", "E", "S", "W", "NW"];
        const isFavorable = favorableDirs.includes(dir);
        return {
            detected: true,
            source: "pointer_degree",
            direction: dir,
            directionLabel: DIRECTION_LABELS[dir],
            degree: deg,
            clientStatus: isFavorable ? "Prime Alignment" : "Tunable Zone",
            benefitNote: isFavorable
                ? `Entrance oriented at ${deg}° (${DIRECTION_LABELS[dir]}) invites uplifting arrival energy and prosperity.`
                : `Entrance oriented at ${deg}° (${DIRECTION_LABELS[dir]}) pairs well with welcoming entryway lighting and brass threshold detailing.`,
        };
    }

    return {
        detected: false,
        source: "none",
        clientStatus: "Ready to Mark",
        benefitNote: "Place the Entrance item or enter an Entrance Pointer angle to unlock personalized entrance insights.",
    };
}

/**
 * Computes the complete, client-safe Life-Benefit Profile from deterministic geometry.
 */
export function computeLifeBenefitProfile(state: VastuAnalysisSnapshot): LifeBenefitProfile {
    const zoneMap = new Map<VastuDirection, ZoneResult>();
    state.zoneResults.forEach((z) => zoneMap.set(z.direction, z));

    const brahmasthan = computeBrahmasthan(state);
    const entrance = computeEntranceSummary(state);

    const pillars: LifeBenefitPillar[] = PILLAR_CONFIGS.map((cfg) => {
        // 1. Base geometric score across this pillar's key zones (0-100)
        const relevantZoneResults = cfg.keyZones
            .map((dir) => zoneMap.get(dir))
            .filter((z): z is ZoneResult => Boolean(z));

        const avgZoneScore =
            relevantZoneResults.length > 0
                ? relevantZoneResults.reduce((sum, z) => sum + z.score, 0) / relevantZoneResults.length
                : state.overallScore / 10;

        // Convert 0-10 geometric score into a realistic supportive scale (floor 52 so normal layouts aren't harshly penalized)
        let score = Math.round(52 + (avgZoneScore / 10) * 44);

        // 2. Factor in placed items relevant to this pillar
        const matchingPlaced = state.placedItems.filter((item) => cfg.relevantItems.includes(item.type));
        let itemBonus = 0;
        const benefits: string[] = [];
        const enhancementTips: string[] = [];

        matchingPlaced.forEach((item) => {
            const name = item.customName || item.type;
            const zoneLabel = DIRECTION_LABELS[item.zone as VastuDirection] || item.zone;
            if (item.status === "best") {
                itemBonus += 6;
                benefits.push(
                    `${name} in ${zoneLabel} is in prime alignment — strongly supporting ${cfg.label.toLowerCase()}.`
                );
            } else if (item.status === "good") {
                itemBonus += 3;
                benefits.push(
                    `${name} in ${zoneLabel} provides steady, harmonious support for ${cfg.label.toLowerCase()}.`
                );
            } else {
                // Constructive gentle adjustment — never crashes score or uses fear language
                itemBonus -= 3;
                enhancementTips.push(
                    `${name} (${zoneLabel}): Balance naturally with warm lighting, indoor greenery, or subtle accent finishes — zero structural changes required.`
                );
            }
        });

        // Brahmasthan boost for Health & Vitality
        if (cfg.id === "health" && brahmasthan.isOpen && state.centroid) {
            itemBonus += 3;
            benefits.push("Clear central Brahmasthan allows smooth air, light, and energy flow throughout the home.");
        }

        // Entrance pointer boost for Prosperity when no placed entrance item exists
        if (cfg.id === "prosperity" && entrance.source === "pointer_degree") {
            if (entrance.clientStatus === "Prime Alignment") {
                itemBonus += 5;
                benefits.push(entrance.benefitNote);
            } else {
                enhancementTips.push(entrance.benefitNote);
            }
        }

        // 3. Add top geometric zone strengths for this pillar
        const topZones = [...relevantZoneResults]
            .filter((z) => z.score >= 7.0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 2);

        topZones.forEach((z) => {
            const copy = cfg.zoneBenefitCopy[z.direction];
            if (copy && !benefits.includes(copy)) {
                benefits.push(copy);
            }
        });

        // Gentle tip if a pillar zone is compact
        const compactZone = relevantZoneResults.find((z) => z.areaPercent < 3.5);
        if (compactZone && enhancementTips.length < 2) {
            enhancementTips.push(
                `${DIRECTION_LABELS[compactZone.direction]} is compact (${compactZone.areaPercent.toFixed(1)}%) — brighten with light wall tones or a decorative mirror to visually expand its energy.`
            );
        }

        if (benefits.length === 0) {
            benefits.push(cfg.defaultStrength);
        }
        if (enhancementTips.length === 0) {
            enhancementTips.push(cfg.defaultTip);
        }

        score = Math.max(50, Math.min(98, score + itemBonus));

        return {
            id: cfg.id,
            icon: cfg.icon,
            label: cfg.label,
            focusTitle: cfg.focusTitle,
            tagline: cfg.tagline,
            supportScore: score,
            complianceBadge: getComplianceBadge(score),
            keyZones: cfg.keyZones,
            benefits: benefits.slice(0, 3),
            enhancementTips: enhancementTips.slice(0, 2),
            matchingItems: matchingPlaced.map((i) => ({
                item: i.customName || i.type,
                zone: i.zone,
                clientStatus: getClientPlacementDisplay(i.status).shortLabel,
            })),
        };
    });

    const overallSupportScore =
        pillars.length > 0
            ? Math.round(pillars.reduce((sum, p) => sum + p.supportScore, 0) / pillars.length)
            : state.overallScore;

    const harmoniousZoneCount = state.zoneResults.filter((z) => z.status === "good").length;

    return {
        overallSupportScore,
        overallGrade: getOverallGrade(overallSupportScore),
        harmoniousZoneCount,
        totalZoneCount: state.zoneResults.length || 16,
        brahmasthan,
        entrance,
        pillars,
    };
}
