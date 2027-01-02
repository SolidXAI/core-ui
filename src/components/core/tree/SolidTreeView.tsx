import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight, EllipsisVertical, Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from "lucide-react";
import { showToast } from "../../../redux/features/toastSlice";
import { useDispatch, useSelector } from "react-redux";
import { showNavbar, toggleNavbar } from "../../../redux/features/navbarSlice";
import { useGetSolidViewLayoutQuery } from "../../../redux/api/solidViewApi";
import qs from "qs";
import { useSearchParams } from "../../../hooks/useSearchParams";
import { SolidGlobalSearchElement } from "../common/SolidGlobalSearchElement";
import { getCollectionViewPermissionNames, permissionExpression } from "../../../helpers/permissions";
import { SolidCreateButton } from "../common/SolidCreateButton";
import { createSolidEntityApi } from "../../../redux/api/solidEntityApi";
import { AggregationRule, GroupingRule } from "../common/GroupingComponent";
import { SolidListViewColumn } from "../list/SolidListViewColumn";
import { hasAnyRole } from "../../../helpers/rolesHelper";
import { useSession } from "../../../hooks/useSession";
import { resolveActiveUserId, resolveSavedFilterVariables } from "../../../helpers/resolveActiveUserId";
import { useLazyCheckIfPermissionExistsQuery } from "../../../redux/api/userApi";
import { SolidListViewConfigure } from "../list/SolidListViewConfigure";
import CompactImage from '../../../resources/images/layout/images/compact.png';
import CozyImage from '../../../resources/images/layout/images/cozy.png';
import ComfortableImage from '../../../resources/images/layout/images/comfortable.png';
import { ERROR_MESSAGES } from "../../../constants/error-messages";
import { getFilterObjectFromLocalStorage, hasMeaningfulPersistedFilter, hasStoredFilterPredicates, setFilterObjectToLocalStorage } from "../common/globalSearchPersistence";
import { SolidBeforeTreeNodeLoad } from "../../../types";
import { getExtensionComponent, getExtensionFunction } from "../../../helpers/registry";
import { SolidTreeLoad, SolidTreeUiEventResponse } from "../../../types/solid-core";
import { getMediaTypeFromUrl } from "../../../helpers/mediaType";
import { useRouter } from "../../../hooks/useRouter";
import { normalizeSolidListTreeKanbanActionPath } from "../../../helpers/routePaths";
import { usePathname } from "../../../hooks/usePathname";
import { useHandleListCustomButtonClick } from "../../../components/common/useHandleListCustomButtonClick";
import { isButtonVisibleInCurrentEnv } from "../../../helpers/buttonEnvironment";
import { SolidButton, SolidConfirmDialog, SolidDialog, SolidDialogBody, SolidDialogDescription, SolidDialogFooter, SolidDialogHeader, SolidDialogSeparator, SolidDialogTitle, SolidDropdownMenu, SolidDropdownMenuContent, SolidDropdownMenuItem, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger, SolidIcon, SolidSelect } from "../../shad-cn-ui";
import { SolidHeaderRequestStatus } from "../../common/SolidHeaderRequestStatus";
import { SolidLightbox } from "../../shad-cn-ui/SolidLightbox";
import type { SolidLightboxSlide } from "../../shad-cn-ui/SolidLightbox";
import { storeCurrentModelViewContext } from "../../../helpers/modelViewPersistence";
import { getRelationDisplayText } from "../../../helpers/relationDisplay";
import { Column as SolidTreeColumn, SolidTreeNode as TreeNode, SolidTreeSelectionKeys, SolidTreeTable } from "./SolidTreeTable";
import { SolidListViewHeaderButton } from "../list/SolidListViewHeaderButton";
import { useGetSolidSettingsQuery } from "../../../redux/api/solidSettingsApi";
import { getSettingsMap, resolveRecordClickAction } from "../../../helpers/settingsPayload";
import type { SolidListRowActionEvent } from "../../../types/list-row-action";

// ─── Types ────────────────────────────────────────────────────────────────────

type SolidTreeViewParams = {
  moduleName: string;
  modelName: string;
  inlineCreate?: boolean;
  handlePopUpOpen?: any;
  embeded?: boolean;
  customLayout?: any;
  customFilter?: any;
};

export type SolidTreeViewHandle = {
  refresh: () => void;
  clearFilters: () => void;
  applyFilter: (filter: {
    custom_filter_predicate?: any;
    search_predicate?: any;
    saved_filter_predicate?: any;
    saved_filter_items?: any[];
    predefined_search_predicate?: any;
  }) => void;
  getSavedFilters: () => any[];
  applySavedFilter: (name: string, variables?: Record<string, any>) => boolean;
  setPagination: (nextFirst: number, nextRows: number) => void;
  setSort: (nextSortField: string, nextSortOrder: 1 | -1 | 0) => void;
  setShowArchived: (value: boolean) => void;
  getState: () => {
    first: number;
    rows: number;
    sortField: string;
    sortOrder: 1 | -1 | 0;
    showArchived: boolean;
    filters: any;
    filterPredicates: any;
    listData: any[];
    totalRecords: number;
    loading: boolean;
  };
};

type GroupPathItem = {
  ruleIndex: number;
  fieldName: string;
  filterField: string;
  value: any;
  dateGranularity?: string | null;
};

type NodeMeta = {
  nodeType: "group" | "record";
  ruleIndex: number;
  groupLabel?: string;
  idCount?: number | string;
  aggregates?: Record<string, any>;
  groupPath: GroupPathItem[];
};

type TreeRowData = Record<string, any> & {
  __treeMeta?: NodeMeta;
};

/**
 * Pagination entry stored per node key.
 * - "root" is used for the top-level group list.
 * - Any other node.key is used for its children (groups or records).
 */
type PaginationEntry = {
  offset: number;   // current page start
  limit: number;    // page size
  total: number;    // total items returned from API (used to determine hasNext)
};

const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const resolveDefaultPageSize = (options: number[]) => (
  options.includes(DEFAULT_PAGE_SIZE) ? DEFAULT_PAGE_SIZE : options[0]
);

// ─── Component ────────────────────────────────────────────────────────────────

export const SolidTreeView = forwardRef<SolidTreeViewHandle, SolidTreeViewParams>((params, ref) => {
  const dispatch = useDispatch();
  const visibleNavbar = useSelector((state: any) => state.navbarState?.visibleNavbar);
  const searchParams = useSearchParams();

  const session = useSession();
  const router = useRouter()
  const user = session?.data?.user;

  const pathname = usePathname();
  const { data: solidSettingsData } = useGetSolidSettingsQuery(undefined);
  const solidSettingsMap = getSettingsMap(solidSettingsData);
  const solidGlobalSearchElementRef = useRef<any>(null);

  const [showSaveFilterPopup, setShowSaveFilterPopup] = useState<boolean>(false);
  const [showGlobalSearchElement, setShowGlobalSearchElement] = useState<boolean>(false);
  const [toPopulate, setToPopulate] = useState<string[]>([]);
  const [toPopulateMedia, setToPopulateMedia] = useState<string[]>([]);
  const [actionsAllowed, setActionsAllowed] = useState<string[]>([]);
  const [createActionQueryParams, setCreateActionQueryParams] = useState<Record<string, string>>({});
  const [editActionQueryParams, setEditActionQueryParams] = useState<Record<string, string>>({});

  const [selectedRecords, setSelectedRecords] = useState<any[]>([]);
  const [selectedRecoverRecords, setSelectedRecoverRecords] = useState<any[]>([]);


  const [groupingRules, setGroupingRules] = useState<GroupingRule[]>([]);
  const [aggregationRules, setAggregationRules] = useState<AggregationRule[]>([]);

  const [treeNodes, setTreeNodes] = useState<TreeNode[]>([]);
  const [selectedNodeKeys, setSelectedNodeKeys] = useState<SolidTreeSelectionKeys>({});
  const [expandedKeys, setExpandedKeys] = useState<any>({});
  const [treeLoading, setTreeLoading] = useState<boolean>(false);

  const [sortField, setSortField] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<number>(0);

  const [pageSizeOptions, setPageSizeOptions] = useState<number[]>([10, 25, 50]);
  const [globalLimit, setGlobalLimit] = useState<number>(25);

  const [isDeleteRecordsDialogVisible, setDeleteRecordsDialogVisible] = useState(false);
  const [isRecoverDialogVisible, setRecoverDialogVisible] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [openLightbox, setOpenLightbox] = useState(false);
  const [lightboxUrls, setLightboxUrls] = useState<any[]>([]);


  const [createButtonUrl, setCreateButtonUrl] = useState<string>();
  const [editButtonUrl, setEditButtonUrl] = useState<string>();
  const [isDraftPublishWorkflowEnabled, setIsDraftPublishWorkflowEnabled] = useState(false);





  const sizeOptions = [
    { label: "Compact", value: "small", image: CompactImage },
    { label: "Cozy", value: "normal", image: CozyImage },
    { label: "Comfortable", value: "large", image: ComfortableImage },
  ];

  const [size, setSize] = useState<string | any>(sizeOptions[1].value);
  const [viewModes, setViewModes] = useState<any>([]);
  const headerRequestStatusLabel = treeLoading ? "Loading..." : null;


  // ── Pagination state ──────────────────────────────────────────────────────
  /**
   * Key: "root" for top-level group list; node.key (string) for any other node.
   * Value: { offset, limit, total }
   */
  const [paginationMap, setPaginationMap] = useState<Record<string, PaginationEntry>>({});

  const getPagination = (key: string, map = paginationMap): PaginationEntry =>
    map[key] ?? { offset: 0, limit: globalLimit, total: 0 };

  const setPagination = (key: string, entry: Partial<PaginationEntry>) =>
    setPaginationMap((prev) => {
      const current = getPagination(key, prev);
      return {
        ...prev,
        [key]: { ...current, ...entry },
      };
    });

  // ── Pagination helpers ────────────────────────────────────────────────────

  const hasPrev = (key: string) => getPagination(key).offset > 0;

  const hasNext = (key: string) => {
    const { offset, limit, total } = getPagination(key);
    // total here is the count of records returned by the last fetch for that node.
    // We consider "has next" when we received a full page (i.e. there might be more).
    return offset + limit < total;
  };

  // ─────────────────────────────────────────────────────────────────────────

  const menuItemId = searchParams.get("menuItemId");
  const menuItemName = searchParams.get("menuItemName");
  const actionId = searchParams.get("actionId");
  const actionName = searchParams.get("actionName");

  const entityApi = createSolidEntityApi(params.modelName);
  const {
    useCreateSolidEntityMutation,
    useDeleteMultipleSolidEntitiesMutation,
    useDeleteSolidEntityMutation,
    useGetSolidEntitiesQuery,
    useGetSolidEntityByIdQuery,
    useLazyGetSolidEntitiesQuery,
    useLazyGetSolidEntityByIdQuery,
    usePrefetch,
    useUpdateSolidEntityMutation,
    useRecoverSolidEntityByIdMutation,
    useRecoverSolidEntityMutation,
  } = entityApi;

  const [triggerGetSolidEntities] = useLazyGetSolidEntitiesQuery();

  const [
    triggerRecoverSolidEntitiesById,
    {
      isLoading: recoverByIdIsLoading,
    },
  ] = useRecoverSolidEntityByIdMutation();

  const [
    triggerRecoverSolidEntities,
    {
      data: recoverByData,
      isLoading: recoverByIsLoading,
      error: recoverError,
      isError: recoverIsError,
      isSuccess: recoverByIsSuccess,
    },
  ] = useRecoverSolidEntityMutation();



  const treeViewMetaDataQs = qs.stringify(
    {
      modelName: params.modelName,
      moduleName: params.moduleName,
      viewType: "tree",
      menuItemId,
      menuItemName,
      actionId,
      actionName,
    },
    { encodeValuesOnly: true }
  );

  const { data: solidTreeViewMetaData } = useGetSolidViewLayoutQuery(treeViewMetaDataQs);
  const solidTreeViewLayout = params.customLayout || solidTreeViewMetaData?.data?.solidView?.layout;

  const [triggerCheckIfPermissionExists] = useLazyCheckIfPermissionExistsQuery();

  useEffect(() => {
    const fetchPermissions = async () => {
      if (params.modelName) {
        const permissionNames = getCollectionViewPermissionNames(params.modelName);
        const queryData = {
          permissionNames: permissionNames,
        };
        const queryString = qs.stringify(queryData, {
          encodeValuesOnly: true,
        });
        const response = await triggerCheckIfPermissionExists(queryString);
        setActionsAllowed(response.data.data);
      }
    };
    fetchPermissions();
  }, [params.modelName]);


  // set layout and actions for create and edit buttons and view modes
  useEffect(() => {
    if (solidTreeViewLayout) {
      const listLayoutAttrs = solidTreeViewLayout.attrs;
      const createActionUrl = listLayoutAttrs?.createAction && listLayoutAttrs?.createAction?.type === "custom" ? listLayoutAttrs?.createAction?.customComponent : "form/new";
      const editActionUrl = listLayoutAttrs?.editAction && listLayoutAttrs?.editAction?.type === "custom" ? listLayoutAttrs?.editAction?.customComponent : "form";

      if (listLayoutAttrs?.createAction) {
        setCreateActionQueryParams({
          actionName: listLayoutAttrs.createAction.name,
          actionType: listLayoutAttrs.createAction.type,
          actionContext: listLayoutAttrs.createAction.context,
        });
      }
      if (listLayoutAttrs?.editAction) {
        setEditActionQueryParams({
          actionName: listLayoutAttrs.editAction.name,
          actionType: listLayoutAttrs.editAction.type,
          actionContext: listLayoutAttrs.editAction.context,
        });
      }

      // const viewModes = listLayoutAttrs?.allowedViews && listLayoutAttrs?.allowedViews.length > 0 && listLayoutAttrs?.allowedViews.map((view: any) => { return { label: capitalize(view), value: view }; });
      setViewModes(solidTreeViewMetaData?.data?.viewModes);
      if (createActionUrl) {
        setCreateButtonUrl(createActionUrl);
      }
      if (editActionUrl) {
        setEditButtonUrl(editActionUrl);
      }
      setIsDraftPublishWorkflowEnabled(solidTreeViewMetaData?.data?.solidView?.model?.draftPublishWorkflow === true);
    }
  }, [solidTreeViewLayout]);



  const editBaseUrl = useMemo(
    () => normalizeSolidListTreeKanbanActionPath(pathname, editButtonUrl || "form"),
    [editButtonUrl, pathname]
  );
  const rowClickFormMode = useMemo(
    () =>
      resolveRecordClickAction(solidSettingsMap, {
        isSystemModule: solidTreeViewMetaData?.data?.solidView?.module?.isSystem === true,
      }),
    [solidSettingsMap, solidTreeViewMetaData],
  );

  const [
    deleteSolidSingleEntiry,
    { isSuccess: isDeleteSolidSingleEntitySuccess },
  ] = useDeleteSolidEntityMutation();

  // Delete mutation
  const [
    deleteManySolidEntities,
    {
      isLoading: isSolidEntitiesDeleted,
      isSuccess: isDeleteSolidEntitiesSucess,
      isError: isSolidEntitiesDeleteError,
      error: SolidEntitiesDeleteError,
      data: DeletedSolidEntities,
    },
  ] = useDeleteMultipleSolidEntitiesMutation();



  const treeViewTitle = solidTreeViewMetaData?.data?.solidView?.displayName;

  const toggleBothSidebars = () => {
    if (visibleNavbar) {
      dispatch(toggleNavbar());
    } else {
      dispatch(showNavbar());
    }
  };

  const [filters, setFilters] = useState<any>(null);
  const [filterPredicates, setFilterPredicates] = useState<any>(null);

  const latestFiltersRef = useRef<any>(filters);
  const latestFilterPredicatesRef = useRef<any>(filterPredicates);

  const activeGroupingRules = useMemo(
    () => (groupingRules || []).filter((rule) => !!rule?.fieldName),
    [groupingRules]
  );

  useEffect(() => { latestFiltersRef.current = filters; }, [filters]);
  useEffect(() => { latestFilterPredicatesRef.current = filterPredicates; }, [filterPredicates]);

  useEffect(() => {
    if (solidTreeViewMetaData) {
      setViewModes(solidTreeViewMetaData?.data?.viewModes);
    }
  }, [solidTreeViewMetaData]);

  useEffect(() => {
    const solidFieldsMetadata = solidTreeViewMetaData?.data?.solidFieldsMetadata;
    const queryObject = getFilterObjectFromLocalStorage();

    const layoutPageSizeOptions = solidTreeViewMetaData?.data?.solidView?.layout?.attrs?.pageSizeOptions;
    const currentOptions = (Array.isArray(layoutPageSizeOptions) && layoutPageSizeOptions.length > 0)
      ? layoutPageSizeOptions
      : DEFAULT_PAGE_SIZE_OPTIONS;

    setPageSizeOptions(currentOptions);

    if (queryObject) {
      setToPopulate(queryObject.populate || []);
      setToPopulateMedia(queryObject.populateMedia || []);
      setSortField(queryObject.sortField || "");
      setSortOrder(queryObject.sortOrder || 0);
      setShowArchived(
        queryObject.showArchived === true ||
        queryObject.showArchived === "true" ||
        queryObject.showSoftDeleted === "inclusive"
      );

      const savedLimit = queryObject.limit;
      if (savedLimit && currentOptions.includes(savedLimit)) {
        setGlobalLimit(savedLimit);
      } else {
        setGlobalLimit(resolveDefaultPageSize(currentOptions));
      }
    }
    else {
      if (!solidTreeViewLayout || !solidFieldsMetadata) {
        setToPopulate([]);
        setToPopulateMedia([]);
        setGlobalLimit(resolveDefaultPageSize(currentOptions));
        return;
      }

      const nextPopulate: string[] = [];
      const nextPopulateMedia: string[] = [];

      for (const column of solidTreeViewLayout?.children || []) {
        const fieldMetadata = solidFieldsMetadata?.[column?.attrs?.name];
        if (!fieldMetadata) continue;

        if (fieldMetadata.type === "relation" && fieldMetadata.relationType === "many-to-one") {
          if (!nextPopulate.includes(fieldMetadata.name)) nextPopulate.push(fieldMetadata.name);
        }
        if (fieldMetadata.type === "mediaSingle" || fieldMetadata.type === "mediaMultiple") {
          if (!nextPopulateMedia.includes(fieldMetadata.name)) nextPopulateMedia.push(fieldMetadata.name);
        }
      }

      setToPopulate(nextPopulate);
      setToPopulateMedia(nextPopulateMedia);
      setGlobalLimit(resolveDefaultPageSize(currentOptions));
      setShowArchived(false);
    }
  }, [solidTreeViewLayout, solidTreeViewMetaData]);

  useEffect(() => {

    // event invocation is not tested
    if (solidTreeViewMetaData && solidTreeViewMetaData?.data) {
      const handleDynamicFunction = async () => {
        const dynamicHeader = solidTreeViewMetaData?.data?.solidView?.layout?.onTreeLoad;
        let dynamicExtensionFunction = null;
        let treeLayout = solidTreeViewMetaData?.data?.solidView?.layout;
        let treeViewNodes = treeNodes;
        if (params.customLayout) {
          treeLayout = params.customLayout;
        }
        const event: SolidTreeLoad = {
          fieldsMetadata: solidTreeViewMetaData?.data?.solidFieldsMetadata,
          type: "onTreeLoad",
          nodes: treeViewNodes,
          viewMetadata: solidTreeViewMetaData?.data?.solidView,
          treeViewLayout: treeLayout,
          queryParams: {
            menuItemId: menuItemId,
            menuItemName: menuItemName,
            actionId: actionId,
            actionName: actionName,
          },
          user: user,
          session: session.data,
          params: params
        };

        if (dynamicHeader) {
          dynamicExtensionFunction = getExtensionFunction(dynamicHeader);
          if (dynamicExtensionFunction) {
            const updatedListData: SolidTreeUiEventResponse = await dynamicExtensionFunction(event);

            if (updatedListData && updatedListData?.dataChanged && updatedListData?.newNodes) {
              treeViewNodes = updatedListData.newNodes;
            }
            if (updatedListData && updatedListData?.layoutChanged && updatedListData?.newLayout) {
              treeLayout = updatedListData.newLayout;
            }
          }
          if (treeViewNodes) {
            setTreeNodes(treeViewNodes);
          }
          if (treeLayout) {
            solidTreeViewLayout(treeLayout);
          }
        }
      };
      handleDynamicFunction();
    }

  }, [treeNodes]);


  // ─── Field / filter helpers ───────────────────────────────────────────────

  const getFieldMetadata = (fieldName: string) =>
    solidTreeViewMetaData?.data?.solidFieldsMetadata?.[fieldName];

  const getResolvedGroupField = (fieldName: string) => {
    const fieldMetadata = getFieldMetadata(fieldName);
    if (
      fieldMetadata?.type === "relation" &&
      fieldMetadata?.relationType === "many-to-one" &&
      fieldMetadata?.relationModel?.userKeyField?.name
    ) {
      return `${fieldName}.${fieldMetadata.relationModel.userKeyField.name}`;
    }
    return fieldName;
  };

  const toGroupByParam = (rule: GroupingRule) => {
    const fieldName = String(rule.fieldName);
    const resolvedField = getResolvedGroupField(fieldName);
    if (!rule.dateGrouping) return resolvedField;
    if (rule.dateGrouping === "YYYY") return `${resolvedField}:year:YYYY`;
    if (rule.dateGrouping === "MMM") return `${resolvedField}:month:MMM`;
    if (rule.dateGrouping === "YYYY-MM") return `${resolvedField}:month:YYYY-MM`;
    if (rule.dateGrouping === "YYYY-MM-DD") return `${resolvedField}:day:YYYY-MM-DD`;
    return resolvedField;
  };

  // const dateTimeImplicitFilter = (rule: GroupingRule) => {
  //   const fieldMetadata = getFieldMetadata(String(rule.fieldName));
  //   return !!rule.dateGrouping && ["date", "datetime"].includes(fieldMetadata?.type);
  // };

  const getDateGranularity = (rule: GroupingRule) => {
    const fieldMetadata = getFieldMetadata(String(rule.fieldName));
    if (rule.dateGrouping && ["date", "datetime"].includes(fieldMetadata?.type)) {
      switch (rule.dateGrouping) {
        case "YYYY":
          return "year";
        case "MMM":
          return "month";
        case "YYYY-MM":
          return "month";
        case "YYYY-MM-DD":
          return "day";
      }
    }
    return null;
  }

  const isEmptyGroupValue = (value: any) =>
    value === null || value === undefined || value === "";

  const buildNestedCondition = (fieldPath: string, condition: Record<string, any>, dateGranularity?: string | null) => {
    const parts = fieldPath.split(".").filter(Boolean);
    if (parts.length === 0) return {};

    if (dateGranularity) {
      return { [`${parts[0]}:${dateGranularity}`]: condition };
    }

    return parts.reduceRight((acc: any, part: string) => ({ [part]: acc }), condition);
  };

  const buildEqCondition = (fieldPath: string, value: any, dateGranularity?: string | null) => buildNestedCondition(fieldPath, { $eq: value }, dateGranularity);

  const buildNullCondition = (fieldPath: string, dateGranularity?: string | null) => buildNestedCondition(fieldPath, { $null: true }, dateGranularity);

  const buildImplicitFilterCondition = (item: GroupPathItem) => {
    const fieldMetadata = getFieldMetadata(item.fieldName);
    const isManyToOneRelation =
      fieldMetadata?.type === "relation" &&
      fieldMetadata?.relationType === "many-to-one";

    const emptyRelationFilter = { [item.fieldName]: { $null: true } };
    const emptyValueFilter = isManyToOneRelation
      ? emptyRelationFilter
      : buildNullCondition(item.filterField, item.dateGranularity);

    if (item.value === null || item.value === undefined) {
      return emptyValueFilter;
    }

    if (item.value === "") {
      if (item.dateGranularity) {
        return emptyValueFilter;
      }

      return {
        $or: [
          buildEqCondition(item.filterField, "", item.dateGranularity),
          emptyValueFilter,
        ],
      };
    }

    return buildEqCondition(item.filterField, item.value, item.dateGranularity);
  };

  const buildImplicitFiltersFromPath = (groupPath: GroupPathItem[]) =>
    groupPath
      .map((item) => buildImplicitFilterCondition(item));

  const getGroupNodeKey = (groupPath: GroupPathItem[] = []) =>
    groupPath.reduce(
      (parentKey, item) => `${parentKey}-g-${encodeURIComponent(JSON.stringify({
        ruleIndex: item.ruleIndex,
        fieldName: item.fieldName,
        filterField: item.filterField,
        value: item.value,
        dateGranularity: item.dateGranularity ?? null,
      }))}`,
      "root",
    );

  const mergeFiltersWithImplicit = (implicitFilters: any[]) => {
    const baseFilters = latestFiltersRef.current;
    const hasBaseFilters = baseFilters && Object.keys(baseFilters).length > 0;
    if (!hasBaseFilters && implicitFilters.length === 0) return null;
    const merged = hasBaseFilters ? structuredClone(baseFilters) : { $and: [] };
    if (implicitFilters.length === 0) return merged;
    if (Array.isArray(merged.$and)) {
      merged.$and.push(...implicitFilters);
      return merged;
    }
    return { $and: [merged, ...implicitFilters] };
  };

  const buildAggregates = () => {
    const derivedAggregates = (aggregationRules || [])
      .filter((rule) => !!rule?.fieldName && !!rule?.operator)
      .map((rule) => `${rule.fieldName}:${rule.operator}`);
    return derivedAggregates.length > 0 ? derivedAggregates : ["id:count"];
  };

  const applyArchivedQueryState = (queryData: Record<string, any>) => {
    if (showArchived) {
      queryData.showSoftDeleted = "inclusive";
    }
    return queryData;
  };

  const extractGroupCount = (groupMeta: any) => {
    if (groupMeta?.id_count !== undefined) return groupMeta.id_count;
    const countKey = Object.keys(groupMeta || {}).find((key) => key.endsWith("_count"));
    if (countKey) return groupMeta[countKey];
    return undefined;
  };

  const normalizeRecord = (record: any) => {
    const newRecord = { ...record };
    Object.entries(newRecord).forEach(([key, value]) => {
      if (typeof value === "string") {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed)) newRecord[key] = parsed.join(", ");
        } catch {
          if (/^\[.*\]$/.test(value)) newRecord[key] = value.replace(/[\[\]"]+/g, "");
        }
      }
    });
    return newRecord;
  };

  const formatHeader = (key: string) => {
    return key
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  };

  const getSortParam = (ruleIndex: number) => {
    if (!sortField || !sortOrder) return null;

    const dir = sortOrder === 1 ? "ASC" : "DESC";

    // 1. Sorting by the "Group" column
    if (sortField === "__group") {
      const rule = activeGroupingRules[ruleIndex];
      if (!rule) return null;
      // At this level, sort by the field we are grouping by
      return `${toGroupByParam(rule)}:${dir}`;
    }

    // 2. Sorting by an aggregate column
    const isAggregate = aggregationRules.some((rule) => {
      const responseKey = `${rule.fieldName}:${rule.operator}`;
      return responseKey === sortField || `${rule.fieldName}_${rule.operator}` === sortField;
    });

    if (isAggregate) {
      const [field, op] = sortField.includes(":") ? sortField.split(":") : sortField.split("_");

      // For leaf level: only field:DIR
      if (ruleIndex >= activeGroupingRules.length) {
        return `${field}:${dir}`;
      }

      // For group levels: field:operator:DIR
      return `${field}:${op}:${dir}`;
    }

    // 3. Sorting by a leaf column (regular record field)
    return `${sortField}:${dir}`;
  };

  // ─── API fetch helpers (now accept offset + limit) ────────────────────────

  const runGroupedQuery = async (
    ruleIndex: number,
    groupPath: GroupPathItem[],
    offset: number,
    limit: number
  ) => {
    const rule = activeGroupingRules[ruleIndex];
    if (!rule?.fieldName) return { response: null };

    let queryData: any = {
      offset,
      limit,
      groupBy: [toGroupByParam(rule)],
      aggregates: buildAggregates(),
    };

    const sortParam = getSortParam(ruleIndex);
    if (sortParam) queryData.sort = [sortParam];

    const implicitFilters = buildImplicitFiltersFromPath(groupPath);
    const mergedFilters = mergeFiltersWithImplicit(implicitFilters);
    if (mergedFilters) queryData.filters = mergedFilters;
    applyArchivedQueryState(queryData);

    // event invocation is not tested
    const dynamicHeader = solidTreeViewMetaData?.data?.solidView?.layout?.onBeforeTreeDataLoad;
    let dynamicExtensionFunction = null;
    const event: SolidBeforeTreeNodeLoad = {
      type: "onBeforeTreeDataLoad",
      level: ruleIndex,
      levelFieldName: rule.fieldName,
      fieldsMetadata: solidTreeViewMetaData?.data?.solidFieldsMetadata,
      viewMetadata: solidTreeViewMetaData?.data?.solidView,
      treeViewLayout: solidTreeViewMetaData?.data.solidView.layout,
      filter: structuredClone(queryData),
      queryParams: {
        menuItemId: menuItemId,
        menuItemName: menuItemName,
        actionId: actionId,
        actionName: actionName,
      },
      user: user,
      session: session.data,
      params: params
    };

    if (dynamicHeader) {
      dynamicExtensionFunction = getExtensionFunction(dynamicHeader);
      if (dynamicExtensionFunction) {
        try {
          const updatedListData: SolidTreeUiEventResponse = await dynamicExtensionFunction(event);
          if (updatedListData && updatedListData?.filterApplied && updatedListData?.newFilter) {
            queryData = updatedListData?.newFilter;
          }
        } catch (err) {
          console.error("Error executing onBeforeTreeDataLoad extension:", err);
        }
      }
    }

    const queryString = qs.stringify(queryData, { encodeValuesOnly: true });

    const request = triggerGetSolidEntities(queryString);
    const response = await request.unwrap().finally(() => request.unsubscribe());
    return { queryData, queryString, response };
  };

  const runLeafQuery = async (
    groupPath: GroupPathItem[],
    offset: number,
    limit: number
  ) => {
    let queryData: any = {
      offset,
      limit,
      sort: getSortParam(groupPath.length) ? [getSortParam(groupPath.length)] : ["id:desc"],
      populate: toPopulate,
      populateMedia: toPopulateMedia,
    };

    const implicitFilters = buildImplicitFiltersFromPath(groupPath);
    const mergedFilters = mergeFiltersWithImplicit(implicitFilters);
    if (mergedFilters) queryData.filters = mergedFilters;
    applyArchivedQueryState(queryData);


    // event invocation is not tested
    const dynamicHeader = solidTreeViewMetaData?.data?.solidView?.layout?.onBeforeTreeDataLoad;
    let dynamicExtensionFunction = null;
    const event: SolidBeforeTreeNodeLoad = {
      type: "onBeforeTreeDataLoad",
      level: groupPath.length,
      levelFieldName: groupPath[groupPath.length - 1].fieldName,
      fieldsMetadata: solidTreeViewMetaData?.data?.solidFieldsMetadata,
      viewMetadata: solidTreeViewMetaData?.data?.solidView,
      treeViewLayout: solidTreeViewMetaData?.data.solidView.layout,
      filter: structuredClone(queryData),
      queryParams: {
        menuItemId: menuItemId,
        menuItemName: menuItemName,
        actionId: actionId,
        actionName: actionName,
      },
      user: user,
      session: session.data,
      params: params
    };

    if (dynamicHeader) {
      dynamicExtensionFunction = getExtensionFunction(dynamicHeader);
      if (dynamicExtensionFunction) {
        try {
          const updatedListData: SolidTreeUiEventResponse = await dynamicExtensionFunction(event);
          if (updatedListData && updatedListData?.filterApplied && updatedListData?.newFilter) {
            queryData = updatedListData?.newFilter;
          }
        } catch (err) {
          console.error("Error executing onBeforeTreeDataLoad extension:", err);
        }
      }
    }



    const queryString = qs.stringify(queryData, { encodeValuesOnly: true });




    const request = triggerGetSolidEntities(queryString);
    const response = await request.unwrap().finally(() => request.unsubscribe());
    return { queryData, queryString, response };
  };

  // ─── Node builders ────────────────────────────────────────────────────────

  const buildGroupNodes = (
    groupMetaRows: any[],
    ruleIndex: number,
    parentPath: GroupPathItem[],
  ): TreeNode[] => {
    const rule = activeGroupingRules[ruleIndex];
    if (!rule?.fieldName) return [];

    const fieldName = String(rule.fieldName);
    const filterField = getResolvedGroupField(fieldName);
    // const dateGranularity = dateTimeImplicitFilter(rule);
    const dateGranularity = getDateGranularity(rule);
    return (groupMetaRows || []).map((groupMeta) => {
      const rawGroupLabel = groupMeta?.groupName;
      const normalizedGroupLabel =
        rawGroupLabel === "[object Object]"
          ? getRelationDisplayText(groupMeta?.groupValue)
          : getRelationDisplayText(rawGroupLabel);
      const groupLabel = isEmptyGroupValue(normalizedGroupLabel) ? "(empty)" : normalizedGroupLabel;
      const groupValue = groupMeta?.groupValue ?? "(empty)";
      const idCount = extractGroupCount(groupMeta);

      const groupPath: GroupPathItem[] = [
        ...parentPath,
        { ruleIndex, fieldName, filterField, value: groupValue, dateGranularity },
      ];

      return {
        key: getGroupNodeKey(groupPath),
        data: {
          __treeMeta: {
            nodeType: "group",
            ruleIndex,
            groupLabel,
            idCount,
            aggregates: groupMeta,
            groupPath,
          },
        } as TreeRowData,
        children: [],
        leaf: false,
      };
    });
  };

  const buildRecordNodes = (
    records: any[],
    parentKey: string,
    groupPath: GroupPathItem[]
  ): TreeNode[] => {
    return (records || []).map((record: any, index: number) => {
      const normalizedRecord = normalizeRecord(record);
      return {
        key: `${parentKey}-r-${record?.id ?? index}`,
        data: {
          ...normalizedRecord,
          __treeMeta: {
            nodeType: "record",
            ruleIndex: groupPath.length,
            groupPath,
          },
        } as TreeRowData,
        leaf: true,
      };
    });
  };

  const updateNodeChildren = (
    nodes: TreeNode[],
    targetKey: string | number,
    children: TreeNode[]
  ): TreeNode[] => {
    return nodes.map((node) => {
      if (node.key === targetKey) {
        return { ...node, children, leaf: children.length === 0 };
      }
      if (node.children && node.children.length > 0) {
        return { ...node, children: updateNodeChildren(node.children, targetKey, children) };
      }
      return node;
    });
  };

  const fetchNodeChildren = async (node: TreeNode,offset: number,limit: number,): Promise<{ children: TreeNode[]; total: number }> => {
    const meta = (node.data as TreeRowData)?.__treeMeta;
    if (!meta || meta.nodeType !== "group") {
      return { children: [], total: 0 };
    }

    const nodeKey = String(node.key);
    const nextRuleIndex = meta.ruleIndex + 1;

    if (nextRuleIndex < activeGroupingRules.length) {
      const { response } = await runGroupedQuery(
        nextRuleIndex,
        meta.groupPath || [],
        offset,
        limit
      );

      return {
        children: buildGroupNodes(
          response?.groupMeta || [],
          nextRuleIndex,
          meta.groupPath || [],
        ),
        total: response?.meta.totalRecords ?? 0,
      };
    }

    const { response } = await runLeafQuery(meta.groupPath || [], offset, limit);
    return {
      children: buildRecordNodes(response?.records || [], nodeKey, meta.groupPath || []),
      total: response?.meta.totalRecords ?? 0,
    };
  };

  const mergeNodesWithCurrentState = (freshNodes: TreeNode[], currentNodes: TreeNode[]) => {
    const currentNodesByKey = new Map(
      currentNodes.map((node) => [String(node.key), node]),
    );

    return freshNodes.map((node) => {
      const currentNode = currentNodesByKey.get(String(node.key));
      return currentNode?.children?.length
        ? { ...node, children: currentNode.children }
        : node;
    });
  };

  // ─── Root group load / paginate ───────────────────────────────────────────

  const loadRootGroups = async (offset = 0, affectedGroupPaths: GroupPathItem[][] = []) => {
    if (!solidTreeViewMetaData || activeGroupingRules.length === 0) {
      setTreeNodes([]);
      setExpandedKeys({});
      setPaginationMap({});

      const queryObject = getFilterObjectFromLocalStorage();
      if (queryObject) {
        delete queryObject.grouping_rules;
        delete queryObject.aggregation_rules;
        setFilterObjectToLocalStorage(queryObject);
      }

      return;
    }

    const limit = globalLimit || DEFAULT_PAGE_SIZE;
    setTreeLoading(true);
    try {
      const { response } = await runGroupedQuery(0, [], offset, limit);
      const rootNodes = buildGroupNodes(response?.groupMeta || [], 0, []);
      const total = response?.meta.totalRecords ?? 0;
      const rootPaginationEntry: PaginationEntry = { offset, total, limit };

      let nextTreeNodes = affectedGroupPaths.length > 0
        ? mergeNodesWithCurrentState(rootNodes, treeNodes)
        : rootNodes;
      const nextPaginationMap: Record<string, PaginationEntry> = affectedGroupPaths.length > 0
        ? { ...paginationMap, root: rootPaginationEntry }
        : { root: rootPaginationEntry };
      const refreshedNodeKeys = new Set<string>();

      for (const groupPath of affectedGroupPaths) {
        for (let depth = 0; depth < groupPath.length; depth += 1) {
          const nodeKey = getGroupNodeKey(groupPath.slice(0, depth + 1));
          if (refreshedNodeKeys.has(nodeKey)) continue;

          const node = findNodeByKey(nextTreeNodes, nodeKey);
          if (!node) break;

          const pagination = getPagination(nodeKey);
          const { children, total: childTotal } = await fetchNodeChildren(
            node,
            pagination.offset,
            pagination.limit,
          );
          const nextChildren = depth < groupPath.length - 1
            ? mergeNodesWithCurrentState(children, node.children || [])
            : children;

          nextTreeNodes = updateNodeChildren(nextTreeNodes, nodeKey, nextChildren);
          nextPaginationMap[nodeKey] = { ...pagination, total: childTotal };
          refreshedNodeKeys.add(nodeKey);
        }
      }

      setTreeNodes(nextTreeNodes);
      setSelectedNodeKeys({});
      setPaginationMap(nextPaginationMap);
      if (affectedGroupPaths.length === 0) setExpandedKeys({});

      if (latestFilterPredicatesRef.current && latestFilterPredicatesRef.current.persistFilter) {
        let queryData: any = {
          offset: offset,
          limit: limit,
          populate: toPopulate,
          populateMedia: toPopulateMedia,
          sortField: sortField,
          sortOrder: sortOrder,
          showArchived,
          custom_filter_predicate: latestFilterPredicatesRef.current.custom_filter_predicate || null,
          search_predicate: latestFilterPredicatesRef.current.search_predicate || null,
          saved_filter_predicate: latestFilterPredicatesRef.current.saved_filter_predicate || null,
          saved_filter_variables: latestFilterPredicatesRef.current.saved_filter_variables || {},
          saved_filter_id: latestFilterPredicatesRef.current.saved_filter_id || null,
          saved_filter_system_key: latestFilterPredicatesRef.current.saved_filter_system_key || null,
          saved_filter_name: latestFilterPredicatesRef.current.saved_filter_name || null,
          saved_filter_items: latestFilterPredicatesRef.current.saved_filter_items || [],
          predefined_search_predicate: latestFilterPredicatesRef.current.predefined_search_predicate || null,
          grouping_rules: latestFilterPredicatesRef.current.grouping_rules || null,
          aggregation_rules: latestFilterPredicatesRef.current.aggregation_rules || null,
        };
        applyArchivedQueryState(queryData);

        setFilterObjectToLocalStorage(queryData);
      }

    } catch (error: any) {
      dispatch(showToast({ severity: "error", summary: "Failed to load tree", detail: error?.data?.message || error?.message || "Unable to load grouped data", life: 4000 }));
    } finally {
      setTreeLoading(false);
    }
  };

  useEffect(() => {
    // Reset root pagination on data dependencies change
    setPaginationMap({});
    if (filters && filterPredicates) {
      loadRootGroups(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solidTreeViewMetaData, params.modelName, activeGroupingRules, aggregationRules, filters, sortField, sortOrder, globalLimit, showArchived]);

  // ─── Expand handler ───────────────────────────────────────────────────────

  const loadNodeChildren = async (node: TreeNode, offset: number) => {
    const meta = (node.data as TreeRowData)?.__treeMeta;
    if (!meta || meta.nodeType !== "group") return;

    const nodeKey = String(node.key);
    const limit = getPagination(nodeKey).limit || globalLimit || DEFAULT_PAGE_SIZE;

    setTreeLoading(true);
    try {
      const { children, total } = await fetchNodeChildren(node, offset, limit);

      setTreeNodes((prev) => updateNodeChildren(prev, nodeKey, children));
      setPagination(node.key as string, { offset, total: total, limit });
      setSelectedNodeKeys((prevKeys) => {
        const next = { ...prevKeys };
        Object.keys(next).forEach((key) => {
          if (key !== nodeKey && key.startsWith(`${nodeKey}-`)) {
            delete next[key];
          }
        });

        if (prevKeys?.[nodeKey]?.checked) {
          children.forEach((child) => {
            next[String(child.key)] = {
              ...next[String(child.key)],
              checked: true,
              partialChecked: false,
              nodeType: child.data?.__treeMeta?.nodeType,
            };
          });
        }

        return next;
      });

      // Collapse all immediate children's expanded state so stale
      // sub-trees don't appear open with no data after pagination.
      if (offset !== 0 || children.length > 0) {
        setExpandedKeys((prevKeys: any) => {
          const next = { ...prevKeys };
          Object.keys(next).forEach((k) => {
            if (k !== nodeKey && k.startsWith(`${nodeKey}-`)) {
              delete next[k];
            }
          });
          return next;
        });

        // Also wipe pagination state for all descendant keys so page
        // counters don't carry over to the newly loaded children.
        setPaginationMap((prevMap) => {
          const next = { ...prevMap };
          Object.keys(next).forEach((k) => {
            if (k !== nodeKey && k.startsWith(`${nodeKey}-`)) {
              delete next[k];
            }
          });
          return next;
        });
      }
    } catch (error: any) {
      dispatch(showToast({ severity: "error", summary: "Failed to expand node", detail: error?.data?.message || error?.message || "Unable to load children", life: 4000 }));
      setTreeNodes((prev) => updateNodeChildren(prev, nodeKey, []));
    } finally {
      setTreeLoading(false);
    }
  };

  const handleNodeExpand = async (event: any) => {
    const node: TreeNode | undefined = event?.node;
    if (!node) return;
    const nodeKey = String(node.key);

    // If already loaded (has children) don't re-fetch, just expand
    const alreadyLoaded = node.children && node.children.length > 0;

    if (!alreadyLoaded) {
      await loadNodeChildren(node, 0);
    }


    // If this node is checked, propagate selection to its freshly loaded children.
    const isChecked = selectedNodeKeys?.[nodeKey]?.checked === true;
    if (!isChecked) return;

    // Use setTreeNodes callback to read the latest tree state after loadNodeChildren
    // has updated it, then select all immediate children.
    setTreeNodes((currentNodes) => {
      const parentNode = findNodeByKey(currentNodes, nodeKey);
      if (!parentNode?.children?.length) return currentNodes;

      setSelectedNodeKeys((prevKeys: any) => {
        const next = { ...prevKeys };
        parentNode.children!.forEach((child) => {
          next[String(child.key)] = {
            checked: true,
            partialChecked: false,
            nodeType: child.data?.__treeMeta?.nodeType,  // already on the node
          };
        });
        return next;
      });


      return currentNodes; // tree shape unchanged, we only need the read
    });

  };

  // ─── Pagination click handlers ────────────────────────────────────────────

  /**
   * Navigate root-level groups to next/prev page.
   */
  const handleRootPageChange = async (direction: "prev" | "next") => {
    const { offset, limit } = getPagination("root");
    const nextOffset = direction === "prev"
      ? Math.max(0, offset - limit)
      : offset + limit;
    await loadRootGroups(nextOffset);
  };

  /**
   * Navigate a node's children to next/prev page.
   * We need to find the node in the tree by key to call loadNodeChildren.
   */
  const findNodeByKey = (nodes: TreeNode[], key: string): TreeNode | null => {
    for (const node of nodes) {
      if (node.key === key) return node;
      if (node.children) {
        const found = findNodeByKey(node.children, key);
        if (found) return found;
      }
    }
    return null;
  };

  const handleNodePageChange = async (nodeKey: string, direction: "prev" | "next") => {
    const { offset, limit } = getPagination(nodeKey);
    const nextOffset = direction === "prev"
      ? Math.max(0, offset - limit)
      : offset + limit;

    const node = findNodeByKey(treeNodes, nodeKey);
    if (!node) return;

    await loadNodeChildren(node, nextOffset);
  };

  useEffect(() => {
    const checkedRecords: any[] = [];

    const walk = (nodes: TreeNode[]) => {
      nodes.forEach((node) => {
        const key = String(node.key);
        const nodeMeta = (node.data as TreeRowData)?.__treeMeta;

        if (selectedNodeKeys?.[key]?.checked && nodeMeta?.nodeType === "record") {
          checkedRecords.push(node.data);
        }

        if (node.children?.length) {
          walk(node.children);
        }
      });
    };

    walk(treeNodes);
    const activeRecords = checkedRecords.filter((record: any) => record.deletedAt === null);
    const deletedRecords = checkedRecords.filter((record: any) => record.deletedAt !== null);
    setSelectedRecords(activeRecords);
    setSelectedRecoverRecords(deletedRecords);
  }, [treeNodes, selectedNodeKeys]);

  // ─── Filter handler ───────────────────────────────────────────────────────

  const handleApplyCustomFilter = (nextFilterPredicates: any, persistFilter = false) => {
    const queryfilter = structuredClone(params.customFilter) || { $and: [] };

    if (nextFilterPredicates?.custom_filter_predicate) queryfilter.$and.push(nextFilterPredicates.custom_filter_predicate);
    if (nextFilterPredicates?.search_predicate) queryfilter.$and.push(nextFilterPredicates.search_predicate);
    if (nextFilterPredicates?.saved_filter_predicate) queryfilter.$and.push(
      nextFilterPredicates.resolved_saved_filter_predicate ||
      resolveSavedFilterVariables(
        nextFilterPredicates.saved_filter_predicate,
        user?.id,
        nextFilterPredicates.saved_filter_variables || {}
      ).value
    );
    if (nextFilterPredicates?.predefined_search_predicate) queryfilter.$and.push(nextFilterPredicates.predefined_search_predicate);

    latestFiltersRef.current = queryfilter;

    const updatedFilterPredicates = structuredClone(nextFilterPredicates || {});
    updatedFilterPredicates.persistFilter = persistFilter;
    latestFilterPredicatesRef.current = updatedFilterPredicates;

    setFilters(queryfilter);
    setFilterPredicates(updatedFilterPredicates);

    const grouping_rules = updatedFilterPredicates.grouping_rules;
    const aggregation_rules = updatedFilterPredicates.aggregation_rules;

    setGroupingRules(Array.isArray(grouping_rules) ? grouping_rules : []);
    setAggregationRules(Array.isArray(aggregation_rules) ? aggregation_rules : []);
  };

  // ─── Bulk delete ──────────────────────────────────────────────────────────


  // handle bulk deletion
  const deleteBulk = async () => {
    const deleteList = selectedRecords.map((element: any) => element.id);
    const affectedGroupPaths = selectedRecords
      .map((record: TreeRowData) => record?.__treeMeta?.groupPath)
      .filter((groupPath): groupPath is GroupPathItem[] => Array.isArray(groupPath));
    if (deleteList.length === 0) {
      setDeleteRecordsDialogVisible(false);
      return;
    }

    try {
      await deleteManySolidEntities(deleteList).unwrap();
      dispatch(showToast({ severity: 'success', summary: 'Deleted', detail: ERROR_MESSAGES.RECORD_DELETE, life: 3000 }));
      setDeleteRecordsDialogVisible(false);
      await loadRootGroups(getPagination("root").offset, affectedGroupPaths);
    } catch (error: any) {
      dispatch(showToast({ severity: 'error', summary: 'Delete Failed', detail: error?.data?.message, life: 4000 }));
    }
  };

  // handle closing of the delete dialog...
  const onDeleteClose = () => {
    setDeleteRecordsDialogVisible(false);
    setSelectedRecords([]);
    setSelectedRecoverRecords([]);
  };


  const recoverAll = async () => {
    const recoverList = selectedRecoverRecords.map((element: any) => element.id);
    const affectedGroupPaths = selectedRecoverRecords
      .map((record: TreeRowData) => record?.__treeMeta?.groupPath)
      .filter((groupPath): groupPath is GroupPathItem[] => Array.isArray(groupPath));
    if (recoverList.length === 0) {
      setRecoverDialogVisible(false);
      return;
    }

    try {
      const response: any = await triggerRecoverSolidEntities(recoverList).unwrap();
      setRecoverDialogVisible(false);
      dispatch(showToast({
        severity: "success",
        summary: "Success",
        detail: response?.data?.message || "Records recovered successfully.",
        life: 3000,
      }));
      await loadRootGroups(getPagination("root").offset, affectedGroupPaths);
    } catch (error: any) {
      dispatch(showToast({
        severity: "error",
        summary: "Recover Failed",
        detail: error?.data?.message || error?.message || "Unable to recover the selected records.",
        life: 4000,
      }));
    }
  };


  const handleFetchUpdatedRecords = () => {
    if (hasAnyActiveFilters) {
      solidGlobalSearchElementRef.current?.clearAppliedFilters?.({ preserveGrouping: true });
      return;
    }

    void loadRootGroups(getPagination("root").offset);
  };

  // ─── Column rendering ─────────────────────────────────────────────────────

  // Widget ("custom") column, same contract as the list view: the widget renders from the row and the column attrs, so the
  // column does not have to be a model field. Group rows stay blank, and such a column cannot be used to group by.
  const renderCustomColumn = (column: any) => {
    const visibleToRole = column?.attrs?.roles || [];
    if (visibleToRole.length > 0 && !hasAnyRole(user?.roles, visibleToRole)) return null;

    const widgetName = column?.attrs?.widget;
    const DynamicWidget = widgetName ? getExtensionComponent(widgetName) : null;
    const fieldName = column?.attrs?.name ?? widgetName ?? "custom";
    const header = column?.attrs?.label ?? fieldName;
    const fieldMetadata = {
      name: fieldName,
      displayName: header,
      type: column?.attrs?.fieldType ?? "shortText",
    };

    return (
      <SolidTreeColumn
        key={`tree-col-${fieldName}`}
        field={fieldName}
        header={header}
        style={{ minWidth: "12rem" }}
        body={(node: any) => {
          const rowData = node?.data ?? node;
          if (rowData?.__treeMeta?.nodeType === "group" || !DynamicWidget) return <span>&nbsp;</span>;

          return (
            <DynamicWidget
              rowData={rowData}
              solidListViewMetaData={solidTreeViewMetaData}
              fieldMetadata={fieldMetadata}
              column={column}
            />
          );
        }}
      />
    );
  };

  const renderColumnsDynamically = () => {
    if (!solidTreeViewMetaData?.data || !solidTreeViewLayout) return null;

    const solidFieldsMetadata = solidTreeViewMetaData.data.solidFieldsMetadata;
    if (!solidFieldsMetadata) return null;

    return solidTreeViewLayout.children?.map((column: any) => {
      if (column?.type === "custom") return renderCustomColumn(column);

      const fieldMetadata = solidFieldsMetadata[column.attrs.name];
      if (!fieldMetadata) return null;

      const visibleToRole = column?.attrs?.roles || [];
      if (visibleToRole.length > 0 && !hasAnyRole(user?.roles, visibleToRole)) return null;

      const listColumn = SolidListViewColumn({
        solidListViewMetaData: solidTreeViewMetaData,
        fieldMetadata,
        column,
        setLightboxUrls,
        setOpenLightbox,
        recordClickAction: rowClickFormMode
      });

      if (!React.isValidElement(listColumn)) return null;

      const originalBody = (listColumn as any)?.props?.body;
      const originalProps = (listColumn as any)?.props || {};
      const mergedColumnStyle = {
        minWidth: "12rem",
        ...(originalProps.style || {}),
      };

      return (
        <SolidTreeColumn
          key={`tree-col-${fieldMetadata.name}`}
          field={originalProps.field ?? fieldMetadata.name}
          header={originalProps.header}
          sortable={originalProps.sortable}
          style={mergedColumnStyle}
          className={originalProps.className}
          headerClassName={originalProps.headerClassName}
          bodyClassName={originalProps.bodyClassName}
          align={originalProps.align}
          alignHeader={originalProps.alignHeader}
          body={(node: any, options: any) => {
            const rowData = node?.data ?? node;
            const nodeMeta = rowData?.__treeMeta;

            if (nodeMeta?.nodeType === "group") return <span>&nbsp;</span>;

            if (typeof originalBody === "function") return originalBody(rowData, options);

            return rowData?.[fieldMetadata.name] ?? <span>&nbsp;</span>;
          }}
        />
      );
    });
  };

  const renderAggregateColumns = () => {
    if (activeGroupingRules.length === 0) return null;

    const derivedAggregates = buildAggregates();
    // derivedAggregates is an array like ["id:count", "price:sum"]
    // We want to render columns for each of these.

    return derivedAggregates.map((agg) => {
      const [field, operator] = agg.split(":");
      const responseKey = `${field}_${operator}`;
      const fieldMeta = getFieldMetadata(field);
      const fieldLabel = fieldMeta?.displayName ?? formatHeader(field);
      const operatorLabel = operator.toUpperCase();
      const fullHeader = `${fieldLabel} ${operatorLabel}`;

      return (
        <SolidTreeColumn
          key={`agg-col-${agg}`}
          field={responseKey}
          header={(
            <div className="solid-tree-aggregate-header" title={fullHeader}>
              <span className="solid-tree-aggregate-header-field">{fieldLabel}</span>
              <span className="solid-tree-aggregate-header-op">{operatorLabel}</span>
            </div>
          )}
          sortable
          frozen
          alignFrozen="right"
          align="right"
          alignHeader="right"
          style={{ width: "7rem", minWidth: "7rem", maxWidth: "7rem" }}
          headerClassName="solid-tree-aggregate-header-cell"
          bodyClassName="solid-tree-aggregate-body-cell"
          body={(node: any) => {
            const rowData = node?.data ?? node;
            const nodeMeta = rowData?.__treeMeta;

            if (nodeMeta?.nodeType !== "group") return <span>&nbsp;</span>;

            const value = nodeMeta?.aggregates?.[responseKey];
            return <span className="solid-tree-aggregate-value">{value ?? 0}</span>;
          }}
        />
      );
    });
  };

  // ─── Group column body: label + child pagination controls ─────────────────

  const groupColumnBody = (node: TreeNode) => {
    const rowData = node?.data as TreeRowData;
    const nodeMeta = rowData?.__treeMeta;

    if (nodeMeta?.nodeType !== "group") return <span>&nbsp;</span>;

    const label = nodeMeta.groupLabel ?? "";
    return (
      <div className="solid-tree-group-label">
        <span className="font-semibold solid-tree-group-label-text">{label}</span>
      </div>
    );
  };

  // ─── Root pagination bar ──────────────────────────────────────────────────

  const RootPaginationBar = () => {
    if (activeGroupingRules.length === 0) return null;

    const { offset, limit, total } = getPagination("root");
    const rootHasPrev = hasPrev("root");
    const rootHasNext = hasNext("root");
    const start = total === 0 ? 0 : offset + 1;
    const end = total === 0 ? 0 : Math.min(offset + limit, total);
    const report = `${start} - ${end} of ${total}`;

    return (
      <div className="w-full solid-table-paginator solid-tree-root-paginator flex flex-wrap items-center justify-center gap-3 text-sm rounded-md border border-border/60 px-2 sm:px-3 py-1.5 bg-background">
        <div className="solid-paginator-meta solid-tree-root-paginator-meta flex flex-wrap items-center gap-2">
          <span className="solid-paginator-label">Rows</span>
          <SolidSelect
            value={limit}
            className="solid-paginator-select solid-tree-page-size-select"
            options={pageSizeOptions.map((option) => ({ label: String(option), value: option }))}
            native={false}
            menuPlacement="top"
            onChange={(event) => {
              setGlobalLimit(Number(event.value));
            }}
          />
          <span className="solid-paginator-report">{report}</span>
        </div>
        <div className="solid-paginator-actions solid-tree-root-paginator-actions flex items-center gap-2">
          <button
            type="button"
            className="solid-paginator-btn"
            onClick={() => { void handleRootPageChange("prev"); }}
            disabled={!rootHasPrev || treeLoading}
          >
            Previous
          </button>
          <button
            type="button"
            className="solid-paginator-btn"
            onClick={() => { void handleRootPageChange("next"); }}
            disabled={!rootHasNext || treeLoading}
          >
            Next
          </button>
        </div>
      </div>
    );
  };

  const openGroupingBuilder = () => {
    solidGlobalSearchElementRef.current?.openGroupingDialog?.();
  };

  // ─── Imperative handle ────────────────────────────────────────────────────

  useImperativeHandle(ref, () => ({
    refresh: () => { void loadRootGroups(getPagination("root").offset); },
    clearFilters: () => {
      setFilters(params.customFilter || { $and: [] });
      solidGlobalSearchElementRef.current?.clearFilter?.();
    },
    applyFilter: (filter) => { handleApplyCustomFilter(filter); },
    getSavedFilters: () => solidGlobalSearchElementRef.current?.getSavedFilters?.() ?? [],
    applySavedFilter: (name, variables) => solidGlobalSearchElementRef.current?.applySavedFilterByName?.(name, variables) ?? false,
    setPagination: (nextFirst: number, nextRows: number) => {
      const currentLimit = getPagination("root").limit;
      if (nextRows !== currentLimit) {
        setGlobalLimit(nextRows);
        void loadRootGroups(0);
        return;
      }
      void loadRootGroups(nextFirst);
    },
    setSort: (nextSortField: string, nextSortOrder: 1 | -1 | 0) => {
      setSortField(nextSortField);
      setSortOrder(nextSortOrder);
    },
    setShowArchived: (value) => {
      setShowArchived(value);
    },
    getState: () => ({
      first: getPagination("root").offset,
      rows: getPagination("root").limit,
      sortField,
      sortOrder: sortOrder as any,
      showArchived,
      filters,
      filterPredicates,
      listData: treeNodes,
      totalRecords: getPagination("root").total,
      loading: treeLoading,
    }),
  }), [filters, filterPredicates, paginationMap, showArchived, sortField, sortOrder, treeLoading, treeNodes]);


  const handleCustomButtonClick = useHandleListCustomButtonClick();
  const storedFilterObject = getFilterObjectFromLocalStorage();
  const hasFilterPredicatesApplied = hasStoredFilterPredicates(filterPredicates);
  const hasGroupingRulesApplied = Boolean(filterPredicates?.grouping_rules?.some?.((rule: any) => rule?.fieldName !== null));
  const hasActiveFilters = hasMeaningfulPersistedFilter(filters);
  const hasAnyActiveFilters = hasActiveFilters || hasFilterPredicatesApplied || hasGroupingRulesApplied;
  const hasStoredFilterState = hasStoredFilterPredicates(storedFilterObject);
  const hasStoredGroupingRules = Boolean(storedFilterObject?.grouping_rules?.some?.((rule: any) => rule?.fieldName !== null));

  useEffect(() => {
    if (params.embeded === false) {
      setShowGlobalSearchElement(hasAnyActiveFilters || hasStoredFilterState || hasStoredGroupingRules);
    }
  }, [hasAnyActiveFilters, hasStoredFilterState, hasStoredGroupingRules, params.embeded]);

  const visibleHeaderButtons = useMemo(
    () =>
      (solidTreeViewLayout?.attrs?.headerButtons ?? []).filter(
        (button: any) => isButtonVisibleInCurrentEnv(button?.attrs),
      ),
    [solidTreeViewLayout?.attrs?.headerButtons],
  );

  const lightboxSlides: SolidLightboxSlide[] = Array.isArray(lightboxUrls)
    ? lightboxUrls
      .map((item: any) => {
        const src = item?.src || item?.downloadUrl || "";
        if (!src) return null;

        const mediaType = getMediaTypeFromUrl(src);
        const slide: SolidLightboxSlide = { src };
        if (mediaType !== "image") {
          slide.type = mediaType;
        }
        return slide;
      })
      .filter((slide): slide is SolidLightboxSlide => !!slide)
    : [];

  const [selectedSolidViewData, setSelectedSolidViewData] = useState<any>();
  const [deleteEntity, setDeleteEntity] = useState(false);
  const entityDisplayName =  solidTreeViewMetaData?.data?.solidView?.model?.displayName || params?.modelName;
  const openRowForEdit = (rowData: any, viewMode: "edit" | "view") => {
    storeCurrentModelViewContext();

    router.push(
      `${editBaseUrl}/${rowData?.id}?viewMode=${viewMode}&${new URLSearchParams(editActionQueryParams).toString()}`
    );
  };

  const canEditRow = (rowData: any, inContextMenu = false) =>
    !rowData?.deletedAt &&
    actionsAllowed.includes(permissionExpression(params.modelName, "update")) &&
    solidTreeViewLayout?.attrs?.edit !== false &&
    (!inContextMenu || solidTreeViewLayout?.attrs?.showDefaultEditButton !== false) &&
    (!inContextMenu || solidTreeViewLayout?.attrs?.showRowEditInContextMenu !== false) &&
    !(isDraftPublishWorkflowEnabled && rowData?.isLatest === false);

  const canDeleteRow = (rowData: any, inContextMenu = false) =>
    !rowData?.deletedAt &&
    rowData?.isBuiltin !== true &&
    rowData?.is_builtin !== true &&
    actionsAllowed.includes(permissionExpression(params.modelName, "delete")) &&
    solidTreeViewLayout?.attrs?.delete !== false &&
    (!inContextMenu
      ? params.embeded ||
      (solidTreeViewLayout?.attrs?.showRowDeleteInContextMenu !== undefined &&
        solidTreeViewLayout?.attrs?.showRowDeleteInContextMenu !== true)
      : solidTreeViewLayout?.attrs?.showRowDeleteInContextMenu !== false) &&
    !(isDraftPublishWorkflowEnabled && rowData?.isLatest === false);

  const getContextMenuButtons = (rowData: any) =>
    (solidTreeViewLayout?.attrs?.rowButtons || []).filter((rb: any) => {
      const roles = rb?.attrs?.roles || [];
      return (
        rb?.attrs?.actionInContextMenu === true &&
        rb?.attrs?.visible !== false &&
        (roles.length === 0 || hasAnyRole(user?.roles, roles))
      );
    });


  const handleDeleteEntity = async () => {
    try {
      if (!selectedSolidViewData?.id) {
        throw new Error(ERROR_MESSAGES.NO_ENTITY_SELECTED);
      }

      const affectedGroupPath = selectedSolidViewData?.__treeMeta?.groupPath;
      const response: any = await deleteSolidSingleEntiry(selectedSolidViewData.id);
      if (response?.data?.statusCode === 200) {
        setDeleteEntity(false);
        setSelectedSolidViewData(undefined);
        dispatch(showToast({ severity: "success", summary: ERROR_MESSAGES.DELETED, detail: ERROR_MESSAGES.ENTITY_DELETE, life: 3000 }));
        await loadRootGroups(
          getPagination("root").offset,
          Array.isArray(affectedGroupPath) ? [affectedGroupPath] : [],
        );
      } else {
        dispatch(showToast({ severity: "error", summary: ERROR_MESSAGES.DELETE_FAIELD, detail: response?.error?.data?.error, sticky: true }));
      }
    } catch (error: any) {
      dispatch(showToast({ severity: "error", summary: ERROR_MESSAGES.DELETE_FAIELD, detail: ERROR_MESSAGES.SOMETHING_WRONG, sticky: true }));
    }
  };

  const handleRecoverRecord = async (record: any) => {
    if (!record?.id) return;

    try {
      const response: any = await triggerRecoverSolidEntitiesById(record.id).unwrap();
      dispatch(showToast({
        severity: "success",
        summary: "Success",
        detail: response?.data?.message || "Record recovered successfully.",
        life: 3000,
      }));
      await loadRootGroups(
        getPagination("root").offset,
        Array.isArray(record?.__treeMeta?.groupPath) ? [record.__treeMeta.groupPath] : [],
      );
    } catch (error: any) {
      dispatch(showToast({
        severity: "error",
        summary: "Recover Failed",
        detail: error?.data?.message || error?.message || "Unable to recover the selected record.",
        life: 4000,
      }));
    }
  };

  const renderRowActions = (rowData: any) => {
    if (rowData?.deletedAt) {
      return (
        <div className="flex items-center justify-end gap-1 cursor-pointer" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className="retrieve-button solid-row-menu-trigger"
            aria-label="Recover row"
            data-no-row-click="true"
            onClick={() => {
              void handleRecoverRecord(rowData);
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      );
    }

    const customContextMenuButtons = getContextMenuButtons(rowData);
    const hasAnyContextMenuActions =
      canEditRow(rowData, true) ||
      canDeleteRow(rowData, true) ||
      customContextMenuButtons.length > 0;

    return (
      <div className="flex items-center justify-end gap-1 cursor-pointer" onClick={(event) => event.stopPropagation()}>

        {/* ---------------- CUSTOM ROW BUTTONS ---------------- */}
        {solidTreeViewLayout?.attrs?.rowButtons &&
          solidTreeViewLayout?.attrs?.rowButtons
            .filter((rb: any) => {
              const roles = rb?.attrs?.roles || [];
              const isInContextMenu = rb.attrs.actionInContextMenu === true;

              const isAllowed =
                roles.length === 0 || hasAnyRole(user?.roles, roles);

              const isVisible = rb?.attrs?.visible !== false;

              return !isInContextMenu && isAllowed && isVisible;
            })
            .map((button: any, index: number) => (
              <SolidButton
                key={index}
                type="button"
                icon={button?.attrs?.icon}
                leftIcon={!button?.attrs?.icon ? <Pencil size={14} aria-hidden /> : undefined}
                className={`gap-2 ${button?.attrs?.className ?? ""}`}
                label={
                  button.attrs.showLabel !== false
                    ? button.attrs.label
                    : ""
                }
                iconPos="left"
                onClick={() => {
                  const event: SolidListRowActionEvent = {
                    params,
                    rowData: rowData,
                    solidListViewMetaData: solidTreeViewMetaData?.data,
                  };
                  handleCustomButtonClick(button.attrs, event);
                }}
              />
            ))}

        {/* ---------------- EDIT BUTTON ---------------- */}
        {actionsAllowed.includes(
          `${permissionExpression(params.modelName, "update")}`
        ) &&
          solidTreeViewLayout?.attrs?.edit !== false &&
          solidTreeViewLayout?.attrs?.showRowEditInContextMenu === false && (
            <SolidButton
              variant="ghost"
              leftIcon={<Pencil size={14} />}
              className="solid-tree-row-action-icon"
              onClick={() => openRowForEdit(rowData, "edit")}
            />
          )}

        {/* ---------------- DELETE BUTTON ---------------- */}
        {actionsAllowed.includes(
          `${permissionExpression(params.modelName, "delete")}`
        ) &&
          solidTreeViewLayout?.attrs?.delete !== false &&
          (params.embeded ||
            (solidTreeViewLayout?.attrs?.showRowDeleteInContextMenu !==
              undefined &&
              solidTreeViewLayout?.attrs?.showRowDeleteInContextMenu !==
              true)) && (
            <SolidButton
              variant="ghost"
              leftIcon={<Trash2 size={14} />}
              className="solid-tree-row-action-icon is-danger"
              onClick={() => {
                setSelectedSolidViewData(rowData);
                setDeleteEntity(true);
              }}
            />
          )}

        {/* ---------------- CONTEXT MENU ---------------- */}
        {hasAnyContextMenuActions && (
          <SolidDropdownMenu>
            <SolidDropdownMenuTrigger asChild>
              <button
                type="button"
                className="solid-tree-row-menu-trigger"
                aria-label="Open row actions"
                data-no-row-click="true"
              >
                <EllipsisVertical size={16} />
              </button>
            </SolidDropdownMenuTrigger>
            <SolidDropdownMenuContent
              className="solid-tree-row-menu"
              side="left"
              align="center"
            >
              {canEditRow(rowData, true) ? (
                <SolidDropdownMenuItem onSelect={() => openRowForEdit(rowData, "edit")}>
                  <Pencil size={14} />
                  <span>Edit</span>
                </SolidDropdownMenuItem>
              ) : null}
              {canDeleteRow(rowData, true) && !params.embeded ? (
                <SolidDropdownMenuItem
                  className="is-danger solid-header-dropdown-item-danger"
                  onSelect={() => {
                    setSelectedSolidViewData(rowData);
                    setDeleteEntity(true);
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </SolidDropdownMenuItem>
              ) : null}
              {customContextMenuButtons.length > 0 &&
                (canEditRow(rowData, true) || (canDeleteRow(rowData, true) && !params.embeded)) ? (
                <SolidDropdownMenuSeparator />
              ) : null}
              {customContextMenuButtons.map((button: any, index: number) => (
                <SolidDropdownMenuItem
                  key={`${rowData?.id || "row"}-${button?.attrs?.label || index}`}
                  onSelect={() => {
                    const event: SolidListRowActionEvent = {
                      params,
                      rowData,
                      solidListViewMetaData: solidTreeViewMetaData?.data,
                    };
                    handleCustomButtonClick(button.attrs, event);
                  }}
                >
                  {button?.attrs?.icon ? <i className={button.attrs.icon} aria-hidden="true" /> : <Pencil size={14} />}
                  <span>{button?.attrs?.label}</span>
                </SolidDropdownMenuItem>
              ))}
            </SolidDropdownMenuContent>
          </SolidDropdownMenu>
        )}
      </div>
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="page-parent-wrapper solid-list-page-wrapper solid-tree-page-wrapper flex h-full min-h-0 overflow-hidden">
      <div className="solid-list-content h-full flex flex-col flex-grow-1">
        <div className="solid-list-surface solid-tree-surface flex flex-col flex-1 min-h-0">
          {/* ── Header ── */}
          <div className="page-header solid-list-toolbar solid-tree-toolbar flex-col lg:flex-row">
            <div className="flex w-full flex-col-reverse  lg:flex-row lg:items-center items-end">
              <div className="flex lg:gap-4 items-center w-full solid-list-toolbar-left lg:min-w-0 lg:flex-1">
                {/* <div className="flex items-center gap-2">
                   {params.embeded !== true && (
                    <div className="apps-icon block solid-hide-from-md cursor-pointer" onClick={toggleBothSidebars}>
                      <SolidIcon name="si-th-large" />
                    </div>
                  )}
                  <p className="m-0 view-title solid-text-wrapper">{treeViewTitle}</p>
                </div> */}

                {solidTreeViewMetaData?.data?.solidView?.layout?.attrs.enableGlobalSearch === true && (
                  <>
                    {/* Base `hidden` must be avoided here: the consuming app's Tailwind CSS loads after this
                        library's generated CSS, so the app's base `.hidden` would override our media-scoped
                        `lg:flex`. Only media-scoped visibility classes are safe on this element. */}
                    <div className={`${showGlobalSearchElement ? "flex" : "max-lg:hidden lg:flex"} w-full mt-3 lg:mt-0 lg:min-w-0`}>
                      <SolidGlobalSearchElement
                        viewType="tree"
                        showSaveFilterPopup={showSaveFilterPopup}
                        setShowSaveFilterPopup={setShowSaveFilterPopup}
                        ref={solidGlobalSearchElementRef}
                        viewData={solidTreeViewMetaData}
                        handleApplyCustomFilter={handleApplyCustomFilter}
                        filterPredicates={filterPredicates}
                        allowMultipleSavedFilters
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center solid-header-buttons-wrapper solid-list-toolbar-actions lg:ml-auto">
                {headerRequestStatusLabel ? <SolidHeaderRequestStatus label={headerRequestStatusLabel} /> : null}

                {solidTreeViewMetaData?.data?.solidView?.layout?.attrs.enableGlobalSearch === true && (
                  <div className="solid-list-search-toggle">
                    <SolidButton
                      type="button"
                      variant="surface"
                      leftIcon={<Search size={14} />}
                      className="solid-icon-button"
                      onClick={() => setShowGlobalSearchElement(!showGlobalSearchElement)}
                    />
                  </div>
                )}

                <div className="solid-header-buttons-wrapper max-lg:hidden items-center lg:flex">
                  {visibleHeaderButtons
                    ?.filter((button: any) => button?.attrs?.actionInContextMenu !== true)
                    ?.map((button: any, index: number) => (
                      <SolidListViewHeaderButton
                        key={index}
                        button={button}
                        params={params}
                        solidListViewMetaData={solidTreeViewMetaData}
                        handleCustomButtonClick={handleCustomButtonClick}
                        selectedRecords={selectedRecords}
                        filters={filters}
                      />
                    ))}
                </div>

                {actionsAllowed.includes(`${permissionExpression(params.modelName, "create")}`) &&
                  solidTreeViewMetaData?.data?.solidView?.layout?.attrs.create !== false && (
                    <SolidCreateButton
                      createButtonUrl={createButtonUrl}
                      createActionQueryParams={createActionQueryParams}
                      responsiveIconOnly={true}
                    />
                  )}

                <SolidButton
                  type="button"
                  variant="surface"
                  leftIcon={<RefreshCw size={14} />}
                  className="solid-icon-button"
                  onClick={() => { void loadRootGroups(getPagination("root").offset); }}
                />
                {showArchived && selectedRecoverRecords.length > 0 && (
                  <SolidButton
                    type="button"
                    variant="secondary"
                    className="flex solid-hide-below-lg"
                    onClick={() => setRecoverDialogVisible(true)}
                    leftIcon={<RotateCcw size={14} />}
                  >
                    Recover
                  </SolidButton>
                )}

                {params.embeded === false &&
                  solidTreeViewLayout?.attrs?.configureView !== false && (
                    <SolidListViewConfigure
                      listViewMetaData={solidTreeViewMetaData}
                      solidListViewLayout={solidTreeViewLayout}
                      setShowArchived={setShowArchived}
                      showArchived={showArchived}
                      viewData={solidTreeViewMetaData}
                      sizeOptions={sizeOptions}
                      setSize={setSize}
                      size={size}
                      viewModes={viewModes}
                      params={params}
                      actionsAllowed={actionsAllowed}
                      selectedRecords={selectedRecords}
                      setDialogVisible={setDeleteRecordsDialogVisible}
                      setShowSaveFilterPopup={setShowSaveFilterPopup}
                      filters={filters}
                      hasAnyActiveFilters={hasAnyActiveFilters}
                      handleFetchUpdatedRecords={handleFetchUpdatedRecords}
                      setRecoverDialogVisible={setRecoverDialogVisible}
                    />
                  )}
              </div>
            </div>
          </div>

          {/* ── Tree table ── */}
          <div className="solid-datatable-wrapper solid-list-table-area solid-tree-table-area flex-1 min-h-0 overflow-hidden">
            {activeGroupingRules.length === 0 ? (
              <div className="solid-empty-listview-placeholder-container solid-tree-empty-state">
                <div className="solid-empty-listview-placeholder-panel">
                  <div className="solid-empty-listview-header">
                    <div className="solid-empty-listview-header-title">{treeViewTitle || "Tree View"}</div>
                    <div className="solid-empty-listview-header-subtitle">
                      Build a grouping structure to explore your data in hierarchical levels.
                    </div>
                  </div>

                  <div className="solid-empty-listview-body">
                    <div className="solid-empty-listview-title">
                      No grouping rules applied
                    </div>
                    <div className="solid-empty-listview-actions">
                      <SolidButton
                        type="button"
                        variant="primary"
                        leftIcon={<Plus size={14} />}
                        onClick={openGroupingBuilder}
                      >
                        Create Groups
                      </SolidButton>
                    </div>

                    <div className="solid-empty-listview-description">
                      Start by adding grouping rules and optional aggregations for this tree view.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <SolidTreeTable
                value={treeNodes}
                loading={treeLoading}
                expandedKeys={expandedKeys}
                onToggle={(event: any) => setExpandedKeys(event.value)}
                onExpand={handleNodeExpand}
                tableStyle={{ minWidth: "max-content" }}
                tableClassName="solid-data-table"
                rowClassName={(node) => node?.data?.deletedAt ? "greyed-out-row" : ""}
                selectionMode="checkbox"
                selectionKeys={selectedNodeKeys}
                sortField={sortField}
                sortOrder={sortOrder as any}
                removableSort
                onSort={(e) => {
                  setSortField(e.sortField || "");
                  setSortOrder((e.sortOrder as any) || 0);
                }}
                onRowClick={(e) => {
                  if (e.node.leaf !== true) return;
                  const rowData = e.node.data;

                  if (solidTreeViewLayout?.attrs?.disableRowClick === true) return;
                  if (rowData?.deletedAt) return;

                  const hasFindPermission = actionsAllowed.includes(
                    permissionExpression(params.modelName, 'findOne')
                  );
                  const hasUpdatePermission =
                    actionsAllowed.includes(permissionExpression(params.modelName, 'update')) &&
                    solidTreeViewLayout?.attrs?.edit !== false;

                  if (!(hasFindPermission || hasUpdatePermission)) return;

                  // if (params.embeded === true) {
                  // params.handleEditClickForEmbeddedView(rowData?.id);
                  // } else {
                  storeCurrentModelViewContext();
                  router.push(`${editBaseUrl}/${rowData?.id}?viewMode=${rowClickFormMode}&${new URLSearchParams(editActionQueryParams).toString()}`);
                  // }
                }
                }
                onSelectionChange={(e) => {
                  e.originalEvent.stopPropagation?.();
                  const incoming = e.value as SolidTreeSelectionKeys;

                  setSelectedNodeKeys((prev: SolidTreeSelectionKeys) => {
                    const next: SolidTreeSelectionKeys = {};

                    Object.keys(incoming).forEach((key) => {
                      // Find the node to get its type
                      const node = findNodeByKey(treeNodes, key);
                      next[key] = {
                        ...incoming[key],                              // checked, partialChecked from PrimeReact
                        nodeType: node?.data?.__treeMeta?.nodeType     // add type from tree
                          ?? prev[key]?.nodeType,                      // fallback to prev if node not found
                      };
                    });

                    return next;
                  });
                }}

              >
                <SolidTreeColumn
                  key="tree-group-column"
                  field="__group"
                  header="Group"
                  sortable
                  frozen
                  alignFrozen="left"
                  expander={(node: any) => node?.data?.__treeMeta?.nodeType === "group"}
                  body={groupColumnBody}
                  headerClassName="solid-tree-group-header-cell"
                  bodyClassName="solid-tree-group-body-cell"
                  style={{ width: "max-content", minWidth: "20rem" }}
                />

                {renderColumnsDynamically()}
                {renderAggregateColumns()}

                <SolidTreeColumn
                  key="tree-last-frozen-column"
                  header=""
                  frozen
                  alignFrozen="right"
                  style={{ width: "9rem", minWidth: "9rem", maxWidth: "9rem" }}
                  className="solid-tree-actions-cell"
                  headerClassName="solid-tree-actions-cell"
                  body={(node: any) => {
                    const rowData = node?.data as TreeRowData;
                    const nodeMeta = rowData?.__treeMeta;

                    // ---------------- NORMAL ROW ----------------
                    if (nodeMeta?.nodeType !== "group") {
                      return renderRowActions(rowData);
                    }

                    // ---------------- GROUP ROW ----------------
                    const nodeKey = String(node.key);
                    const isExpanded = expandedKeys[nodeKey];
                    const childrenLoaded = isExpanded && node.children && node.children.length > 0;
                    if (!childrenLoaded) return <span>&nbsp;</span>;

                    const canPrev = hasPrev(nodeKey);
                    const canNext = hasNext(nodeKey);

                    return (
                      <div
                        className="solid-tree-node-paginator"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <SolidButton
                          type="button"
                          variant="outline"
                          leftIcon={<ChevronLeft size={14} />}
                          disabled={!canPrev || treeLoading}
                          className="solid-tree-paginator-btn"
                          onClick={() => handleNodePageChange(nodeKey, "prev")}
                        />
                        <SolidButton
                          type="button"
                          variant="outline"
                          leftIcon={<ChevronRight size={14} />}
                          disabled={!canNext || treeLoading}
                          className="solid-tree-paginator-btn"
                          onClick={() => handleNodePageChange(nodeKey, "next")}
                        />
                      </div>
                    );
                  }}
                />
              </SolidTreeTable>
            )}
          </div>

          {/* ── Root-level pagination bar ── */}
          <RootPaginationBar />
        </div>
      </div>

      <SolidConfirmDialog
        open={deleteEntity}
        onCancel={() => setDeleteEntity(false)}
        onConfirm={handleDeleteEntity}
        className="solid-shadcn-confirm-dialog solid-delete-confirm-dialog"
        headerClassName="solid-shadcn-dialog-head"
        bodyClassName="solid-shadcn-dialog-body"
        footerClassName="solid-shadcn-dialog-actions"
        separatorClassName="solid-shadcn-dialog-sep"
        showSeparator
        title={`Delete ${entityDisplayName}`}
        message={<p className="solid-shadcn-dialog-text">{`Are you sure you want to delete this ${entityDisplayName}?`}</p>}
        confirmLabel="Delete"
        cancelLabel="Cancel"
      />

      <SolidConfirmDialog
        open={isDeleteRecordsDialogVisible}
        onCancel={onDeleteClose}
        onConfirm={deleteBulk}
        className="solid-shadcn-confirm-dialog solid-delete-confirm-dialog"
        headerClassName="solid-shadcn-dialog-head"
        bodyClassName="solid-shadcn-dialog-body"
        footerClassName="solid-shadcn-dialog-actions"
        separatorClassName="solid-shadcn-dialog-sep"
        showSeparator
        title="Delete Records"
        message={<p className="solid-shadcn-dialog-text">Are you sure you want to delete the selected records?</p>}
        confirmLabel="Delete"
        cancelLabel="Cancel"
      />

      <SolidDialog
        open={isRecoverDialogVisible}
        onOpenChange={(open) => {
          if (!open) setRecoverDialogVisible(false);
        }}
        contentClassName="solid-confirm-dialog solid-tree-confirm-dialog"
        showHeader={false}
      >
        <SolidDialogHeader>
          <SolidDialogTitle>Confirm Recover</SolidDialogTitle>
        </SolidDialogHeader>
        <SolidDialogSeparator />
        <SolidDialogBody>
          <SolidDialogDescription className="m-0">
            Are you sure you want to recover all records?
          </SolidDialogDescription>
        </SolidDialogBody>
        <SolidDialogFooter>
          <SolidButton label="No" variant="outline" onClick={() => setRecoverDialogVisible(false)} />
          <SolidButton label="Yes" severity="danger" onClick={recoverAll} />
        </SolidDialogFooter>
      </SolidDialog>
      {openLightbox && (
        <SolidLightbox
          open={openLightbox}
          slides={lightboxSlides}
          onClose={() => setOpenLightbox(false)}
        />
      )}

      {openLightbox && (
        <SolidLightbox
          open={openLightbox}
          slides={lightboxSlides}
          onClose={() => setOpenLightbox(false)}
        />
      )}

    </div>
  );
});

SolidTreeView.displayName = "SolidTreeView";
