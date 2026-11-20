"use client";
import React, { useMemo, useState } from "react";
import AreaAnalysisModal from "./AreaAnalysisModal";

import { ProjectState, ProjectAction } from "@/features/vastuflow/state/project-state";
import { Phase, isPhaseAtLeast } from "@/features/vastuflow/state/phase";
import {
    VASTU_FOCUS_OPTIONS,
    VastuFocusId,
    computeLifeBenefitProfile,
    getClientPlacementDisplay,
    getClientZoneDisplay,
} from "@/features/vastuflow/core/vastu/benefits";

interface AnalysisPanelProps {
    state: ProjectState;
    dispatch: React.Dispatch<ProjectAction>;
    onDownloadReport?: () => void;
    onExportJSON?: () => void;
    onSyncToInventory?: () => void;
    isSyncingInventory?: boolean;
    syncSuccessUrl?: string | null;
    syncError?: string | null;
    syncLabel?: string;
}

export default function AnalysisPanel({
    state,
    dispatch,
    onDownloadReport,
    onExportJSON,
    onSyncToInventory,
    isSyncingInventory = false,
    syncSuccessUrl,
    syncError,
    syncLabel,
}: AnalysisPanelProps) {
    const {
        phase,
        zoneResults,
        analysisSummary,
        activeTab,
        placedItems,
        selectedFocus,
    } = state;
    const hasAnalysis = isPhaseAtLeast(phase, Phase.ANALYZED);

    const [isGraphModalOpen, setIsGraphModalOpen] = useState(false);
    const [overlaySubView, setOverlaySubView] = useState<"benefits" | "zones">("benefits");
    const [expandedPillarId, setExpandedPillarId] = useState<string | null>(null);

    const benefitProfile = useMemo(
        () => (hasAnalysis ? computeLifeBenefitProfile(state) : null),
        [hasAnalysis, state]
    );

    const displayScore = benefitProfile ? benefitProfile.overallSupportScore : state.overallScore;
    const circumference = 2 * Math.PI * 27;
    const dashArray = hasAnalysis
        ? `${(displayScore / 100) * circumference} ${circumference}`
        : `0 ${circumference}`;
    const scoreColor =
        displayScore >= 75
            ? "var(--good)"
            : displayScore >= 60
                ? "var(--accent-gold)"
                : "var(--warning, #B87333)";

    // Put the selected focus pillar first when a specific focus is chosen
    const orderedPillars = useMemo(() => {
        if (!benefitProfile) return [];
        if (selectedFocus === "overview") return benefitProfile.pillars;
        return [...benefitProfile.pillars].sort((a, b) =>
            a.id === selectedFocus ? -1 : b.id === selectedFocus ? 1 : 0
        );
    }, [benefitProfile, selectedFocus]);

    return (
        <div className="analysis-panel">
            <div className="analysis-header">
                <div className="analysis-title">Vastu Harmony Report</div>
                <div className="analysis-subtitle">
                    {hasAnalysis
                        ? `${zoneResults.length} directional zones · ${
                              state.scaleRatio > 0
                                  ? `${(state.polygonArea * state.scaleRatio * state.scaleRatio).toFixed(0)} ${state.scaleUnit === "meters" ? "sq m" : "sq ft"}`
                                  : `${state.polygonArea.toFixed(0)} px²`
                          }`
                        : "Outline your flat to unlock harmony scores & benefits"}
                </div>

                {/* Buyer Focus Dropdown */}
                {hasAnalysis && (
                    <div style={{ marginTop: 10 }}>
                        <div
                            style={{
                                fontSize: 8,
                                fontFamily: "var(--font-mono)",
                                letterSpacing: "0.08em",
                                color: "var(--text-tertiary)",
                                textTransform: "uppercase",
                                marginBottom: 4,
                            }}
                        >
                            BUYER FOCUS & BENEFIT LENS
                        </div>
                        <select
                            value={selectedFocus}
                            onChange={(e) => {
                                const next = e.target.value as VastuFocusId;
                                dispatch({ type: "SET_FOCUS", focus: next });
                                if (next !== "overview") {
                                    setExpandedPillarId(next);
                                    setOverlaySubView("benefits");
                                }
                            }}
                            style={{
                                width: "100%",
                                padding: "7px 9px",
                                borderRadius: 7,
                                border: "1.5px solid var(--border-bright)",
                                background: "var(--surface)",
                                color: "var(--text-primary)",
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: "pointer",
                                outline: "none",
                            }}
                        >
                            {VASTU_FOCUS_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                    {opt.icon} {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {activeTab === "overlay" ? (
                <>
                    {/* Score Ring */}
                    <div className="score-ring-wrap">
                        <div className="score-ring">
                            <svg viewBox="0 0 64 64">
                                <circle cx="32" cy="32" r="27" stroke="var(--border)" strokeWidth="5" fill="none" />
                                {hasAnalysis && (
                                    <circle
                                        cx="32"
                                        cy="32"
                                        r="27"
                                        stroke={scoreColor}
                                        strokeWidth="5"
                                        fill="none"
                                        strokeDasharray={dashArray}
                                        strokeLinecap="round"
                                        style={{ transition: "stroke-dasharray 0.6s ease" }}
                                    />
                                )}
                            </svg>
                            <div className="score-ring-label">
                                <span className="score-num">{hasAnalysis ? displayScore : "—"}</span>
                                <span className="score-denom">%</span>
                            </div>
                        </div>
                        <div className="score-meta">
                            <div className="score-house">
                                {hasAnalysis && benefitProfile ? benefitProfile.overallGrade : "Awaiting Outline"}
                            </div>
                            <div className="score-address">
                                {hasAnalysis
                                    ? analysisSummary
                                    : "Complete your flat outline to see how well this unit supports your goals."}
                            </div>
                            {hasAnalysis && benefitProfile && (
                                <div className="score-status" style={{ color: "var(--good)" }}>
                                    ✓ {benefitProfile.harmoniousZoneCount} / {benefitProfile.totalZoneCount} Harmonious Zones
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Sub-view Switcher: Life Benefits vs 16 Zones */}
                    {hasAnalysis && (
                        <div
                            style={{
                                display: "flex",
                                borderBottom: "1px solid var(--border)",
                                background: "var(--surface-2)",
                            }}
                        >
                            <button
                                onClick={() => setOverlaySubView("benefits")}
                                style={{
                                    flex: 1,
                                    padding: "8px 6px",
                                    background: "none",
                                    border: "none",
                                    borderBottom:
                                        overlaySubView === "benefits"
                                            ? "2px solid var(--accent-gold)"
                                            : "2px solid transparent",
                                    color:
                                        overlaySubView === "benefits"
                                            ? "var(--accent-gold)"
                                            : "var(--text-secondary)",
                                    fontFamily: "var(--font-mono)",
                                    fontSize: 9,
                                    fontWeight: 700,
                                    letterSpacing: "0.06em",
                                    cursor: "pointer",
                                }}
                            >
                                LIFE BENEFITS
                            </button>
                            <button
                                onClick={() => setOverlaySubView("zones")}
                                style={{
                                    flex: 1,
                                    padding: "8px 6px",
                                    background: "none",
                                    border: "none",
                                    borderBottom:
                                        overlaySubView === "zones"
                                            ? "2px solid var(--accent-gold)"
                                            : "2px solid transparent",
                                    color:
                                        overlaySubView === "zones"
                                            ? "var(--accent-gold)"
                                            : "var(--text-secondary)",
                                    fontFamily: "var(--font-mono)",
                                    fontSize: 9,
                                    fontWeight: 700,
                                    letterSpacing: "0.06em",
                                    cursor: "pointer",
                                }}
                            >
                                16 ZONES
                            </button>
                        </div>
                    )}

                    {/* Body: Benefits Scorecard OR 16 Zones Table */}
                    <div className="zone-table-wrap">
                        {!hasAnalysis ? (
                            <div
                                style={{
                                    padding: "32px 18px",
                                    textAlign: "center",
                                    color: "var(--text-tertiary)",
                                    fontFamily: "var(--font-mono)",
                                    fontSize: 10,
                                    lineHeight: 1.8,
                                }}
                            >
                                No analysis data yet.
                                <br />
                                Outline the flat on the canvas and click Finish Outline to compute life-benefit support scores.
                            </div>
                        ) : overlaySubView === "benefits" && benefitProfile ? (
                            <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
                                {orderedPillars.map((pillar) => {
                                    const isFocused = selectedFocus === pillar.id;
                                    const isExpanded = isFocused || expandedPillarId === pillar.id;
                                    const barColor =
                                        pillar.supportScore >= 85
                                            ? "var(--good)"
                                            : pillar.supportScore >= 70
                                                ? "var(--good-soft, #5cb85c)"
                                                : "var(--accent-gold)";

                                    return (
                                        <div
                                            key={pillar.id}
                                            style={{
                                                borderRadius: 8,
                                                border: isFocused
                                                    ? "1.5px solid var(--accent-gold)"
                                                    : "1px solid var(--border)",
                                                background: isFocused
                                                    ? "var(--accent-gold-pale, #FDF5E0)"
                                                    : "var(--surface)",
                                                padding: "10px 11px",
                                                cursor: "pointer",
                                                transition: "all 0.15s ease",
                                            }}
                                            onClick={() =>
                                                setExpandedPillarId((prev) =>
                                                    prev === pillar.id ? null : pillar.id
                                                )
                                            }
                                        >
                                            <div
                                                style={{
                                                    display: "flex",
                                                    justifyContent: "space-between",
                                                    alignItems: "center",
                                                    gap: 6,
                                                }}
                                            >
                                                <div style={{ fontWeight: 700, fontSize: 11.5, color: "var(--text-primary)" }}>
                                                    {pillar.icon} {pillar.label}
                                                </div>
                                                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                                    <span
                                                        style={{
                                                            fontSize: 9,
                                                            fontWeight: 700,
                                                            color: barColor,
                                                            fontFamily: "var(--font-mono)",
                                                        }}
                                                    >
                                                        {pillar.supportScore}%
                                                    </span>
                                                    <span
                                                        style={{
                                                            fontSize: 8,
                                                            padding: "2px 6px",
                                                            borderRadius: 99,
                                                            background: "var(--good-bg)",
                                                            color: "var(--good)",
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {pillar.complianceBadge}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Support Bar */}
                                            <div
                                                style={{
                                                    height: 5,
                                                    background: "var(--surface-3, #EEECEA)",
                                                    borderRadius: 99,
                                                    marginTop: 7,
                                                    overflow: "hidden",
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        width: `${pillar.supportScore}%`,
                                                        height: "100%",
                                                        background: barColor,
                                                        borderRadius: 99,
                                                        transition: "width 0.4s ease",
                                                    }}
                                                />
                                            </div>

                                            <div style={{ fontSize: 10, color: "var(--text-secondary)", marginTop: 6, lineHeight: 1.4 }}>
                                                {pillar.benefits[0]}
                                            </div>

                                            {isExpanded && (
                                                <div
                                                    style={{
                                                        marginTop: 8,
                                                        paddingTop: 8,
                                                        borderTop: "1px dashed var(--border)",
                                                        display: "flex",
                                                        flexDirection: "column",
                                                        gap: 5,
                                                    }}
                                                >
                                                    {pillar.benefits.slice(1).map((b, idx) => (
                                                        <div key={idx} style={{ fontSize: 10, color: "var(--text-primary)", lineHeight: 1.45 }}>
                                                            ✓ {b}
                                                        </div>
                                                    ))}
                                                    {pillar.enhancementTips.length > 0 && (
                                                        <div
                                                            style={{
                                                                marginTop: 3,
                                                                fontSize: 9.5,
                                                                color: "var(--accent-gold)",
                                                                lineHeight: 1.45,
                                                            }}
                                                        >
                                                            🌿 <strong>Tip:</strong> {pillar.enhancementTips[0]}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {/* Brahmasthan & Entrance quick highlights */}
                                <div
                                    style={{
                                        padding: "9px 11px",
                                        borderRadius: 8,
                                        background: "var(--surface-2)",
                                        border: "1px solid var(--border)",
                                        fontSize: 10,
                                        lineHeight: 1.5,
                                        color: "var(--text-secondary)",
                                    }}
                                >
                                    <div>
                                        <strong style={{ color: "var(--text-primary)" }}>Brahmasthan (Center):</strong>{" "}
                                        {benefitProfile.brahmasthan.isOpen ? "✓ Open & Balanced" : "✦ Active Hub"} (
                                        {benefitProfile.brahmasthan.percentOfTotal}%)
                                    </div>
                                    <div style={{ marginTop: 4 }}>
                                        <strong style={{ color: "var(--text-primary)" }}>Main Entrance:</strong>{" "}
                                        {benefitProfile.entrance.detected
                                            ? `${benefitProfile.entrance.directionLabel} · ${benefitProfile.entrance.clientStatus}`
                                            : "Place Entrance in 'Place Items' tab for entrance tag"}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="zone-table-header">
                                    <span>DIR</span>
                                    <span>AREA %</span>
                                    <span>SCORE</span>
                                    <span>HARMONY</span>
                                </div>
                                {zoneResults.map((z, i) => {
                                    const zDisp = getClientZoneDisplay(z.status);
                                    return (
                                        <div className="zone-row" key={i}>
                                            <div className="zone-dir">{z.direction}</div>
                                            <div className="zone-room">{z.areaPercent.toFixed(1)}%</div>
                                            <div className="zone-score" style={{ color: zDisp.color }}>
                                                {z.score.toFixed(1)}
                                            </div>
                                            <div>
                                                <span className={`badge ${zDisp.badgeClass}`}>{zDisp.label}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                                <div style={{ padding: "14px" }}>
                                    <button
                                        onClick={() => setIsGraphModalOpen(true)}
                                        style={{
                                            background: "#3933a9",
                                            border: "1px solid #4f46e5",
                                            color: "white",
                                            padding: "8px",
                                            borderRadius: "6px",
                                            width: "100%",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                            fontSize: "13px",
                                        }}
                                    >
                                        View Area Balance Chart
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    <AreaAnalysisModal
                        isOpen={isGraphModalOpen}
                        onClose={() => setIsGraphModalOpen(false)}
                        zoneResults={zoneResults}
                        scaleUnit={state.scaleUnit}
                    />
                </>
            ) : (
                <>
                    {/* Placement Analysis view */}
                    <div
                        className="score-ring-wrap"
                        style={{ flexDirection: "column", alignItems: "flex-start", padding: "14px 18px" }}
                    >
                        <div className="score-house" style={{ marginBottom: 4, color: "var(--accent-gold)" }}>
                            Room & Feature Alignment
                        </div>
                        <div className="score-address" style={{ fontSize: 10 }}>
                            Every room is tagged with its positive alignment or easy zero-demolition interior tip.
                        </div>
                    </div>

                    <div className="zone-table-wrap" style={{ flex: 1, borderTop: "none" }}>
                        <div
                            className="zone-table-header"
                            style={{ gridTemplateColumns: "1fr 1fr 34px", padding: "8px 12px" }}
                        >
                            <span>ROOM / ITEM</span>
                            <span>ZONE · ALIGNMENT</span>
                            <span style={{ textAlign: "right" }}>DEL</span>
                        </div>
                        {placedItems.length > 0 ? (
                            placedItems.map((item) => {
                                const conf = getClientPlacementDisplay(item.status);

                                return (
                                    <div
                                        key={item.id}
                                        style={{
                                            display: "flex",
                                            flexDirection: "column",
                                            borderBottom: "1px solid var(--border)",
                                        }}
                                    >
                                        <div
                                            className="zone-row"
                                            style={{
                                                gridTemplateColumns: "1fr 1fr 34px",
                                                padding: "8px 12px",
                                                alignItems: "center",
                                                borderBottom: "none",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    fontWeight: 600,
                                                    color: "var(--text-primary)",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 6,
                                                }}
                                            >
                                                {item.type === "Custom" ? item.customName || "Custom Item" : item.type}
                                            </div>
                                            <div
                                                style={{
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: 3,
                                                    alignItems: "flex-start",
                                                    justifyContent: "center",
                                                }}
                                            >
                                                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                                    <span
                                                        style={{
                                                            fontFamily: "var(--font-mono)",
                                                            fontSize: 10,
                                                            color: "var(--text-secondary)",
                                                        }}
                                                    >
                                                        {item.zone}
                                                    </span>
                                                    <span style={{ color: conf.color, fontWeight: 700, fontSize: 8.5 }}>
                                                        {conf.label}
                                                    </span>
                                                </div>
                                                {item.devta && (
                                                    <span
                                                        style={{
                                                            fontFamily: "var(--font-mono)",
                                                            fontSize: 8,
                                                            color: "var(--accent-gold)",
                                                            background: "rgba(184,134,11,0.1)",
                                                            padding: "2px 6px",
                                                            borderRadius: "4px",
                                                            letterSpacing: "0.05em",
                                                        }}
                                                    >
                                                        FIELD: {item.devta}
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{ textAlign: "right" }}>
                                                <button
                                                    onClick={() => dispatch({ type: "REMOVE_PLACED_ITEM", id: item.id })}
                                                    style={{
                                                        background: "none",
                                                        border: "none",
                                                        color: "var(--text-tertiary)",
                                                        cursor: "pointer",
                                                        padding: 4,
                                                    }}
                                                    title="Remove Item"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div
                                style={{
                                    padding: "32px 18px",
                                    textAlign: "center",
                                    color: "var(--text-tertiary)",
                                    fontFamily: "var(--font-mono)",
                                    fontSize: 10,
                                    lineHeight: 1.8,
                                }}
                            >
                                No rooms placed yet.
                                <br />
                                Choose Entrance, Kitchen, Master Bedroom, etc. on the left sidebar and click the map.
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Report & OS Sync footer — gated */}
            <div className="report-footer">
                {onSyncToInventory && (
                    <button
                        className="btn-report"
                        onClick={onSyncToInventory}
                        disabled={!hasAnalysis || isSyncingInventory}
                        style={{
                            background: "var(--accent-gold)",
                            color: "#fff",
                            opacity: hasAnalysis && !isSyncingInventory ? 1 : 0.45,
                            cursor: hasAnalysis && !isSyncingInventory ? "pointer" : "not-allowed",
                            marginBottom: 6,
                        }}
                    >
                        {isSyncingInventory
                            ? "Syncing Vastu Card..."
                            : `Sync Vastu Card to ${syncLabel || "Unit / Listing"}`}
                    </button>
                )}
                {syncError && (
                    <div
                        style={{
                            marginBottom: 6,
                            padding: "6px 8px",
                            borderRadius: 6,
                            background: "var(--critical-bg)",
                            color: "var(--critical)",
                            fontSize: 10,
                            lineHeight: 1.4,
                        }}
                    >
                        {syncError}
                    </div>
                )}
                {syncSuccessUrl && (
                    <div
                        style={{
                            marginBottom: 6,
                            padding: "7px 9px",
                            borderRadius: 6,
                            background: "var(--good-bg)",
                            border: "1px solid rgba(61,122,79,0.28)",
                            color: "var(--good)",
                            fontSize: 10,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 6,
                        }}
                    >
                        <span style={{ fontWeight: 700 }}>✓ Vastu Card Synced</span>
                        <a
                            href={syncSuccessUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                                color: "var(--good)",
                                fontWeight: 700,
                                textDecoration: "underline",
                            }}
                        >
                            Open Public Card ↗
                        </a>
                    </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <button
                        className="btn-report"
                        onClick={onDownloadReport}
                        disabled={!hasAnalysis}
                        style={{
                            opacity: hasAnalysis ? 1 : 0.4,
                            cursor: hasAnalysis ? "pointer" : "not-allowed",
                            fontSize: 10,
                            padding: "8px 6px",
                        }}
                    >
                        Download PDF Report
                    </button>
                    <button
                        className="btn-report"
                        onClick={onExportJSON}
                        disabled={!hasAnalysis}
                        style={{
                            background: "transparent",
                            color: hasAnalysis ? "var(--text-secondary)" : "var(--text-tertiary)",
                            border: "1.5px solid var(--border-bright)",
                            boxShadow: "none",
                            opacity: hasAnalysis ? 1 : 0.4,
                            cursor: hasAnalysis ? "pointer" : "not-allowed",
                            fontSize: 10,
                            padding: "8px 6px",
                        }}
                    >
                        Export JSON
                    </button>
                </div>
            </div>
        </div>
    );
}
