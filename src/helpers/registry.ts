import { ExternalConnectionCard, ExternalConnectionAction, ExternalProviderCodeEdit, ExternalProviderCodeView, ExternalProviderRelationEdit, ExternalProviderRelationView, ExternalConnectionStatusView, externalConnectionFormLayout } from "../components/core/extension/solid-core/externalConnections/ExternalConnectionWidgets";
import agentProcessDefaultReadyFilterOnBeforeListDataLoad from "../components/core/extension/solid-core/agentProcess/agentProcessDefaultReadyFilterOnBeforeListDataLoad";
import hanldeEmailFormTypeChange from "../components/core/extension/solid-core/emailTemplate/emailFormTypeChangeHandler";
import hanldeEmailFormTypeLoad from "../components/core/extension/solid-core/emailTemplate/emailFormTypeLoad";
import { RolePermissionsManyToManyFieldWidget } from "../components/core/extension/solid-core/roleMetadata/RolePermissionsManyToManyFieldWidget";
import { CustomHtml } from "../components/core/form/widgets/CustomHtml";
import React from "react";
import { SolidShortTextFieldImageListWidget } from "../components/core/list/widgets/SolidShortTextFieldImageRenderModeWidget";
import { SolidIconNameListViewWidget } from "../components/core/list/widgets/SolidIconNameListViewWidget";
import { SolidShortTextAvatarWidget } from "../components/core/list/widgets/SolidShortTextAvatarWidget";
import GenerateModelCodeRowAction from "../components/core/extension/solid-core/modelMetadata/list/GenerateModelCodeRowAction";
import GenerateModuleCodeRowAction from "../components/core/extension/solid-core/moduleMetadata/list/GenerateModuleCodeRowAction";
import { ClearModulePackageRuntimeHeaderAction } from "../components/core/extension/solid-core/moduleMetadata/list/ClearModulePackageRuntimeHeaderAction";
import ExportModulePackageRowAction from "../components/core/extension/solid-core/moduleMetadata/list/ExportModulePackageRowAction";
import UpdateModulePackageRowAction from "../components/core/extension/solid-core/moduleMetadata/list/UpdateModulePackageRowAction";
import RestoreModulePackageRowAction from "../components/core/extension/solid-core/moduleMetadata/list/RestoreModulePackageRowAction";
import { ModuleImportListHeaderAction } from "../components/core/extension/solid-core/moduleMetadata/list/ModuleImportListHeaderAction";
import moduleMetadataListOnLoad from "../components/core/extension/solid-core/moduleMetadata/list/moduleMetadataListOnLoad";
import { DefaultBooleanFormEditWidget, DefaultBooleanFormViewWidget, SolidBooleanCheckboxStyleFormEditWidget, SolidBooleanSwitchStyleFormEditWidget } from "../components/core/form/fields/SolidBooleanField";
import { DefaultDateFormEditWidget, DefaultDateFormViewWidget } from "../components/core/form/fields/SolidDateField";
import { PublishedStatusListViewWidget } from "../components/core/list/widgets/PublishedStatusListViewWidget";
import { DefaultDateTimeFormEditWidget, DefaultDateTimeFormViewWidget } from "../components/core/form/fields/SolidDateTimeField";
import { DefaultDecimalFormEditWidget, DefaultDecimalFormViewWidget } from "../components/core/form/fields/SolidDecimalField";
import { DefaultEmailFormEditWidget } from "../components/core/form/fields/SolidEmailField";
import { DefaultIntegerFormEditWidget, DefaultIntegerFormViewWidget, SolidIntegerSliderStyleFormEditWidget } from "../components/core/form/fields/SolidIntegerField";
import { DefaultJsonFormEditWidget, DefaultJsonFormViewWidget } from "../components/core/form/fields/SolidJsonField";
import { DefaultLongTextFormEditWidget, CodeEditorFormEditWidget, DynamicJsonEditorFormEditWidget, DynamicJsonEditorFormViewWidget } from "../components/core/form/fields/SolidLongTextField";
import { DefaultMediaMultipleFormEditWidget, DefaultMediaMultipleFormViewWidget } from "../components/core/form/fields/SolidMediaMultipleField";
import { DefaultMediaSingleFormEditWidget, DefaultMediaSingleFormViewWidget } from "../components/core/form/fields/SolidMediaSingleField";
import { DefaultPasswordFormCreateWidget, DefaultPasswordFormEditWidget, DefaultPasswordFormViewWidget } from "../components/core/form/fields/SolidPasswordField";
import { DefaultRichTextFormEditWidget, DefaultRichTextFormViewWidget } from "../components/core/form/fields/SolidRichTextField";
import { DefaultSelectionStaticAutocompleteFormEditWidget, DefaultSelectionStaticFormViewWidget, SolidSelectionStaticRadioFormEditWidget, SolidSelectionStaticSelectButtonFormEditWidget } from "../components/core/form/fields/SolidSelectionStaticField";
import { DefaultShortTextFormEditWidget, DefaultShortTextFormViewWidget, MaskedShortTextFormViewWidget, MaskedShortTextFormEditWidget, MaskedShortTextListViewWidget } from "../components/core/form/fields/SolidShortTextField";
import { DefaultRelationManyToOneFormEditWidget, DefaultRelationManyToOneFormViewWidget, PseudoRelationManyToOneFormWidget } from "../components/core/form/fields/relations/SolidRelationManyToOneField";
import { DefaultRelationOneToManyFormEditWidget, DefaultRelationOneToManyFormViewWidget, PseudoRelationOneToManyFormWidget } from "../components/core/form/fields/relations/SolidRelationOneToManyField";
import { DefaultRelationManyToManyAutoCompleteFormEditWidget, DefaultRelationManyToManyCheckBoxFormEditWidget, DefaultRelationManyToManyFormViewWidget, DefaultRelationManyToManyListFormEditWidget } from "../components/core/form/fields/relations/SolidRelationManyToManyField";
import { DefaultBooleanListWidget } from "../components/core/list/columns/SolidBooleanColumn";
import { DefaultTextListWidget } from "../components/core/list/columns/SolidShortTextColumn";
import { DefaultMediaSingleListWidget } from "../components/core/list/columns/SolidMediaSingleColumn";
import { DefaultMediaMultipleListWidget } from "../components/core/list/columns/SolidMediaMultipleColumn";
import { DefaultRelationManyToManyListWidget } from "../components/core/list/columns/relations/SolidRelationManyToManyColumn";
import { DefaultRelationManyToOneListWidget } from "../components/core/list/columns/relations/SolidRelationManyToOneColumn";
import { DefaultRelationOneToManyListWidget } from "../components/core/list/columns/relations/SolidRelationOneToManyColumn";
import { SolidRelationFieldAvatarFormWidget } from "../components/core/form/fields/widgets/SolidRelationFieldAvatarFormWidget";
import { DefaultSelectionDynamicFormEditWidget, DefaultSelectionDynamicFormViewWidget } from "../components/core/form/fields/SolidSelectionDynamicField";
import { AgentToolGroupSchemaEditWidget } from "../components/core/extension/solid-core/agentToolGroup/AgentToolGroupSchemaEditWidget";
import { SolidIconEditWidget } from "../components/core/form/fields/widgets/SolidIconEditWidget";
import { SolidIconViewWidget } from "../components/core/form/fields/widgets/SolidIconViewWidget";
import { SolidManyToManyRelationAvatarListWidget } from "../components/core/list/widgets/SolidManyToManyRelationAvatarListWidget";
import { SolidManyToOneRelationAvatarListWidget } from "../components/core/list/widgets/SolidManyToOneRelationAvatarListWidget";
import { PillWidget } from "../components/core/list/widgets/PillWidget";
import { SolidUserBlockedStatusListWidget } from "../components/core/list/widgets/SolidUserBlockedStatusListWidget";
import { AgentProcessNeedsRestartListWidget } from "../components/core/list/widgets/AgentProcessNeedsRestartListWidget";
import { restartAgentHubProcessRowAction, stopAgentHubProcessRowAction, stopSelectedAgentHubProcesses } from "../components/core/solid-agent/processes/agentHubProcessApi";
import AgentProcessBulkStopHeaderAction from "../components/core/extension/solid-core/agentProcess/AgentProcessBulkStopHeaderAction";
import { SolidShortTextFieldAvatarWidget } from "../components/core/form/fields/widgets/SolidShortTextFieldAvatarWidget";
import DeleteModelRowAction from "../components/core/extension/solid-core/modelMetadata/list/DeleteModelRowAction";
import { DefaultTimeFormEditWidget, DefaultTimeFormViewWidget } from "../components/core/form/fields/SolidTimeField";
import { SolidAiInteractionMetadataFieldFormWidget } from "../components/core/form/fields/widgets/SolidAiInteractionMetadataFieldFormWidget";
import { SolidAiInteractionMessageFieldFormWidget } from "../components/core/form/fields/widgets/SolidAiInteractionMessageFieldFormWidget";
import { SolidS3FileViewerWidget } from "../components/core/form/fields/widgets/SolidS3FileViewerWidget";
import DeleteModuleRowAction from "../components/core/extension/solid-core/moduleMetadata/list/DeleteModuleRowAction";
import hanldeModelSequenceFormViewChange from "../components/core/extension/solid-core/modelSequence/modelSequenceFormViewChangeHandler";
import { DefaultDateListWidget, DefaultDateTimeListWidget } from "../components/core/list/columns/SolidDateColumn";
import MqMessageKanbanCardWidget from "../components/core/extension/solid-core/mqMessage/kanban/MqMessageKanbanCardWidget";
import MqMessageDetailsKanbanCardAction from "../components/core/extension/solid-core/mqMessage/kanban/MqMessageDetailsKanbanCardAction";
import MqMessageKanbanQuickFilterHeaderAction from "../components/core/extension/solid-core/mqMessage/kanban/MqMessageKanbanQuickFilterHeaderAction";
import MqMessageSelectedRecordsSummaryHeaderAction from "../components/core/extension/solid-core/mqMessage/MqMessageSelectedRecordsSummaryHeaderAction";
import AgentSessionComparisonHeaderAction from "../components/core/extension/solid-core/agentSession/AgentSessionComparisonHeaderAction";
import AgentSessionExpireSelectedHeaderAction from "../components/core/extension/solid-core/agentSession/AgentSessionExpireSelectedHeaderAction";
import { AgentSessionChatFormWidget } from "../components/core/extension/solid-core/agentSession/AgentSessionChatFormWidget";
import { AgentSessionConfigVersionListWidget } from "../components/core/extension/solid-core/agentSession/AgentSessionConfigVersionListWidget";
import MediaCardWidget from "../components/core/extension/solid-core/media/card/MediaCardWidget";
import { AgentRegistryCardWidget } from "../components/core/extension/solid-core/agentRegistry/card/AgentRegistryCardWidget";
import { AgentResourceCardWidget } from "../components/core/extension/solid-core/agentRegistry/card/AgentResourceCardWidget";
import { AgentEventOutcomeListWidget } from "../components/core/extension/solid-core/agentEvent/list/AgentEventOutcomeListWidget";
import { MediaFileSizeFormViewWidget, MediaFileSizeListWidget } from "../components/core/extension/solid-core/media/fileSize/MediaFileSizeWidget";
import { MediaRelativeUriFormViewWidget, MediaRelativeUriListWidget } from "../components/core/extension/solid-core/media/relativeUri/MediaRelativeUriPreview";
import { SolidChatterMessageCoModelEntityIdListViewWidget } from "../components/core/extension/solid-core/chatterMessage/list/SolidChatterMessageCoModelEntityIdListViewWidget";
import { SolidMqMessageStageListViewWidget } from "../components/core/extension/solid-core/mqMessage/list/SolidMqMessageStageListViewWidget";
import { SolidMqMessagesSummarizeListHeaderAction } from "../components/core/extension/solid-core/mqMessage/list/SolidMqMessagesSummarizeListHeaderAction";
import { SolidChatterMessageCoModelEntityIdFormViewWidget } from "../components/core/extension/solid-core/chatterMessage/form/SolidChatterMessageCoModelEntityIdFormViewWidget";
import { SolidLovTypeChangeFormEditWidget } from "../components/core/extension/solid-core/listOfValues/form/SolidLovTypeChangeFormEditWidget";
import mqMessageOnFormLoadHandler from "../components/core/extension/solid-core/mqMessage/form/mqMessageOnFormLoadHandler";
import { SolidMqMessageStageFormViewWIdget } from "../components/core/extension/solid-core/mqMessage/form/SolidMqMessageStageFormViewWIdget";
import solidXGenAiCodeBuilderConfigWidget from "../components/core/extension/solid-core/settings/solidXGenAiCodeBuilderConfigWidget";
import { DefaultDashboardKpiWidget } from "../components/core/dashboard/widgets/DefaultDashboardKpiWidget";
import { DefaultDashboardLineChartWidget } from "../components/core/dashboard/widgets/DefaultDashboardLineChartWidget";
import { DefaultDashboardBarChartWidget } from "../components/core/dashboard/widgets/DefaultDashboardBarChartWidget";
import { DefaultDashboardPieChartWidget } from "../components/core/dashboard/widgets/DefaultDashboardPieChartWidget";
import { DefaultDashboardTableWidget } from "../components/core/dashboard/widgets/DefaultDashboardTableWidget";
import { DefaultDashboardUnknownWidget } from "../components/core/dashboard/widgets/DefaultDashboardUnknownWidget";
import { QueueSlaHeatmapWidget } from "../components/core/dashboard/widgets/QueueSlaHeatmapWidget";

import {
    ExtensionComponentTypes,
    ExtensionFunctionTypes,
    type AgentChatWidgetMetadata,
    type ExtensionComponentAdditionalMetadata,
    type ExtensionComponentMetadataProvider,
    type ExtensionComponentType,
    type ExtensionFunctionType,
} from "../types/extension-registry";

import { scheduleFrequencyOnFieldChangeHandler } from "../components/core/extension/solid-core/scheduled-job/scheduleFrequencyOnFieldChangeHandler";
import { MetadataExplorerFormWidget } from "../components/core/extension/solid-core/metadata/MetadataExplorerFormWidget";
import { DefaultAgentUserTurnCompletionWidget } from "../components/core/solid-agent/widgets/DefaultAgentUserTurnCompletionWidget";
import { DefaultAgentTurnCompletionWidget } from "../components/core/solid-agent/widgets/DefaultAgentTurnCompletionWidget";
import { DefaultAgentToolCallWidget } from "../components/core/solid-agent/widgets/DefaultAgentToolCallWidget";
import { DefaultAgentToolGroupWidget } from "../components/core/solid-agent/widgets/DefaultAgentToolGroupWidget";
import { DefaultAgentTurnCompletionWrapperWidget } from "../components/core/solid-agent/widgets/DefaultAgentTurnCompletionWrapperWidget";
import { DefaultAgentChatEmptyStateWidget } from "../components/core/solid-agent/widgets/DefaultAgentChatEmptyStateWidget";
import { DefaultAgentChatHeaderWidget } from "../components/core/solid-agent/widgets/DefaultAgentChatHeaderWidget";
import { DefaultAgentBrowserPanelWidget } from "../components/core/solid-agent/browser/DefaultAgentBrowserPanelWidget";
import { DefaultErrorChatWidget } from "../components/core/solid-agent/widgets/DefaultErrorChatWidget";
import { DefaultNoticeChatWidget } from "../components/core/solid-agent/widgets/DefaultNoticeChatWidget";
import { DefaultContextCompactedChatWidget } from "../components/core/solid-agent/widgets/DefaultContextCompactedChatWidget";
import { DefaultLlmRetryChatWidget } from "../components/core/solid-agent/widgets/DefaultLlmRetryChatWidget";
import { DefaultUnknownChatWidget } from "../components/core/solid-agent/widgets/DefaultUnknownChatWidget";
import { DefaultThinkingChatWidget } from "../components/core/solid-agent/widgets/DefaultThinkingChatWidget";
import { SolidMarkdownChatWidget } from "../components/core/solid-agent/widgets/SolidMarkdownChatWidget";
import { SolidQuestionChatWidget } from "../components/core/solid-agent/widgets/SolidQuestionChatWidget";
import { SolidChecklistChatWidget } from "../components/core/solid-agent/widgets/SolidChecklistChatWidget";
import { SolidDiffListChatWidget } from "../components/core/solid-agent/widgets/SolidDiffListChatWidget";
import { SolidCodeChatWidget } from "../components/core/solid-agent/widgets/SolidCodeChatWidget";
import { SolidJsonChatWidget } from "../components/core/solid-agent/widgets/SolidJsonChatWidget";
import { SolidTableChatWidget } from "../components/core/solid-agent/widgets/SolidTableChatWidget";
import { SolidGalleryChatWidget } from "../components/core/solid-agent/widgets/SolidGalleryChatWidget";
import { SolidProgressChatWidget } from "../components/core/solid-agent/widgets/SolidProgressChatWidget";
import { SolidStatusChatWidget } from "../components/core/solid-agent/widgets/SolidStatusChatWidget";
import { SolidLinkCardChatWidget } from "../components/core/solid-agent/widgets/SolidLinkCardChatWidget";
import { SolidNavigationIntentChatWidget } from "../components/core/solid-agent/widgets/SolidNavigationIntentChatWidget";
import { SolidToolActivityChatWidget } from "../components/core/solid-agent/widgets/SolidToolActivityChatWidget";


type ExtensionComponentMetadata = {
    component: React.ComponentType<any> & ExtensionComponentMetadataProvider;
    type: ExtensionComponentType;
    fieldType: string;
    extensionMetadata: ExtensionComponentAdditionalMetadata;
}

type ExtensionFunctionMetadata = {
    fn: (...args: any[]) => any;
    type: ExtensionFunctionType;
}

type ExtensionRegistry = {
    components: Record<string, ExtensionComponentMetadata>;
    functions: Record<string, ExtensionFunctionMetadata>;
};

const extensionRegistry: ExtensionRegistry = {
    components: {},
    functions: {},
};

export const registerExtensionComponent = (name: string, component: React.ComponentType<any> & ExtensionComponentMetadataProvider, type: ExtensionComponentType = ExtensionComponentTypes.formFieldViewWidget, aliases: string[] = [], fieldType: string = '', extensionMetadata: ExtensionComponentAdditionalMetadata = {}) => {
    const metadata = { component, type, fieldType, extensionMetadata };
    extensionRegistry.components[name] = metadata;
    for (let i = 0; i < aliases.length; i++) {
        const alias = aliases[i];
        extensionRegistry.components[alias] = metadata;
    }
};

export const registerExtensionFunction = (name: string, fn: (...args: any[]) => any, type: ExtensionFunctionType = ExtensionFunctionTypes.onFieldChange) => {
    extensionRegistry.functions[name] = { fn, type };
};

export function getExtensionComponent(name: string): React.ComponentType<any> | null;
export function getExtensionComponent(name: string, type: ExtensionComponentType): React.ComponentType<any> | null;
export function getExtensionComponent(name: string, type?: ExtensionComponentType): React.ComponentType<any> | null {
    const registered = extensionRegistry.components[name];
    return registered && (!type || registered.type === type) ? registered.component : null;
}

/** Merge metadata declared at registration with optional metadata returned by the component itself. */
export function getExtensionComponentMetadata(name: string): ExtensionComponentAdditionalMetadata | null {
    const registered = extensionRegistry.components[name];
    if (!registered) return null;

    const provider = registered.component.getExtensionMetadata;
    if (typeof provider !== "function") return { ...registered.extensionMetadata };

    try {
        const dynamicMetadata = provider.call(registered.component);
        if (!dynamicMetadata || typeof dynamicMetadata !== "object" || Array.isArray(dynamicMetadata)) {
            return { ...registered.extensionMetadata };
        }
        const merged = { ...registered.extensionMetadata };
        Object.entries(dynamicMetadata).forEach(([key, value]) => {
            const declared = merged[key];
            merged[key] = declared && typeof declared === "object" && !Array.isArray(declared) &&
                value && typeof value === "object" && !Array.isArray(value)
                ? { ...declared, ...value }
                : value;
        });
        return merged;
    } catch (error) {
        // Metadata is optional: a broken or absent hook must never prevent registry bootstrap.
        console.warn(`Could not read dynamic metadata for extension component "${name}"`, error);
        return { ...registered.extensionMetadata };
    }
}

/** Names of every registered component of `type` (and `fieldType`, when given). Aliases are included. */
export const getExtensionComponents = (type: ExtensionComponentType, fieldType: string = ''): string[] => {
    return Object.entries(extensionRegistry.components)
        .filter(([, meta]) => meta.type === type && (!fieldType || meta.fieldType === fieldType))
        .map(([name]) => name);
};

/**
 * Resolve a ToolCalling renderer by the exact tool name declared in its registration metadata,
 * limited to renderers available to this agent. An agent-scoped renderer wins over a shared one.
 */
export const getToolCallChatWidgetName = (toolName: string, agentName?: string): string | null => {
    if (!toolName) return null;
    const names = getExtensionComponents(ExtensionComponentTypes.agentToolCallWidget).filter((name) =>
        getExtensionComponentMetadata(name)?.toolName === toolName && isAgentWidgetAvailable(name, agentName),
    );
    return names.find((name) => {
        const agents = getExtensionComponentMetadata(name)?.agents;
        return Array.isArray(agents) && agents.length > 0;
    }) ?? names[0] ?? null;
};

/** An omitted or empty agents list makes a widget available to every agent. */
export const isAgentWidgetAvailable = (name: string, agentName?: string): boolean => {
    const agents = getExtensionComponentMetadata(name)?.agents;
    if (agents === undefined) return true;
    if (!Array.isArray(agents)) return false;
    return agents.length === 0 || (typeof agentName === "string" && agents.includes(agentName));
};

const findAgentWidget = (type: ExtensionComponentType, marker: string, agentName?: string): string | null => {
    const names = getExtensionComponents(type).filter((name) =>
        getExtensionComponentMetadata(name)?.[marker] === true && isAgentWidgetAvailable(name, agentName),
    );
    return names.find((name) => {
        const agents = getExtensionComponentMetadata(name)?.agents;
        return Array.isArray(agents) && agents.length > 0;
    }) ?? names[0] ?? null;
};

/** Resolve a UI module's user-message renderer; the built-in widget remains the fallback. */
export const getUserMessageChatWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentUserTurnCompletionWidget, "userMessage", agentName);

/** Resolve the registered activity-group renderer, if one has opted in. */
export const getToolGroupChatWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentToolGroupWidget, "toolGroup", agentName);

/** Resolve a UI module's assistant-turn wrapper; otherwise use the built-in layout. */
export const getAgentTurnChatWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentTurnCompletionWrapperWidget, "agentTurn", agentName);

/** Resolve a UI module's agent-chat header identity renderer. */
export const getAgentChatHeaderWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentChatHeaderWidget, "agentChatHeader", agentName);

/** Resolve a UI module's new-conversation screen; the built-in screen remains the fallback. */
export const getAgentChatEmptyStateWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentChatEmptyStateWidget, "agentChatEmptyState", agentName);

/** Resolve a UI module's AgentHub browser panel; the built-in panel remains the fallback. */
export const getAgentBrowserPanelWidgetName = (agentName?: string): string | null =>
    findAgentWidget(ExtensionComponentTypes.agentBrowserPanelWidget, "agentBrowserPanel", agentName);

/** Discover agent-facing metadata from chat widgets that opt in through their metadata hook. */
export const getAgentChatWidgetCatalog = (agentName?: string): AgentChatWidgetMetadata[] => {
    const seenComponents = new Set<ExtensionComponentMetadata>();
    const widgets: AgentChatWidgetMetadata[] = [];

    Object.entries(extensionRegistry.components).forEach(([name, registered]) => {
        if (registered.type !== ExtensionComponentTypes.agentTurnCompletionWidget || seenComponents.has(registered)
            || !isAgentWidgetAvailable(name, agentName)) return;
        seenComponents.add(registered);

        const metadata = getExtensionComponentMetadata(name);
        const widget = metadata?.agentWidget as AgentChatWidgetMetadata | undefined;
        if (!widget || typeof widget.name !== "string" || !widget.name ||
            typeof widget.description !== "string" || !widget.description ||
            !widget.propsSchema || widget.propsSchema.type !== "object") return;
        widgets.push(structuredClone(widget));
    });

    return widgets;
};

export const getExtensionFunction = (name: string) => {
    return extensionRegistry.functions[name]?.fn;
};

// # Extension components 
// 1. list view columns field widget 
// - shortText
registerExtensionComponent("DefaultTextListWidget", DefaultTextListWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("SolidIconNameListViewWidget", SolidIconNameListViewWidget, ExtensionComponentTypes.listFieldWidget);

// - shortText (image list)
registerExtensionComponent("SolidShortTextFieldImageListWidget", SolidShortTextFieldImageListWidget, ExtensionComponentTypes.listFieldWidget);

// - longText
registerExtensionComponent("SolidShortTextAvatarWidget", SolidShortTextAvatarWidget, ExtensionComponentTypes.listFieldWidget);

// - boolean
registerExtensionComponent("DefaultBooleanListWidget", DefaultBooleanListWidget, ExtensionComponentTypes.listFieldWidget);

// - mediaSingle
registerExtensionComponent("DefaultMediaSingleListWidget", DefaultMediaSingleListWidget, ExtensionComponentTypes.listFieldWidget);

// - mediaMultiple
registerExtensionComponent("DefaultMediaMultipleListWidget", DefaultMediaMultipleListWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.many2one
registerExtensionComponent("DefaultRelationManyToOneListWidget", DefaultRelationManyToOneListWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.many2one (avatar)
registerExtensionComponent("SolidManyToOneRelationAvatarListWidget", SolidManyToOneRelationAvatarListWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.many2many
registerExtensionComponent("DefaultRelationManyToManyListWidget", DefaultRelationManyToManyListWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.many2many (avatar)
registerExtensionComponent("SolidManyToManyRelationAvatarListWidget", SolidManyToManyRelationAvatarListWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.one2many
registerExtensionComponent("DefaultRelationOneToManyListWidget", DefaultRelationOneToManyListWidget, ExtensionComponentTypes.listFieldWidget);

// - users status
registerExtensionComponent("SolidUserBlockedStatusListWidget", SolidUserBlockedStatusListWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("AgentProcessNeedsRestartListWidget", AgentProcessNeedsRestartListWidget, ExtensionComponentTypes.listFieldWidget);

// - generic selection/status pill
registerExtensionComponent("PillWidget", PillWidget, ExtensionComponentTypes.listFieldWidget);

// - relation.datetime
registerExtensionComponent('DefaultDateTimeListWidget', DefaultDateTimeListWidget, ExtensionComponentTypes.listFieldWidget);
// - date
registerExtensionComponent('DefaultDateListWidget', DefaultDateListWidget, ExtensionComponentTypes.listFieldWidget);
// - datetime


registerExtensionComponent("SolidChatterMessageCoModelEntityIdListViewWidget", SolidChatterMessageCoModelEntityIdListViewWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("SolidMqMessageStageListViewWidget", SolidMqMessageStageListViewWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("MediaRelativeUriListWidget", MediaRelativeUriListWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("MediaFileSizeListWidget", MediaFileSizeListWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("AgentEventOutcomeListWidget", AgentEventOutcomeListWidget, ExtensionComponentTypes.listFieldWidget);
registerExtensionComponent("SolidMqMessagesSummarizeListHeaderAction", SolidMqMessagesSummarizeListHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("ModuleImportListHeaderAction", ModuleImportListHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("ClearModulePackageRuntimeHeaderAction", ClearModulePackageRuntimeHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("AgentSessionComparisonHeaderAction", AgentSessionComparisonHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("AgentSessionExpireSelectedHeaderAction", AgentSessionExpireSelectedHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("AgentSessionChatFormWidget", AgentSessionChatFormWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("AgentSessionConfigVersionListWidget", AgentSessionConfigVersionListWidget, ExtensionComponentTypes.listFieldWidget);

// ...


// 2. form view field edit widget 
// - shortText
registerExtensionComponent("DefaultShortTextFormEditWidget", DefaultShortTextFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - shortText (masked)
registerExtensionComponent("MaskedShortTextFormEditWidget", MaskedShortTextFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["maskedShortTextEdit"]);

// - longText
registerExtensionComponent("DefaultLongTextFormEditWidget", DefaultLongTextFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - longText (json editor)
registerExtensionComponent("DynamicJsonEditorFormEditWidget", DynamicJsonEditorFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["jsonEditor"]);

// - longText (json viewer)
registerExtensionComponent("DynamicJsonEditorFormViewWidget", DynamicJsonEditorFormViewWidget, ExtensionComponentTypes.formFieldViewWidget, ["jsonViewer"]);

// - longText (code editor)
registerExtensionComponent("CodeEditorFormEditWidget", CodeEditorFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["codeEditor"]);

// - time
registerExtensionComponent("DefaultTimeFormEditWidget", DefaultTimeFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - date
registerExtensionComponent("DefaultDateFormEditWidget", DefaultDateFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - datetime
registerExtensionComponent("DefaultDateTimeFormEditWidget", DefaultDateTimeFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - boolean
registerExtensionComponent("DefaultBooleanFormEditWidget", DefaultBooleanFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["booleanSelectbox"]);

// - boolean (checkbox)
registerExtensionComponent("SolidBooleanCheckboxStyleFormEditWidget", SolidBooleanCheckboxStyleFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["booleanCheckbox"]);

// - boolean (switch)
registerExtensionComponent("SolidBooleanSwitchStyleFormEditWidget", SolidBooleanSwitchStyleFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - integer
registerExtensionComponent("DefaultIntegerFormEditWidget", DefaultIntegerFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - integer (slider)
registerExtensionComponent("SolidIntegerSliderStyleFormEditWidget", SolidIntegerSliderStyleFormEditWidget, ExtensionComponentTypes.formFieldEditWidget, ["integerSlider"]);

// - decimal
registerExtensionComponent("DefaultDecimalFormEditWidget", DefaultDecimalFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - email
registerExtensionComponent("DefaultEmailFormEditWidget", DefaultEmailFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - json
registerExtensionComponent("DefaultJsonFormEditWidget", DefaultJsonFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - password
registerExtensionComponent("DefaultPasswordFormEditWidget", DefaultPasswordFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - password (create)
registerExtensionComponent("DefaultPasswordFormCreateWidget", DefaultPasswordFormCreateWidget, ExtensionComponentTypes.formFieldEditWidget);

// - richText
registerExtensionComponent("DefaultRichTextFormEditWidget", DefaultRichTextFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - selectionStatic (autocomplete)
registerExtensionComponent("DefaultSelectionStaticAutocompleteFormEditWidget", DefaultSelectionStaticAutocompleteFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - selectionStatic (radio)
registerExtensionComponent("SolidSelectionStaticRadioFormEditWidget", SolidSelectionStaticRadioFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - selectionStatic (selectButton)
registerExtensionComponent("SolidSelectionStaticSelectButtonFormEditWidget", SolidSelectionStaticSelectButtonFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - selectionDynamic
registerExtensionComponent("DefaultSelectionDynamicFormEditWidget", DefaultSelectionDynamicFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// mediaSingle
registerExtensionComponent("DefaultMediaSingleFormEditWidget", DefaultMediaSingleFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// mediaMultiple
registerExtensionComponent("DefaultMediaMultipleFormEditWidget", DefaultMediaMultipleFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - relation.many2one
registerExtensionComponent("DefaultRelationManyToOneFormEditWidget", DefaultRelationManyToOneFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

registerExtensionComponent("PseudoRelationManyToOneFormWidget", PseudoRelationManyToOneFormWidget, ExtensionComponentTypes.formFieldEditWidget);


// - relation.many2many (autocomplete)
registerExtensionComponent("DefaultRelationManyToManyAutoCompleteFormEditWidget", DefaultRelationManyToManyAutoCompleteFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - relation.many2many (checkbox)
registerExtensionComponent("DefaultRelationManyToManyCheckBoxFormEditWidget", DefaultRelationManyToManyCheckBoxFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - relation.many2many (list)
registerExtensionComponent("DefaultRelationManyToManyListFormEditWidget", DefaultRelationManyToManyListFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// - relation.one2many
registerExtensionComponent("DefaultRelationOneToManyFormEditWidget", DefaultRelationOneToManyFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);
registerExtensionComponent("PseudoRelationOneToManyFormWidget", PseudoRelationOneToManyFormWidget, ExtensionComponentTypes.formFieldEditWidget);

// ...


// 3. form view field view widget 
// - shortText
// - longText
// - integer
// - decimal
// - email
registerExtensionComponent("DefaultShortTextFormViewWidget", DefaultShortTextFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - shortText (masked)
registerExtensionComponent("MaskedShortTextFormViewWidget", MaskedShortTextFormViewWidget, ExtensionComponentTypes.formFieldViewWidget, ["maskedShortTextForm"]);

// - time
registerExtensionComponent("DefaultTimeFormViewWidget", DefaultTimeFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - date
registerExtensionComponent("DefaultDateFormViewWidget", DefaultDateFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - datetime
registerExtensionComponent("DefaultDateTimeFormViewWidget", DefaultDateTimeFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - boolean
registerExtensionComponent("DefaultBooleanFormViewWidget", DefaultBooleanFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - json
registerExtensionComponent("DefaultJsonFormViewWidget", DefaultJsonFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - password
registerExtensionComponent("DefaultPasswordFormViewWidget", DefaultPasswordFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - richText
registerExtensionComponent("DefaultRichTextFormViewWidget", DefaultRichTextFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);


// - int
registerExtensionComponent("DefaultIntegerFormViewWidget", DefaultIntegerFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - Decimal
registerExtensionComponent("DefaultDecimalFormViewWidget", DefaultDecimalFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - selectionStatic
registerExtensionComponent("DefaultSelectionStaticFormViewWidget", DefaultSelectionStaticFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - selectionDynamic
registerExtensionComponent("DefaultSelectionDynamicFormViewWidget", DefaultSelectionDynamicFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// mediaSingle
registerExtensionComponent("DefaultMediaSingleFormViewWidget", DefaultMediaSingleFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

//mediaMultiple
registerExtensionComponent("DefaultMediaMultipleFormViewWidget", DefaultMediaMultipleFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - relation.many2one
registerExtensionComponent("DefaultRelationManyToOneFormViewWidget", DefaultRelationManyToOneFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - relation.many2many
registerExtensionComponent("DefaultRelationManyToManyFormViewWidget", DefaultRelationManyToManyFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// - relation.one2many
registerExtensionComponent("DefaultRelationOneToManyFormViewWidget", DefaultRelationOneToManyFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// ...

// 4. list row action 
registerExtensionComponent("GenerateModelCodeRowAction", GenerateModelCodeRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("GenerateModuleCodeRowAction", GenerateModuleCodeRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("ExportModulePackageRowAction", ExportModulePackageRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("UpdateModulePackageRowAction", UpdateModulePackageRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("RestoreModulePackageRowAction", RestoreModulePackageRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("DeleteModelRowAction", DeleteModelRowAction, ExtensionComponentTypes.listRowAction);
registerExtensionComponent("DeleteModuleRowAction", DeleteModuleRowAction, ExtensionComponentTypes.listRowAction);

// 7. form widget 
registerExtensionComponent("CustomHtml", CustomHtml, ExtensionComponentTypes.formWidget);
registerExtensionComponent("MetadataExplorerFormWidget", MetadataExplorerFormWidget, ExtensionComponentTypes.formWidget);
registerExtensionComponent("solidXGenAiCodeBuilderConfigWidget", solidXGenAiCodeBuilderConfigWidget, ExtensionComponentTypes.settingsWidgets);

registerExtensionComponent("SolidChatterMessageCoModelEntityIdFormViewWidget", SolidChatterMessageCoModelEntityIdFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidLovTypeChangeFormEditWidget", SolidLovTypeChangeFormEditWidget, ExtensionComponentTypes.formFieldEditWidget);

// Formview Default View widgets
registerExtensionComponent("MaskedShortTextListViewWidget", MaskedShortTextListViewWidget, ExtensionComponentTypes.listFieldWidget, ["maskedShortTextList"]);
registerExtensionComponent("PublishedStatusListViewWidget", PublishedStatusListViewWidget, ExtensionComponentTypes.listFieldWidget, ["publishedStatus"])

// Formview Custom view widgets
registerExtensionComponent("SolidRelationFieldAvatarFormWidget", SolidRelationFieldAvatarFormWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidShortTextFieldAvatarWidget", SolidShortTextFieldAvatarWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidAiInteractionMetadataFieldFormWidget", SolidAiInteractionMetadataFieldFormWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidAiInteractionMessageFieldFormWidget", SolidAiInteractionMessageFieldFormWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidS3FileViewerWidget", SolidS3FileViewerWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("MediaRelativeUriFormViewWidget", MediaRelativeUriFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("MediaFileSizeFormViewWidget", MediaFileSizeFormViewWidget, ExtensionComponentTypes.formFieldViewWidget);

// RoleMetadata
registerExtensionComponent("RolePermissionsManyToManyFieldWidget", RolePermissionsManyToManyFieldWidget, ExtensionComponentTypes.formFieldEditWidget, ["inputSwitch"]);

// Solid Google Material Symbols Icon
registerExtensionComponent("SolidIconEditWidget", SolidIconEditWidget, ExtensionComponentTypes.formFieldEditWidget);
registerExtensionComponent("AgentToolGroupSchemaEditWidget", AgentToolGroupSchemaEditWidget, ExtensionComponentTypes.formFieldEditWidget);
registerExtensionComponent("SolidIconViewWidget", SolidIconViewWidget, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("SolidMqMessageStageFormViewWIdget", SolidMqMessageStageFormViewWIdget, ExtensionComponentTypes.formFieldViewWidget);

// Kanban
registerExtensionComponent("MqMessageKanbanCardWidget", MqMessageKanbanCardWidget, ExtensionComponentTypes.kanbanCardWidget);
registerExtensionComponent("MqMessageDetailsKanbanCardAction", MqMessageDetailsKanbanCardAction, ExtensionComponentTypes.kanbanCardAction);
registerExtensionComponent("MqMessageKanbanQuickFilterHeaderAction", MqMessageKanbanQuickFilterHeaderAction, ExtensionComponentTypes.kanbanHeaderAction);
registerExtensionComponent("MqMessageSelectedRecordsSummaryHeaderAction", MqMessageSelectedRecordsSummaryHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("AgentProcessBulkStopHeaderAction", AgentProcessBulkStopHeaderAction, ExtensionComponentTypes.listHeaderAction);
registerExtensionComponent("MqMessageKanbanSelectedRecordsSummaryHeaderAction", MqMessageSelectedRecordsSummaryHeaderAction, ExtensionComponentTypes.kanbanHeaderAction);
registerExtensionComponent("MediaCardWidget", MediaCardWidget, ExtensionComponentTypes.cardWidget);
registerExtensionComponent("AgentRegistryCardWidget", AgentRegistryCardWidget, ExtensionComponentTypes.cardWidget);
registerExtensionComponent("AgentResourceCardWidget", AgentResourceCardWidget, ExtensionComponentTypes.cardWidget);

// Dashboard widgets (default first-party set)
registerExtensionComponent("DefaultDashboardKpiWidget", DefaultDashboardKpiWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("DefaultDashboardLineChartWidget", DefaultDashboardLineChartWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("DefaultDashboardBarChartWidget", DefaultDashboardBarChartWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("DefaultDashboardPieChartWidget", DefaultDashboardPieChartWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("DefaultDashboardTableWidget", DefaultDashboardTableWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("DefaultDashboardUnknownWidget", DefaultDashboardUnknownWidget, ExtensionComponentTypes.dashboardWidget);
registerExtensionComponent("QueueSlaHeatmapWidget", QueueSlaHeatmapWidget, ExtensionComponentTypes.dashboardWidget);


// # Extension functions 
// Email Template
registerExtensionFunction("emailFormTypeChangeHandler", hanldeEmailFormTypeChange, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("emailFormTypeLoad", hanldeEmailFormTypeLoad, ExtensionFunctionTypes.onFormLayoutLoad);
registerExtensionFunction("moduleMetadataListOnLoad", moduleMetadataListOnLoad, ExtensionFunctionTypes.onListLoad);

// Model Sequence 
// TODO: @Jyotsana you need to create an extension function which will be used "onFieldChange"
// on change of module, apply a where clause on the model & field fields.. 
// on change of model, apply a where clause on the field field...
registerExtensionFunction("modelSequenceFormViewChangeHandler", hanldeModelSequenceFormViewChange, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("mqMessageOnFormLoadHandler", mqMessageOnFormLoadHandler, ExtensionFunctionTypes.onFormLoad);


registerExtensionFunction("scheduleFrequencyOnFieldChangeHandler", scheduleFrequencyOnFieldChangeHandler, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("stopAgentHubProcessRowAction", stopAgentHubProcessRowAction, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("stopSelectedAgentHubProcesses", stopSelectedAgentHubProcesses, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("restartAgentHubProcessRowAction", restartAgentHubProcessRowAction, ExtensionFunctionTypes.onFieldChange);
registerExtensionFunction("agentProcessDefaultReadyFilterOnBeforeListDataLoad", agentProcessDefaultReadyFilterOnBeforeListDataLoad, ExtensionFunctionTypes.onBeforeListDataLoad);

// SolidX Agent chat widgets.
// Defaults render an event by its event_type when event_data.widget is absent (see SolidAgentChatItem).
registerExtensionComponent("DefaultAgentUserTurnCompletionWidget", DefaultAgentUserTurnCompletionWidget, ExtensionComponentTypes.agentUserTurnCompletionWidget);
registerExtensionComponent("DefaultAgentTurnCompletionWidget", DefaultAgentTurnCompletionWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
registerExtensionComponent("DefaultAgentToolCallWidget", DefaultAgentToolCallWidget, ExtensionComponentTypes.agentToolCallWidget);
registerExtensionComponent("DefaultAgentToolGroupWidget", DefaultAgentToolGroupWidget, ExtensionComponentTypes.agentToolGroupWidget);
registerExtensionComponent("DefaultAgentTurnCompletionWrapperWidget", DefaultAgentTurnCompletionWrapperWidget, ExtensionComponentTypes.agentTurnCompletionWrapperWidget);
registerExtensionComponent("DefaultAgentChatEmptyStateWidget", DefaultAgentChatEmptyStateWidget, ExtensionComponentTypes.agentChatEmptyStateWidget);
registerExtensionComponent("DefaultAgentChatHeaderWidget", DefaultAgentChatHeaderWidget, ExtensionComponentTypes.agentChatHeaderWidget);
registerExtensionComponent("DefaultAgentBrowserPanelWidget", DefaultAgentBrowserPanelWidget, ExtensionComponentTypes.agentBrowserPanelWidget);
registerExtensionComponent("DefaultErrorChatWidget", DefaultErrorChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["error"]);
registerExtensionComponent("DefaultNoticeChatWidget", DefaultNoticeChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
registerExtensionComponent("DefaultContextCompactedChatWidget", DefaultContextCompactedChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
registerExtensionComponent("DefaultLlmRetryChatWidget", DefaultLlmRetryChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
registerExtensionComponent("DefaultThinkingChatWidget", DefaultThinkingChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
registerExtensionComponent("DefaultUnknownChatWidget", DefaultUnknownChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget);
// Named widgets, chosen by event_data.widget (full name or the short alias).
registerExtensionComponent("SolidMarkdownChatWidget", SolidMarkdownChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["markdown"]);
registerExtensionComponent("SolidQuestionChatWidget", SolidQuestionChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["question"]);
registerExtensionComponent("SolidChecklistChatWidget", SolidChecklistChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["checklist"]);
registerExtensionComponent("SolidDiffListChatWidget", SolidDiffListChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["diff-list"]);
registerExtensionComponent("SolidCodeChatWidget", SolidCodeChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["code"]);
registerExtensionComponent("SolidJsonChatWidget", SolidJsonChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["json"]);
registerExtensionComponent("SolidTableChatWidget", SolidTableChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["table"]);
registerExtensionComponent("SolidGalleryChatWidget", SolidGalleryChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["gallery"]);
registerExtensionComponent("SolidProgressChatWidget", SolidProgressChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["progress"]);
registerExtensionComponent("SolidStatusChatWidget", SolidStatusChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["status"]);
registerExtensionComponent("SolidLinkCardChatWidget", SolidLinkCardChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["link-card"]);
registerExtensionComponent("SolidNavigationIntentChatWidget", SolidNavigationIntentChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["navigation-intent"]);
registerExtensionComponent("SolidToolActivityChatWidget", SolidToolActivityChatWidget, ExtensionComponentTypes.agentTurnCompletionWidget, ["tool-activity"]);

registerExtensionComponent("ExternalConnectionCard", ExternalConnectionCard, ExtensionComponentTypes.cardWidget);
registerExtensionComponent("ExternalProviderCodeEdit", ExternalProviderCodeEdit, ExtensionComponentTypes.formFieldEditWidget);
registerExtensionComponent("ExternalProviderCodeView", ExternalProviderCodeView, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionFunction("externalConnectionFormLayout", externalConnectionFormLayout, ExtensionFunctionTypes.onFormLayoutLoad);
for (const action of ["ExternalConnectionAuthorize", "ExternalConnectionRefresh", "ExternalConnectionTest", "ExternalConnectionRevoke", "ExternalProviderRotateSecret"]) registerExtensionComponent(action, ExternalConnectionAction, ExtensionComponentTypes.formAction);

registerExtensionComponent("ExternalProviderRelationEdit", ExternalProviderRelationEdit, ExtensionComponentTypes.formFieldEditWidget);
registerExtensionComponent("ExternalProviderRelationView", ExternalProviderRelationView, ExtensionComponentTypes.formFieldViewWidget);
registerExtensionComponent("ExternalConnectionStatusView", ExternalConnectionStatusView, ExtensionComponentTypes.formFieldViewWidget);
