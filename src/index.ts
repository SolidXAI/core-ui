import './styles';

export { ALLOWED_MODELS_BY_PROVIDER, getAllowedModelIdsForProvider } from './constants/allowed-ai-models';
export type { AllowedModelProvider, AllowedModelsByProvider } from './constants/allowed-ai-models';

export { AutoCompleteField } from './components/common/AutoCompleteField';
export { CancelButton, SolidCancelButton } from './components/common/CancelButton';
// export * from './components/common/CodeEditor';
export { CreateButton } from './components/common/CreateButton';
export { DropzonePlaceholder } from './components/common/DropzonePlaceholder';
export { DropzoneUpload } from './components/common/DropzoneUpload';
// export * from './components/common/FilterComponent';
export { HeaderDynamicTitles } from './components/common/HeaderDynamicTitles';
// export * from './components/common/MarkdownViewer';
export { MultipleSelectAutoCompleteField } from './components/common/MultipleSelectAutoCompleteField';
export { SocialMediaLogin } from './components/common/SocialMediaLogin';
export { BackButton } from './components/common/BackButton';
export { FileReaderExt } from './components/common/FileReaderExt';
export { NotFound } from './components/common/NotFound';

import Error from './components/common/error';
export { Error };

export { SolidFormStepper } from './components/common/SolidFormStepper';
export { SolidViewLayoutManager } from './components/core/common/SolidViewLayoutManager';

// export { SolidListViewOptions } from './components/core/common/SolidListViewOptions';
export { SolidListViewConfigure } from './components/core/list/SolidListViewConfigure';
export { SolidCreateButton } from './components/core/common/SolidCreateButton';
export { SolidGlobalSearchElement } from './components/core/common/SolidGlobalSearchElement';
export { SolidSaveCustomFilterForm } from './components/core/common/SolidSaveCustomFilterForm';
export { SolidSearchBox } from './components/core/common/SolidSearchBox';

// export type {ModelMetaData} from './components/core/field/FieldListViewData';
export { FieldListViewData } from './components/core/field/FieldListViewData';

export type { SolidFormViewProps } from './components/core/form/SolidFormView';

export type { FormikObject, ISolidField, SolidFieldProps } from './components/core/form/fields/ISolidField';
export { SolidBooleanField } from './components/core/form/fields/SolidBooleanField';
export { SolidDateField } from './components/core/form/fields/SolidDateField';
export { SolidDateTimeField } from './components/core/form/fields/SolidDateTimeField';
export { SolidDecimalField } from './components/core/form/fields/SolidDecimalField';
export { SolidIntegerField } from './components/core/form/fields/SolidIntegerField';
export { SolidJsonField } from './components/core/form/fields/SolidJsonField';
export { SolidLongTextField } from './components/core/form/fields/SolidLongTextField';
export { SolidMediaMultipleField } from './components/core/form/fields/SolidMediaMultipleField';
export { SolidMediaSingleField } from './components/core/form/fields/SolidMediaSingleField';
export { SolidRelationField } from './components/core/form/fields/SolidRelationField';
export { SolidRichTextField } from './components/core/form/fields/SolidRichTextField';
export { SolidSelectionDynamicField } from './components/core/form/fields/SolidSelectionDynamicField';
export { SolidSelectionStaticField } from './components/core/form/fields/SolidSelectionStaticField';
export { SolidShortTextField } from './components/core/form/fields/SolidShortTextField';
export { SolidTimeField } from './components/core/form/fields/SolidTimeField';

export { SolidRelationManyToManyField } from './components/core/form/fields/relations/SolidRelationManyToManyField';
export { SolidRelationManyToOneField } from './components/core/form/fields/relations/SolidRelationManyToOneField';
export { SolidRelationOneToManyField } from './components/core/form/fields/relations/SolidRelationOneToManyField';

export { SolidImageViewer } from './components/core/common/SolidImageViewer';
export type { SolidImageViewerProps } from './components/core/common/SolidImageViewer';
export { default as PDFViewer } from './components/core/common/PDFViewer';

export { SolidChatter } from './components/core/chatter/SolidChatter';

// export * from './components/core/kanban/KanbanBoard';
// export * from './components/core/kanban/KanbanCard';
// export * from './components/core/kanban/KanbanColumn';
export { SolidKanbanView } from './components/core/kanban/SolidKanbanView';
export type { SolidKanbanViewHandle } from './components/core/kanban/SolidKanbanView';
export * from './components/core/kanban/kanbanViewRegistry';
export { SolidCardView } from './components/core/card/SolidCardView';
export type { SolidCardViewHandle } from './components/core/card/SolidCardView';
export * from './components/core/card/cardViewRegistry';

export { SolidModuleHome } from './components/common/SolidModuleHome';
export { SolidListView } from './components/core/list/SolidListView';
export { SolidTreeView } from './components/core/tree/SolidTreeView';
export { SolidTreeTable, SolidTreeColumn, Column as SolidTreeTableColumn } from './components/core/tree/SolidTreeTable';
export type { SolidTreeNode, SolidTreeSelectionKey, SolidTreeSelectionKeys, SolidTreeColumnProps } from './components/core/tree/SolidTreeTable';
export * from './components/core/list/listViewRegistry';
export * from './components/core/tree/treeViewRegistry';
export { SolidListViewColumn, getNumberOfInputs } from './components/core/list/SolidListViewColumn';
export type { SolidListViewColumnParams } from './components/core/list/SolidListViewColumn';
export type {
    SolidListRowActionEvent,
    SolidListRowActionProps,
    SolidKanbanCardActionProps,
} from './types/list-row-action';

// export * from './components/core/list/SolidListingHeader';
export { SolidManyToOneFilterElement } from './components/core/list/SolidManyToOneFilterElement';
export { SolidSelectionDynamicFilterElement } from './components/core/list/SolidSelectionDynamicFilterElement';
export { SolidSelectionStaticFilterElement } from './components/core/list/SolidSelectionStaticFilterElement';
export { SolidVarInputsFilterElement } from './components/core/filter/SolidVarInputsFilterElement';


export { dateFilterMatchModeOptions } from './components/core/filter/fields/SolidDateField';

export { ModelListViewData } from './components/core/model/ModelListViewData';
export { ModuleListViewData } from './components/core/module/ModuleListViewData';

export { UserListView } from './components/core/users/UserListView';

export { GlobalSearch } from './components/layout/GlobalSearch';
export { LayoutContext, LayoutProvider } from './components/layout/context/layoutcontext';
export { Layout } from './components/layout/Layout';

export { FilterIcon } from './components/modelsComponents/filterIcon';

// export { getAuthCookieName, getAuthHeader } from './helpers/authHeader';
export { AppTitle } from './helpers/AppTitle';
export { addCommasToAmount, calculateDaysOfStay, getSingularAndPlural } from './helpers/helpers';
export { fetchS3Url } from './helpers/fetchS3Url';
export type { FetchS3UrlOptions } from './helpers/fetchS3Url';
export { getFileTypeIconTone, SolidFileTypeIcon } from './helpers/fileTypeIcon';
export { permissionExpression } from './helpers/permissions';
export { revalidateTag } from './helpers/revalidate';
export { hasAnyRole } from './helpers/rolesHelper';
export { getAgentChatWidgetCatalog, getExtensionComponent, getExtensionComponentMetadata, getExtensionComponents, registerExtensionComponent, registerExtensionFunction } from './helpers/registry';
export { QueueSlaHeatmapWidget } from './components/core/dashboard/widgets/QueueSlaHeatmapWidget';
export {
    WorkflowFlowCanvas,
    type WorkflowInsertTarget,
} from './components/workflow/WorkflowFlowCanvas';
export {
    WorkflowNodeDocsPanel,
} from './components/workflow/WorkflowNodeDocsPanel';
export {
    WorkflowNodeEditorDialog,
    WorkflowNodePalette,
    WorkflowNodeSchemaEditor,
} from './components/workflow/WorkflowNodeSchemaEditor';
export {
    ExtensionComponentTypes,
    ExtensionFunctionTypes,
    type AgentChatWidgetMetadata,
    type ExtensionComponentAdditionalMetadata,
    type ExtensionComponentMetadataProvider,
    type ExtensionComponentType,
    type ExtensionFunctionType,
} from "./types/extension-registry";
export type { DashboardWidgetComponentProps } from "./types/dashboard";
export type {
    WorkflowNodeAuthoringMetadata,
    WorkflowNodeChildSlotDefinition,
    WorkflowNodeConfigurationFieldDefinition,
    WorkflowNodeConfigurationValueType,
    WorkflowNodeDocumentationMetadata,
    WorkflowNodeExampleDefinition,
    WorkflowNodeMetadataResponse,
    WorkflowNodeMetricDefinition,
    WorkflowNodeOutputDefinition,
    WorkflowNodeReferenceDefinition,
    WorkflowNodeRuntimeMetadata,
    WorkflowNodeUiMetadata,
} from "./types/workflow-node";
export {
    createSolidUiModuleRuntime,
    getSolidUiModules,
    registerSolidUiModuleExtensions,
    type SolidUiExtensionComponent,
    type SolidUiExtensionFunction,
    type SolidUiModule,
    type SolidUiModuleImports,
    type SolidUiModuleRoutes,
    type SolidUiModuleRuntime,
} from './modules/solidUiModule';
export { env } from './adapters/env';
export { logger } from './helpers/logger';
export { SolidRouteMetadataBoundary } from './routes/SolidRouteMetadataBoundary';
export type { SolidPageMeta } from './routes/types';
export type { SolidCustomLayout, SolidRegisteredLayout, SolidLayoutDiscoveryMode } from './routes/customLayouts';

export {
    authApi,
    useForgotPasswordMutation,
    useRegisterMutation,
    useRegisterPrivateMutation,
    useResetPasswordMutation,
    useUpdateUserMutation,
    useInitateLoginMutation,
    useConfirmOtpLoginMutation,
    useInitateRegisterMutation,
    useConfirmOtpRegisterMutation
} from './redux/api/authApi';

export { baseQueryWithAuth } from './redux/api/fetchBaseQuery';
export {
    workflowDefinitionEditorApi,
    useExecuteWorkflowDefinitionMutation,
    useValidateWorkflowDefinitionMutation,
} from './redux/api/workflowDefinitionEditorApi';

export {
    workflowNodeApi,
    useGetWorkflowNodeTypesQuery,
    useLazyGetWorkflowNodeTypesQuery,
} from './redux/api/workflowNodeApi';

export {
    fieldsApi,
    useCreatefieldMutation,
    useDeletefieldMutation,
    useGetFieldDefaultMetaDataQuery,
    useGetSelectionDynamicValueQuery,
    useGetSelectionDynamicValuesQuery,
    useGetfieldByIdQuery,
    useGetfieldsQuery,
    useLazyGetFieldDefaultMetaDataQuery,
    useLazyGetSelectionDynamicValueQuery,
    useLazyGetSelectionDynamicValuesQuery,
    useLazyGetfieldByIdQuery,
    useLazyGetfieldsQuery,
    useResolveS3UrlMutation,
} from './redux/api/fieldApi';

export {
    mediaApi,
    useCreateMediaMutation,
    useDeleteMediaMutation,
    useDeleteMultipleMediasMutation,
    useGetMediaByIdQuery,
    useGetMediasQuery,
    useLazyGetMediaByIdQuery,
    useLazyGetMediasQuery,
    useUpdateMediaMutation
} from './redux/api/mediaApi';

export {
    mediaStorageProviderApi,
    useCreateMediaStorageProivderMutation,
    useDeleteMediaStorageProivderMutation,
    useDeleteMultipleMediaStorageProvidersMutation,
    useGetMediaStorageProivderByIdQuery,
    useGetMediaStorageProvidersQuery,
    useLazyGetMediaStorageProivderByIdQuery,
    useLazyGetMediaStorageProvidersQuery,
    useUpdateMediaStorageProivderMutation
} from './redux/api/mediaStorageProviderApi';

export {
    modelsApi,
    useCreatemodelMutation,
    useApplyDeleteModelMutation,
    useGenerateCodeForModelMutation,
    useGetModelsQuery,
    useGetmodelByIdQuery,
    useLazyGetModelsQuery,
    useLazyGetmodelByIdQuery,
    usePreviewDeleteModelMutation,
    useUpdatemodelMutation
} from './redux/api/modelApi';

export {
    modulesApi,
    useClearModulePackageRuntimeMutation,
    useConfirmModulePackageImportMutation,
    useCreatemoduleMutation,
    useDeleteMultiplemodulesMutation,
    useDeletemoduleMutation,
    useExportModulePackageMutation,
    useGenerateCodeFormoduleMutation,
    useGetDefaultDataSourceQuery,
    useGetModuleMetadataExplorerDocumentQuery,
    useGetModuleMetadataExplorerManifestQuery,
    useGetModuleMetadataExplorerSectionQuery,
    useLazyGetModulePackageImportStatusQuery,
    useGetmoduleByIdQuery,
    useGetmodulesQuery,
    useLazyGetDefaultDataSourceQuery,
    useLazyGetModuleMetadataExplorerDocumentQuery,
    useLazyGetModuleMetadataExplorerManifestQuery,
    useLazyGetModuleMetadataExplorerReferencesQuery,
    useLazyGetModuleMetadataExplorerSectionQuery,
    useLazySearchModuleMetadataExplorerQuery,
    useLazyGetmoduleByIdQuery,
    useLazyGetmodulesQuery,
    useRefreshPermissionsMutation,
    useRunModulePackageBuildMutation,
    useRunModulePackageSeedMutation,
    useUpdateModuleMetadataExplorerSectionMutation,
    useValidateModulePackageImportMutation,
    useValidateModuleMetadataExplorerSectionMutation,
    useUpdatemoduleMutation
} from './redux/api/moduleApi';

export {
    datasourceManagementApi,
    useCreateDatasourceMutation,
    useGetDatasourcesQuery,
} from './redux/api/datasourceManagementApi';

export {
    datasourceIntrospectionApi,
    useGetDatasourceIntrospectionBootstrapQuery,
    useGetDatasourceIntrospectionTableDetailQuery,
    useGetDatasourceIntrospectionTablesQuery,
} from './redux/api/datasourceIntrospectionApi';

export { solidServiceApi, useSeederMutation } from './redux/api/solidServiceApi';
export { solidChatterMessageApi, useGetchatterMessageQuery, useLazyGetchatterMessageQuery } from './redux/api/solidChatterMessageApi';

export {
    roleApi,
    useGetrolesQuery,
    useGetroleByIdQuery,
    useCreateroleMutation,
    useLazyGetrolesQuery,
    useUpdateroleMutation,
    useDeleteroleMutation
} from './redux/api/roleApi';

export {
    exportTemplateApi,
    useCreateExportTemplateMutation,
    useGetExportTemplatesQuery,
    useCreateExportSyncMutation,
    useCreateExportAsyncMutation
} from './redux/api/exportTemplateApi';

export {
    importTransactionApi,
    useGetImportInstructionsQuery,
    useLazyGetImportInstructionsQuery,
    useGetImportTemplateQuery,
    useLazyGetImportTemplateQuery,
    useCreateImportTransactionMutation,
    usePatchUpdateImportTransactionMutation,
    useGetImportMappingInfoQuery,
    useLazyGetImportMappingInfoQuery,
    useCreateImportAsyncMutation,
    useCreateImportSyncMutation
} from './redux/api/importTransactionApi';

export {
    solidActionsApi,
    useCreateSolidActionMutation,
    useDeleteMultipleSolidActionsMutation,
    useDeleteSolidActionMutation,
    useGetSolidActionByIdQuery,
    useGetSolidActionsQuery,
    useLazyGetSolidActionByIdQuery,
    useLazyGetSolidActionsQuery,
    useUpdateSolidActionMutation
} from './redux/api/solidActionApi';

export { createSolidEntityApi } from './redux/api/solidEntityApi';

export {
    solidMenusApi,
    useCreateSolidMenuMutation,
    useDeleteMultipleSolidMenusMutation,
    useDeleteSolidMenuMutation,
    useGetSolidMenuBasedOnRoleQuery,
    useGetSolidMenuByIdQuery,
    useGetSolidMenusQuery,
    useLazyGetSolidMenuBasedOnRoleQuery,
    useLazyGetSolidMenuByIdQuery,
    useLazyGetSolidMenusQuery,
    useUpdateSolidMenuMutation
} from './redux/api/solidMenuApi';

export {
    dashboardRuntimeApi,
    useGetDashboardDefinitionQuery,
    useGetDashboardLayoutQuery,
    useSaveDashboardLayoutMutation,
    useGetDashboardDataMutation,
    useLazyGetDashboardVariableOptionsQuery,
} from './redux/api/dashboardRuntimeApi';

export {
    solidViewsApi,
    useCreateSolidViewMutation,
    useDeleteMultipleSolidViewsMutation,
    useDeleteSolidViewMutation,
    useGetSolidViewByIdQuery,
    useGetSolidViewLayoutQuery,
    useGetSolidViewsQuery,
    useLazyGetSolidViewByIdQuery,
    useLazyGetSolidViewsQuery,
    useUpdateSolidViewMutation
} from './redux/api/solidViewApi';

export { aiInteractionApi } from './redux/api/aiInteractionApi';

export {
    useCreateuserroleMutation,
    useCreateuserrolebulkMutation,
    useDeleteMultipleUsersMutation,
    useDeleteUserMutation,
    useGetusersByIdQuery,
    useGetusersQuery,
    useLazyCheckIfPermissionExistsQuery,
    useLazyGetusersByIdQuery,
    useLazyGetusersQuery,
    useLazyUpdateSessionQuery,
    useRegisterUserMutation,
    useUpdatePasswordMutation,
    useUpdateProfileMutation,
    useUpdateSessionQuery,
    useUploadAvatarMutation,
    userApi
} from './redux/api/userApi';

export {
    solidSettingsApi,
    useCreateSolidSettingsMutation,
    useGetSolidSettingsByIdQuery,
    useGetSolidSettingsQuery,
    useGetAuthSettingsQuery,
    useLazyGetAuthSettingsQuery,
    useLazyGetSolidSettingsQuery,
    useLazyGetSolidSettingsByIdQuery,
    useUpdateSolidSettingsMutation,
    useGetSolidVersionInfoQuery,
    useLazyGetSolidVersionInfoQuery
} from './redux/api/solidSettingsApi';

export { logout, setToken } from './redux/features/authSlice';
export { gridView, listView } from './redux/features/dataViewSlice';
export { hideNavbar, showNavbar, toggleNavbar } from './redux/features/navbarSlice';
export { toggleTheme } from './redux/features/themeSlice';
export { setIsAuthenticated, setUser } from './redux/features/userSlice';
export { enterStudioMode, exitStudioMode, setStudioView } from './redux/features/solidStudioSlice';
export type { SolidStudioState, StudioView } from './redux/features/solidStudioSlice';
export { default as solidStudioReducer } from './redux/features/solidStudioSlice';
export { SolidStudio, SolidStudioPanel, SolidStudioWrapper, SolidAiStudioLayout } from './components/layout/SolidAiStudioLayout';

// Admin Parent Layout
export { AdminLayout } from './components/layout/AdminLayout';
export { SolidAdmin } from './components/common/SolidAdmin';

// Re-export default exports
export { default as CodeEditor } from './components/common/CodeEditor';
export { default as MarkdownViewer } from './components/common/MarkdownViewer';

export { default as SolidFormLayouts } from './components/core/form/SolidFormLayouts';
export { default as SolidFormView } from './components/core/form/SolidFormView';
export { default as KanbanBoard } from './components/core/kanban/KanbanBoard';
export { default as KanbanCard } from './components/core/kanban/KanbanCard';
export { default as KanbanColumn } from './components/core/kanban/KanbanColumn';
export { default as SolidListingHeader } from './components/core/list/SolidListingHeader';
export { default as SolidBigintColumn } from './components/core/list/columns/SolidBigintColumn';
export { default as SolidBooleanColumn } from './components/core/list/columns/SolidBooleanColumn';
export { default as SolidComputedColumn } from './components/core/list/columns/SolidComputedColumn';
export { default as SolidDateColumn } from './components/core/list/columns/SolidDateColumn';
export { default as SolidDatetimeColumn } from './components/core/list/columns/SolidDatetimeColumn';
export { default as SolidDecimalColumn } from './components/core/list/columns/SolidDecimalColumn';
export { default as SolidExternalIdColumn } from './components/core/list/columns/SolidExternalIdColumn';
export { default as SolidFloatColumn } from './components/core/list/columns/SolidFloatColumn';
export { default as SolidIdColumn } from './components/core/list/columns/SolidIdColumn';
export { default as SolidIntColumn } from './components/core/list/columns/SolidIntColumn';
export { default as SolidLongTextColumn } from './components/core/list/columns/SolidLongTextColumn';
export { default as SolidMediaMultipleColumn } from './components/core/list/columns/SolidMediaMultipleColumn';
export { default as SolidMediaSingleColumn } from './components/core/list/columns/SolidMediaSingleColumn';
export { default as SolidRelationColumn } from './components/core/list/columns/SolidRelationColumn';
export { default as SolidRichTextColumn } from './components/core/list/columns/SolidRichTextColumn';
export { default as SolidSelectionDynamicColumn } from './components/core/list/columns/SolidSelectionDynamicColumn';
export { default as SolidSelectionStaticColumn } from './components/core/list/columns/SolidSelectionStaticColumn';
export { default as SolidShortTextColumn } from './components/core/list/columns/SolidShortTextColumn';
export { default as SolidTimeColumn } from './components/core/list/columns/SolidTimeColumn';
export { default as SolidUuidColumn } from './components/core/list/columns/SolidUuidColumn';
export { default as SolidRelationManyToOneColumn } from './components/core/list/columns/relations/SolidRelationManyToOneColumn';

export { default as CreateModel } from './components/core/model/CreateModel';
export { default as FieldMetaData } from './components/core/model/FieldMetaData';
export { default as FieldMetaDataForm } from './components/core/model/FieldMetaDataForm';
export { default as FieldSelector } from './components/core/model/FieldSelector';
export { default as ModelMetaData } from './components/core/model/ModelMetaData';

export { default as CreateModule } from './components/core/module/CreateModule';

export { default as CreateUser } from './components/core/users/CreateUser';
export { default as CreateUserRole } from './components/core/users/CreateUserRole';

export { default as AdminSidebar } from './components/layout/AdminSidebar';
export { default as ButtonLoader } from './components/layout/ButtonLoader';
export { default as FilterMenu } from './components/layout/FilterMenu';
export { default as Footer } from './components/layout/Footer';
export { default as Header } from './components/layout/Header';
export { default as ListingHeader } from './components/layout/ListingHeader';
export { default as Loader } from './components/layout/Loader';
export { default as NavbarOne } from './components/layout/navbar-one';
export { default as NavbarTwoMenu } from './components/layout/navbar-two-menu';
export { default as NavbarTwo } from './components/layout/navbar-two';
export { default as UserProfileMenu } from './components/layout/user-profile-menu';
export { default as UserProfile } from './components/layout/user-profile';
export { default as UserSidebar } from './components/layout/UserSidebar';
export { default as SolidPopupContainer } from './components/common/SolidPopupContainer';
export { GlobalToast } from './components/common/GlobalToast';
export { SolidToastProvider } from './components/common/SolidToastProvider';
export { SolidLoadingState } from './components/common/SolidLoadingState';

// Auth
export { AuthLayout } from './components/auth/AuthLayout';
export { default as SolidForgotPassword } from './components/auth/SolidForgotPassword';
export { default as SolidLogin } from './components/auth/SolidLogin';
export { default as SolidRegister } from './components/auth/SolidRegister';
export { default as SolidResetPassword } from './components/auth/SolidResetPassword';
export { default as SolidChangeForcePassword } from './components/auth/SolidChangeForcePassword';
export { default as SolidInitialLoginOtp } from './components/auth/SolidInitialLoginOtp';
export { default as SolidInitiateRegisterOtp } from './components/auth/SolidInitiateRegisterOtp';
export { GoogleAuthChecking } from './components/auth/GoogleAuthChecking';
export { FacebookAuthChecking } from './components/auth/FacebookAuthChecking';
export { MicrosoftAuthChecking } from './components/auth/MicrosoftAuthChecking';
export { MicrosoftActiveDirectoryAuthChecking } from './components/auth/MicrosoftActiveDirectoryAuthChecking';
export { ForgotPasswordThankYou } from './components/auth/ForgotPasswordThankYou';
export { 
  SolidButton, 
  SolidAccordion,
  SolidAccordionItem, 
  SolidAccordionContent, 
  SolidAccordionTrigger,
  SolidDropdownMenu,
  SolidDropdownMenuCheckboxItem,
  SolidDropdownMenuContent,
  SolidDropdownMenuItem,
  SolidDropdownMenuLabel,
  SolidDropdownMenuRadioGroup,
  SolidDropdownMenuRadioItem,
  SolidDropdownMenuSeparator,
  SolidDropdownMenuSub,
  SolidDropdownMenuSubContent,
  SolidDropdownMenuSubTrigger,
  SolidDropdownMenuTrigger,
  SolidInput,
  SolidNumberInput,
  SolidAutocomplete,
  SolidPopover, 
  SolidPopoverContent, 
  SolidPopoverTrigger,
  SolidSelect,
  SolidTab, 
  SolidTabGroup,
  SolidDialog,
  SolidDialogBody,
  SolidDialogClose,
  SolidDialogDescription,
  SolidDialogFooter,
  SolidDialogHeader,
  SolidDialogSeparator,
  SolidDialogTitle,
  SolidTextarea,
  SolidPasswordInput,
  SolidCheckbox,
  SolidSwitch,
  SolidSegmentedControl,
  SolidRadioGroup,
  SolidDatePicker,
  SolidPanel,
  SolidConfirmDialog,
  SolidProgressBar,
  SolidSpinner,
  SolidToast,
  SolidSlider,
  SolidTag,
  SolidMessage,
  SolidDivider,
  SolidOtpInput,
  SolidTooltip, 
  SolidTooltipContent, 
  SolidTooltipTrigger,
  SolidCodeEditor as SolidShadCodeEditor,
  SolidRichTextEditor,
  SolidLightbox,
  SolidIcon,
  SolidIconPicker,
  type SolidIconPickerProps,
  type SolidIconName,
  type SolidIconMeta,
  parseSolidIconMeta,
  normalizeSolidIconName
} from './components/shad-cn-ui';

// redux
export { default as authenticationReducer } from './redux/features/authSlice';
export { default as dataViewReducer } from './redux/features/dataViewSlice';
export { default as navbarReducer } from './redux/features/navbarSlice';
export { default as popupReducer } from './redux/features/popupSlice';
export { closePopup, openPopup } from './redux/features/popupSlice';
export { default as toastReducer } from './redux/features/toastSlice';
export { showToast, clearToast } from './redux/features/toastSlice';
export type { ToastMessage, ToastSeverity } from './redux/features/toastSlice';

// SolidX Agent chat (floating launcher, embedded chat, SDK, chat widgets).
export { solidAgent, SOLID_AGENT_EVENTS } from './components/core/solid-agent/sdk/solidAgent';
export type { AgentMessageSource, AgentMessageFailureCode } from './components/core/solid-agent/sdk/solidAgent';
export type { SolidAgentEventName, SolidAgentEventPayloads } from './components/core/solid-agent/sdk/solidAgent';
export { SolidAgentEmbedded } from './components/core/solid-agent/SolidAgentEmbedded';
export type { AgentInputContext } from './components/core/solid-agent/useAdminInputContext';
export { SolidAgentMount } from './components/core/solid-agent/SolidAgentMount';
export { SolidAgentMarkdown, SolidAgentCopyButton } from './components/core/solid-agent/SolidAgentMarkdown';
export { SolidAgentChatItem, getDefaultChatWidgetName } from './components/core/solid-agent/thread/SolidAgentChatItem';
export { getChatWidgetData } from './components/core/solid-agent/widgets/chatWidgetUtils';
export { DefaultAgentUserTurnCompletionWidget } from './components/core/solid-agent/widgets/DefaultAgentUserTurnCompletionWidget';
export { disposeAgentRuntime } from './components/core/solid-agent/client/agentRuntime';
export { onAgentPublicEvent } from './components/core/solid-agent/client/agentPublicEvents';
export type { AgentPublicEvent, AgentPublicEventName, AgentPublicEventPayloads } from './components/core/solid-agent/client/agentPublicEvents';
export { resolveAdminNavigationIntent } from './components/core/solid-agent/client/agentNavigation';
export type { AdminNavigationIntentResolution } from './components/core/solid-agent/client/agentNavigation';
export { signInWithApiKey, clearAgentAuth, clearAllAgentAuth } from './components/core/solid-agent/client/agentAuth';
export { default as agentReducer } from './redux/features/agentSlice';
export { DefaultAgentBrowserPanelWidget } from './components/core/solid-agent/browser/DefaultAgentBrowserPanelWidget';
export { AgentBrowserScreen } from './components/core/solid-agent/browser/AgentBrowserScreen';
export { useAgentBrowser } from './components/core/solid-agent/browser/useAgentBrowser';
export { AgentBrowserChannel, isBrowserActive } from './components/core/solid-agent/client/agentBrowser';
export type {
    AgentBrowserControl,
    AgentBrowserError,
    AgentBrowserFrame,
    AgentBrowserState,
    AgentBrowserTab,
    AgentBrowserView,
} from './components/core/solid-agent/client/agentBrowser';
export { AgentEventTypes } from './components/core/solid-agent/types';
export type {
    AgentBrowserInputEvent,
    AgentToolFile,
    AgentChatItem,
    AgentContext,
    AgentMode,
    AgentRuntimeType,
    AgentSessionRuntime,
    AgentEventSource,
    AgentMessageContext,
    AgentType,
    SolidAgentOpenOptions,
} from './components/core/solid-agent/types';
export { default as themeReducer } from './redux/features/themeSlice';
export { default as userReducer } from './redux/features/userSlice';
export { default as useSolidPopup } from './redux/hooks/useSolidPopup';
export { solidApiSlices, solidReducers } from './redux/store/defaultStoreConfig';

export { default as GenerateModelCodeRowAction } from './components/core/extension/solid-core/modelMetadata/list/GenerateModelCodeRowAction';

// types
export type {
    LayoutConfig,
    CommonEntity,
    ModelMetadata,
    ModuleMetadata,
    FieldMetadata,
    FieldsMetadata,
    SolidView,
    LayoutAttribute,
    LayoutNode,
    LayoutNodeType,
    SolidUiEvents,
    SolidUiEvent,
    SolidUiEventResponse,
    SolidLoadList,
    SolidListUiEventResponse,
    SolidListUiEvent,
    SolidLoadForm,
    SolidFormWidgetProps,
    SolidFormFieldWidgetProps,
    SolidChatterMessageWidgetProps,
    SolidChatWidgetProps,
    SolidToolGroupWidgetProps,
    SolidAgentTurnWidgetProps,
    SolidAgentChatHeaderWidgetProps,
    SolidAgentChatEmptyStateWidgetProps,
    SolidAgentBrowserPanelWidgetProps,
    SolidKanbanCardWidgetProps,
    SolidChartRendererProps,
    SolidBeforeListDataLoad,
    SolidBeforeTreeNodeLoad,
    SolidTreeUiEventResponse,
    SolidTreeLoad
} from './types';

export { GeneralSettings } from './components/common/GeneralSettings';
export { ApiKeysTab } from './components/core/users/ApiKeysTab';
export {
    apiKeyApi,
    useGetUserApiKeysQuery,
    useCreateApiKeyMutation,
    useUpdateApiKeyMutation,
    type ApiKeyRecord,
    type CreateApiKeyBody,
    type CreateApiKeyResponse,
} from './redux/api/apiKeyApi';
export { SolidErrorPage } from './components/common/SolidErrorPage';
export { SolidNotFoundPage } from './components/common/SolidNotFoundPage';

export { SolidThemeLink } from './components/common/SolidThemeLink';
export { SolidThemeProvider } from './components/common/SolidThemeProvider';
export { SolidFaviconProvider, SOLID_SETTINGS_UPDATED_EVENT } from './components/common/SolidFaviconProvider';
export { eventBus, AppEvents } from './helpers/eventBus';
export { useSession } from './hooks/useSession';
export { useRouter } from './hooks/useRouter';
export { usePathname } from './hooks/usePathname';
export { useSearchParams } from './hooks/useSearchParams';
export { signIn, signOut, getSession, handleLogout, refreshAccessToken, loadSession, saveSession, clearSession } from './adapters/auth';
export type { Session } from './adapters/auth';
export { createSolidStore } from './redux/store/createSolidStore';
export type { SolidStore, SolidRootState, SolidDispatch, CreateSolidStoreOptions } from './redux/store/createSolidStore';
export { StoreProvider } from './redux/store/StoreProvider';
export { getSolidEntityApiPoolSnapshot, SOLID_ENTITY_API_POOL_LIMIT } from './redux/store/solidEntityApiPool';
export { solidAxios, solidGet, solidPost, solidPut, solidPatch, solidDelete } from './http/solidHttp';
export { AuthGuard } from './routes/guards/AuthGuard';
export { GuestGuard } from './routes/guards/GuestGuard';
export { AdminLayoutWrapper } from './layouts/AdminLayoutWrapper';
export { AuthLayoutWrapper } from './layouts/AuthLayoutWrapper';
export { AppEventListener } from './routes/AppEventListener';
export { getSolidRoutes } from './routes/solidRoutes';
export type { SolidRoutesOptions } from './routes/types';
export { SolidLayoutRegistryProvider, useSolidLayoutRegistry } from './routes/SolidLayoutRegistry';
export type { SolidLayoutEntry, SolidLayoutHandle } from './routes/SolidLayoutRegistry';
export { AdminPage } from './routes/pages/admin/AdminPage';
export { ModuleHomePage } from './routes/pages/admin/core/ModuleHomePage';
export { ListPage as AdminListPage } from './routes/pages/admin/core/ListPage';
export { KanbanPage as AdminKanbanPage } from './routes/pages/admin/core/KanbanPage';
export { DashboardPage as AdminDashboardPage } from './routes/pages/admin/core/DashboardPage';
export { FormPage as AdminFormPage } from './routes/pages/admin/core/FormPage';
export { SettingsPage as AdminSettingsPage } from './routes/pages/admin/core/SettingsPage';
export { LoginPage as AuthLoginPage } from './routes/pages/auth/LoginPage';
export { RegisterPage as AuthRegisterPage } from './routes/pages/auth/RegisterPage';
export { ForgotPasswordPage as AuthForgotPasswordPage } from './routes/pages/auth/ForgotPasswordPage';
export { InitiateForgotPasswordPage as AuthInitiateForgotPasswordPage } from './routes/pages/auth/InitiateForgotPasswordPage';
export { InitiateForgotPasswordThankYouPage as AuthInitiateForgotPasswordThankYouPage } from './routes/pages/auth/InitiateForgotPasswordThankYouPage';
export { ConfirmForgotPasswordPage as AuthConfirmForgotPasswordPage } from './routes/pages/auth/ConfirmForgotPasswordPage';
export { ResetPasswordPage as AuthResetPasswordPage } from './routes/pages/auth/ResetPasswordPage';
export { InitiateLoginPage as AuthInitiateLoginPage } from './routes/pages/auth/InitiateLoginPage';
export { InitiateRegisterPage as AuthInitiateRegisterPage } from './routes/pages/auth/InitiateRegisterPage';
export { InitiateGoogleOauthPage as AuthInitiateGoogleOauthPage } from './routes/pages/auth/InitiateGoogleOauthPage';
export { InitiateFacebookOauthPage as AuthInitiateFacebookOauthPage } from './routes/pages/auth/InitiateFacebookOauthPage';
export { InitiateMicrosoftOauthPage as AuthInitiateMicrosoftOauthPage } from './routes/pages/auth/InitiateMicrosoftOauthPage';
export { InitiateMicrosoftActiveDirectoryOauthPage as AuthInitiateMicrosoftActiveDirectoryOauthPage } from './routes/pages/auth/InitiateMicrosoftActiveDirectoryOauthPage';
export { SsoPage as AuthSsoPage } from './routes/pages/auth/SsoPage';
export { ErrorPage } from './routes/pages/ErrorPage';
export { NotFoundPage } from './routes/pages/NotFoundPage';
export { handleAuthSuccess } from './adapters/auth/helper';

export * from "./styles";
export { AgentEmbedPage } from "./routes/pages/embed/AgentEmbedPage";
