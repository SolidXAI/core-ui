import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Globe, History, Link2, LogOut, Maximize2, Minimize2, Minus, PanelRight, Plus, X } from "lucide-react";
import styles from "./SolidAgent.module.css";
import { agentModeChanged, agentPrefillConsumed, agentThreadReset } from "../../../redux/features/agentSlice";
import {
    deleteSession,
    fetchAgentConfigVersionStatus,
    fetchAgentModelAssignments,
    fetchAgentProviders,
    fetchProviderAuth,
    fetchProviderModels,
    fetchSessionList,
    getCachedAgentProviders,
    getCachedProviderModels,
    getStoredSessionTitles,
    renameSession,
    type AgentSessionPage,
    type AgentSessionSummary,
} from "./client/agentRest";
import {
    getStoredFast,
    getStoredModel,
    getStoredProvider,
    getStoredReasoning,
    getStoredSpeed,
    setStoredProviderAndModel,
    setStoredSessionOptions,
} from "./client/agentRuntime";
import { isInitialPromptConsumed, markInitialPromptConsumed } from "./client/agentSessionStorage";
import { onAgentPublicEvent, type AgentPublicEvent } from "./client/agentPublicEvents";
import { AgentThread } from "./thread/AgentThread";
import { AgentComposer } from "./composer/AgentComposer";
import { AgentSessionCancelledNotice } from "./composer/AgentSessionCancelledNotice";
import { humanReviewId, humanReviewText, isAcpApproval } from "./humanReview";
import { AgentEventTypes, type AgentAttachment, type AgentMode, type AgentProviderInfo, type AgentRuntimeType, type ProviderModelInfo } from "./types";
import type { ProviderModelsResponse } from "./client/agentRest";
import { nextModelList } from "./client/modelList";
import type { AgentInputContext } from "./useAdminInputContext";
import { useAgentChat } from "./useAgentChat";
import { useAgentAuth } from "./useAgentAuth";
import { AgentChatSurface, useChooseAnotherProvider } from "./AgentChatSurface";
import { AgentSignIn } from "./AgentSignIn";
import { clearAgentAuth, signOutOfAgent } from "./client/agentAuth";
import { AgentModelIndicator, isVisionModel } from "./AgentModelIndicator";
import { AgentContextPill } from "./AgentContextPill";
import type { AgentModelAssignments } from "./types";
import type { AgentInputDefinition } from "./embed/agentEmbedProtocol";
import { CONNECTION_INPUT } from "../../../routes/pages/admin/core/agent-hub/connectionInputs";
import { AgentConnectionInput } from "./AgentConnectionInput";
import type { BeforeUserMessageSendRequest, EmbedMessageContext } from "./embed/agentEmbedProtocol";
import { SolidButton } from "../../shad-cn-ui/SolidButton";
import { SolidDialog, SolidDialogBody } from "../../shad-cn-ui/SolidDialog";
import { SolidInput } from "../../shad-cn-ui/SolidInput";
import { SolidTooltip, SolidTooltipContent, SolidTooltipTrigger } from "../../shad-cn-ui/SolidTooltip";
import { SolidSpinner } from "../../shad-cn-ui/SolidSpinner";
import { eventBus } from "../../../helpers/eventBus";
import { onAgentConversationEvent } from "./sdk/solidAgent";
import { AgentProviderDropdown, formatProviderName, getProviderAuthStatus, withProviderAuth } from "./AgentProviderDropdown";
import { AgentSessionList, AgentSessionSearch } from "./AgentSessionList";
import { AgentWorkspaceHeaderActions } from "./AgentWorkspaceHeaderActions";
import type { AgentWorkspaceControls } from "./embed/agentWorkspace";
import { getAgentBrowserPanelWidgetName, getAgentChatEmptyStateWidgetName, getAgentChatHeaderWidgetName, getExtensionComponent } from "../../../helpers/registry";
import { isBrowserActive } from "./client/agentBrowser";
import { useAgentBrowser } from "./browser/useAgentBrowser";
import { AgentBrowserScreen } from "./browser/AgentBrowserScreen";
import type { SolidAgentBrowserPanelWidgetProps } from "../../../types/solid-core";
import { ExtensionComponentTypes } from "../../../types/extension-registry";

export { formatProviderName };

type Props = {
    agentUrl: string;
    title?: string;
    agentName?: string;
    /** AgentHub configuration version to display in the header. */
    agentVersion?: number;
    /** @deprecated AgentHub is the sole runtime; this compatibility prop may be omitted. */
    agentRuntime?: AgentRuntimeType;
    inputContext?: AgentInputContext;
    inputs?: Record<string, unknown>;
    /** What to ask before a new chat starts. Without it, the chat asks for what the agent names at sign-in. */
    requiredInputs?: AgentInputDefinition[];
    externalEmbed?: boolean;
    sessionOwnerKey?: string;
    onInputsLocked?: (locked: boolean) => void;
    beforeSend?: (request: BeforeUserMessageSendRequest, signal: AbortSignal) => Promise<EmbedMessageContext | AgentInputContext | undefined>;
    /** Rendered inside a page (tab/form widget) instead of the floating window: no window controls. */
    embedded?: boolean;
    /** Only one mounted chat should act on SDK prefill requests; the floating window does by default. */
    handlesPrefill?: boolean;
    suggestions?: string[];
    agents?: Array<{ name: string; title: string; id?: number }>;
    onSelectAgent?: (agentName: string, agentId?: number) => void;
    /** Admin host close action after intentional agent logout. External embeds do not use it. */
    onSignOut?: () => void;
    /** Controlled window actions for an embedded chat rendered in a modal. */
    windowControls?: {
        mode: "docked" | "maximized";
        onDock: () => void;
        onMaximize: () => void;
        onRestore: () => void;
        onClose: () => void;
    };
    workspaceControls?: AgentWorkspaceControls;
    /**
     * Private chats only. Sent once in a new conversation as soon as the user is signed in; `key`
     * is remembered for this tab (sessionStorage), so a remount or refresh never sends it again.
     * The chat does not resume the saved last session. Ignored when `initialSessionId` is set.
     */
    initialPrompt?: { text: string; key: string };
    /**
     * Private chats only. Opens this session (and its history) when the chat connects, instead of
     * the saved last session. Read on mount; a later change resumes the new session in place.
     */
    initialSessionId?: string;
    /**
     * Private chats only. Starts a new session instead of resuming the saved last session.
     * Ignored when `initialSessionId` is set. Read on mount.
     */
    startFresh?: boolean;
    /** Every public event of this chat's own conversation (other chats' events are filtered out). */
    onAgentEvent?: (event: AgentPublicEvent) => void;
};

/** From this chat width the browser sits beside the thread; below it, above the thread. */
const BROWSER_SIDE_PANE_MIN_WIDTH = 860;
/** Limits of the user-sized side pane: the browser stays usable and the thread keeps room to read. */
const BROWSER_SIDE_MIN = 320;
const BROWSER_CHAT_MIN = 360;
const BROWSER_RESIZE_STEP = 24;
const BROWSER_SIDE_WIDTH_KEY = "solid-agent.browser.sideWidth";

type BrowserLayout = "side" | "stacked";

function readBrowserSideWidth(): number | null {
    try {
        const width = Number(localStorage.getItem(BROWSER_SIDE_WIDTH_KEY));
        return Number.isFinite(width) && width > 0 ? width : null;
    } catch {
        return null;
    }
}

function storeBrowserSideWidth(width: number | null) {
    try {
        if (width === null) localStorage.removeItem(BROWSER_SIDE_WIDTH_KEY);
        else localStorage.setItem(BROWSER_SIDE_WIDTH_KEY, String(Math.round(width)));
    } catch {
        // ignore
    }
}

const AGENT_HUB_DEFAULT_SUGGESTIONS = [
    "What can you help me with?",
    "What tools can you use?",
    "Summarize your capabilities",
];

const SIDEBAR_WIDTH_STORAGE_KEY = "solid-agent.sidebar-width";
const DEFAULT_SIDEBAR_WIDTH = 270;
const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 420;
const HISTORY_PAGE_LIMIT = 20;

function withStoredTitle(session: AgentSessionSummary, storedTitles: Record<string, string>): AgentSessionSummary {
    return { ...session, title: storedTitles[session.session_id] || session.title || session.preview || "New session" };
}

function parseInputValues(fields: AgentInputDefinition[], rawValues: Record<string, string>): { values?: Record<string, unknown>; error?: string } {
    const values: Record<string, unknown> = {};
    for (const field of fields) {
        const raw = rawValues[field.name] ?? "";
        if (!raw.trim() && field.optional) continue;
        if (field.dataType === "boolean") {
            if (raw !== "true" && raw !== "false") return { error: `Choose true or false for “${field.name}”.` };
            values[field.name] = raw === "true";
            continue;
        }
        if (!raw.trim()) return { error: field.dataType === CONNECTION_INPUT ? `Choose a connection for “${field.name}”.` : `Enter a value for “${field.name}”.` };
        if (field.dataType === "number" || field.dataType === "integer") {
            const value = Number(raw);
            if (!Number.isFinite(value) || (field.dataType === "integer" && !Number.isSafeInteger(value))) {
                return { error: `Enter a valid ${field.dataType} for “${field.name}”.` };
            }
            values[field.name] = value;
            continue;
        }
        if (field.dataType === "object" || field.dataType === "array") {
            try {
                const value: unknown = JSON.parse(raw);
                if (field.dataType === "object" && (!value || typeof value !== "object" || Array.isArray(value))) throw new Error();
                if (field.dataType === "array" && !Array.isArray(value)) throw new Error();
                values[field.name] = value;
            } catch {
                return { error: `Enter valid JSON ${field.dataType === "array" ? "array" : "object"} for “${field.name}”.` };
            }
            continue;
        }
        if (field.dataType === "date" && (Number.isNaN(Date.parse(raw)) || new Date(raw).toISOString().slice(0, 10) !== raw)) {
            return { error: `Enter a valid date for “${field.name}”.` };
        }
        if (field.dataType === "datetime" && Number.isNaN(Date.parse(raw))) {
            return { error: `Enter a valid date and time for “${field.name}”.` };
        }
        values[field.name] = raw;
    }
    return { values };
}

export function SolidAgentChat({
    agentUrl,
    title = "SolidX Agent",
    agentName,
    agentVersion,
    agentRuntime = "agentHub",
    inputContext = {},
    inputs,
    requiredInputs: requiredInputsProp,
    externalEmbed = false,
    sessionOwnerKey,
    onInputsLocked,
    beforeSend,
    embedded = false,
    // SDK prefill belongs only to the shared admin conversation.
    handlesPrefill = !embedded && !externalEmbed,
    suggestions,
    agents,
    onSelectAgent,
    onSignOut,
    windowControls,
    workspaceControls,
    initialPrompt,
    initialSessionId,
    startFresh,
    onAgentEvent,
}: Props) {
    // Read when the private runtime is created: a pinned chat never resumes the shared last session.
    const sessionStart = initialSessionId ? { initialSessionId } : initialPrompt || startFresh ? { startFresh: true } : undefined;
    const { agent, dispatch, runtime } = useAgentChat(agentRuntime, agentUrl, externalEmbed, sessionOwnerKey, agentName, embedded, sessionStart);
    const review = agent.pendingReview;
    const reviewDisabled = agent.reviewSubmitting || agent.connection !== "open";
    const acpApproval = isAcpApproval(review);
    const browserView = useAgentBrowser(runtime?.browser);
    // The agent handed over its browser (or the user took it mid-turn): answered from the browser panel.
    const browserHandoff = review?.kind === "browser_control" ? review : null;
    // Any runtime can show the browser: the panel only appears when the agent sends browser_status for it.
    const browserActive = isBrowserActive(browserView) || !!browserHandoff;
    // Held: a browser was shown during this turn. Between two scenarios the agent closes one browser and starts
    // the next; keep the panel (and its enlarged view) until the turn ends instead of flashing it away.
    const [browserHeld, setBrowserHeld] = useState(false);
    useEffect(() => {
        if (browserActive && agent.working) setBrowserHeld(true);
    }, [browserActive, agent.working]);
    useEffect(() => {
        if (!agent.working) setBrowserHeld(false);
    }, [agent.working]);
    const browserShown = browserActive || browserHeld;
    const browserBetween = browserHeld && !browserActive;
    // Collapsing belongs to the layout it was done in: a collapsed stacked panel must not hide the side pane.
    const [browserCollapsedIn, setBrowserCollapsedIn] = useState<BrowserLayout | null>(null);
    const [browserExpanded, setBrowserExpanded] = useState(false);
    const [browserSideWidth, setBrowserSideWidth] = useState<number | null>(readBrowserSideWidth);
    const [browserResizing, setBrowserResizing] = useState(false);
    const browserSideRef = useRef<HTMLElement | null>(null);
    const browserResizeStart = useRef<{ x: number; width: number } | null>(null);
    const [chatBody, setChatBody] = useState<HTMLDivElement | null>(null);
    const [chatBodyWidth, setChatBodyWidth] = useState(0);
    useEffect(() => {
        if (!chatBody || typeof ResizeObserver === "undefined") return;
        setChatBodyWidth(chatBody.getBoundingClientRect().width);
        const observer = new ResizeObserver((entries) => setChatBodyWidth(entries[0]?.contentRect.width ?? 0));
        observer.observe(chatBody);
        return () => observer.disconnect();
    }, [chatBody]);
    useEffect(() => {
        if (browserShown) setBrowserCollapsedIn(null);
        else setBrowserExpanded(false);
    }, [browserShown]);
    const browserHandoffId = browserHandoff?.requestId ?? null;
    const browserHuman = browserView.control.mode === "human";
    useEffect(() => {
        if (browserHandoffId !== null || browserHuman) setBrowserCollapsedIn(null);
    }, [browserHandoffId, browserHuman]);
    const browserLayout: BrowserLayout | null = !browserShown ? null : chatBodyWidth >= BROWSER_SIDE_PANE_MIN_WIDTH ? "side" : "stacked";
    const browserCollapsed = browserLayout !== null && browserCollapsedIn === browserLayout;
    useEffect(() => {
        // Another layout starts with the browser shown.
        setBrowserCollapsedIn((current) => (current === null || current === browserLayout ? current : null));
    }, [browserLayout]);
    const toggleBrowserCollapsed = () => setBrowserCollapsedIn((current) => (current === browserLayout ? null : browserLayout));
    const browserSideMax = Math.max(BROWSER_SIDE_MIN, chatBodyWidth - BROWSER_CHAT_MIN);
    const clampBrowserSide = (width: number) => Math.round(Math.max(BROWSER_SIDE_MIN, Math.min(browserSideMax, width)));
    const browserSideShownWidth = browserSideWidth === null ? null : clampBrowserSide(browserSideWidth);
    const currentBrowserSideWidth = () => browserSideShownWidth ?? browserSideRef.current?.getBoundingClientRect().width ?? BROWSER_SIDE_MIN;
    const startBrowserResize = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        browserResizeStart.current = { x: event.clientX, width: currentBrowserSideWidth() };
        setBrowserResizing(true);
    };
    const moveBrowserResize = (event: React.PointerEvent<HTMLDivElement>) => {
        const start = browserResizeStart.current;
        // The handle is on the pane's left edge: moving left widens the browser.
        if (start) setBrowserSideWidth(clampBrowserSide(start.width + start.x - event.clientX));
    };
    const endBrowserResize = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!browserResizeStart.current) return;
        browserResizeStart.current = null;
        setBrowserResizing(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        setBrowserSideWidth((width) => {
            storeBrowserSideWidth(width);
            return width;
        });
    };
    const resizeBrowserByKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const step = event.key === "ArrowLeft" ? BROWSER_RESIZE_STEP : event.key === "ArrowRight" ? -BROWSER_RESIZE_STEP : 0;
        const width = event.key === "Home" ? BROWSER_SIDE_MIN : event.key === "End" ? browserSideMax
            : step ? clampBrowserSide(currentBrowserSideWidth() + step) : null;
        if (width === null) return;
        event.preventDefault();
        setBrowserSideWidth(width);
        storeBrowserSideWidth(width);
    };
    const resetBrowserSideWidth = () => {
        setBrowserSideWidth(null);
        storeBrowserSideWidth(null);
    };
    // Reuse the tab session or exchange the Admin login before offering manual API-key sign-in.
    const agentAuth = useAgentAuth(agentUrl, !externalEmbed);
    const signedIn = agentAuth.status === "signedIn";
    const [recoveringConnection, setRecoveringConnection] = useState(false);
    const connectionBlocked = agent.connection === "blocked";
    const resumeBusy = recoveringConnection && !connectionBlocked &&
        (agentAuth.status === "checking" || agent.connection === "connecting" || agent.connection === "reconnecting" ||
            agent.connection === "open" && agent.loadingHistory);
    useEffect(() => {
        if (connectionBlocked) setRecoveringConnection(true);
        else if (agent.connection === "open" && !agent.loadingHistory) setRecoveringConnection(false);
    }, [connectionBlocked, agent.connection, agent.loadingHistory]);
    const resumeConnection = () => {
        if (!runtime || resumeBusy) return;
        setRecoveringConnection(true);
        void runtime.socket.reconnect();
        if (agentAuth.status === "signedOut") agentAuth.retry();
    };

    const signedInAs = agentAuth.auth?.user?.email ?? agentAuth.auth?.user?.username;
    const emptyStateSuggestions = suggestions ?? AGENT_HUB_DEFAULT_SUGGESTIONS;

    const windowMode = windowControls?.mode ?? agent.mode;
    const isFullScreen = windowMode === "maximized";
    const [showHistory, setShowHistory] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
        if (typeof window === "undefined") return DEFAULT_SIDEBAR_WIDTH;
        try {
            const stored = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
            if (stored) {
                const num = parseInt(stored, 10);
                if (!isNaN(num) && num >= MIN_SIDEBAR_WIDTH && num <= MAX_SIDEBAR_WIDTH) {
                    return num;
                }
            }
        } catch {}
        return DEFAULT_SIDEBAR_WIDTH;
    });
    const [isDraggingSidebar, setIsDraggingSidebar] = useState(false);
    const isResizingSidebarRef = useRef(false);
    const sidebarWidthRef = useRef(sidebarWidth);
    sidebarWidthRef.current = sidebarWidth;
    const fullScreenLayoutRef = useRef<HTMLDivElement>(null);
    const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
    const [historyNextCursor, setHistoryNextCursor] = useState<string | null>(null);
    const [historyHasMore, setHistoryHasMore] = useState(false);
    const [historyInitialLoading, setHistoryInitialLoading] = useState(false);
    const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
    const [historyLoadError, setHistoryLoadError] = useState<string | null>(null);
    const [debouncedHistorySearch, setDebouncedHistorySearch] = useState("");

    const historyGenerationRef = useRef(0);
    const historyAbortRef = useRef<AbortController | null>(null);
    const historyInFlightRef = useRef(false);
    const [sessionToDelete, setSessionToDelete] = useState<AgentSessionSummary | null>(null);
    const startingNewChatRef = useRef(false);
    const [historySearchQuery, setHistorySearchQuery] = useState("");
    const [seed, setSeed] = useState<{ text: string; key: number } | null>(null);
    const [staleAgentConfig, setStaleAgentConfig] = useState(false);
    const [agentConfigVersion, setAgentConfigVersion] = useState<number | null>(() => agentVersion ?? null);
    const [modelAssignments, setModelAssignments] = useState<AgentModelAssignments | null>(null);
    const [providers, setProviders] = useState<AgentProviderInfo[]>(() => {
        // The agent lists CLI providers that are not installed, or turned off on the Providers page, too: the picker
        // offers only the ones a chat can use.
        return getCachedAgentProviders(agentUrl).filter((provider) => provider.installed && provider.enabled !== false).map((provider) => provider.id === "solidx"
            ? { ...provider, authenticated: true, authStatus: "authenticated" }
            : { ...provider, authenticated: null, authStatus: "checking" });
    });
    const [loadingProviders, setLoadingProviders] = useState<boolean>(() => {
        return getCachedAgentProviders(agentUrl).length === 0;
    });
    const [providersLoadError, setProvidersLoadError] = useState(false);
    const [providersReloadKey, setProvidersReloadKey] = useState(0);
    // CLI providers a chat cannot use right now (id -> why): turned off on the Providers page, or not installed on
    // the AgentHub server. A chat on one of them stays readable but cannot continue until the provider is back, and
    // then it continues where it was (the CLI resumes it, or AgentHub replays its history). Nothing switches it to
    // another provider.
    const [unavailableProviders, setUnavailableProviders] = useState<Record<string, string>>({});
    const [selectedProvider, setSelectedProvider] = useState<string>(() => getStoredProvider());
    // The runtime first answers a provider's model list without each model's own effort and Fast choices
    // (`complete: false`, read right after): fetch it again until they are there.
    const [modelsIncomplete, setModelsIncomplete] = useState(false);
    const [models, setModels] = useState<ProviderModelInfo[]>(() => {
        const cached = getCachedProviderModels(agentUrl, getStoredProvider());
        return cached?.models || [];
    });
    const [selectedModel, setSelectedModel] = useState<string>(() => getStoredModel(getStoredProvider()) || "");
    const [selectedReasoning, setSelectedReasoning] = useState<string>(() => getStoredReasoning(getStoredProvider()) || "");
    const [isFast, setIsFast] = useState<boolean>(() => getStoredFast(getStoredProvider()));
    const [selectedSpeed, setSelectedSpeed] = useState<string>(() => getStoredSpeed(getStoredProvider()) || "standard");
    const [isSwitchingProvider, setIsSwitchingProvider] = useState(false);
    const [resumingSessionId, setResumingSessionId] = useState<string | null>(null);
    const [isStartingNewChat, setIsStartingNewChat] = useState(false);
    const skipProviderEffectRef = useRef<string | null>(null);
    // Each model-list request takes a number: an answer to an older one (a provider switched away from) is dropped,
    // so a slow reply can never overwrite the current provider's list.
    const modelsRequestRef = useRef(0);
    const fetchLatestModels = useCallback(async (providerId: string) => {
        const ticket = ++modelsRequestRef.current;
        const res = await fetchProviderModels(agentUrl, providerId);
        return { res, latest: ticket === modelsRequestRef.current };
    }, [agentUrl]);
    // Whose models ``models`` holds, so a failed or partial fetch can keep that provider's list.
    const modelsProviderRef = useRef<string | null>(null);
    const applyModels = useCallback((providerId: string, res: ProviderModelsResponse | null) => {
        const sameProvider = modelsProviderRef.current === providerId;
        modelsProviderRef.current = providerId;
        setModels((prev) => nextModelList(prev, res?.models, sameProvider));
    }, []);
    const [showProviderMenu, setShowProviderMenu] = useState(false);
    const isAccepting = useCallback(() => !!runtime?.socket.accepting, [runtime]);
    const { choosing: choosingProvider, startChoosing } = useChooseAnotherProvider({
        menuOpen: showProviderMenu && providers.length > 1, // with a single provider there is no menu to show
        switching: isSwitchingProvider,
        connection: agent.connection,
        recovering: recoveringConnection,
        isAccepting,
    });
    const showConnectionBlocker = (connectionBlocked || recoveringConnection) && !choosingProvider;
    const providerMenuRef = useRef<HTMLDivElement>(null);
    const headerRef = useRef<HTMLDivElement>(null);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

    useEffect(() => {
        if (agentVersion != null) setAgentConfigVersion(agentVersion);
    }, [agentVersion]);
    const requiredInputs = requiredInputsProp ?? agentAuth.auth?.requiredInputs ?? [];
    const [collectedInputs, setCollectedInputs] = useState<Record<string, unknown> | null>(null);
    const [rawInputValues, setRawInputValues] = useState<Record<string, string>>({});
    const [inputError, setInputError] = useState("");
    const [inputsDismissed, setInputsDismissed] = useState(false);
    const requiredInputsSignature = JSON.stringify(requiredInputs);
    const inputAgentUrl = useRef(agentUrl);
    useEffect(() => {
        const definitions: AgentInputDefinition[] = JSON.parse(requiredInputsSignature);
        setRawInputValues((current) => {
            const agentChanged = inputAgentUrl.current !== agentUrl;
            inputAgentUrl.current = agentUrl;
            const next: Record<string, string> = {};
            for (const field of definitions) {
                const defaultValue = field.defaultValue === null || field.defaultValue === undefined
                    ? ""
                    : typeof field.defaultValue === "string" ? field.defaultValue : JSON.stringify(field.defaultValue);
                next[field.name] = agentChanged ? defaultValue : current[field.name] ?? defaultValue;
            }
            return next;
        });
    }, [agentUrl, requiredInputsSignature]);
    const threadUntouched = agent.items.length === 0 && !agent.loadingHistory && !agent.working;
    // Only a new chat asks, or one whose agent said that an input is missing.
    const inputsWanted = !externalEmbed && signedIn && requiredInputs.length > 0 && inputs === undefined && collectedInputs === null
        && (threadUntouched || agent.inputRequests > 0);
    const canPromptForInputs = inputsWanted && agent.connection === "open" && !resumingSessionId;
    const shouldPromptForInputs = canPromptForInputs && !inputsDismissed;
    const askForInputsAgain = () => {
        if (externalEmbed || inputs !== undefined) return;
        setCollectedInputs(null);
        setInputError("");
        setInputsDismissed(false);
    };
    // The admin window keeps this component when the user picks another agent.
    const askedAgentUrl = useRef(agentUrl);
    useEffect(() => {
        if (askedAgentUrl.current === agentUrl) return;
        askedAgentUrl.current = agentUrl;
        askForInputsAgain();
    }, [agentUrl]);
    // The agent refused to start with what it got: ask again, and put the message back so that it can be sent again.
    useEffect(() => {
        if (!agent.inputRequests || externalEmbed || !requiredInputs.length || inputs !== undefined) return;
        askForInputsAgain();
        const last = [...agent.items].reverse().find((item) => item.eventType === AgentEventTypes.userMessage);
        if (typeof last?.eventData?.content === "string") setSeed({ text: last.eventData.content, key: Date.now() });
    }, [agent.inputRequests]);
    const messageInputs = inputs ?? collectedInputs ?? undefined;

    const activeModelInfo = useMemo(() => {
        return selectedModel ? models.find((m) => m.id === selectedModel) : models.find((m) => m.is_default) || models[0];
    }, [models, selectedModel]);

    const canAttach = useMemo(() => {
        if (activeModelInfo) return isVisionModel(activeModelInfo);
        if (selectedModel) return isVisionModel(selectedModel);
        return true;
    }, [activeModelInfo, selectedModel]);

    // Synchronize reasoning and speed options when model or provider changes
    useEffect(() => {
        if (!activeModelInfo) return;

        const validEfforts = activeModelInfo.reasoning_efforts || [];
        if (validEfforts.length > 0) {
            const savedReasoning = getStoredReasoning(selectedProvider);
            const matched = validEfforts.find((r) => r.id === savedReasoning);
            const nextReasoning = matched ? matched.id : (activeModelInfo.default_reasoning || validEfforts[0].id);
            setSelectedReasoning(nextReasoning);
            setStoredSessionOptions(selectedProvider, { reasoning: nextReasoning });
        }

        const validSpeedTiers = activeModelInfo.speed_tiers || [];

        if (validSpeedTiers.length > 0) {
            const savedSpeed = getStoredSpeed(selectedProvider);
            const matchedSpeed = validSpeedTiers.find((s) => s.id === savedSpeed);
            const nextSpeed = matchedSpeed ? matchedSpeed.id : (activeModelInfo.default_speed || "standard");
            setSelectedSpeed(nextSpeed);
            const fastActive = nextSpeed === "fast";
            setIsFast(fastActive);
            setStoredSessionOptions(selectedProvider, { speed: nextSpeed, fast: fastActive });
        } else {
            setSelectedSpeed("standard");
            setIsFast(false);
        }
    }, [activeModelInfo, selectedProvider]);

    // A test has nothing to show without its inputs; a normal chat stays open, and asks again on sending.
    const cancelInputs = () => { if (windowControls) windowControls.onClose(); else setInputsDismissed(true); };
    const submitRequiredInputs = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const result = parseInputValues(requiredInputs, rawInputValues);
        if (!result.values) {
            setInputError(result.error ?? "Check the input values and try again.");
            return;
        }
        setCollectedInputs(result.values);
    };

    useEffect(() => {
        let alive = true;
        fetchAgentModelAssignments(agentUrl).then((models) => {
            if (alive) setModelAssignments(models);
        });
        return () => { alive = false; };
    }, [agentUrl, signedIn]);

    useEffect(() => {
        if (!signedIn) {
            setLoadingProviders(false);
            return;
        }
        let alive = true;
        setLoadingProviders(true);
        setProvidersLoadError(false);
        fetchAgentProviders(agentUrl, false).then((list) => {
            if (!alive) return;
            // SolidX is ready unless the agent says it has no model (a CLI agent with none set in LLM Engine Setup).
            const installed = (list || []).filter((p) => p.installed && p.enabled !== false).map((provider) => provider.id === "solidx"
                ? { ...provider, authenticated: provider.auth?.status !== "unauthenticated",
                    authStatus: provider.auth?.status === "unauthenticated" ? "unauthenticated" as const : "authenticated" as const }
                : { ...provider, authenticated: null, authStatus: "checking" as const });
            setProviders(installed);
            setUnavailableProviders(Object.fromEntries((list || [])
                .filter((p) => p.id !== "solidx" && (p.enabled === false || !p.installed))
                .map((p) => {
                    const name = formatProviderName(p.name) || p.id;
                    return [p.id, p.enabled === false
                        ? `${name} is turned off`
                        : `${name} is not installed`];
                })));
            // Authentication is intentionally loaded separately from fast provider discovery.
            installed.forEach((p) => {
                if (p.id === "solidx") return;
                fetchProviderAuth(agentUrl, p.id)
                    .then((result) => {
                        if (!alive) return;
                        setProviders((prev) =>
                            prev.map((item) => (item.id === p.id ? withProviderAuth(item, result) : item))
                        );
                    })
                    .catch(() => {
                        if (!alive) return;
                        setProviders((prev) =>
                            prev.map((item) => (item.id === p.id ? { ...item, authenticated: null, authStatus: "error" } : item))
                        );
                    });
            });
        }).catch(() => {
            if (!alive) return;
            setProvidersLoadError(true);
            setProviders((prev) => prev.map((provider) => provider.id === "solidx"
                ? { ...provider, authenticated: true, authStatus: "authenticated" }
                : { ...provider, authenticated: null, authStatus: "error" }));
        }).finally(() => {
            if (alive) {
                setLoadingProviders(false);
            }
        });
        return () => { alive = false; };
    }, [agentRuntime, agentUrl, signedIn, providersReloadKey]);

    const retryProviders = useCallback(() => {
        setProvidersReloadKey((value) => value + 1);
    }, []);

    const retryProviderAuth = useCallback((providerId: string) => {
        setProviders((prev) => prev.map((provider) => provider.id === providerId
            ? { ...provider, authenticated: null, authStatus: "checking" }
            : provider));
        void fetchProviderAuth(agentUrl, providerId, true).then((result) => {
            setProviders((prev) => prev.map((provider) => provider.id === providerId ? withProviderAuth(provider, result) : provider));
        }).catch(() => {
            setProviders((prev) => prev.map((provider) => provider.id === providerId
                ? { ...provider, authenticated: null, authStatus: "error" }
                : provider));
        });
    }, [agentUrl]);

    useEffect(() => {
        if (!selectedProvider) return;
        if (skipProviderEffectRef.current === selectedProvider) {
            skipProviderEffectRef.current = null;
            return;
        }
        let alive = true;
        fetchLatestModels(selectedProvider).then(({ res, latest }) => {
            if (!alive || !latest) return;
            const nextModels = res?.models || [];
            applyModels(selectedProvider, res);
            setModelsIncomplete(res?.complete === false);
            const savedModel = getStoredModel(selectedProvider);
            const matchedModel = nextModels.find((m) => m.id === savedModel);
            const targetModel = matchedModel ? matchedModel.id : (res?.default_model || nextModels[0]?.id || "");
            if (targetModel) {
                setSelectedModel(targetModel);
            }
        });
        return () => { alive = false; };
    }, [agentRuntime, agentUrl, signedIn, selectedProvider, fetchLatestModels, applyModels]);

    // While the runtime is still reading each model's own choices (``complete: false``), ask again: one request at a
    // time, waiting longer each round, for about a minute in all (a cold Claude read alone can take 10 s or more).
    useEffect(() => {
        if (!modelsIncomplete || !selectedProvider) return;
        let alive = true;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let delay = 2000;
        let waited = 0;
        const poll = async () => {
            const ticket = modelsRequestRef.current;
            const res = await fetchProviderModels(agentUrl, selectedProvider);
            if (!alive || ticket !== modelsRequestRef.current) return;
            applyModels(selectedProvider, res);
            const listed = res?.models || [];
            if (listed.length) {
                // The selected model may be gone from the full list: fall back to the default one.
                setSelectedModel((current) => !current || listed.some((m) => m.id === current)
                    ? current : (res?.default_model || listed[0].id));
            }
            waited += delay;
            if (res?.complete !== false || waited >= 60_000) {
                setModelsIncomplete(false);
                return;
            }
            delay = Math.min(delay * 1.5, 10_000);
            timer = setTimeout(() => void poll(), delay);
        };
        timer = setTimeout(() => void poll(), delay);
        return () => {
            alive = false;
            if (timer) clearTimeout(timer);
        };
    }, [agentUrl, modelsIncomplete, selectedProvider, applyModels]);

    const updateDropdownPosition = useCallback(() => {
        if (!providerMenuRef.current) return;
        const btnRect = providerMenuRef.current.getBoundingClientRect();
        const isInSidebar = isFullScreen && sidebarOpen;
        const container = isInSidebar
            ? (providerMenuRef.current.closest(`.${styles.fullScreenSidebar}`) || document.body)
            : (headerRef.current || providerMenuRef.current.closest(`.${styles.header}`) || document.body);
        const containerRect = container.getBoundingClientRect();

        const menuWidth = 220;
        const padding = 8;

        const boundaryLeft = Math.max(containerRect.left, 0);
        const boundaryRight = Math.min(containerRect.right, window.innerWidth);
        const maxAllowedWidth = Math.max(160, boundaryRight - boundaryLeft - padding * 2);
        const effectiveWidth = Math.min(menuWidth, maxAllowedWidth);

        // Start with natural alignment to the left of the button (offset = 0)
        let leftOffset = 0;
        const naturalLeft = btnRect.left;
        const naturalRight = naturalLeft + effectiveWidth;

        if (naturalRight > boundaryRight - padding) {
            // Overflows right side of boundary, shift left so right edge fits comfortably
            const overflow = naturalRight - (boundaryRight - padding);
            leftOffset -= overflow;
        }

        // Check if after shifting left (or initially), it overflows left boundary
        if (btnRect.left + leftOffset < boundaryLeft + padding) {
            leftOffset = (boundaryLeft + padding) - btnRect.left;
        }

        setDropdownStyle({
            left: `${Math.round(leftOffset)}px`,
            right: "auto",
            width: `${effectiveWidth}px`,
            maxWidth: `${effectiveWidth}px`,
        });
    }, [isFullScreen, sidebarOpen, sidebarWidth]);

    const handleSidebarResizeStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        isResizingSidebarRef.current = true;
        setIsDraggingSidebar(true);

        const layoutEl = fullScreenLayoutRef.current;
        const layoutRect = layoutEl ? layoutEl.getBoundingClientRect() : { left: 0 };

        const handlePointerMove = (moveEvent: PointerEvent) => {
            if (!isResizingSidebarRef.current) return;
            const rawWidth = Math.round(moveEvent.clientX - layoutRect.left);
            const clampedWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, rawWidth));
            sidebarWidthRef.current = clampedWidth;
            setSidebarWidth(clampedWidth);
        };

        const handlePointerUp = () => {
            if (!isResizingSidebarRef.current) return;
            isResizingSidebarRef.current = false;
            setIsDraggingSidebar(false);
            document.removeEventListener("pointermove", handlePointerMove);
            document.removeEventListener("pointerup", handlePointerUp);
            document.removeEventListener("pointercancel", handlePointerUp);
            document.body.style.removeProperty("cursor");
            document.body.style.removeProperty("user-select");

            try {
                localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(sidebarWidthRef.current));
            } catch {}
        };

        document.body.style.setProperty("cursor", "col-resize");
        document.body.style.setProperty("user-select", "none");
        document.addEventListener("pointermove", handlePointerMove);
        document.addEventListener("pointerup", handlePointerUp);
        document.addEventListener("pointercancel", handlePointerUp);
    }, []);

    useEffect(() => {
        return () => {
            document.body.style.removeProperty("cursor");
            document.body.style.removeProperty("user-select");
        };
    }, []);

    const handleSidebarResizeKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        let delta = 0;
        if (e.key === "ArrowLeft") delta = -10;
        else if (e.key === "ArrowRight") delta = 10;
        else if (e.key === "Home") {
            e.preventDefault();
            setSidebarWidth(MIN_SIDEBAR_WIDTH);
            try { localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(MIN_SIDEBAR_WIDTH)); } catch {}
            return;
        } else if (e.key === "End") {
            e.preventDefault();
            setSidebarWidth(MAX_SIDEBAR_WIDTH);
            try { localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(MAX_SIDEBAR_WIDTH)); } catch {}
            return;
        }
        if (delta !== 0) {
            e.preventDefault();
            setSidebarWidth((prev) => {
                const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, prev + delta));
                try { localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(next)); } catch {}
                return next;
            });
        }
    }, []);

    useLayoutEffect(() => {
        if (showProviderMenu) {
            updateDropdownPosition();
        }
    }, [showProviderMenu, updateDropdownPosition]);

    useEffect(() => {
        if (!showProviderMenu) return;
        updateDropdownPosition();
        window.addEventListener("resize", updateDropdownPosition);
        window.addEventListener("scroll", updateDropdownPosition, true);
        return () => {
            window.removeEventListener("resize", updateDropdownPosition);
            window.removeEventListener("scroll", updateDropdownPosition, true);
        };
    }, [showProviderMenu, updateDropdownPosition]);

    useEffect(() => {
        if (!showProviderMenu) return;
        const handleOutside = (e: MouseEvent) => {
            if (providerMenuRef.current && !providerMenuRef.current.contains(e.target as Node)) {
                setShowProviderMenu(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setShowProviderMenu(false);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [showProviderMenu]);

    useEffect(() => {
        if (!resumingSessionId) return;

        // Clear resuming state once the target session has been loaded into Redux
        if (agent.historySessionId === resumingSessionId && !agent.loadingHistory && !agent.loadingOlder) {
            setResumingSessionId(null);
            return;
        }

        // Safety timeout to prevent UI lock if network hangs or fails silently
        const timer = setTimeout(() => {
            setResumingSessionId((curr) => (curr === resumingSessionId ? null : curr));
        }, 15000);

        return () => clearTimeout(timer);
    }, [agent.loadingHistory, agent.loadingOlder, agent.historySessionId, resumingSessionId]);

    const handleSelectProvider = async (providerId: string) => {
        if (providerId === selectedProvider && !isSwitchingProvider) {
            setShowProviderMenu(false);
            await handleStartNewChat();
            return;
        }
        setIsSwitchingProvider(true);
        setShowProviderMenu(false);
        try {
            const { res, latest } = await fetchLatestModels(providerId);
            if (!latest) return;  // another provider was picked meanwhile
            const nextModels = res?.models || [];
            applyModels(providerId, res);
            setModelsIncomplete(res?.complete === false);
            skipProviderEffectRef.current = providerId;
            setSelectedProvider(providerId);
            const savedModel = getStoredModel(providerId);
            const matchedModel = nextModels.find((m) => m.id === savedModel);
            const targetModel = matchedModel ? matchedModel.id : (res?.default_model || nextModels[0]?.id || "");
            setSelectedModel(targetModel);
            setStoredProviderAndModel(providerId, targetModel);
            const nextReasoning = getStoredReasoning(providerId) ?? undefined;
            const nextFast = getStoredFast(providerId);
            const nextSpeed = getStoredSpeed(providerId) ?? undefined;
            setSelectedReasoning(nextReasoning ?? "");
            setIsFast(nextFast);
            setSelectedSpeed(nextSpeed ?? "standard");
            await connectToLatestVersionIfStale();
            runtime?.newChat(providerId, targetModel, {
                reasoning: nextReasoning,
                fast: nextFast,
                speed: nextSpeed,
            });
            setShowHistory(false);
            onInputsLocked?.(false);
            askForInputsAgain();
        } catch (err) {
            console.error("Failed to switch provider:", err);
        } finally {
            setIsSwitchingProvider(false);
        }
    };

    // Dropping the old login signs in again: the new token connects to a process on the latest version, and the
    // current session is resumed there.
    const connectToLatestVersion = () => clearAgentAuth(agentUrl);

    // Checked again here because the message above the chat can be up to 30 seconds behind a publish.
    const connectToLatestVersionIfStale = async () => {
        const status = await fetchAgentConfigVersionStatus(agentUrl).catch(() => null);
        if (status?.stale ?? staleAgentConfig) connectToLatestVersion();
    };

    const handleStartNewChat = async () => {
        // The picked provider is turned off or not installed: no new chat on it (the server would refuse it). Pick
        // another provider from the menu next to New chat.
        if (!runtime || startingNewChatRef.current || isStartingNewChat || !!resumingSessionId || selectedProviderUnavailable) return;
        setIsStartingNewChat(true);
        startingNewChatRef.current = true;
        try {
            await connectToLatestVersionIfStale();
            runtime.newChat(selectedProvider, selectedModel, {
                reasoning: selectedReasoning,
                fast: isFast,
                speed: selectedSpeed,
            });
        } finally {
            startingNewChatRef.current = false;
            setIsStartingNewChat(false);
        }
        setShowHistory(false);
        setShowProviderMenu(false);
        onInputsLocked?.(false);
        askForInputsAgain();
    };

    const getProviderBadgeLabel = useCallback((providerId?: string) => {
        if (!providerId) return "";
        const matched = providers.find((p) => p.id.toLowerCase() === providerId.toLowerCase());
        if (matched?.name) return matched.name;
        return providerId.charAt(0).toUpperCase() + providerId.slice(1);
    }, [providers]);

    const handleResumeSession = async (session: AgentSessionSummary) => {
        if (!session.session_id || resumingSessionId) return;
        const currentActiveId = agent.historySessionId || agent.sessionId;
        if (session.session_id === currentActiveId) {
            setShowHistory(false);
            setHistorySearchQuery("");
            return;
        }

        const isRunning = session.status === "running" || (session as any).is_running === true;
        setResumingSessionId(session.session_id);
        askForInputsAgain(); // what was chosen for the chat before does not belong to this one
        dispatch(agentThreadReset({ loadingHistory: true, historySessionId: session.session_id, working: isRunning }));
        setShowHistory(false);
        setHistorySearchQuery("");
        try {
            const targetProvider = session.provider || selectedProvider;
            let fallbackModel = models.find((m) => m.is_default)?.id || models[0]?.id || "";
            if (targetProvider && targetProvider !== selectedProvider) {
                const { res, latest } = await fetchLatestModels(targetProvider);
                const targetModels = res?.models || [];
                fallbackModel = res?.default_model || targetModels[0]?.id || "";
                skipProviderEffectRef.current = targetProvider;
                setSelectedProvider(targetProvider);
                if (latest) {
                    applyModels(targetProvider, res);
                    setModelsIncomplete(res?.complete === false);  // fetched again until each model's choices are in
                }
            }

            setSelectedModel(session.model || fallbackModel);

            const resumeOptions = {
                ...(session.reasoning ? { reasoning: session.reasoning } : {}),
                ...(session.speed ? { speed: session.speed } : {}),
            };
            // The resume frame carries only the session id: session_started hydrates the stored provider, model, reasoning,
            // speed, and controls. The row's provider, model, reasoning, and speed are kept to restart on them if the session has expired.
            runtime?.resume(session.session_id, session.provider || undefined, session.model || undefined, resumeOptions, isRunning);
        } catch (err) {
            console.error("Failed to resume session:", err);
            setResumingSessionId(null);
        }
    };

    const handleSaveRename = async (sessionId: string, newTitle: string) => {
        const trimmed = newTitle.trim();
        if (!trimmed) return;
        setSessions((prev) =>
            prev.map((s) => (s.session_id === sessionId ? { ...s, title: trimmed } : s))
        );
        await renameSession(agentUrl, sessionId, trimmed);
    };

    const handleModelChange = (modelId: string) => {
        setSelectedModel(modelId);
        runtime?.updateModel(modelId, selectedProvider);
    };

    // A level the CLI listed for this model, "Off" included where the CLI has one: sent as it is.
    const handleReasoningChange = (newReasoning: string) => {
        setSelectedReasoning(newReasoning);
        runtime?.updateSessionOptions({ reasoning: newReasoning });
    };

    const handleSpeedChange = (newSpeed: string) => {
        const fastBool = newSpeed === "fast";
        setSelectedSpeed(newSpeed);
        setIsFast(fastBool);

        runtime?.updateSessionOptions({
            speed: newSpeed,
            fast: fastBool,
        });
    };

    const handleFastToggle = () => {
        const nextSpeed = isFast ? "standard" : "fast";
        handleSpeedChange(nextSpeed);
    };

    useEffect(() => {
        if (!signedIn) {
            setStaleAgentConfig(false);
            return;
        }

        let alive = true;
        const refreshConfigStatus = async () => {
            try {
                const status = await fetchAgentConfigVersionStatus(agentUrl);
                if (alive && status) {
                    setStaleAgentConfig(status.stale);
                    if (typeof status.processConfigVersion === "number") {
                        setAgentConfigVersion(status.processConfigVersion);
                    } else if (typeof status.latestConfigVersion === "number") {
                        setAgentConfigVersion(status.latestConfigVersion);
                    }
                }
            } catch {
                // Keep the last known status when the agent is temporarily unreachable.
            }
        };
        void refreshConfigStatus();
        const timer = window.setInterval(() => void refreshConfigStatus(), 30_000);
        return () => {
            alive = false;
            window.clearInterval(timer);
        };
    }, [agentRuntime, agentUrl, signedIn]);

    // SDK requests: solidAgent.open({ prompt, autoSend, context }).
    useEffect(() => {
        if (!handlesPrefill || !agent.prefill || !runtime) return;
        const { prompt, autoSend, newSession, context, nonce } = agent.prefill;
        // An auto-sent prompt waits for the agent sign-in instead of going out unauthenticated.
        if (autoSend && !signedIn) return;
        dispatch(agentPrefillConsumed());
        setShowHistory(false);
        if (newSession) {
            runtime.newChat();
            askForInputsAgain();
            onInputsLocked?.(false);
        }
        if (autoSend) {
            // Never swallow a failed auto-sent prompt: the runtime has already told the host (messageFailed); here the
            // tester sees the failure in the thread and gets the prompt back in the composer to send it again.
            runtime.sendMessage(prompt, { ...inputContext, ...(context ?? {}) }, [], newSession ? inputs : messageInputs, beforeSend, "prefill")
                .catch((error) => {
                    onInputsLocked?.(false);
                    runtime.showSendFailure(`The prompt could not be sent: ${error instanceof Error && error.message ? error.message : "unknown error"}. It is back in the message box so you can send it again.`);
                    setSeed({ text: prompt, key: Date.now() });
                });
        }
        else setSeed({ text: prompt, key: nonce });
    }, [agent.prefill, signedIn, handlesPrefill, dispatch, runtime, inputContext, onInputsLocked, messageInputs, beforeSend]);

    // Latest send inputs for the one-off initial prompt, without re-running its effect on every render.
    const initialPromptSendRef = useRef({ inputContext, messageInputs, beforeSend, onInputsLocked });
    initialPromptSendRef.current = { inputContext, messageInputs, beforeSend, onInputsLocked };
    const initialPromptSentRef = useRef<string | null>(null);
    const initialPromptKey = initialPrompt?.key;
    const initialPromptText = initialPrompt?.text;
    useEffect(() => {
        if (!runtime || initialSessionId || !initialPromptKey || !initialPromptText?.trim()) return;
        // Wait for sign-in (and any required inputs) so the prompt never goes out unauthenticated.
        if (!signedIn || inputsWanted || agent.connection === "blocked") return;
        if (initialPromptSentRef.current === initialPromptKey || isInitialPromptConsumed(initialPromptKey)) return;
        initialPromptSentRef.current = initialPromptKey;
        markInitialPromptConsumed(initialPromptKey);
        setShowHistory(false);
        // A pinned runtime already opens a fresh session; start another only if this chat was in use.
        if (!threadUntouched) runtime.newChat();
        const { inputContext: context, messageInputs: values, beforeSend: prepare, onInputsLocked: lockInputs } = initialPromptSendRef.current;
        lockInputs?.(true);
        runtime.sendMessage(initialPromptText, context, [], values, prepare, "prefill").catch((error) => {
            console.error("[solid-agent] Initial prompt could not be sent", error);
            lockInputs?.(false);
            setSeed({ text: initialPromptText, key: Date.now() });
        });
    }, [runtime, initialSessionId, initialPromptKey, initialPromptText, signedIn, inputsWanted, agent.connection, threadUntouched]);

    // A new initialSessionId after mount (e.g. the page learned the record's stored session) resumes it in place.
    const mountedSessionIdRef = useRef(initialSessionId);
    useEffect(() => {
        if (!runtime || !initialSessionId || mountedSessionIdRef.current === initialSessionId) return;
        mountedSessionIdRef.current = initialSessionId;
        if (initialSessionId === runtime.socket.currentSessionId || initialSessionId === agent.historySessionId || initialSessionId === agent.sessionId) return;
        setShowHistory(false);
        runtime.resume(initialSessionId);
    }, [runtime, initialSessionId, agent.historySessionId, agent.sessionId]);

    const onAgentEventRef = useRef(onAgentEvent);
    onAgentEventRef.current = onAgentEvent;
    useEffect(() => {
        if (!runtime) return;
        const conversationId = runtime.conversationId;
        return onAgentPublicEvent((event) => {
            if (event.conversationId === conversationId) onAgentEventRef.current?.(event);
        });
    }, [runtime]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedHistorySearch(historySearchQuery.trim());
        }, 250);
        return () => clearTimeout(timer);
    }, [historySearchQuery]);

    const loadSessionPage = useCallback(async (
        cursor: string | null = null,
        search: string = "",
        replace: boolean = false,
    ): Promise<AgentSessionPage | null> => {
        if (!replace && historyInFlightRef.current) return null;
        historyInFlightRef.current = true;

        if (replace) {
            historyAbortRef.current?.abort();
            setHistoryLoadingMore(false);
            setSessions([]);
            setHistoryNextCursor(null);
            setHistoryHasMore(false);
            setHistoryLoadError(null);
            setHistoryInitialLoading(true);
        } else {
            setHistoryLoadingMore(true);
        }

        const generation = ++historyGenerationRef.current;
        const controller = new AbortController();
        historyAbortRef.current = controller;

        try {
            const page = await fetchSessionList(agentUrl, {
                cursor,
                search: search || undefined,
                limit: HISTORY_PAGE_LIMIT,
                signal: controller.signal,
            });

            if (generation !== historyGenerationRef.current || controller.signal.aborted) return null;
            if (!page) {
                setHistoryLoadError("Failed to load conversations.");
                return null;
            }

            setHistoryLoadError(null);
            const storedTitles = getStoredSessionTitles(agentUrl);
            const enriched = page.sessions.map((s) => withStoredTitle(s, storedTitles));

            if (replace) {
                setSessions(enriched);
            } else {
                setSessions((prev) => {
                    const seen = new Set(prev.map((item) => item.session_id));
                    return [...prev, ...enriched.filter((item) => !seen.has(item.session_id))];
                });
            }
            setHistoryNextCursor(page.next_cursor);
            setHistoryHasMore(page.has_more);
            return page;
        } catch (err: any) {
            if (err?.name === "AbortError" || controller.signal.aborted) return null;
            if (generation === historyGenerationRef.current) {
                setHistoryLoadError("Failed to load conversations.");
            }
            return null;
        } finally {
            if (generation === historyGenerationRef.current) {
                historyInFlightRef.current = false;
                if (replace) setHistoryInitialLoading(false);
                else setHistoryLoadingMore(false);
            }
        }
    }, [agentUrl]);

    const shouldLoadHistory = (showHistory || isFullScreen) && signedIn;
    useEffect(() => {
        if (!shouldLoadHistory) {
            historyAbortRef.current?.abort();
            historyGenerationRef.current += 1;
            historyInFlightRef.current = false;
            setHistoryInitialLoading(false);
            setHistoryLoadingMore(false);
            return;
        }
        void loadSessionPage(null, debouncedHistorySearch, true);
        return () => {
            historyAbortRef.current?.abort();
            historyGenerationRef.current += 1;
            historyInFlightRef.current = false;
        };
    }, [shouldLoadHistory, debouncedHistorySearch, loadSessionPage]);

    const loadMoreSessions = useCallback(() => {
        if (historyNextCursor) void loadSessionPage(historyNextCursor, debouncedHistorySearch, false);
    }, [historyNextCursor, debouncedHistorySearch, loadSessionPage]);

    const handleRetryHistory = useCallback(() => {
        setHistoryLoadError(null);
        void loadSessionPage(historyNextCursor, debouncedHistorySearch, sessions.length === 0);
    }, [historyNextCursor, debouncedHistorySearch, sessions.length, loadSessionPage]);

    const sessionsRef = useRef(sessions);
    sessionsRef.current = sessions;
    // Only a visible, unfiltered list needs live updates; opening the list or clearing the search reloads it.
    const historyListLiveRef = useRef(false);
    historyListLiveRef.current = shouldLoadHistory && !debouncedHistorySearch;

    useEffect(() => {
        if (!runtime) return;
        return onAgentConversationEvent("turnComplete", runtime.conversationId, (payload) => {
            const sessionId = payload?.sessionId;
            if (!sessionId || !historyListLiveRef.current) return;
            if (sessionsRef.current.some((s) => s.session_id === sessionId)) return;
            fetchSessionList(agentUrl, { limit: HISTORY_PAGE_LIMIT }).then((page) => {
                if (!page?.sessions.length) return;
                const storedTitles = getStoredSessionTitles(agentUrl);
                setSessions((prev) => {
                    const seen = new Set(prev.map((s) => s.session_id));
                    const fresh = page.sessions
                        .filter((s) => !seen.has(s.session_id))
                        .map((s) => withStoredTitle(s, storedTitles));
                    return fresh.length ? [...fresh, ...prev] : prev;
                });
            }).catch(() => undefined);
        });
    }, [runtime, agentUrl]);

    useEffect(() => {
        if (!runtime) return;
        // Only this chat's own conversation (dev): another chat of the same runtime type must not move this picker.
        return onAgentConversationEvent("sessionChanged", runtime.conversationId, (payload) => {
            if (!payload) return;
            const applySnapshotOptions = () => {
                if (typeof payload.reasoning === "string") setSelectedReasoning(payload.reasoning);
                if (typeof payload.speed === "string") {
                    setSelectedSpeed(payload.speed);
                    setIsFast(payload.speed === "fast");
                }
            };
            if (payload.provider && payload.provider !== selectedProvider) {
                const nextProvider = payload.provider;
                skipProviderEffectRef.current = nextProvider;
                setSelectedProvider(nextProvider);
                applyModels(nextProvider, null);
                setSelectedModel(payload.model || "");
                if (payload.model) setStoredProviderAndModel(nextProvider, payload.model);
                applySnapshotOptions();
                fetchLatestModels(nextProvider).then(({ res, latest }) => {
                    if (!latest) return;
                    const nextModels = res?.models || [];
                    applyModels(nextProvider, res);
                    setModelsIncomplete(res?.complete === false);
                    if (!payload.model) {
                        const saved = getStoredModel(nextProvider);
                        const matched = nextModels.find((m) => m.id === saved);
                        const fallback = matched ? matched.id : (res?.default_model || nextModels[0]?.id || "");
                        if (fallback) setSelectedModel((current) => current || fallback);
                    }
                });
            } else {
                if (payload.model && payload.model !== selectedModel) {
                    setSelectedModel(payload.model);
                }
                if (selectedProvider) applySnapshotOptions();
            }
        });
    }, [runtime, agentUrl, selectedProvider, selectedModel, fetchLatestModels, applyModels]);

    const activeProviderObj = providers.find((p) => p.id === selectedProvider);
    const providerDisplayName = formatProviderName(activeProviderObj?.name) || (selectedProvider ? formatProviderName(selectedProvider) : "");
    // Why the selected provider cannot be used, once the provider list is known (never while it loads or failed).
    const selectedProviderUnavailable = (loadingProviders || providersLoadError || !selectedProvider || selectedProvider === "solidx"
        || providers.some((p) => p.id === selectedProvider)
        ? undefined
        : unavailableProviders[selectedProvider]
            ?? `${formatProviderName(selectedProvider) || selectedProvider} is unavailable`)
        ?? (selectedProvider === "solidx" && getProviderAuthStatus(activeProviderObj) === "unauthenticated"
            ? activeProviderObj?.message || "No SolidX model is set up"
            : undefined);
    const newChatTitle = selectedProviderUnavailable
        ? `${selectedProviderUnavailable}: pick another provider to start a new chat`
        : `New chat (${formatProviderName(activeProviderObj?.name) || "Native"})`;
    const isSelectedProviderCheckingAuth =
        selectedProvider !== "solidx" &&
        !!activeProviderObj &&
        getProviderAuthStatus(activeProviderObj) === "checking";

    const setMode = (mode: AgentMode) => dispatch(agentModeChanged(mode));
    const send = useCallback(async (text: string) => {
        if (!text.trim() || !runtime) return;
        if (canPromptForInputs) { setInputsDismissed(false); return; }
        onInputsLocked?.(true);
        try { return await runtime.sendMessage(text, inputContext, [], messageInputs, beforeSend, "widget"); }
        catch (error) { onInputsLocked?.(false); throw error; }
    }, [runtime, inputContext, messageInputs, beforeSend, onInputsLocked, canPromptForInputs]);
    const sendWithAttachments = useCallback(
        async (text: string, attachments: AgentAttachment[], onAttachmentUploadChange: (uploading: boolean) => void) => {
            if ((!text.trim() && !attachments.length) || !runtime) return;
            if (review) {
                const answer = humanReviewText(review, text);
                runtime.respondToReview(answer.choice, answer.text);
                return;
            }
            if (canPromptForInputs) {
                setInputsDismissed(false);
                throw new Error("Answer the agent's questions first, then send your message.");
            }
            onInputsLocked?.(true);
            try {
                const result = await runtime.sendMessage(text, inputContext, attachments, messageInputs, beforeSend, "composer", undefined, onAttachmentUploadChange);
                setShowHistory(false);
                return result;
            }
            catch (error) { onInputsLocked?.(false); throw error; }
        },
        [runtime, inputContext, messageInputs, beforeSend, onInputsLocked, review, canPromptForInputs],
    );
    useEffect(() => {
        const onEmbedCommand = (event: Event) => {
            event.preventDefault();
            const detail = (event as CustomEvent<{ command: string; payload: Record<string, unknown>; respond: (result?: unknown, error?: unknown) => void }>).detail;
            if (!detail || typeof detail.respond !== "function") return;
            const run = async () => {
                switch (detail.command) {
                    case "sendMessage": {
                        if (typeof detail.payload.text !== "string" || !runtime) throw new Error("Chat is not ready to send a message.");
                        onInputsLocked?.(true);
                        try {
                            await runtime.sendMessage(detail.payload.text, inputContext, [], messageInputs, beforeSend,
                                detail.payload.source === "prefill" ? "prefill" : "sdk");
                        } catch (error) { onInputsLocked?.(false); throw error; }
                        return { queued: true };
                    }
                    case "prefill": {
                        if (typeof detail.payload.text !== "string") throw new Error("prefill requires text.");
                        const autoSend = detail.payload.autoSend === true;
                        if (autoSend) {
                            if (!runtime) throw new Error("Chat is not ready to send a message.");
                            try { await runtime.sendMessage(detail.payload.text, inputContext, [], messageInputs, beforeSend, "prefill"); }
                            catch (error) { onInputsLocked?.(false); throw error; }
                        } else setSeed({ text: detail.payload.text, key: Date.now() });
                        return { queued: autoSend };
                    }
                    case "newChat":
                        if (!runtime) throw new Error("Chat is not ready.");
                        runtime.newChat(); setShowHistory(false); onInputsLocked?.(false); return { started: true };
                    case "cancelTurn":
                        runtime?.cancel(); return { requested: true };
                    case "reconnect":
                        void runtime?.socket.reconnect(); return { requested: true };
                    case "setContext":
                        return { stored: true };
                    default: throw new Error("Unsupported embed command.");
                }
            };
            void run().then((result) => detail.respond(result)).catch((failure) => detail.respond(undefined, failure));
        };
        window.addEventListener("solid-agent-embed:command", onEmbedCommand);
        return () => window.removeEventListener("solid-agent-embed:command", onEmbedCommand);
    }, [runtime, inputContext, messageInputs, beforeSend, onInputsLocked]);
    const offline = agent.connection === "reconnecting" || agent.connection === "offline" || connectionBlocked;
    const statusColor = agent.connection === "open" ? (agent.working ? "#eab308" : "#22c55e") : offline ? "#dc2626" : "#94a3b8";
    const statusText =
        agentAuth.status === "signedOut" ? "Sign in required"
        : connectionBlocked ? (runtime?.socket.refusalMessage ? "Chat not opened" : "Connection lost")
        : agent.connection === "connecting" ? "Connecting…"
        : offline ? "Reconnecting…" : "";



    const activeSessionId = agent.historySessionId || agent.sessionId;
    const displaySessionId = activeSessionId
        ? (isFullScreen ? activeSessionId : (activeSessionId.length > 12 ? activeSessionId.slice(0, 8) : activeSessionId))
        : "";
    const headerWidgetName = getAgentChatHeaderWidgetName(agentName) ?? "DefaultAgentChatHeaderWidget";
    const AgentChatHeaderWidget = getExtensionComponent(headerWidgetName, ExtensionComponentTypes.agentChatHeaderWidget)
        ?? getExtensionComponent("DefaultAgentChatHeaderWidget", ExtensionComponentTypes.agentChatHeaderWidget);
    const BrowserPanelWidget = getExtensionComponent(getAgentBrowserPanelWidgetName(agentName) ?? "DefaultAgentBrowserPanelWidget", ExtensionComponentTypes.agentBrowserPanelWidget)
        ?? getExtensionComponent("DefaultAgentBrowserPanelWidget", ExtensionComponentTypes.agentBrowserPanelWidget);
    const renderBrowserPanel = (layout: SolidAgentBrowserPanelWidgetProps["layout"], collapsed: boolean) => {
        if (!runtime || !BrowserPanelWidget) return null;
        const channel = runtime.browser;
        const props: SolidAgentBrowserPanelWidgetProps = {
            agentName,
            browser: browserView,
            handoff: browserHandoff ? { requestId: browserHandoff.requestId, toolName: browserHandoff.toolName ?? null, question: browserHandoff.question } : null,
            layout,
            connected: agent.connection === "open",
            collapsed,
            screen: collapsed ? null : <AgentBrowserScreen channel={channel} view={browserView} between={browserBetween} sharp={layout === "dialog"} />,
            takeControl: () => channel.requestControl(),
            giveBack: (note) => channel.release(note),
            navigate: (url) => channel.navigate(url),
            navigation: (action) => channel.navigation(action),
            dismissError: () => channel.clearError(),
            ...(layout === "dialog"
                ? { onClose: () => setBrowserExpanded(false) }
                : { onToggleCollapsed: toggleBrowserCollapsed, onExpand: () => setBrowserExpanded(true) }),
        };
        return <BrowserPanelWidget {...props} />;
    };

    const EmptyStateWidget = getExtensionComponent(
        getAgentChatEmptyStateWidgetName(agentName) ?? "DefaultAgentChatEmptyStateWidget",
        ExtensionComponentTypes.agentChatEmptyStateWidget,
    ) ?? getExtensionComponent("DefaultAgentChatEmptyStateWidget", ExtensionComponentTypes.agentChatEmptyStateWidget);
    const empty = EmptyStateWidget ? (
        <EmptyStateWidget
            title={title}
            agentName={agentName}
            agentRuntime={agentRuntime}
            providerDisplayName={providerDisplayName}
            suggestions={emptyStateSuggestions}
            sendPrompt={send}
        />
    ) : null;

    const isViewingHistory = !isFullScreen && showHistory;
    const isBusyTransitioning = isSwitchingProvider || isStartingNewChat || agent.loadingHistory || !!resumingSessionId || isViewingHistory;

    const threadComponent = (
        <AgentThread
            items={review && reviewDisabled ? agent.items.map((item) =>
                item.id === humanReviewId(review.requestId)
                    ? { ...item, eventData: { ...item.eventData, submitting: true } } : item) : agent.items}
            agentName={agentName}
            thinking={agent.working && agent.thinking}
            working={agent.working}
            loadingHistory={agent.loadingHistory || !!resumingSessionId || isSwitchingProvider}
            hasMore={agent.hasMoreHistory}
            loadingOlder={agent.loadingOlder}
            loadOlderFailed={agent.olderHistoryFailed}
            context={agent.context ?? undefined}
            emptyState={empty}
            onLoadOlder={() => void runtime?.loadOlder()}
            onReply={(widgetId, widget, value) => runtime?.replyToWidget(widgetId, widget, value, beforeSend, inputContext)}
            onPrompt={send}
            onWidgetEvent={(event, payload) => runtime?.emitWidgetEvent(event, payload)}
            onStartNewSession={!agent.working && !review && !agent.reviewResuming && agent.connection === "open" && !selectedProviderUnavailable ? handleStartNewChat : undefined}
        />
    );

    const composerComponent = agent.sessionCancelled && !isBusyTransitioning ? (
        <AgentSessionCancelledNotice onStartNewChat={() => void handleStartNewChat()} />
    ) : (
        <AgentComposer
            key={review?.requestId ?? "chat"}
            working={agent.working || acpApproval}
            disabled={!!agent.authError || agent.reviewResuming || !!browserHandoff || acpApproval || (review ? reviewDisabled : false) || isBusyTransitioning || isSelectedProviderCheckingAuth || !!selectedProviderUnavailable}
            placeholder={
                selectedProviderUnavailable
                    ? selectedProviderUnavailable
                    : browserHandoff
                    ? "The agent is waiting for you in the browser"
                    : acpApproval
                    ? "Choose a permission option on the review card…"
                    : review?.kind === "approval"
                    ? "Type Approve or Reject…"
                    : review
                    ? "Type your answer…"
                    : isViewingHistory
                    ? "Select a conversation to continue…"
                    : isSelectedProviderCheckingAuth
                    ? `Checking ${providerDisplayName || "provider"} authentication…`
                    : isSwitchingProvider
                    ? "Connecting..."
                    : isStartingNewChat
                    ? "Starting new chat..."
                    : (agent.loadingHistory || !!resumingSessionId)
                    ? "Loading conversation..."
                    : `Ask ${title}…`
            }
            commands={review ? [] : agent.commands}
            seed={review ? undefined : seed?.text}
            seedKey={review ? undefined : seed?.key}
            onSend={sendWithAttachments}
            onStop={() => runtime?.cancel()}
            canAttach={!review && canAttach}
            allowPdf
            modelIndicator={
                <AgentModelIndicator
                    assignments={modelAssignments}
                    activeProvider={selectedProvider}
                    activeModel={selectedModel}
                    providers={providers}
                    models={models}
                    onModelSelect={handleModelChange}
                    disabled={agent.working || isBusyTransitioning || isSelectedProviderCheckingAuth || !!selectedProviderUnavailable}
                    isFast={isFast}
                    selectedReasoning={selectedReasoning}
                    selectedSpeed={selectedSpeed}
                    onFastToggle={handleFastToggle}
                    onReasoningSelect={handleReasoningChange}
                    onSpeedSelect={handleSpeedChange}
                />
            }
            contextPill={
                <AgentContextPill
                    usage={agent.usage}
                    activeProvider={selectedProvider}
                    modelName={selectedModel}
                    disabled={agent.working || isBusyTransitioning || isSelectedProviderCheckingAuth || !!selectedProviderUnavailable}
                />
            }
        />
    );

    const toggleProviderMenu = () => setShowProviderMenu((open) => !open);
    const chooseAnotherProvider = () => {
        startChoosing();
        setShowProviderMenu(true);
        retryProviders(); // the refused provider may have been turned off since the list was loaded
    };
    const providerDropdown = showProviderMenu && (
        <AgentProviderDropdown
            providers={providers}
            selectedProvider={selectedProvider}
            loading={loadingProviders}
            loadError={providersLoadError}
            style={dropdownStyle}
            onSelect={(providerId) => void handleSelectProvider(providerId)}
            onRetryProviders={retryProviders}
            onRetryAuth={retryProviderAuth}
        />
    );

    const showSessionSearch = historyInitialLoading || sessions.length > 0 || !!historySearchQuery;
    const sessionSearch = <AgentSessionSearch value={historySearchQuery} onChange={setHistorySearchQuery} />;
    const sessionListProps = {
        sessions,
        loading: historyInitialLoading,
        loadingMore: historyLoadingMore,
        error: historyLoadError,
        hasMore: historyHasMore,
        searchQuery: debouncedHistorySearch,
        activeSessionId: resumingSessionId || activeSessionId,
        resumingSessionId,
        providerLabel: getProviderBadgeLabel,
        onResume: (session: AgentSessionSummary) => void handleResumeSession(session),
        onRename: (sessionId: string, title: string) => void handleSaveRename(sessionId, title),
        onDelete: setSessionToDelete,
        onRetry: handleRetryHistory,
        onLoadMore: loadMoreSessions,
    };

    const renderChatBody = (mainContent: React.ReactNode) => (
        <div ref={setChatBody} className={`${styles.chatBody} ${browserLayout === "side" ? styles.chatBodySide : ""} ${browserResizing ? styles.chatBodyResizing : ""}`}>
            {browserLayout === "stacked" && (
                <div className={styles.browserStacked}>{renderBrowserPanel("stacked", browserCollapsed || browserExpanded)}</div>
            )}
            <div className={styles.chatMain}>
                {mainContent}
            </div>
            {browserLayout === "side" && !browserCollapsed && !browserExpanded && (
                <aside ref={browserSideRef} className={styles.browserSide}
                    style={browserSideShownWidth === null ? undefined : { width: browserSideShownWidth }}>
                    <div
                        className={styles.browserResizer}
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Resize the agent's browser"
                        aria-valuemin={BROWSER_SIDE_MIN}
                        aria-valuemax={browserSideMax}
                        aria-valuenow={browserSideShownWidth ?? undefined}
                        title="Drag to resize. Double-click to reset."
                        tabIndex={0}
                        onPointerDown={startBrowserResize}
                        onPointerMove={moveBrowserResize}
                        onPointerUp={endBrowserResize}
                        onPointerCancel={endBrowserResize}
                        onDoubleClick={resetBrowserSideWidth}
                        onKeyDown={resizeBrowserByKey}
                    />
                    {renderBrowserPanel("side", false)}
                </aside>
            )}
            {browserLayout === "side" && browserCollapsed && !browserExpanded && (
                <button type="button" className={styles.browserSideTab} title="Show the agent's browser"
                    aria-label="Show the agent's browser" onClick={toggleBrowserCollapsed}>
                    <Globe size={14} aria-hidden="true" />
                    <span>Browser</span>
                </button>
            )}
        </div>
    );

    return (
        <AgentChatSurface blocked={showConnectionBlocker} refusal={runtime?.socket.refusalMessage}
            replaced={runtime?.socket.replacedByAnotherTab} resuming={resumeBusy || !runtime} onResume={resumeConnection}
            onChooseProvider={signedIn && providers.length > 1 ? chooseAnotherProvider : undefined}
            signIn={recoveringConnection && !connectionBlocked && agentAuth.status === "signedOut" && !externalEmbed
                ? <AgentSignIn agentUrl={agentUrl} expired={!!agent.authError} bootstrapError={agentAuth.error} onRetry={agentAuth.retry} />
                : undefined}>
            {shouldPromptForInputs && !showConnectionBlocker && <SolidDialog
                open
                dismissible
                onOpenChange={(open) => { if (!open) cancelInputs(); }}
                className={styles.inputDialog}
                overlayClassName={styles.inputDialogOverlay}
                header={windowControls ? "Set up this test run" : `Start a chat with ${title}`}
                ariaLabel={`Enter inputs for ${title}`}
                style={{ width: "min(34rem, 94vw)" }}
            >
                <SolidDialogBody className={styles.inputDialogBody}>
                    <form className={styles.inputForm} autoComplete="off" onSubmit={submitRequiredInputs}>
                        <p>This agent needs the following before it starts. Everything is required unless it is marked optional.</p>
                        <div className={styles.inputFields}>
                            {requiredInputs.map((field, index) => {
                                const id = `solid-agent-test-input-${index}`;
                                const value = rawInputValues[field.name] ?? "";
                                const update = (next: string) => {
                                    setRawInputValues((current) => ({ ...current, [field.name]: next }));
                                    setInputError("");
                                };
                                const inputType = field.dataType === "integer" || field.dataType === "number" ? "number"
                                    : field.dataType === "datetime" ? "datetime-local"
                                        : field.dataType === "date" ? "date" : "text";
                                return <label className={styles.inputField} htmlFor={id} key={`${field.name}-${index}`}>
                                    <span>{field.name}<small>{field.description || (field.dataType === CONNECTION_INPUT ? "External connection" : field.dataType)}{field.optional ? " · optional" : ""}</small></span>
                                    {field.dataType === CONNECTION_INPUT ? (
                                        <AgentConnectionInput id={id} field={field} value={value} onChange={update} />
                                    ) : field.dataType === "boolean" ? (
                                        <select id={id} autoComplete="off" value={value} onChange={(event) => update(event.target.value)}>
                                            <option value="">Choose a value</option><option value="true">True</option><option value="false">False</option>
                                        </select>
                                    ) : field.dataType === "object" || field.dataType === "array" ? (
                                        <textarea id={id} autoComplete="off" value={value} onChange={(event) => update(event.target.value)} placeholder={field.dataType === "array" ? "[ ]" : "{ }"} rows={3} />
                                    ) : (
                                        <SolidInput id={id} type={inputType} step={field.dataType === "number" ? "any" : field.dataType === "integer" ? "1" : undefined}
                                            autoComplete="off" value={value} onChange={(event) => update(event.target.value)} />
                                    )}
                                </label>;
                            })}
                        </div>
                        {inputError && <p className={styles.inputError} role="alert">{inputError}</p>}
                        <div className={styles.inputActions}>
                            <SolidButton type="button" variant="secondary" onClick={cancelInputs}>Cancel</SolidButton>
                            <SolidButton type="submit">{windowControls ? "Start test" : "Start chat"}</SolidButton>
                        </div>
                    </form>
                </SolidDialogBody>
            </SolidDialog>}
            <SolidDialog
                open={!!sessionToDelete && !showConnectionBlocker}
                onOpenChange={(open) => { if (!open) setSessionToDelete(null); }}
                className={styles.inputDialog}
                overlayClassName={styles.inputDialogOverlay}
                header="Delete conversation?"
                ariaLabel="Confirm conversation deletion"
                style={{ width: "min(28rem, 94vw)" }}
            >
                <SolidDialogBody>
                    <p>This conversation will be permanently deleted.</p>
                    <div className={styles.inputActions}>
                        <SolidButton variant="secondary" onClick={() => setSessionToDelete(null)}>Cancel</SolidButton>
                        <SolidButton
                            variant="destructive"
                            onClick={async () => {
                                const session = sessionToDelete;
                                if (!session) return;
                                await deleteSession(agentUrl, session.session_id);
                                setSessions((prev) => prev.filter((item) => item.session_id !== session.session_id));
                                if (session.session_id === agent.historySessionId) runtime?.newChat();
                                setSessionToDelete(null);
                            }}
                        >Delete</SolidButton>
                    </div>
                </SolidDialogBody>
            </SolidDialog>
            <div className={`${styles.header} ${externalEmbed ? styles.externalEmbedHeader : ""}`} ref={headerRef}>
                <div className={styles.headerIdentitySlot}>
                    {AgentChatHeaderWidget && <AgentChatHeaderWidget
                        title={title}
                        agentName={agentName}
                        agentRuntime={agentRuntime}
                        agentConfigVersion={agentConfigVersion}
                        statusColor={statusColor}
                        statusText={statusText}
                        providerDisplayName={providerDisplayName}
                        signedIn={signedIn}
                        activeSessionId={activeSessionId}
                        displaySessionId={displaySessionId}
                        agents={agents}
                        onSelectAgent={onSelectAgent}
                    />}
                </div>
                {signedIn && (
                    <>
                        {(!isFullScreen || !sidebarOpen) && (
                            providers.length <= 1 && !selectedProviderUnavailable ? (
                                <button
                                    type="button"
                                    className={styles.iconBtn}
                                    title="New chat"
                                    aria-label="New chat"
                                    disabled={isStartingNewChat || !!resumingSessionId || !!selectedProviderUnavailable}
                                    onClick={handleStartNewChat}
                                >
                                    {isStartingNewChat ? <SolidSpinner size={15} className={styles.inlineSolidSpinner} /> : <Plus size={16} />}
                                </button>
                            ) : (
                                <div className={styles.newChatSplit} ref={providerMenuRef}>
                                    <button
                                        type="button"
                                        className={styles.splitActionBtn}
                                        title={newChatTitle}
                                        aria-label="New chat"
                                        disabled={isStartingNewChat || !!resumingSessionId || !!selectedProviderUnavailable}
                                        onClick={handleStartNewChat}
                                    >
                                        {isStartingNewChat ? <SolidSpinner size={14} className={styles.inlineSolidSpinner} /> : <Plus size={15} />}
                                    </button>
                                    <span className={styles.splitDivider} />
                                    <button
                                        type="button"
                                        className={`${styles.splitTriggerBtn} ${showProviderMenu ? styles.splitTriggerActive : ""}`}
                                        title={loadingProviders || isSwitchingProvider ? "Loading AI execution providers..." : "Select AI execution provider"}
                                        aria-label="Select AI execution provider"
                                        aria-expanded={showProviderMenu}
                                        onClick={toggleProviderMenu}
                                    >
                                        {loadingProviders || isSwitchingProvider ? (
                                            <SolidSpinner size={12} className={styles.inlineSolidSpinner} />
                                        ) : (
                                            <ChevronDown size={13} className={`${styles.splitChevron} ${showProviderMenu ? styles.splitChevronOpen : ""}`} />
                                        )}
                                    </button>
                                    {providerDropdown}
                                </div>
                            )
                        )}
                        {browserShown && (
                            <button
                                type="button"
                                className={styles.iconBtn}
                                title={browserCollapsed ? "Show the agent's browser" : "Hide the agent's browser"}
                                aria-label={browserCollapsed ? "Show the agent's browser" : "Hide the agent's browser"}
                                aria-pressed={!browserCollapsed}
                                onClick={() => { setBrowserExpanded(false); toggleBrowserCollapsed(); }}
                            >
                                <Globe size={15} />
                            </button>
                        )}
                        {!isFullScreen && (
                            <button
                                type="button"
                                className={styles.iconBtn}
                                title="History"
                                aria-label="Chat history"
                                aria-pressed={showHistory}
                                onClick={() => {
                                    if (!showHistory) setHistorySearchQuery("");
                                    setShowHistory(!showHistory);
                                }}
                            >
                                <History size={16} />
                            </button>
                        )}
                        {!externalEmbed && <button
                            type="button"
                            className={styles.iconBtn}
                            title={signedInAs ? `Sign out of the agent (${String(signedInAs)})` : "Sign out of the agent"}
                            aria-label="Sign out of the agent"
                            onClick={() => {
                                setShowHistory(false);
                                setHistorySearchQuery("");
                                void signOutOfAgent(agentUrl, { suspendHostSignIn: true });
                                onSignOut?.();
                            }}
                        >
                            <LogOut size={15} />
                        </button>}
                    </>
                )}
                {workspaceControls && <AgentWorkspaceHeaderActions {...workspaceControls} />}
                {!workspaceControls && (!embedded || windowControls) && (
                    <>
                        {windowMode !== "docked" && (
                            <button type="button" className={styles.iconBtn} title="Dock to the side" aria-label="Dock to the side" onClick={() => windowControls ? windowControls.onDock() : setMode("docked")}>
                                <PanelRight size={16} />
                            </button>
                        )}
                        {windowMode === "maximized" ? (
                            <button type="button" className={styles.iconBtn} title="Restore" aria-label="Restore size" onClick={() => windowControls ? windowControls.onRestore() : setMode("compact")}>
                                <Minimize2 size={15} />
                            </button>
                        ) : (
                            <button type="button" className={styles.iconBtn} title="Maximize" aria-label="Maximize" onClick={() => windowControls ? windowControls.onMaximize() : setMode("maximized")}>
                                <Maximize2 size={15} />
                            </button>
                        )}
                        <button type="button" className={styles.iconBtn} title={windowControls ? "Close test agent" : "Minimize (Esc)"} aria-label={windowControls ? "Close test agent" : "Minimize"} onClick={() => windowControls ? windowControls.onClose() : setMode("bubble")}>
                            {windowControls || windowMode !== "compact" ? <X size={16} /> : <Minus size={16} />}
                        </button>
                    </>
                )}
            </div>

            {signedIn && agent.connections.length > 0 && <div className={styles.chatConnections} aria-label="Connections of this chat">
                {agent.connections.map((connection) => <span key={connection.input} title={`${connection.input}: chosen when this chat started`}>
                    <Link2 size={12} aria-hidden="true" />{connection.name}{connection.externalAccountName ? ` · ${connection.externalAccountName}` : ""}
                </span>)}
            </div>}
            {signedIn && review && <div className={styles.reviewStatus} role="status">
                {review.kind === "approval" ? "Approval required" : review.kind === "browser_control" ? "The agent is waiting for you in the browser" : "Waiting for your input"}
            </div>}
            {agentAuth.status === "checking" ? (
                <div className={styles.embedWait} role="status" aria-live="polite" aria-busy="true">
                    <div className={styles.embedWaitCard}>
                        <span className={styles.embedSpinner} aria-hidden="true" />
                        <strong>{externalEmbed ? "Please wait" : "Getting your agent ready"}</strong>
                        <span>{externalEmbed ? "Checking your connection" : "Securely connecting with your admin account"}</span>
                    </div>
                </div>
            ) : agentAuth.status === "signedOut" ? (
                // The agent forgot the token (expired/restarted) if it already reported an auth error.
                externalEmbed ? <div className={styles.embedWait} role="status" aria-live="polite"><div className={styles.embedWaitCard}><span className={styles.embedSpinner} aria-hidden="true" /><strong>Please wait</strong><span>Connecting to your agent</span></div></div>
                    : <AgentSignIn agentUrl={agentUrl} expired={!!agent.authError} bootstrapError={agentAuth.error} onRetry={agentAuth.retry} />
            ) : (
                <>
                {externalEmbed && agent.connection !== "open" && !showConnectionBlocker && (
                    <div className={styles.embedWait} role="status" aria-live="polite">
                        <div className={styles.embedWaitCard}>
                            <span className={styles.embedSpinner} aria-hidden="true" />
                            <strong>Please wait</strong>
                            <span>{offline ? "Reconnecting to your agent" : "Connecting to your agent"}</span>
                        </div>
                    </div>
                )}
                {staleAgentConfig && (
                    <div className={styles.banner} role="status">
                        <span>A new version of this agent is available.</span>
                        <button type="button" className={styles.historyRetry} disabled={agent.working || !!review}
                            onClick={connectToLatestVersion}>Click here to use it</button>
                    </div>
                )}
                {agent.historyLoadFailed && agent.connection === "open" && (
                    <div className={styles.banner} role="status">
                        <span>Connected, but recent chat history could not be refreshed.</span>
                        <button type="button" className={styles.historyRetry} disabled={agent.loadingHistory}
                            onClick={() => { void runtime?.retryHistory(); }}>Retry history</button>
                    </div>
                )}
                {agent.authError && (
                    <div className={`${styles.banner} ${styles.bannerError}`} role="alert">
                        {agent.authError}
                    </div>
                )}

                {isFullScreen ? (
                    <div className={styles.fullScreenLayout} ref={fullScreenLayoutRef}>
                        {sidebarOpen && (
                                    <>
                                        <aside
                                            className={styles.fullScreenSidebar}
                                            style={{
                                                width: sidebarWidth,
                                                minWidth: sidebarWidth,
                                                maxWidth: sidebarWidth,
                                                transition: isDraggingSidebar ? "none" : undefined,
                                            }}
                                            aria-label="Conversation sidebar"
                                        >
                                        <div className={styles.sidebarHeader}>
                                            {providers.length <= 1 && !selectedProviderUnavailable ? (
                                                <button
                                                    type="button"
                                                    className={styles.sidebarNewChatBtn}
                                                    title="New chat"
                                                    aria-label="New chat"
                                                    disabled={isStartingNewChat || !!resumingSessionId || !!selectedProviderUnavailable}
                                                    onClick={handleStartNewChat}
                                                >
                                                    <span className={styles.sidebarNewChatLabel}>
                                                        {isStartingNewChat ? <SolidSpinner size={14} className={styles.inlineSolidSpinner} /> : <Plus size={15} />}
                                                        <span>New chat</span>
                                                    </span>
                                                </button>
                                            ) : (
                                                <div className={styles.sidebarNewChatSplit} ref={providerMenuRef}>
                                                    <button
                                                        type="button"
                                                        className={styles.sidebarSplitActionBtn}
                                                        title={newChatTitle}
                                                        aria-label="New chat"
                                                        disabled={isStartingNewChat || !!resumingSessionId || !!selectedProviderUnavailable}
                                                        onClick={handleStartNewChat}
                                                    >
                                                        {isStartingNewChat ? <SolidSpinner size={14} className={styles.inlineSolidSpinner} /> : <Plus size={15} />}
                                                        <span>New chat</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`${styles.sidebarSplitTriggerBtn} ${showProviderMenu ? styles.sidebarSplitTriggerActive : ""}`}
                                                        title={loadingProviders || isSwitchingProvider ? "Loading AI execution providers..." : "Select AI execution provider"}
                                                        aria-label="Select AI execution provider"
                                                        aria-expanded={showProviderMenu}
                                                        onClick={toggleProviderMenu}
                                                    >
                                                        {loadingProviders || isSwitchingProvider ? (
                                                            <SolidSpinner size={12} className={styles.inlineSolidSpinner} />
                                                        ) : (
                                                            <ChevronDown size={13} className={`${styles.splitChevron} ${showProviderMenu ? styles.splitChevronOpen : ""}`} />
                                                        )}
                                                    </button>
                                                    {providerDropdown}
                                                </div>
                                            )}
                                        </div>
                                        {showSessionSearch && (
                                            <div className={styles.sidebarSearchWrap}>
                                                {sessionSearch}
                                            </div>
                                        )}
                                        <AgentSessionList className={styles.sidebarSessions} sectionTitle="Recents" {...sessionListProps} />
                                    </aside>
                                    <div
                                        className={`${styles.sidebarResizer} ${isDraggingSidebar ? styles.sidebarResizerActive : ""}`}
                                        role="separator"
                                        aria-orientation="vertical"
                                        aria-label="Resize sidebar"
                                        aria-valuenow={sidebarWidth}
                                        aria-valuemin={MIN_SIDEBAR_WIDTH}
                                        aria-valuemax={MAX_SIDEBAR_WIDTH}
                                        tabIndex={0}
                                        onPointerDown={handleSidebarResizeStart}
                                        onKeyDown={handleSidebarResizeKeyDown}
                                    />
                                </>
                            )}
                            <div className={styles.fullScreenMain}>
                                    <SolidTooltip delayDuration={150}>
                                        <SolidTooltipTrigger asChild>
                                            <button
                                                type="button"
                                                className={styles.sidebarTriggerFloating}
                                                onClick={() => setSidebarOpen((v) => !v)}
                                                title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
                                                aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
                                            >
                                                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                                                    <rect x="1.5" y="2" width="13" height="12" rx="2" stroke="currentColor" />
                                                    <path d="M5.5 2V14" stroke="currentColor" />
                                                    <rect x="8" y="5.25" width="4.5" height="5.5" rx="0.9" stroke="currentColor" />
                                                </svg>
                                            </button>
                                        </SolidTooltipTrigger>
                                        <SolidTooltipContent side="right" align="center">
                                            {sidebarOpen ? "Close sidebar" : "Open sidebar"}
                                        </SolidTooltipContent>
                                    </SolidTooltip>
                                    {renderChatBody(<>
                                        {threadComponent}
                                        {composerComponent}
                                    </>)}
                                </div>
                            </div>
                ) : (
                    renderChatBody(<>
                        {showHistory ? (
                            <div className={styles.historyPanel} aria-label="Past conversations">
                                {showSessionSearch && sessionSearch}
                                <AgentSessionList className={styles.historyList} {...sessionListProps} />
                            </div>
                        ) : (
                            threadComponent
                        )}
                        {composerComponent}
                    </>)
                )}
                {browserShown && (
                    <SolidDialog
                        open={browserExpanded && !showConnectionBlocker}
                        onOpenChange={setBrowserExpanded}
                        className={`${styles.inputDialog} ${styles.browserDialog}`}
                        overlayClassName={styles.inputDialogOverlay}
                        showHeader={false}
                        ariaLabel="Agent browser"
                        style={{ width: "min(1280px, 96vw)" }}
                    >
                        <SolidDialogBody className={styles.browserDialogBody}>
                            {browserExpanded && renderBrowserPanel("dialog", false)}
                        </SolidDialogBody>
                    </SolidDialog>
                )}
                </>
            )}
        </AgentChatSurface>
    );
}
