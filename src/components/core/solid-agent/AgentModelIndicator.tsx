import React, { useEffect, useMemo, useRef, useState } from "react";
import { Brain, Check, ChevronLeft, ChevronRight, ChevronUp, Search, X, Zap } from "lucide-react";
import styles from "./SolidAgent.module.css";
import type { AgentModelAssignment, AgentModelAssignments, AgentProviderInfo, ProviderModelInfo } from "./types";

export type AgentModelIndicatorProps = {
    assignments?: AgentModelAssignments | null;
    activeProvider?: string;
    activeModel?: string;
    providers?: AgentProviderInfo[];
    models?: ProviderModelInfo[];
    onModelSelect?: (modelId: string) => void;
    onProviderSelect?: (providerId: string) => void;
    disabled?: boolean;
    isFast?: boolean;
    selectedReasoning?: string;
    selectedSpeed?: string;
    onFastToggle?: () => void;
    onReasoningSelect?: (effortId: string) => void;
    onSpeedSelect?: (speedId: string) => void;
};

const NON_VISION_TOKENS = ["big-pickle", "nemotron", "deepseek-r1", "o1-mini", "cohere-code", "inkling"];
// "-vl" names a vision-language model, even in a family that is otherwise text-only (nemotron-3.5-super-vl).
const isNonVisionId = (id: string) => !id.includes("-vl") && NON_VISION_TOKENS.some((tok) => id.includes(tok));

export const isVisionModel = (m?: ProviderModelInfo | string | null): boolean => {
    if (!m) return true;
    if (typeof m === "string") {
        return !isNonVisionId(m.toLowerCase());
    }
    if (typeof m.supports_vision === "boolean") return m.supports_vision;
    if (typeof m.supports_image === "boolean") return m.supports_image;
    if (typeof m.supports_images === "boolean") return m.supports_images;
    if (typeof m.capabilities?.input?.image === "boolean") return m.capabilities.input.image;
    return !isNonVisionId((m.id || "").toLowerCase());
};

/**
 * Strips gateway (~), provider (/), and vendor prefixes for multi-provider agents (e.g. Pi, Droid, OpenRouter).
 * Non-brittle:
 *   1. Does NOT split on colons (':') so model tags/versions like ':8b', ':latest', ':extended' are preserved.
 *   2. Safely filters empty segments to handle trailing delimiters (e.g. 'anthropic/').
 *   3. Always falls back to the original trimmed string if candidate reduces to empty.
 *   4. Null, undefined, and non-string safe.
 */
export function formatSelectedModelLabel(raw: string): string {
    if (!raw || typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";

    let candidate = trimmed;
    // Handle gateway / adapter prefix separated by '~' (e.g. 'openrouter~anthropic/claude-3-5-sonnet')
    if (candidate.includes("~")) {
        const tildeSegments = candidate.split("~").filter(Boolean);
        if (tildeSegments.length > 0) {
            candidate = tildeSegments[tildeSegments.length - 1];
        }
    }

    // Handle provider / vendor prefix separated by '/' (e.g. 'anthropic/claude-3-5-sonnet' or 'openai/gpt-4o')
    if (candidate.includes("/")) {
        const slashSegments = candidate.split("/").filter(Boolean);
        if (slashSegments.length > 0) {
            candidate = slashSegments[slashSegments.length - 1];
        }
    }

    return candidate.trim() || trimmed;
}

const EFFORT_RANK_ORDER: Record<string, number> = {
    default: 0, // the CLI's own choice (Claude), listed first
    dynamic: 0, // the model's own choice (Droid)
    minimal: 10,
    min: 10,
    low: 20,
    light: 25,
    normal: 30,
    standard: 30,
    medium: 40,
    med: 40,
    high: 50,
    xhigh: 60,
    "extra high": 60,
    extra_high: 60,
    extreme: 70,
    max: 80,
    maximum: 80,
    full: 90,
};

function getEffortRank(effort: { id?: string; name?: string }): number {
    const idKey = (effort.id || "").toLowerCase().trim();
    const nameKey = (effort.name || "").toLowerCase().trim();
    if (EFFORT_RANK_ORDER[idKey] !== undefined) return EFFORT_RANK_ORDER[idKey];
    if (EFFORT_RANK_ORDER[nameKey] !== undefined) return EFFORT_RANK_ORDER[nameKey];
    const num = parseFloat(idKey) || parseFloat(nameKey);
    if (!isNaN(num)) return num;
    return 100;
}

export function AgentModelIndicator({
    assignments,
    activeProvider = "solidx",
    activeModel,
    providers = [],
    models = [],
    onModelSelect,
    disabled = false,
    isFast = false,
    selectedReasoning,
    onFastToggle,
    onReasoningSelect,
    onSpeedSelect,
}: AgentModelIndicatorProps) {
    const detailsRef = useRef<HTMLDetailsElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const effortCloseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [modelOpen, setModelOpen] = useState(false);
    const [effortSubmenuOpen, setEffortSubmenuOpen] = useState(false);
    const [viewMode, setViewMode] = useState<"models" | "reasoning">("models");
    const [canFitFlyout, setCanFitFlyout] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");

    // The flyout stays open while the pointer is anywhere in the model menu, because the way to it crosses other rows.
    // It closes shortly after the pointer leaves the menu: there is a small gap between the two.
    const keepEffortSubmenu = () => {
        clearTimeout(effortCloseTimer.current);
        setEffortSubmenuOpen(true);
    };
    const closeEffortSubmenuSoon = () => {
        clearTimeout(effortCloseTimer.current);
        effortCloseTimer.current = setTimeout(() => setEffortSubmenuOpen(false), 300);
    };
    useEffect(() => () => clearTimeout(effortCloseTimer.current), []);

    const evaluateSpace = () => {
        if (!detailsRef.current) return;
        const rect = detailsRef.current.getBoundingClientRect();
        // The chat may sit in a window, a docked panel or the page: whichever ancestor cuts off its overflow is the limit.
        let rightBoundary = window.innerWidth;
        for (let el = detailsRef.current.parentElement; el; el = el.parentElement) {
            if (getComputedStyle(el).overflowX !== "visible") {
                rightBoundary = Math.min(rightBoundary, el.getBoundingClientRect().right);
            }
        }
        // The menu is 240px wide; the side flyout next to it takes up to 220px and a 6px gap.
        const available = rightBoundary - (rect.left + 240);
        setCanFitFlyout(available >= 226);
    };

    useEffect(() => {
        if (!disabled) return;
        setModelOpen(false);
        setEffortSubmenuOpen(false);
        setViewMode("models");
        setSearchQuery("");
        if (detailsRef.current) detailsRef.current.open = false;
    }, [disabled]);

    useEffect(() => {
        if (!modelOpen) return;
        evaluateSpace();
        const handleResize = () => evaluateSpace();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [modelOpen]);

    useEffect(() => {
        if (!modelOpen) return;
        const handleOutside = (e: MouseEvent | TouchEvent) => {
            if (detailsRef.current && !detailsRef.current.contains(e.target as Node)) {
                setModelOpen(false);
                setEffortSubmenuOpen(false);
                setViewMode("models");
                setSearchQuery("");
                if (detailsRef.current) detailsRef.current.open = false;
            }
        };
        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("touchstart", handleOutside);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("touchstart", handleOutside);
        };
    }, [modelOpen]);

    const isNativeProvider = !activeProvider || activeProvider === "solidx";
    const activeProviderInfo = providers.find((p) => p.id === activeProvider);
    const activeModelInfo = activeModel
        ? models.find((m) => m.id === activeModel)
        : models.find((m) => m.is_default) || models[0];

    let rawModelLabel = "Native";
    if (!isNativeProvider) {
        rawModelLabel = activeModelInfo?.name || activeModelInfo?.id || activeModel || activeProviderInfo?.name || activeProvider;
    } else if (assignments?.reasoning?.model) {
        rawModelLabel = assignments.reasoning.model;
    } else if (activeModel) {
        rawModelLabel = activeModel;
    } else if (activeProviderInfo?.name) {
        rawModelLabel = activeProviderInfo.name;
    }

    const displayModelLabel = formatSelectedModelLabel(rawModelLabel);

    const hasCliModels = models && models.length > 0;
    const hasAssignments = isNativeProvider && assignments && (assignments.fast || assignments.reasoning);

    const effectiveModelId = activeModel || activeModelInfo?.id || (models.length === 0 ? "auto" : "");
    const isAutoModel =
        effectiveModelId.toLowerCase() === "auto" ||
        activeModelInfo?.name?.toLowerCase() === "auto" ||
        rawModelLabel.toLowerCase() === "auto";

    const isOffEffort = (r?: { id?: string; name?: string }) => {
        if (!r) return false;
        const id = (r.id || "").toLowerCase().trim();
        const name = (r.name || "").toLowerCase().trim();
        return (
            id === "off" ||
            id === "none" ||
            id === "disabled" ||
            id === "false" ||
            id === "0" ||
            name === "off" ||
            name === "none" ||
            name === "disabled"
        );
    };

    const reasoningEfforts = activeModelInfo?.reasoning_efforts || [];
    const providerOffEffort = reasoningEfforts.find(isOffEffort);
    const offEffortId = providerOffEffort?.id || "none";
    const nonOffEfforts = useMemo(() => {
        const list = reasoningEfforts.filter((r) => !isOffEffort(r));
        return [...list].sort((a, b) => {
            const rankA = getEffortRank(a);
            const rankB = getEffortRank(b);
            if (rankA !== rankB) return rankA - rankB;
            const nameA = a.name || a.id || "";
            const nameB = b.name || b.id || "";
            return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: "base" });
        });
    }, [reasoningEfforts]);

    // Only the levels the CLI lists are offered. "Off" is one of them where the CLI has it (Droid); there is no
    // separate Thinking switch, which could only send a level the CLI never offered.
    const isOffActive =
        Boolean(providerOffEffort) && Boolean(selectedReasoning) &&
        isOffEffort({ id: selectedReasoning, name: selectedReasoning });

    const hasReasoningSupport = !isNativeProvider && !isAutoModel && nonOffEfforts.length > 0;

    const speedTiers = activeModelInfo?.speed_tiers || [];
    const hasSpeedSupport =
        !isNativeProvider &&
        !isAutoModel &&
        (speedTiers.length > 0 || Boolean(activeModelInfo?.supports_fast));

    const sortedModels = useMemo(() => {
        return [...models].sort((a, b) => {
            const aIsAuto = a.id.toLowerCase() === "auto" || Boolean(a.is_default);
            const bIsAuto = b.id.toLowerCase() === "auto" || Boolean(b.is_default);
            if (aIsAuto && !bIsAuto) return -1;
            if (!aIsAuto && bIsAuto) return 1;

            const nameA = a.name || a.id || "";
            const nameB = b.name || b.id || "";
            return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: "base" });
        });
    }, [models]);

    const filteredModels = useMemo(() => {
        if (!searchQuery.trim()) return sortedModels;
        const q = searchQuery.toLowerCase().trim();
        return sortedModels.filter((m) =>
            (m.name || m.id).toLowerCase().includes(q)
        );
    }, [sortedModels, searchQuery]);

    const activeEffortObj = reasoningEfforts.find((r) => r.id === selectedReasoning);
    const effortName =
        activeEffortObj && !isOffEffort(activeEffortObj)
            ? activeEffortObj.name
            : selectedReasoning && !isOffEffort({ id: selectedReasoning, name: selectedReasoning })
            ? selectedReasoning
            : "";

    if (!hasCliModels && !hasAssignments && providers.length <= 1 && !hasReasoningSupport && !hasSpeedSupport) {
        return !isNativeProvider && activeModel ? (
            <div className={styles.composerControlsGroup}>
                <span className={styles.modelInfoModelText} title={rawModelLabel}>{displayModelLabel}</span>
            </div>
        ) : null;
    }

    return (
        <div className={styles.composerControlsGroup}>
            <details
                ref={detailsRef}
                className={`${styles.modelInfo} ${styles.modelInfoInline} ${disabled ? styles.modelInfoDisabled : ""}`}
                open={disabled ? false : modelOpen}
                onToggle={(e) => {
                    const details = e.target as HTMLDetailsElement;
                    if (disabled) {
                        details.open = false;
                        setModelOpen(false);
                        return;
                    }
                    const isOpen = details.open;
                    setModelOpen(isOpen);
                    if (!isOpen) {
                        setEffortSubmenuOpen(false);
                        setViewMode("models");
                        setSearchQuery("");
                    } else {
                        evaluateSpace();
                        if (hasCliModels && models.length > 5) {
                            setTimeout(() => searchInputRef.current?.focus(), 50);
                        }
                    }
                }}
            >
                <summary
                    className={styles.modelInfoSummary}
                    title={rawModelLabel}
                    aria-label={rawModelLabel}
                    aria-disabled={disabled || undefined}
                    tabIndex={disabled ? -1 : undefined}
                    onClick={(e) => {
                        if (disabled) e.preventDefault();
                    }}
                >
                    <span className={styles.modelInfoModelText}>{displayModelLabel}</span>
                    {hasReasoningSupport && !isOffActive && (
                        <span className={styles.modelInfoEffortText}>
                            {effortName || "Thinking"}
                        </span>
                    )}
                    {hasSpeedSupport && isFast && (
                        <Zap size={11} className={styles.modelInfoFastBadge} aria-label="Fast mode active" />
                    )}
                    <ChevronUp className={styles.modelInfoChevron} size={12} aria-hidden="true" />
                </summary>
                <div className={styles.modelInfoMenu} onMouseLeave={closeEffortSubmenuSoon}>
                    {viewMode === "reasoning" ? (
                        /* ── Drill-Down Sub-View for Constrained Screens (Phones, Tablets, Docked, Floating) ── */
                        <div className={styles.drilldownView}>
                            <div className={styles.drilldownHeader}>
                                <button
                                    type="button"
                                    className={styles.drilldownBackBtn}
                                    onClick={() => setViewMode("models")}
                                    aria-label="Back to models"
                                >
                                    <ChevronLeft size={14} />
                                    <span>Models</span>
                                </button>
                                <span className={styles.drilldownTitle}>Reasoning Effort</span>
                            </div>
                            <div className={styles.effortSelectList}>
                                {providerOffEffort && (
                                    <button
                                        type="button"
                                        className={`${styles.modelSelectItem} ${isOffActive ? styles.modelSelectItemActive : ""}`}
                                        onClick={() => {
                                            onReasoningSelect?.(offEffortId);
                                            setViewMode("models");
                                            setModelOpen(false);
                                            if (detailsRef.current) detailsRef.current.open = false;
                                        }}
                                        disabled={disabled}
                                    >
                                        <span>Off</span>
                                        {isOffActive && <Check size={14} className={styles.modelCheckIcon} />}
                                    </button>
                                )}
                                {nonOffEfforts.map((r) => {
                                    const isSelected = !isOffActive && (selectedReasoning === r.id || (!selectedReasoning && r.id === activeModelInfo?.default_reasoning));
                                    return (
                                        <button
                                            key={r.id}
                                            type="button"
                                            className={`${styles.modelSelectItem} ${isSelected ? styles.modelSelectItemActive : ""}`}
                                            onClick={() => {
                                                onReasoningSelect?.(r.id);
                                                setViewMode("models");
                                                setModelOpen(false);
                                                if (detailsRef.current) detailsRef.current.open = false;
                                            }}
                                            disabled={disabled}
                                        >
                                            <span>{r.name || r.id}</span>
                                            {isSelected && <Check size={14} className={styles.modelCheckIcon} />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        /* ── Main Models View ── */
                        <>
                            <div className={styles.modelInfoHeading}>
                                <strong>{activeProviderInfo ? activeProviderInfo.name : "Configured models"}</strong>
                            </div>

                            {hasCliModels && models.length > 5 && (
                                <div className={styles.modelSearchBox}>
                                    <Search size={13} className={styles.modelSearchIcon} />
                                    <input
                                        ref={searchInputRef}
                                        type="text"
                                        className={styles.modelSearchInput}
                                        placeholder="Search models..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Escape") {
                                                if (searchQuery) {
                                                    e.stopPropagation();
                                                    setSearchQuery("");
                                                }
                                            }
                                        }}
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            className={styles.modelSearchClear}
                                            onClick={() => {
                                                setSearchQuery("");
                                                searchInputRef.current?.focus();
                                            }}
                                            aria-label="Clear search"
                                        >
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>
                            )}

                            {hasCliModels ? (
                                <div className={styles.modelSelectList}>
                                    {filteredModels.length === 0 ? (
                                        <div className={styles.modelSearchEmpty}>
                                            No models matching "{searchQuery}"
                                        </div>
                                    ) : (
                                        filteredModels.map((m) => {
                                            const isSelected = m.id === activeModel || (!activeModel && m.is_default);
                                            return (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    className={`${styles.modelSelectItem} ${isSelected ? styles.modelSelectItemActive : ""}`}
                                                    onClick={() => {
                                                        onModelSelect?.(m.id);
                                                        setModelOpen(false);
                                                        setEffortSubmenuOpen(false);
                                                        setSearchQuery("");
                                                        if (detailsRef.current) detailsRef.current.open = false;
                                                    }}
                                                    disabled={disabled}
                                                    title={m.name || m.id}
                                                >
                                                    <div className={styles.modelSelectItemName}>
                                                        <span>{m.name || m.id}</span>
                                                        {m.is_default && <span className={styles.modelDefaultTag}>default</span>}
                                                    </div>
                                                    {isSelected && <Check size={14} className={styles.modelCheckIcon} />}
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            ) : hasAssignments ? (
                                <>
                                    <ModelRow name="Reasoning" assignment={assignments?.reasoning ?? null} />
                                    <ModelRow name="Fast" assignment={assignments?.fast ?? null} />
                                </>
                            ) : null}

                            {/* Thinking / Reasoning submenu row inside the unified model menu */}
                            {hasReasoningSupport && (
                                <>
                                    <div className={styles.modelMenuDivider} />
                                        <div
                                            className={styles.modelSubmenuContainer}
                                            onMouseEnter={() => {
                                                if (canFitFlyout) keepEffortSubmenu();
                                            }}
                                        >
                                            <button
                                                type="button"
                                                className={`${styles.modelSubmenuRow} ${!isOffActive ? styles.modelSubmenuRowActive : ""}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (canFitFlyout) {
                                                        // Hovering already opened it: only a key press (detail 0) toggles.
                                                        if (e.detail === 0) setEffortSubmenuOpen((prev) => !prev);
                                                        else keepEffortSubmenu();
                                                    } else {
                                                        setViewMode("reasoning");
                                                    }
                                                }}
                                                aria-haspopup="menu"
                                                aria-expanded={effortSubmenuOpen}
                                            >
                                                <div className={styles.modelSubmenuRowLeft}>
                                                    <Brain size={13} className={!isOffActive ? styles.modelSubmenuIconActive : ""} />
                                                    <span>Thinking</span>
                                                </div>
                                                <div className={styles.modelSubmenuRowRight}>
                                                    <span className={styles.modelSubmenuValue}>
                                                        {!isOffActive ? (effortName || "On") : "Off"}
                                                    </span>
                                                    <ChevronRight size={12} className={styles.modelSubmenuChevron} />
                                                </div>
                                            </button>

                                            {/* Flyout submenu when wide space allows */}
                                            {canFitFlyout && effortSubmenuOpen && (
                                                <div className={styles.modelSubmenu} role="menu">
                                                    <div className={styles.modelSubmenuHeading}>
                                                        <strong>Reasoning Effort</strong>
                                                    </div>
                                                    {providerOffEffort && (
                                                        <button
                                                            type="button"
                                                            className={`${styles.modelSelectItem} ${isOffActive ? styles.modelSelectItemActive : ""}`}
                                                            onClick={() => {
                                                                onReasoningSelect?.(offEffortId);
                                                                setEffortSubmenuOpen(false);
                                                                setModelOpen(false);
                                                                if (detailsRef.current) detailsRef.current.open = false;
                                                            }}
                                                            disabled={disabled}
                                                        >
                                                            <span>Off</span>
                                                            {isOffActive && <Check size={13} className={styles.modelCheckIcon} />}
                                                        </button>
                                                    )}
                                                    {nonOffEfforts.map((r) => {
                                                        const isSelected = !isOffActive && (selectedReasoning === r.id || (!selectedReasoning && r.id === activeModelInfo?.default_reasoning));
                                                        return (
                                                            <button
                                                                key={r.id}
                                                                type="button"
                                                                className={`${styles.modelSelectItem} ${isSelected ? styles.modelSelectItemActive : ""}`}
                                                                onClick={() => {
                                                                    onReasoningSelect?.(r.id);
                                                                    setEffortSubmenuOpen(false);
                                                                    setModelOpen(false);
                                                                    if (detailsRef.current) detailsRef.current.open = false;
                                                                }}
                                                                disabled={disabled}
                                                                title={r.description || r.name}
                                                            >
                                                                <span>{r.name || r.id}</span>
                                                                {isSelected && <Check size={13} className={styles.modelCheckIcon} />}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                </>
                            )}

                            {/* Fast Mode toggle inside the unified model menu */}
                            {hasSpeedSupport && (
                                <>
                                    <div className={styles.modelMenuDivider} />
                                    <button
                                        type="button"
                                        className={`${styles.modelSelectItem} ${isFast ? styles.modelSelectItemFastActive : ""}`}
                                        onClick={() => {
                                            if (onFastToggle) onFastToggle();
                                            else if (onSpeedSelect) onSpeedSelect(isFast ? "standard" : "fast");
                                            setModelOpen(false);
                                            if (detailsRef.current) detailsRef.current.open = false;
                                        }}
                                        disabled={disabled}
                                    >
                                        <div className={styles.modelSubmenuRowLeft}>
                                            <Zap size={13} className={isFast ? styles.modelFastIconActive : ""} />
                                            <span>Fast Mode</span>
                                        </div>
                                        <span className={isFast ? styles.modelFastTagActive : styles.modelSubmenuValue}>
                                            {isFast ? "On" : "Off"}
                                        </span>
                                    </button>
                                </>
                            )}

                        </>
                    )}
                </div>
            </details>
        </div>
    );
}

function ModelRow({ name, assignment }: { name: string; assignment: AgentModelAssignment }) {
    return (
        <div className={styles.modelInfoRow}>
            <span className={styles.modelInfoRole}>{name}</span>
            {assignment ? (
                <>
                    <strong className={styles.modelInfoModel}>{assignment.model}</strong>
                    <span className={styles.modelInfoProvider}>{assignment.provider}</span>
                </>
            ) : (
                <strong className={styles.modelInfoUnavailable}>Not configured</strong>
            )}
        </div>
    );
}
