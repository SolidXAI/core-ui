import { Session } from "../adapters/auth";
import type {
    ExtensionComponentType,
    ExtensionFunctionType,
} from "./extension-registry";
export type {
    ExtensionComponentType,
    ExtensionFunctionType,
} from "./extension-registry";

// Base type of all Solid entities
export type CommonEntity = {
    id: number;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    deletedTracker: string;
    publishedAt?: string | null;
    isPublished?: boolean;
    isLatest?: boolean;
    initialEntityVersionId?: number | null;
    publishedTracker?: string;
};

// Model
export type ModelMetadata = CommonEntity & {
    singularName: string;
    tableName: string;
    pluralName: string;
    displayName: string;
    description: string;
    dataSource: string;
    dataSourceType: string;
    enableSoftDelete: boolean;
    enableAuditTracking: boolean;
    internationalisation: boolean;
    isSystem: boolean;
    userKeyField: string | null;
};

// Module 
export type ModuleMetadata = CommonEntity & {
    displayName: string;
    name: string;
    description: string;
    menuIconUrl: string | null;
    menuSequenceNumber: number;
    defaultDataSource: string;
    isSystem: boolean;
};

// Define a general Field type with id and name as required properties
export type FieldMetadata = CommonEntity & {
    id: number;
    name: string;
    displayName: string;

    // For now we have kept it flexible allowing any number of other key / value pairs...
    [key: string]: any;
};

// Represents a collection of fields.
export type FieldsMetadata = {
    [key: string]: Field;
};

// Solid View
export type SolidView = CommonEntity & {
    name: string;
    displayName: string;
    type: string;
    // TODO: maybe change this in the future to set this to a json object...
    context: string;
    layout: LayoutNode;
    model: Model;
    module: Module;
};

// Layout Types
export type LayoutAttribute = {
    name: string;
    label?: string;
    html?: string;
    className?: string;
    inlineCreate?: string;
    renderMode?: string;
    widget?: string;
    visible?: boolean;
    columnClassName?: string;
    cellClassName?: string;
    headerClassName?: string;
    style?: Record<string, any>;
    columnStyle?: Record<string, any>;
    cellStyle?: Record<string, any>;
    headerStyle?: Record<string, any>;
    editWidget?: string;
    viewWidget?: string;
    cardWidget?: string;
    showLabel?: boolean;
    inlineListLayout?: any;
    inlineCreateLayout?: any;
    showDefaultAddButton?: boolean;
    showDefaultEditButton?: boolean;
    showRowActionsInContextMenu?: boolean;
    showRowActionsAsIconOnly?: boolean;
    showRowEditAsIconOnly?: boolean;
    showRowDeleteAsIconOnly?: boolean;
    showEditFormButton?: boolean;
    showAddFormButton?: boolean;
    showDeleteFormButton?: boolean;
    action?: string;
    actionInContextMenu?: boolean;
    openInPopup?: boolean;
    popupWidth?: string;
    closable?: boolean;
    roles?: string[];
    env?: string[] | string;
    formButtons?: any;
    headerButtons?: any;
    rowButtons?: any;
    whereClause?: string;
    disabled?: boolean;
    readonly?: boolean;
    editAction?: any;
    createAction?: any;
    required?: boolean;
    multiSelect?: boolean;
};

// Generic representation of any node in our layout 
export type LayoutNodeType = "form" | "sheet" | "notebook" | "page" | "row" | "column" | "field" | "div" | "p" | "span" | "h1" | "h2" | "h3" | "list" | "custom" | "kanban" | "card" | "image";
export type LayoutNode = {
    body?: string;
    type: LayoutNodeType;
    attrs: LayoutAttribute;
    children?: LayoutNode[];
};

export type ListLayoutType = {
    type: LayoutNodeType;
    attrs: LayoutAttribute;
    children?: any[];
};

// Event type
export type SolidUiEvents = ExtensionFunctionType;
export type SolidUiEvent = {
    type: SolidUiEvents;
    modifiedField?: string;
    modifiedFieldValue?: any;
    queryParams?: any;
    // This comes from Formik...
    formData: Record<string, any>;
    viewMetadata: SolidView;
    fieldsMetadata: FieldsMetadata;
    formViewLayout: LayoutNode;
    popup?: {
        open: (event: {
            action?: string;
            closable?: boolean;
            title?: string;
            body?: any;
            message?: any;
            buttons?: Array<{
                label: string;
                action?: string | ((event: any, close: () => void) => void | Promise<void>);
                variant?: string;
                className?: string;
                icon?: string;
                closeOnClick?: boolean;
                [key: string]: any;
            }>;
            popupWidth?: string;
            [key: string]: any;
        }) => void;
        close: () => void;
    };
};

export type SolidUiEventResponse = {
    dataChanged?: Boolean;
    newFormData?: Record<string, any>;
    layoutChanged?: Boolean;
    newLayout?: LayoutNode;
}


export type SolidLoadForm = {
    parentData?: any,
    type: SolidUiEvents;
    formData: Record<string, any>;
    viewMetadata: SolidView;
    fieldsMetadata: FieldsMetadata;
    formViewLayout: LayoutNode;
    queryParams?: any;
}


export type SolidListUiEvent = {
    type: SolidUiEvents;
    listData: any[];
    fieldsMetadata: FieldsMetadata;
    totalRecords: number;
    viewMetadata: SolidView;
    listViewLayout: ListLayoutType;
    user: any;
    session: Session
};

export type SolidLoadList = {
    type: SolidUiEvents;
    isInitialLoad?: boolean;
    listData: any[];
    fieldsMetadata: FieldsMetadata;
    totalRecords: number;
    viewMetadata: SolidView;
    listViewLayout: ListLayoutType;
    queryParams?: any,
    user: any,
    session: Session,
    params?: SolidListViewParams
}

export type SolidBeforeListDataLoad = {
    type: SolidUiEvents;
    isInitialLoad?: boolean;
    fieldsMetadata: FieldsMetadata;
    viewMetadata: SolidView;
    listViewLayout: ListLayoutType;
    filter?: any,
    queryParams?: any,
    user: any,
    session: Session,
    params?: SolidListViewParams
}

export type SolidBeforeTreeNodeLoad = {
    type: SolidUiEvents;
    level: number;
    levelFieldName: string;
    fieldsMetadata: FieldsMetadata;
    viewMetadata: SolidView;
    treeViewLayout: ListLayoutType;
    filter?: any,
    queryParams?: any,
    user: any,
    session: Session,
    params?: SolidListViewParams
}

export type SolidTreeLoad = {
    type: SolidUiEvents;
    fieldsMetadata: FieldsMetadata;
    viewMetadata: SolidView;
    treeViewLayout: ListLayoutType;
    nodes: any[];
    queryParams?: any,
    user: any,
    session: Session,
    params?: SolidListViewParams
}

export type SolidListUiEventResponse = {
    filterApplied?: Boolean;
    newFilter?: any;
    dataChanged?: Boolean;
    newListData?: any[];
    layoutChanged?: Boolean;
    newLayout?: LayoutNode;
}

export type SolidTreeUiEventResponse = {
    filterApplied?: Boolean;
    newFilter?: any,
    dataChanged?: Boolean;
    newNodes?: any[];
    layoutChanged?: Boolean;
    newLayout?: LayoutNode;
}


export type SolidAfterLoginEvent = {
    type: SolidUiEvents;
    user: any
}

export type SolidOnApplicationMountEvent = {
    type: SolidUiEvents;
    user: any,
    session: Session
}

export enum SqlExpressionOperator {
    EQUALS = '$equals',
    NOT_EQUALS = '$notEquals',
    CONTAINS = '$contains',
    NOT_CONTAINS = '$notContains',
    STARTS_WITH = '$startsWith',
    ENDS_WITH = '$endsWith',
    IN = '$in',
    NOT_IN = '$notIn',
    BETWEEN = '$between',
    LT = '$lt',
    LTE = '$lte',
    GT = '$gt',
    GTE = '$gte'
}

export interface SqlExpression {
    variableName: string;
    operator: SqlExpressionOperator;
    value: string[];
}

export type SolidChartRendererProps = {
    question: any;
    filters: SqlExpression[];
    isPreview: boolean;
};

export type SolidFormWidgetProps = {
    field: any;
    // This comes from Formik...
    formData: Record<string, any>;
    viewMetadata: SolidView;
    fieldsMetadata: FieldsMetadata;
    formViewData: any;
};

export type SolidFormFieldWidgetProps = {
    formik: any;
    fieldContext?: SolidFieldProps;
}

/** The original chatter API record, including its unmodified JSON messageBody string. */
export type SolidChatterMessageWidgetProps = {
    chatterMessage: {
        id: number;
        messageType: string;
        messageSubType: string;
        messageBody: string | null;
        [key: string]: unknown;
    };
};

/**
 * Props of a SolidX Agent chat widget (agentTurnCompletionWidget, agentToolCallWidget, or agentUserTurnCompletionWidget).
 * Resolved from `event_data.widget`, tool-name metadata for ToolCalling events,
 * or the default widget for `eventType`.
 */
export type SolidChatWidgetProps = {
    /** Agent event type, e.g. "ToolCalling", "LlmComplete", "UserMessage". */
    eventType: string;
    /** The event's payload (accumulated for live events such as a running tool). */
    eventData: Record<string, any>;
    /** Stable id of this widget in the thread; replies are addressed to it. */
    widgetId: string;
    /** True while the event is still updating (streaming text, running tool). */
    live: boolean;
    /** When the event arrived (epoch ms); shown as the message time. */
    timestamp: number;
    /** Whether to show time and copy controls for an assistant message. */
    showMessageMeta?: boolean;
    /** A final widget is read-only. */
    final: boolean;
    /** Answers this widget; sent to the agent as `widget_reply` (and as text). */
    reply: (value: unknown) => void;
    /** Posts a new user message, e.g. from a "Fix with agent" button. */
    sendPrompt: (text: string) => void;
    /** Publishes an onWidgetEvent notification scoped to this widget's conversation. */
    emitEvent?: (event: string, payload: Record<string, unknown>) => void;
    /** Starts a session in this widget's chat. Unavailable while the chat cannot switch sessions. */
    startNewSession?: () => void | Promise<void>;
    /** Page context the conversation was started with (module, model, record). */
    agentContext?: import("../components/core/solid-agent/types").AgentContext;
}

/** Props of an activity-group widget (ExtensionComponentTypes.agentToolGroupWidget). */
export type SolidToolGroupWidgetProps = {
    turnKey: string;
    items: import("../components/core/solid-agent/types").AgentChatItem[];
    working: boolean;
    startedAt?: number;
    endedAt?: number;
    totalStartedAt?: number;
    isLastActivity?: boolean;
    hasMultipleActivities?: boolean;
    renderItem: (item: import("../components/core/solid-agent/types").AgentChatItem) => import("react").ReactNode;
}

/** Props of an assistant-turn wrapper (ExtensionComponentTypes.agentTurnCompletionWrapperWidget). */
export type SolidAgentTurnWidgetProps = {
    children: import("react").ReactNode;
}

/** Props for the left identity section of the agent chat header. */
export type SolidAgentChatHeaderWidgetProps = {
    title: string;
    agentName?: string;
    agentRuntime: "agentHub";
    agentConfigVersion?: number | null;
    statusColor: string;
    statusText: string;
    providerDisplayName: string;
    signedIn: boolean;
    activeSessionId: string;
    displaySessionId: string;
    agents?: Array<{ name: string; title: string; id?: number }>;
    onSelectAgent?: (agentName: string, agentId?: number) => void;
}

/** Props of the new-conversation screen (ExtensionComponentTypes.agentChatEmptyStateWidget). */
export type SolidAgentChatEmptyStateWidgetProps = {
    title: string;
    agentName?: string;
    agentRuntime: "agentHub";
    providerDisplayName: string;
    suggestions: string[];
    /** Posts a new user message through the chat's context and before-send hooks. */
    sendPrompt: (text: string) => void;
}

/** Props of the AgentHub chat's browser panel (ExtensionComponentTypes.agentBrowserPanelWidget). */
export type SolidAgentBrowserPanelWidgetProps = {
    agentName?: string;
    browser: import("../components/core/solid-agent/client/agentBrowser").AgentBrowserView;
    /** Set while the agent waits for the user in the browser (browser_handoff, or the user took it mid-turn). */
    handoff: { requestId: number; toolName: string | null; question: string } | null;
    /** "side": beside the thread; "stacked": above the thread in a narrow chat; "dialog": the large view. */
    layout: "side" | "stacked" | "dialog";
    /** The chat socket is open; control actions are dropped otherwise. */
    connected: boolean;
    /** Only the header shows; the screen is not mounted, so no live view is streamed. */
    collapsed: boolean;
    /** The live screen, ready-wired: it streams while mounted and takes mouse and keyboard while the user has control. */
    screen: import("react").ReactNode;
    /** Asks for the browser; the agent hands it over after its current step. */
    takeControl: () => boolean;
    /** Gives the browser back (or continues a handoff without taking control). The note goes to the agent. */
    giveBack: (note?: string) => boolean;
    /** Opens an address in the active tab while the user has control. */
    navigate: (url: string) => boolean;
    navigation: (action: "back" | "forward" | "refresh") => boolean;
    dismissError: () => void;
    onToggleCollapsed?: () => void;
    onExpand?: () => void;
    onClose?: () => void;
}

export type SolidSettingsWidgetProps = {
    setting: any;
    value: any;
    settingsMap: Record<string, any>;
    formValues: Record<string, any>;
    editable: boolean;
    updateValue: (key: string, value: any) => void;
    updateFileValue: (key: string, file: File | null) => void;
}

export type SolidListFieldWidgetProps = {
    rowData: any;
    solidListViewMetaData: any
    fieldMetadata: FieldMetadata;
    column: any;
    embeded?: boolean,
    recordClickAction?: 'view' | 'edit';
}

export type SolidMediaListFieldWidgetProps = SolidListFieldWidgetProps & {
    setLightboxUrls?: any,
    setOpenLightbox?: any
}

export type SolidKanbanCardWidgetProps = {
    rowData: any;
    solidKanbanViewMetaData: any;
    solidView: SolidView;
    solidFieldsMetadata: FieldsMetadata;
    card: any;
    layoutAttrs: Record<string, any>;
    groupedView: boolean;
    groupByFieldName?: string;
    group?: any;
    editButtonUrl?: string;
    setLightboxUrls?: any;
    setOpenLightbox?: any;
    openRecord: () => void;
    openEdit: () => void;
}

export type SolidMediaFormFieldWidgetProps = SolidFormFieldWidgetProps & {
    setLightboxUrls?: any,
    setOpenLightbox?: any
}

export type SolidShortTextImageRenderModeWidgetProps = {
    data: string;
}

export type SolidFormDynamicFunctionProps = {
    action: string,
    params: any,
    formik: any;
    solidFormViewMetaData: SolidView;
    rowData: any
}

export type SolidListHeaderDynamicFunctionProps = {
    action: string,
    params: any,
    solidListViewMetaData: any
}

export type SolidListRowdataDynamicFunctionProps = {
    action: string,
    params: any,
    rowData: any,
    solidListViewMetaData: any
}

export type RootState = ReturnType<ReturnType<typeof initializeStore>['getState']>;


export interface AiInteraction {
    id: number;
    thread_id: string;
    role: 'human' | 'gen-ai' | string;
    message: string;
    content_type?: string;
    status?: string;
    error_message?: string;
    model_used?: string;
    response_time_ms?: number;
    metadata?: string;
    is_applied?: boolean;
    created_at?: Date
}
