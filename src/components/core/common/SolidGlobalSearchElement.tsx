import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import FilterComponent, { FilterOperator, FilterRule, FilterRuleType } from "../../../components/core/common/FilterComponent";
import { toTitleCase } from "../../../helpers/helpers";
import {clearFilterObjectFromLocalStorage,getFilterObjectFromLocalStorage,setFilterObjectToLocalStorage,
} from "./globalSearchPersistence";
import { createSolidEntityApi } from "../../../redux/api/solidEntityApi";
import { showToast } from "../../../redux/features/toastSlice";
import qs from "qs";
import { SolidSaveCustomFilterForm } from "./SolidSaveCustomFilterForm";
import { ERROR_MESSAGES } from "../../../constants/error-messages";
import { hydrateRelationRules } from "../../../helpers/hydrateRelationRules";
import { useSession } from '../../../hooks/useSession'
import { getUnboundSavedFilterVariableNames, parseSavedFilterQueryJson, resolveSavedFilterVariables } from '../../../helpers/resolveActiveUserId';
import GroupingComponent, { AggregationRule, GroupingRule, DateGroupingFormat } from "./GroupingComponent";
import { Bookmark, Check, Filter, Pencil, Plus, Search, SearchX, Sparkles, Trash2, X } from "lucide-react";
import { SolidButton } from "../../shad-cn-ui/SolidButton";
import { SolidInput } from "../../shad-cn-ui/SolidInput";
import {
    SolidDialog,
    SolidDialogBody,
    SolidDialogClose,
    SolidDialogDescription,
    SolidDialogFooter,
    SolidDialogHeader,
    SolidDialogSeparator,
    SolidDialogTitle,
} from "../../shad-cn-ui/SolidDialog";

const savedFiltersEntityApi = createSolidEntityApi("savedFilters");

const getRandomInt = (min: number, max: number) => {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

interface PredefinedSearch {
    name: string;
    description?: string;
    filters: Record<string, any>;
}

export type SearchableField = {
    fieldName: string;
    displayName: string;
    searchField: string;
    matchMode: string;
}

export type GroupableField = {
    fieldName: string;
    displayName: string;
    searchField: string;
    matchMode: string;
    type: string;
    ormType: string;
    relationType: string;
    computedFieldValueType: string;
}

const extractFields = (nodes: any[] = []): any[] => {
    const result: any[] = [];

    for (const node of nodes) {
        if (node?.type === "field") {
            result.push(node);
        }

        if (Array.isArray(node?.children)) {
            result.push(...extractFields(node.children));
        }
    }

    return result;
};


const transformFiltersToRules = (filter: any, parentRule: number | null = null): FilterRule => {
    if (!filter || typeof filter !== "object" || Object.keys(filter).length === 0) {
        throw new Error("Invalid filter: expected a non-null object with properties");
    }
    if (!filter || typeof filter !== "object") {
        throw new Error("Invalid filter: expected a non-null object");
    }
    const currentId = idCounter++;
    if (filter["$or"]) {
        return {
            id: currentId,
            type: FilterRuleType.RULE_GROUP,
            matchOperator: FilterOperator.OR,
            parentRule,
            children: filter["$or"]
                .filter((sub: any) => {
                    // Filter out null, undefined, empty strings, and empty objects
                    if (sub == null) return false;
                    if (typeof sub === "string" && sub.trim() === "") return false;
                    if (typeof sub === "object" && Object.keys(sub).length === 0) return false;
                    return true;
                })
                .map((subFilter: any) => transformFiltersToRules(subFilter, currentId))
        };
    }

    if (filter["$and"]) {
        return {
            id: currentId,
            type: FilterRuleType.RULE_GROUP,
            matchOperator: FilterOperator.AND,
            parentRule,
            children: filter["$and"]
                .filter((sub: any) => {
                    // Filter out null, undefined, empty strings, and empty objects
                    if (sub == null) return false;
                    if (typeof sub === "string" && sub.trim() === "") return false;
                    if (typeof sub === "object" && Object.keys(sub).length === 0) return false;
                    return true;
                })
                .map((subFilter: any) => transformFiltersToRules(subFilter, currentId))
        };
    }

    // Handle single rule condition
    for (const fieldName in filter) {
        const condition = filter[fieldName];
        if (!condition || typeof condition !== "object") {
            throw new Error(`Invalid condition for field '${fieldName}'`);
        }

        // CASE 1: relation filter → unwrap first
        if (condition?.id && typeof condition?.id === "object") {
            for (const matchMode in condition.id) {
                const rawValue = condition.id[matchMode];
                const mathcModeValue: any = matchMode
                return {
                    id: currentId,
                    type: FilterRuleType.RULE,
                    fieldName,
                    matchMode: mathcModeValue,
                    value: Array.isArray(rawValue) ? rawValue : [rawValue],
                    parentRule,
                    children: []
                };
            }
        }

        // CASE 2: normal field → loop stays
        for (const matchMode in condition) {
            const rawValue = condition[matchMode];
            const mathcModeValue: any = matchMode
            return {
                id: currentId,
                type: FilterRuleType.RULE,
                fieldName,
                matchMode: mathcModeValue,
                value: Array.isArray(rawValue) ? rawValue : [rawValue],
                parentRule,
                children: []
            };
        }


    }
    throw new Error(ERROR_MESSAGES.INVALID_FILTER_STRUCTURE);
}




let idCounter = 1;
const generateId = () => Date.now() + Math.floor(Math.random() * 1000);


const transformRulesToFilters = (input: any, viewData: any) => {

    // Helper function to process individual rules
    const processRule = (rule: any) => {
        const fieldMeta = viewData?.data?.solidFieldsMetadata?.[rule.fieldName];
        
        if (["$thisWeek", "$thisMonth"].includes(rule.matchMode)) {
            if (!fieldMeta || !["date", "datetime"].includes(fieldMeta.type)) return null;
            return {
                [rule.fieldName]: {
                    [rule.matchMode]: fieldMeta.type,
                },
            };
        }

        if (rule.value !== undefined && rule.value !== null) {
        // "Is null" / "Is not null" take no input, so their value stays null; without this they were
        // dropped here and the list came back unfiltered. The API ignores the operand of these two.
        const isNullCheck = rule.matchMode === '$null' || rule.matchMode === '$notNull';
        if ((isNullCheck && rule.fieldName) || (rule.value !== undefined && rule.value !== null)) {

            // Ensure rule.value is always an array of primitive values.
            // Mixed arrays like ["failed", { label: "pending", value: "pending" }]
            // must be normalized before query serialization.
            const rawValues = isNullCheck ? [true] : Array.isArray(rule?.value) ? rule.value : [rule?.value];
            let values = rawValues.map((item: any) => {
                if (item && typeof item === "object") {
                    if (Object.prototype.hasOwnProperty.call(item, "value")) return item.value;
                    if (Object.prototype.hasOwnProperty.call(item, "label")) return item.label;
                }
                return item;
            });
            if (rule.matchMode !== '$in' && rule.matchMode !== '$notIn' && rule.matchMode !== '$between') {
                values = values[0];
            }


            const isToManyRelation = fieldMeta?.type === 'relation'
                && ['one-to-many', 'many-to-many'].includes(fieldMeta?.relationType);


            let transformedRule;
            if (isToManyRelation) {
                // Collection relations must be filtered through a related scalar field.
                transformedRule = {
                    [rule.fieldName]: {
                        id: {
                            [rule.matchMode]: values // Keep as array
                        }
                    }
                };
            } else {
                // Rule transformation
                transformedRule = {
                    [rule.fieldName]: {
                        [rule.matchMode]: values    // Assuming `value` is always an array with `value` and `label`
                    }
                };
            }

            let processedFields;
            if (rule.children && rule.children.length > 0) {
                processedFields = rule.children.map((child: any) => processRuleGroup(child)).filter((child: any) => child != null);;
            }
            if (processedFields) {
                return { ...transformedRule, processedFields }
            }
            return { ...transformedRule }

        }

    };

    // Helper function to process rule groups
    const processRuleGroup = (ruleGroup: any) => {
        const operator = ruleGroup.matchOperator === 'or' ? '$or' : '$and';
        const children = ruleGroup.children.map((child: any) => {
            if (child.type === 'rule') {
                // Process the rule
                return processRule(child);
            } else if (child.type === 'rule_group') {
                // Process the rule group recursively
                return processRuleGroup(child);
            }
        }).filter((child: any) => child != null);
        // If no valid children, return null
        // if (children.length === 0) {
        //     return null;
        // }

        // If only one child, return it directly without wrapping in operator
        // if (children.length === 1) {
        //     return children[0];
        // }

        return {
            [operator]: children
        };
    };


    // Start processing the root rule group
    const filterObject = processRuleGroup(input);

    if (!filterObject) {
        return {};
    }

    function liftProcessedFields(filters: any) {
        if (!filters || typeof filters !== 'object') return filters;

        const processArray = (arr: any) => {
            let newArr = [];
            for (let obj of arr) {
                if (obj && obj.processedFields) {
                    let processed: any = processArray(obj.processedFields); // Recursively process nested processedFields
                    delete obj.processedFields;
                    newArr.push(obj, ...processed);
                } else {
                    newArr.push(obj);
                }

                for (let key in obj) {
                    if (Array.isArray(obj[key])) {
                        obj[key] = processArray(obj[key]);
                    }
                }
            }
            return newArr;
        }

        for (let key in filters) {
            if (Array.isArray(filters[key])) {
                filters[key] = processArray(filters[key]);
            }
        }

        return filters;
    }


    return liftProcessedFields(filterObject)

}


type GroupedType = {
    values: string[];
    searchField: any;
    matchMode: string;
}

// Build nested condition for relation fields
function buildNestedCondition(path: string, operatorKey: string, value: any) {
    const keys = path.split(".").filter(Boolean);
    const leaf = { [operatorKey]: value };
    return keys.reduceRight((acc, key) => ({ [key]: acc }), leaf);
}

const tranformSearchToFilters = (input: any) => {
    if (!input || !input.$and) return input;

    const grouped: Record<string, GroupedType> = {};

    input.$and.forEach(({ fieldName, value, searchField, matchMode }: any) => {
        const val = Array.isArray(value) && value.length === 1 ? value[0] : value;

        if (!grouped[fieldName]) {
            grouped[fieldName] = { values: [], searchField: searchField || "", matchMode: matchMode || "$containsi" };
        }

        if (Array.isArray(val)) {
            grouped[fieldName]?.values.push(...val);
        } else {
            grouped[fieldName]?.values.push(val);
        }
    });

    // return {
    //     $and: Object.entries(grouped).map(([fieldName, values]) => ({
    //         [fieldName]: {
    //             $containsi: values.length === 1 ? values[0] : values
    //         }
    //     }))
    // };

    const andFilters: any[] = [];

    Object.entries(grouped).forEach(([fieldName, value]) => {

        const isNested = value.searchField ? value.searchField.includes(".") : false;

        if (isNested) {

            // NESTED: use $eq and expand dot-notation into nested objects
            if (value.values.length === 1) {
                andFilters.push(buildNestedCondition(value.searchField, value.matchMode, value.values[0]));
            } else {
                andFilters.push({
                    $or: value.values.map(v => buildNestedCondition(value.searchField, value.matchMode, v)),
                });
            }
        } else {

            if (value.values.length === 1) {
                andFilters.push({
                    [fieldName]: {
                        $containsi: value.values[0]
                    }
                });
            } else {
                andFilters.push({
                    $or: value.values.map((v) => ({
                        [fieldName]: { $containsi: v }
                    }))
                });
            }
        }
    });

    return {
        $and: andFilters
    };
}

export const mergeSearchAndCustomFilters = (transformedFilter: any, newFilter: any, transformedFilterName: string, newFilterName: string) => {
    const filters: any = {};

    // Add only non-null filters
    if (transformedFilter && Object.keys(transformedFilter).length > 0) {
        filters[transformedFilterName] = transformedFilter;
    }
    if (newFilter && Object.keys(newFilter).length > 0) {
        filters[newFilterName] = newFilter;
    }

    // Return the combined filters object
    return filters;
}


export const mergeAllDiffFilters = (customFilter: any, searchFilter: any, savedFilter: any, preDefinedFilter?: any, groupingRules?: GroupingRule[], aggregationRules?: AggregationRule[]) => {
    const filters: any = {};

    // Add only non-null filters
    if (customFilter && Object.keys(customFilter).length > 0) {
        filters["custom_filter_predicate"] = customFilter;
    }
    if (searchFilter && Object.keys(searchFilter).length > 0) {
        filters["search_predicate"] = searchFilter;
    }
    if (savedFilter && Object.keys(savedFilter).length > 0) {
        filters["saved_filter_predicate"] = savedFilter;
    }
    if (preDefinedFilter && Object.keys(preDefinedFilter).length > 0) {
        filters["predefined_search_predicate"] = preDefinedFilter;
    }
    if (groupingRules && Object.keys(groupingRules).length > 0) {
        filters["grouping_rules"] = groupingRules;
    }
    if (aggregationRules && Object.keys(aggregationRules).length > 0) {
        filters["aggregation_rules"] = aggregationRules;
    }
    // Return the combined filters object
    return filters;
}

const SavedFilterList = ({ savedfilter, activeSavedFilterReference, activeSavedFilterReferences, applySavedFilter, openSavedCustomFilter, setSavedFilterTobeDeleted, setIsDeleteSQDialogVisible, isFocused, onMouseEnter, optionId }: any) => {
    const isActive = activeSavedFilterReferences
        ? activeSavedFilterReferences.includes(savedfilter?.systemKey ? `system:${savedfilter.systemKey}` : `id:${savedfilter.id}`)
        : savedfilter?.systemKey
            ? activeSavedFilterReference === savedfilter.systemKey
            : String(activeSavedFilterReference) === String(savedfilter.id);

    return (
        <div className="solid-saved-filter-item" onMouseEnter={onMouseEnter}>
            <div className="solid-saved-filter-main-wrap">
                <SolidButton
                    variant="ghost"
                    className={`solid-saved-filter-main w-full ${isActive ? "is-active" : ""} ${isFocused ? "solid-search-overlay-option-active" : ""}`}
                    id={optionId}
                    role="option"
                    aria-selected={isFocused}
                    aria-label={`${savedfilter.name}${isActive ? ", applied" : ""}`}
                    onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        applySavedFilter(savedfilter);
                    }}
                    title={savedfilter?.description}
                >
                    <span className="solid-search-overlay-option-content">
                        <span className="solid-search-overlay-option-icon" aria-hidden="true">
                            <Bookmark size={15} />
                        </span>
                        <span className="solid-search-overlay-option-copy">
                            <span className="solid-search-overlay-option-title">{savedfilter.name}</span>
                            {savedfilter?.description && (
                                <span className="solid-search-overlay-option-description">{savedfilter.description}</span>
                            )}
                        </span>
                        {isActive && (
                            <span className="solid-search-overlay-option-check" aria-hidden="true">
                                <Check size={14} />
                            </span>
                        )}
                    </span>
                </SolidButton>
            </div>
            <div className="solid-saved-filter-actions">
                {savedfilter.isSeeded !== true && !savedfilter.systemKey &&
                    <>
                        <SolidButton
                            variant="outline"
                            className="solid-saved-filter-icon-btn"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                openSavedCustomFilter(savedfilter);
                            }}
                            aria-label={`Edit ${savedfilter.name}`}
                        >
                            <Pencil size={14} />
                        </SolidButton>
                        <SolidButton
                            variant="outline"
                            className="solid-saved-filter-icon-btn is-danger"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setSavedFilterTobeDeleted(savedfilter);
                                setIsDeleteSQDialogVisible(true);
                            }}
                            aria-label={`Delete ${savedfilter.name}`}
                        >
                            <Trash2 size={14} />
                        </SolidButton>
                    </>
                }

            </div>
        </div>
    )
}

const replacePlaceholders = (obj: any, searchValue: string): any => {
    if (typeof obj === 'string') {
        return obj.replace(/\{\{search\}\}/g, searchValue);
    }
    if (Array.isArray(obj)) {
        return obj.map(item => replacePlaceholders(item, searchValue));
    }
    if (obj && typeof obj === 'object') {
        const newObj: any = {};
        for (const key in obj) {
            newObj[key] = replacePlaceholders(obj[key], searchValue);
        }
        return newObj;
    }
    return obj;
};


const extractChips = (node: any): any[] => {
    if (!node) return [];

    // If node has $and
    if (node.$and && Array.isArray(node.$and)) {
        return node.$and.flatMap(extractChips);
    }

    // If node has $or
    if (node.$or && Array.isArray(node.$or)) {
        return node.$or.flatMap(extractChips);
    }

    // Leaf condition
    const field = Object.keys(node)[0];
    const operatorObj = node[field];

    // ✅ Normal case
    if (operatorObj?.$containsi) {
        return [{
            columnName: field,
            value: operatorObj.$containsi,
            columnDisplayName: field.charAt(0).toUpperCase() + field.slice(1),
            searchField: field,
            matchMode: "$containsi"
        }];
    }
    // ✅ Nested case (like city.name)
    else if (typeof operatorObj === "object") {
        const nestedField = Object.keys(operatorObj)[0];
        const nestedOperatorObj = operatorObj[nestedField];

        const operatorKey = nestedOperatorObj
            ? Object.keys(nestedOperatorObj).find(k => k.startsWith("$"))
            : null;

        if (operatorKey) {
            return [{
                columnName: field,
                value: nestedOperatorObj[operatorKey],
                columnDisplayName: field.charAt(0).toUpperCase() + field.slice(1),
                searchField: `${field}.${nestedField}`,
                matchMode: operatorKey
            }];
        }
    }

    return [];
};

const areFilterStateValuesEqual = (left: any, right: any) =>
    JSON.stringify(left ?? null) === JSON.stringify(right ?? null);



type RelationCache = Map<string, { label: string; value: number }>;



export const SolidGlobalSearchElement = forwardRef(({ viewData, viewType, handleApplyCustomFilter, showSaveFilterPopup, setShowSaveFilterPopup, filterPredicates, allowMultipleSavedFilters = false }: any, ref) => {
    const dispatch = useDispatch();
    type OverlayOption =
        | { id: string; kind: "field"; field: any }
        | { id: string; kind: "predefined"; predefined: any }
        | { id: string; kind: "saved"; saved: any }
        | { id: string; kind: "custom" }
        | { id: string; kind: "grouping" };
    const overlayInstanceId = useId();
    const overlayListboxId = `${overlayInstanceId}-search-options`;
    const getOverlayOptionId = (index: number) => `${overlayInstanceId}-search-option-${index}`;
    type ManagedChipItem = {
        id: string;
        type: "saved" | "search" | "predefined" | "custom" | "grouping";
        label: string;
        onRemove: () => void;
        onOpen?: () => void;
    };

    const defaultState: FilterRule[] = [
        {
            id: 1,
            type: FilterRuleType.RULE_GROUP,
            matchOperator: FilterOperator.OR,
            parentRule: null,
            children: [
                {
                    id: Date.now() + getRandomInt(1, 500),
                    type: FilterRuleType.RULE,
                    fieldName: null,
                    matchMode: null,
                    value: null,
                    parentRule: 1,
                    children: []
                },
                {
                    id: Date.now() + getRandomInt(1, 500),
                    type: FilterRuleType.RULE,
                    fieldName: null,
                    matchMode: null,
                    value: null,
                    parentRule: 1,
                    children: []
                }
            ]
        }
    ];

    const defaultAggregationRules: AggregationRule[] = [
        {
            id: 1,
            operator: "count",
            fieldName: "id",
            locked: true
        }
    ];

    const defaultGroupingRules: GroupingRule[] = [
        { id: 1, fieldName: null, dateGrouping: null }
    ];

    const [initialState, setInitialState] = useState(defaultState);
    const searchableEntityLabel =
        viewData?.data?.solidView?.displayName ||
        viewData?.data?.solidView?.model?.displayName ||
        "records";

    const chipsRef = useRef<HTMLDivElement | null | any>(null);

    // filterRules is used to maintian the ui of custom filter 
    // customFilter is used to maintian the transformed filter object of custom filter
    const [filterRules, setFilterRules] = useState<FilterRule[]>(initialState);
    const [customFilter, setCustomFilter] = useState<any | null>(null);

    const [fields, setFields] = useState<any[]>([]);
    const [searchableFields, setSearchableFields] = useState<any[]>([]);
    // The view the fields were last built for, so typed text is cleared only on a switch to another view.
    const lastViewKeyRef = useRef<string | null>(null);
    const [groupableFields, setGroupableFields] = useState<GroupableField[]>([]);

    const [groupingRules, setGroupingRules] = useState<GroupingRule[]>(defaultGroupingRules);
    const [aggregationRules, setAggregationRules] = useState<AggregationRule[]>(defaultAggregationRules);

    // used to show the list of predefined searches 
    const [predefinedSearches, setPredefinedSearches] = useState<PredefinedSearch[]>([]);

    // used to open / close the custom fitler popup 
    const [showGlobalSearchElement, setShowGlobalSearchElement] = useState<boolean>(false);

    // used to open / close the group fitler popup 
    const [showGroupFilterElement, setShowGroupFilterElement] = useState<boolean>(false);


    // searchChips maintain the ui to display searched query 
    // searchFilter maintain the transformed filter of the  searched query 
    const [searchChips, setSearchChips] = useState<{ columnName?: string; value: string }[]>([]);
    const [searchFilter, setSearchFilter] = useState<any | null>(null);

    // predefinedSearchChip maintain the ui to display predefined searches query 
    const [predefinedSearchChip, setPredefinedSearchChip] = useState<{ name: string; value: string } | null>(null);

    //  state to maintain the text typed in the search input box
    const [inputValue, setInputValue] = useState<string | null>("");
    const [focusedIndex, setFocusedIndex] = useState(-1);

    // flag to prevent un necessary re renders
    const [hasSearched, setHasSearched] = useState<boolean>(false);

    // currentSavedFilterData  is used to save the whole object of saved filter 
    const [currentSavedFilterData, setCurrentSavedFilterData] = useState<any>();
    const [currentSavedFilterQuery, setCurrentSavedFilterQuery] = useState<any>();
    const [currentSavedFilterVariables, setCurrentSavedFilterVariables] = useState<Record<string, any>>({});
    const [currentSavedFilterRules, setCurrentSavedFilterRules] = useState<any>();
    const [activeSavedFilters, setActiveSavedFilters] = useState<any[]>([]);
    const [editingSavedFilterKey, setEditingSavedFilterKey] = useState<string | null>(null);
    const [showSavedFilterComponent, setShowSavedFilterComponent] = useState<boolean>(false);
    const [chipOrder, setChipOrder] = useState<string[]>([]);


    const [savedFilterTobeDeleted, setSavedFilterTobeDeleted] = useState<any | null>(null);
    const [isDeleteSQDialogVisible, setIsDeleteSQDialogVisible] = useState<boolean>(false);
    const [savedFilterQueryString, setSavedFilterQueryString] = useState<string>();
    const [showOverlay, setShowOverlay] = useState(false);
    const overlayRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const [showChipManager, setShowChipManager] = useState(false);
    const chipManagerRef = useRef<HTMLDivElement | null>(null);
    const chipManagerTriggerRef = useRef<HTMLButtonElement | null>(null);
    const focusSearchInput = () => {
        requestAnimationFrame(() => {
            searchInputRef.current?.focus();
        });
    };

    useEffect(() => {
        if (focusedIndex >= 0 && showOverlay) {
            const activeElement = overlayRef.current?.querySelector(`.solid-search-overlay-option-active`);
            if (activeElement) {
                activeElement.scrollIntoView({
                    block: 'nearest',
                    inline: 'start'
                });
            }
        }
    }, [focusedIndex, showOverlay]);

    const { data: session, status } = useSession();
    const user = session?.user;

    const [refreshKey, setRefreshKey] = useState(0);

    const [predefinedSearchBaseFilter, setPredefinedSearchBaseFilter] = useState<any>(null);

    const [savedFilters, setSavedFilters] = useState<any[]>([]);
    const [savedFiltersLoaded, setSavedFiltersLoaded] = useState(false);
    const isDraftPublishWorkflowEnabled = viewData?.data?.solidView?.model?.draftPublishWorkflow === true;
    
    const workflowPublishedVersionsSavedFilter = useMemo(() => {
        if (!isDraftPublishWorkflowEnabled) return null;
        return {
            id: "system-published-versions",
            systemKey: "workflow-published-versions",
            name: "Published Versions",
            description: "Shows current published records, including records that are published but not latest.",
            isSeeded: true,
            filterQueryJson: JSON.stringify({
                isPublished: { $eq: true },
                isLatest: { $in: [true, false] },
            }),
        };
    }, [isDraftPublishWorkflowEnabled]);

    const allAvailableSavedFilters = useMemo(
        () => workflowPublishedVersionsSavedFilter
            ? [workflowPublishedVersionsSavedFilter, ...(savedFilters || [])]
            : (savedFilters || []),
        [workflowPublishedVersionsSavedFilter, savedFilters]
    );
    const availableSavedFilters = allAvailableSavedFilters;
    const selectableSavedFilters = useMemo(
        () => allAvailableSavedFilters.filter((filter: any) => {
            try {
                return getUnboundSavedFilterVariableNames(parseSavedFilterQueryJson(filter.filterQueryJson || "{}")).length === 0;
            } catch {
                return false;
            }
        }),
        [allAvailableSavedFilters]
    );

    const {
        useCreateSolidEntityMutation,
        useDeleteSolidEntityMutation,
        useGetSolidEntityByIdQuery,
        useUpdateSolidEntityMutation,
        useLazyGetSolidEntitiesQuery
    } = savedFiltersEntityApi;

    const [
        createEntity,
        { isSuccess: isEntityCreateSuccess, isError: isEntityCreateError, error: entityCreateError },
    ] = useCreateSolidEntityMutation();

    const [
        updateEntity,
        { isSuccess: isEntityUpdateSuceess, isError: isEntityUpdateError, error: entityUpdateError },
    ] = useUpdateSolidEntityMutation();

    const [
        deleteEntity,
        { isSuccess: isEntityDeleteSuceess, isError: isEntityDeleteError, error: entityDeleteError },
    ] = useDeleteSolidEntityMutation();

    const [triggerGetSolidEntities, { data: solidEntityListViewData, isLoading: isSavedFilterLoading, error }] = useLazyGetSolidEntitiesQuery();

    const [savedFilterFetchDataRefreshKey, setSavedFilterFetchDataRefreshKey] = useState(0);

    useEffect(() => {
        const fn = async () => {
            if (!viewData?.data?.solidView?.model?.id || !viewData?.data?.solidView?.id || !user?.id) {
                return;
            }
            setSavedFiltersLoaded(false)
            const filters = {
                $or: [
                    {
                        $and: [
                            { model: { $in: [viewData?.data?.solidView?.model?.id] } },
                            { view: { $in: [viewData?.solidView?.id] } },
                            { user: { $in: [user?.id] } },
                            { isPrivate: { $eq: true } }
                        ]
                    },
                    {
                        $and: [
                            { model: { $in: [viewData?.data?.solidView?.model?.id] } },
                            { view: { $in: [viewData?.solidView?.id] } },
                            { isPrivate: { $eq: false } }
                        ]
                    }

                ]
            }
            const queryData: any = {
                offset: 0,
                limit: 10,
                filters: filters,
                populate: ["model", "view", "user"],
                sort: ["id:desc"],
            };
            const queryString = qs.stringify(queryData, { encodeValuesOnly: true });
            setSavedFilterQueryString(queryString)
            const savedFilter = await triggerGetSolidEntities(queryString).unwrap();

            if (savedFilter) {
                // console.log("savedFilter", savedFilter);
                setSavedFilters(savedFilter?.records)
            }
            setSavedFiltersLoaded(true);
        }
        fn()
    }, [
        savedFilterFetchDataRefreshKey,
        viewData?.data?.solidView?.id,
        viewData?.data?.solidView?.model?.id,
        user?.id
    ])

    const getSavedFilterKey = (savedFilter: any) =>
        savedFilter?.systemKey ? `system:${savedFilter.systemKey}` : `id:${savedFilter?.id}`;

    const getSearchChipId = (columnName: string) => `search:${columnName}`;
    const getSavedFilterChipId = (savedFilter: any) => `saved-filter:${getSavedFilterKey(savedFilter)}`;

    const markAppliedChip = (chipId: string) => {
        setChipOrder((prev) => prev.includes(chipId) ? prev : [...prev, chipId]);
    };

    const getOrderedChipIds = (activeChipIds: string[], order: string[]) => {
        const uniqueActiveChipIds = Array.from(new Set(activeChipIds));
        return [
            ...uniqueActiveChipIds.filter((id) => !order.includes(id)),
            ...order.filter((id) => uniqueActiveChipIds.includes(id)),
        ];
    };

    const getPersistedSavedFilterItems = (queryObject: any): any[] => {
        if (!allowMultipleSavedFilters) return [];
        if (Array.isArray(queryObject?.saved_filter_items)) {
            return queryObject.saved_filter_items;
        }
        if (queryObject?.saved_filter_predicate) {
            return [{
                id: queryObject.saved_filter_id,
                systemKey: queryObject.saved_filter_system_key,
                name: queryObject.saved_filter_name || "Saved Filter",
                predicate: queryObject.saved_filter_predicate,
                variables: queryObject.saved_filter_variables || {},
            }];
        }
        return [];
    };

// Updates search, custom filter, grouping, aggregation, and UI state from a single shared filter source.
    const syncFilterUiStateFromSharedSource = useCallback(async (queryObject: any | null) => {
        const nextSearchFilter = queryObject?.search_predicate || null;
        const nextSearchChips = nextSearchFilter ? extractChips(nextSearchFilter) : [];
        const nextCustomFilter =
            queryObject?.custom_filter_predicate && Object.keys(queryObject.custom_filter_predicate).length !== 0
                ? queryObject.custom_filter_predicate
                : null;
        const nextPredefinedBaseFilter = queryObject?.predefined_search_predicate || null;
        const nextPredefinedSearchChip =
            nextPredefinedBaseFilter && queryObject?.predefined_search_chip
                ? queryObject.predefined_search_chip
                : null;
        const persistedSavedFilterItems = getPersistedSavedFilterItems(queryObject);
        const nextSavedFilterItems = allowMultipleSavedFilters
            ? persistedSavedFilterItems.map((item: any) => {
                const savedFilter = availableSavedFilters.find((candidate: any) =>
                    item?.systemKey
                        ? candidate?.systemKey === item.systemKey
                        : String(candidate?.id) === String(item?.id)
                );
                return {
                    data: savedFilter || {
                        id: item?.id,
                        systemKey: item?.systemKey,
                        name: item?.name || "Saved Filter",
                        filterQueryJson: JSON.stringify(item?.predicate || {}),
                    },
                    query: item?.predicate || {},
                    variables: item?.variables || {},
                };
            })
            : [];
        const nextSavedFilter = allowMultipleSavedFilters
            ? (nextSavedFilterItems.length > 0 ? { $or: nextSavedFilterItems.map((item: any) => item.query) } : null)
            : queryObject?.saved_filter_predicate || null;
        const nextSavedFilterVariables = queryObject?.saved_filter_variables ?? {};
        const nextSavedFilterData = allowMultipleSavedFilters
            ? (nextSavedFilterItems.length > 0 ? nextSavedFilterItems[nextSavedFilterItems.length - 1].data : null)
            : nextSavedFilter
            ? availableSavedFilters.find((savedFilter: any) => {
                if (queryObject?.saved_filter_system_key) {
                    return savedFilter?.systemKey === queryObject.saved_filter_system_key;
                }
                if (queryObject?.saved_filter_id) {
                    return String(savedFilter?.id) === String(queryObject.saved_filter_id);
                }
                return false;
            }) || {
                id: queryObject?.saved_filter_id,
                systemKey: queryObject?.saved_filter_system_key,
                name: queryObject?.saved_filter_name || 'Saved Filter',
                filterQueryJson: JSON.stringify(nextSavedFilter),
            }
            : null;

        setSearchFilter((prev: any) => areFilterStateValuesEqual(prev, nextSearchFilter) ? prev : nextSearchFilter);
        setSearchChips((prev) => areFilterStateValuesEqual(prev, nextSearchChips) ? prev : nextSearchChips);
        setCustomFilter((prev: any) => areFilterStateValuesEqual(prev, nextCustomFilter) ? prev : nextCustomFilter);
        setPredefinedSearchBaseFilter((prev: any) => areFilterStateValuesEqual(prev, nextPredefinedBaseFilter) ? prev : nextPredefinedBaseFilter);
        setPredefinedSearchChip((prev) => areFilterStateValuesEqual(prev, nextPredefinedSearchChip) ? prev : nextPredefinedSearchChip);
        setCurrentSavedFilterData((prev: any) => areFilterStateValuesEqual(prev, nextSavedFilterData) ? prev : nextSavedFilterData);
        setCurrentSavedFilterQuery((prev: any) => areFilterStateValuesEqual(prev, nextSavedFilter) ? prev : nextSavedFilter);
        setCurrentSavedFilterVariables((prev) => areFilterStateValuesEqual(prev, nextSavedFilterVariables) ? prev : nextSavedFilterVariables);
        setActiveSavedFilters((prev) => areFilterStateValuesEqual(prev, nextSavedFilterItems) ? prev : nextSavedFilterItems);

        if (nextCustomFilter && viewData?.data) {
            const rules: FilterRule = transformFiltersToRules(nextCustomFilter);
            const hydratedRules = await hydrateRelationRules([rules], viewData);
            setFilterRules((prev) => areFilterStateValuesEqual(prev, hydratedRules) ? prev : hydratedRules);
        } else {
            setFilterRules((prev) => areFilterStateValuesEqual(prev, initialState) ? prev : initialState);
        }

        const hasGroupingRules = queryObject?.grouping_rules?.some((rule: any) => rule.fieldName !== null);
        let nextGroupingRules: GroupingRule[] = [{ id: 1, fieldName: null, dateGrouping: null }];

        if (hasGroupingRules) {
            nextGroupingRules = queryObject.grouping_rules;
        } else {
            const layoutGroupBy = viewData?.data?.solidView?.layout?.attrs?.groupBy;
            if (Array.isArray(layoutGroupBy) && layoutGroupBy.length > 0) {
                nextGroupingRules = layoutGroupBy.map((groupStr: string, index: number) => {
                    const [fieldName, dateGrouping] = groupStr.split(":");
                    return {
                        id: Date.now() + index,
                        fieldName: fieldName || null,
                        dateGrouping: (dateGrouping as DateGroupingFormat) || null,
                    };
                });
            }
        }

        const nextAggregationRules =
            Array.isArray(queryObject?.aggregation_rules) && queryObject.aggregation_rules.length > 0
                ? queryObject.aggregation_rules
                : [{ id: 1, operator: "count", fieldName: "id", locked: true }];

        setGroupingRules((prev) => areFilterStateValuesEqual(prev, nextGroupingRules) ? prev : nextGroupingRules);
        setAggregationRules((prev) => areFilterStateValuesEqual(prev, nextAggregationRules) ? prev : nextAggregationRules);
        setChipOrder((prev) => Array.isArray(queryObject?.chip_order) && !areFilterStateValuesEqual(prev, queryObject.chip_order) ? queryObject.chip_order : prev);
    }, [allowMultipleSavedFilters, availableSavedFilters, initialState, viewData]);

    const resetAppliedFilters = ({ preserveGrouping = false }: { preserveGrouping?: boolean } = {}) => {
        setSearchChips([]);
        setSearchFilter(null);
        setFilterRules(initialState);
        setCustomFilter(null);
        setPredefinedSearchChip(null);
        setPredefinedSearchBaseFilter(null);
        setCurrentSavedFilterData(null);
        setCurrentSavedFilterQuery(null);
        setCurrentSavedFilterVariables({});
        setCurrentSavedFilterRules(null);
        setActiveSavedFilters([]);
        setEditingSavedFilterKey(null);
        setChipOrder([]);
        if (!preserveGrouping) {
            setGroupingRules(defaultGroupingRules);
            setAggregationRules(defaultAggregationRules);
        }
        setShowOverlay(false);
        setShowChipManager(false);
        setInputValue("");
        clearFilterObjectFromLocalStorage();

        setHasSearched(true);
        setRefreshKey((prev) => prev + 1);
    };

    useImperativeHandle(ref, () => ({
        clearFilter: () => {
            resetAppliedFilters();
        },
        getSavedFilters: () => availableSavedFilters.map((filter: any) => ({ ...filter })),
        applySavedFilterByName: (name: string, variables: Record<string, any> = {}) => {
            const savedFilter = allAvailableSavedFilters.find((filter: any) => filter?.name === name);
            if (!savedFilter) {
                return false;
            }

            return applySavedFilter(savedFilter, variables);
        },
        clearAppliedFilters: (options?: { preserveGrouping?: boolean }) => {
            resetAppliedFilters(options);
        },
        openGroupingDialog: () => {
            setShowOverlay(false);
            setShowGroupFilterElement(true);
        },
        openCustomFilterDialog: () => {
            setShowOverlay(false);
            setShowGlobalSearchElement(true);
        }
    }));

    useEffect(() => {
        if (!viewData?.data?.solidView?.id) return;
        void syncFilterUiStateFromSharedSource(getFilterObjectFromLocalStorage());
    }, [syncFilterUiStateFromSharedSource, viewData?.data?.solidView?.id]);

    useEffect(() => {
        const fn = async () => {
            if (savedFiltersLoaded) {
                const queryObject = getFilterObjectFromLocalStorage();
                await syncFilterUiStateFromSharedSource(queryObject);

                setRefreshKey((prev) => prev + 1)
                setHasSearched(true);
            }
        }
        fn()
    }, [availableSavedFilters, savedFiltersLoaded, syncFilterUiStateFromSharedSource, viewData?.data?.solidView?.id])

    useEffect(() => {
        const fn = async () => {
            if (filterPredicates !== undefined && filterPredicates !== null) {
                    // const formattedChips = filterPredicates.search_predicate?.$and.map((chip: any, key: any) => {
                    //     const chipKey = Object.keys(chip)[0]; // Get the key, e.g., "displayName"
                    //     const chipValue = chip[chipKey]?.$containsi; // Get the value of "$containsi"
                    //     const chipdata = {
                    //         columnName: chipKey,
                    //         value: chipValue
                    //     };
                    //     return chipdata
                    // }
                    // );
                    // setSearchChips(formattedChips);
                await syncFilterUiStateFromSharedSource(filterPredicates);
            }
        }
        fn()
    }, [filterPredicates, syncFilterUiStateFromSharedSource])

    useEffect(() => {
        if (viewData?.data?.solidFieldsMetadata) {
            const solidView = viewData?.data?.solidView;
            const viewKey = solidView?.id != null
                ? String(solidView.id)
                : `${solidView?.model?.singularName ?? ""}:${solidView?.type ?? ""}:${solidView?.name ?? ""}`;
            // Clear typed text only when switching to a different view. The first load of this view's
            // metadata (or a refetch of it) must keep whatever the user typed while it was loading.
            if (lastViewKeyRef.current !== null && lastViewKeyRef.current !== viewKey) {
                setInputValue("");
            }
            lastViewKeyRef.current = viewKey;
            let fieldsData = viewData?.data?.solidFieldsMetadata;
            // console.log(`fiels data while rendering solid global search element: `);
            // console.log(fieldsData);

            const layoutChildren = viewData?.data?.solidView?.layout?.children ?? [];
            const fieldElements = extractFields(layoutChildren);


            // Build one entry per layout column (not per field name), so multiple columns
            // sharing the same field name (e.g. several viewMetadata columns with different
            // searchFields/labels) each appear as a separate searchable option.
            const seenKeys = new Set<string>();
            const fieldsList: any[] = [];

            // First pass: one entry per unique field name (for non-searchable / filter use)
            Object.entries(fieldsData ?? {}).forEach(([key, value]: any) => {
                const viewFieldElement = fieldElements.find(
                    (f: any) => f?.attrs?.name === key
                );
                seenKeys.add(key);
                fieldsList.push({
                    name: viewFieldElement?.attrs?.label ?? value.displayName,
                    value: key,
                    type: value.type,
                    ormType: value.ormType,
                    matchMode: viewFieldElement?.attrs?.searchMatchMode,
                    searchField: viewFieldElement?.attrs?.searchField ?? null,
                    isSearchable: viewFieldElement?.attrs?.isSearchable ?? false,
                    relationType: value?.relationType ?? null,
                });
            });

            // Second pass: for any layout column that shares a field name but has a
            // distinct searchField, add it as an additional searchable entry.
            fieldElements.forEach((fieldElement: any) => {
                const key = fieldElement?.attrs?.name;
                const searchField = fieldElement?.attrs?.searchField;
                const isSearchable = fieldElement?.attrs?.isSearchable ?? false;
                if (!isSearchable || !searchField) return;
                // Already covered by the first pass entry for this key?
                const existingEntry = fieldsList.find(
                    (e: any) => e.value === key && e.searchField === searchField
                );
                if (existingEntry) return; // already in list
                const value: any = (fieldsData ?? {})[key];
                if (!value) return;
                fieldsList.push({
                    name: fieldElement?.attrs?.label ?? value.displayName,
                    value: key,
                    type: value.type,
                    ormType: value.ormType,
                    matchMode: fieldElement?.attrs?.searchMatchMode,
                    searchField: searchField,
                    isSearchable: true,
                    relationType: value?.relationType ?? null,
                });
            });

            const filterableFieldsList = fieldsList.filter((field: any) => {
                switch (field.type) {
                    case "mediaSingle":
                    case "mediaMultiple":
                        return false;
                    default:
                        return true;
                }
            });

            setFields(filterableFieldsList);

            const searchableFieldsList = fieldsList.filter((field: any) => {
                if (!field.isSearchable) return false;

                switch (field.type) {
                    case "relation":
                        // Only include relation if searchField is present
                        return !!field.searchField;
                    case "longText":
                    case "shortText":
                    case "selectionStatic":
                    case "selectionDynamic":
                        return true;
                    // case "selectionStatic":
                    case "computed":
                        return field.ormType === "varchar";
                    default:
                        return false;
                }
            });

            const groupableFieldsList = fieldsList.filter((field: any) => {
                switch (field.type) {
                    case "relation":
                        // Only include relation if searchField is present
                        if (field.relationType === "many-to-one")
                            return true;
                        return false;
                    case "longText":
                    case "shortText":
                    case "selectionStatic":
                    case "selectionDynamic":
                    case "int":
                    case "float":
                    case "boolean":
                    case "date":
                    case "datetime":
                        return true;
                    // case "selectionStatic":
                    case "computed":
                        return field.ormType === "varchar";
                    default:
                        return false;
                }
            });
            
            // Optionally map to a minimal structure if needed for UI
            let finalSearchableFieldsList: any = searchableFieldsList.map((field: any) => ({
                fieldName: field.value,
                displayName: field.name,
                searchField: field.searchField ?? "",
                matchMode: field.matchMode
            }));
            
            setSearchableFields(finalSearchableFieldsList);

            let finalGroupableFieldsList: any = groupableFieldsList.map((field: any) => ({
                fieldName: field.value,
                displayName: field.name,
                searchField: field.searchField ?? "",
                matchMode: field.matchMode,
                type: field.type,
                ormType: field.ormType,
                relationType: field.relationType,
                computedFieldValueType: field.computedFieldValueType
            }));

            setGroupableFields(finalGroupableFieldsList)

            const predefinedSearchesList = viewData?.data?.solidView?.layout?.attrs?.predefinedSearches || [];
            setPredefinedSearches(predefinedSearchesList);
        }
        // used to open the 
    }, [viewData])

    useEffect(() => {
        if (chipsRef.current) {
            const inputElement = chipsRef.current.querySelector("input");
            if (inputElement) {
                inputElement.addEventListener("input", (e: any) => {
                    setInputValue((e.target as HTMLInputElement).value);
                });
            }
        }
    }, []);


    const handleAddChip = (columnName?: string) => {
        if (inputValue?.trim()) {
            const fallbackField = searchableFields[0]; // guaranteed object
            if (!fallbackField) return;
            // Support comma-separated values: split, trim and add as separate chips
            const values = inputValue.split(",").map(v => v.trim()).filter(v => v !== "");
            const fieldName = columnName || fallbackField.fieldName;
            markAppliedChip(getSearchChipId(fieldName));
            const chipsToAdd = values.map(v => ({
                columnName: fieldName,
                value: v,
                columnDisplayName: fallbackField.displayName,
                searchField: fallbackField.searchField,
                matchMode: fallbackField.matchMode
            }));

            setSearchChips((prev) => [...prev, ...chipsToAdd]);
            setInputValue("");
            setHasSearched(true)
            setRefreshKey((prev) => prev + 1)

        }

    };

    const clearCustomFilter = () => {
        setFilterRules(initialState);
        setCustomFilter(null)
        // setPredefinedSearchChip(null)
        // setPredefinedSearchBaseFilter(null)
        setHasSearched(true)
        setRefreshKey((prev) => prev + 1)

    }


    const transformCustomFilterRules = (filterRules: any) => {
        const transformedFilter = transformRulesToFilters(filterRules[0], viewData);
        // If there's a predefined search, merge it with the new custom filter
        let finalCustomFilter = transformedFilter;
        // if (predefinedSearchChip && predefinedSearchBaseFilter) {
        //     // Combine predefined filter with new custom filter
        //     finalCustomFilter = {
        //         $and: [predefinedSearchBaseFilter, transformedFilter]
        //     };
        // }
        setCustomFilter(finalCustomFilter);
        markAppliedChip("custom-filter");
        setShowGlobalSearchElement(false);
        setHasSearched(true)
        setRefreshKey((prev) => prev + 1)
    }

    const transformSavedFilterRules = (filterRules: any) => {
        const transformedFilter = transformRulesToFilters(filterRules[0], viewData);

        // If there's a predefined search, merge it with the new custom filter
        let finalCustomFilter = transformedFilter;
        // if (predefinedSearchChip && predefinedSearchBaseFilter) {
        //     // Combine predefined filter with new custom filter
        //     finalCustomFilter = {
        //         $and: [predefinedSearchBaseFilter, transformedFilter]
        //     };
        // }
        setCurrentSavedFilterQuery(finalCustomFilter);
        if (allowMultipleSavedFilters && editingSavedFilterKey) {
            const nextItems = activeSavedFilters.map((item: any) =>
                getSavedFilterKey(item.data) === editingSavedFilterKey
                    ? { ...item, query: finalCustomFilter }
                    : item
            );
            setActiveSavedFilters(nextItems);
            persistActiveSavedFilters(nextItems);
        }
        setShowSavedFilterComponent(false);
        setHasSearched(true)
        setRefreshKey((prev) => prev + 1)


    }

    const applyGrouping = (groupingRules: GroupingRule[], aggregationRules: AggregationRule[]) => {
        setHasSearched(true)
        setShowGroupFilterElement(false);
        setGroupingRules(groupingRules);
        setAggregationRules(aggregationRules);
        if (groupingRules.some((rule) => rule.fieldName !== null)) {
            markAppliedChip("grouping-rules");
        }
        setRefreshKey((prev) => prev + 1)
    }

    const openCustomFilterDialog = () => {
        setShowOverlay(false);
        setShowGlobalSearchElement(true);
    };

    const openGroupingDialog = () => {
        setShowOverlay(false);
        setShowGroupFilterElement(true);
    };

    useEffect(() => {
        if (refreshKey > 0 && hasSearched) {

            const formattedChips = {
                $and: searchChips.map((chip: any) => ({
                    fieldName: chip.columnName,
                    matchMode: chip.matchMode,
                    value: [chip.value],
                    searchField: chip.searchField ?? "",
                }))
            };


            const finalSearchFilter = tranformSearchToFilters(formattedChips);
            setSearchFilter(finalSearchFilter);

            const finalSavedFilter: any = allowMultipleSavedFilters
                ? (activeSavedFilters.length > 0 ? { $or: activeSavedFilters.map((item: any) => item.query) } : null)
                : currentSavedFilterQuery;
            const finalPredefinedFilter = predefinedSearchBaseFilter

            const finalCustomFilter = customFilter
            const finalFilter = mergeAllDiffFilters(finalCustomFilter, finalSearchFilter, finalSavedFilter, finalPredefinedFilter, groupingRules, aggregationRules)
            finalFilter.predefined_search_chip =
                finalPredefinedFilter && predefinedSearchChip
                    ? predefinedSearchChip
                    : null;
            if (allowMultipleSavedFilters && activeSavedFilters.length > 0) {
                const resolvedItems = activeSavedFilters.map((item: any) => resolveSavedFilterVariables(item.query, user?.id, item.variables || {}));
                if (resolvedItems.some((item: any) => item.missingVariables.length > 0)) return;
                finalFilter.resolved_saved_filter_predicate = { $or: resolvedItems.map((item: any) => item.value) };
                finalFilter.saved_filter_variables = {};
                finalFilter.saved_filter_items = activeSavedFilters.map((item: any) => ({
                    id: item.data?.id ?? null,
                    systemKey: item.data?.systemKey ?? null,
                    name: item.data?.name ?? null,
                    predicate: item.query,
                    variables: item.variables || {},
                }));
            } else if (finalSavedFilter && Object.keys(finalSavedFilter).length > 0) {
                const resolved = resolveSavedFilterVariables(finalSavedFilter, user?.id, currentSavedFilterVariables);
                if (resolved.missingVariables.length > 0) return;
                finalFilter.resolved_saved_filter_predicate = resolved.value;
                finalFilter.saved_filter_variables = currentSavedFilterVariables;
            }
            if (!allowMultipleSavedFilters && currentSavedFilterData?.id) {
                finalFilter.saved_filter_id = currentSavedFilterData.id;
            }
            if (!allowMultipleSavedFilters && currentSavedFilterData?.systemKey) {
                finalFilter.saved_filter_system_key = currentSavedFilterData.systemKey;
            }
            if (!allowMultipleSavedFilters && currentSavedFilterData?.name) {
                finalFilter.saved_filter_name = currentSavedFilterData.name;
            }
            const activeChipIds = new Set<string>();
            activeSavedFilters.forEach((item: any) => {
                if (item?.data?.name) activeChipIds.add(getSavedFilterChipId(item.data));
            });
            if (!allowMultipleSavedFilters && currentSavedFilterData?.name) {
                activeChipIds.add(getSavedFilterChipId(currentSavedFilterData));
            }
            if (predefinedSearchChip?.name && predefinedSearchChip?.value) {
                activeChipIds.add("predefined-search");
            }
            if (customFilter && customRuleCount > 0) {
                activeChipIds.add("custom-filter");
            }
            if (groupingRules.some((rule) => rule.fieldName !== null)) {
                activeChipIds.add("grouping-rules");
            }
            searchChips.forEach((chip: any) => {
                if (chip?.columnName) activeChipIds.add(getSearchChipId(chip.columnName));
            });
            finalFilter.chip_order = getOrderedChipIds(Array.from(activeChipIds), chipOrder);
            handleApplyCustomFilter(finalFilter, true);
            setHasSearched(false)
            // }
        }
    }, [refreshKey]);


    // Handle predefined search selection

    const hasCustomFilterChanged = () => {
        if (!predefinedSearchChip || !customFilter || !predefinedSearchBaseFilter) {
            return false;
        }
        // Deep comparison to check if filter has changed
        return JSON.stringify(customFilter) !== JSON.stringify(predefinedSearchBaseFilter);
    };

    const openSavedCustomFilter = async (savedfilter: any) => {
        //Open custom filter popup 
        // setShowGlobalSearchElement(true);
        // // dont refetch the data yet
        // const customFilter = JSON.parse(savedfilter.filterQueryJson);
        // setCustomFilter(customFilter ? customFilter : null);
        // if (customFilter) {
        //     const formatedCustomChips: FilterRule = transformFiltersToRules(customFilter ? customFilter : null);
        //     setFilterRules(formatedCustomChips ? [formatedCustomChips] : initialState);
        // }


        if (!allowMultipleSavedFilters) {
            setSearchChips([]);
            setSearchFilter(null);
            setFilterRules(initialState);
            setCustomFilter(null)
            setPredefinedSearchChip(null);
            setPredefinedSearchBaseFilter(null);
        }

        if (savedfilter?.id) {
            const savedfilterId = savedfilter.id;
            setShowOverlay(false);
            setEditingSavedFilterKey(getSavedFilterKey(savedfilter));
            const currentSavedFilterData: any = availableSavedFilters.find((savedFilter: any) => savedFilter.id === savedfilterId);
            setCurrentSavedFilterData(currentSavedFilterData);
            if (currentSavedFilterData) {
                const filterJson = parseSavedFilterQueryJson(currentSavedFilterData?.filterQueryJson);
                if (filterJson) {
                    let finalSavedFilter = filterJson
                    setCurrentSavedFilterQuery(finalSavedFilter)
                    const rules: FilterRule = transformFiltersToRules(finalSavedFilter ? finalSavedFilter : null);
                    const hydratedRules = await hydrateRelationRules(
                        [rules],
                        viewData
                    );
                    setCurrentSavedFilterRules(hydratedRules ? hydratedRules : initialState);
                    setShowSavedFilterComponent(true)
                }
            }
        } else {
            console.error(ERROR_MESSAGES.SAVE_FILTER_UNDEFINED_NULL);
        }
    }

    const persistActiveSavedFilters = (items: any[]) => {
        const first = items[0];
        const persistedFilter = {
            ...(getFilterObjectFromLocalStorage() || {}),
            saved_filter_items: items.map((item) => ({
                id: item.data?.id ?? null,
                systemKey: item.data?.systemKey ?? null,
                name: item.data?.name ?? null,
                predicate: item.query,
                variables: item.variables || {},
            })),
            saved_filter_predicate: items.length > 0 ? (items.length === 1 ? first.query : { $or: items.map((item) => item.query) }) : null,
            saved_filter_variables: items.length === 1 ? (first.variables || {}) : {},
            saved_filter_id: items.length === 1 ? first.data?.id ?? null : null,
            saved_filter_system_key: items.length === 1 ? first.data?.systemKey ?? null : null,
            saved_filter_name: items.length === 1 ? first.data?.name ?? null : null,
        };
        delete persistedFilter.finalFullFilter;
        setFilterObjectToLocalStorage(persistedFilter);
    };

    const persistActiveSavedFilter = (savedFilter: any, filterJson: any, variables: Record<string, any>) => {
        if (allowMultipleSavedFilters) {
            persistActiveSavedFilters([{ data: savedFilter, query: filterJson, variables }]);
            return;
        }
        const persistedFilter = {
            ...(getFilterObjectFromLocalStorage() || {}),
            custom_filter_predicate: null,
            search_predicate: null,
            predefined_search_predicate: null,
            predefined_search_chip: null,
            saved_filter_predicate: filterJson,
            saved_filter_variables: variables,
            saved_filter_id: savedFilter?.id ?? null,
            saved_filter_system_key: savedFilter?.systemKey ?? null,
            saved_filter_name: savedFilter?.name ?? null,
            chip_order: [getSavedFilterChipId(savedFilter)],
        };
        delete persistedFilter.finalFullFilter;
        setFilterObjectToLocalStorage(persistedFilter);
    };

    const clearActiveSavedFilter = () => {
        setCurrentSavedFilterData(null);
        setCurrentSavedFilterQuery(null);
        setCurrentSavedFilterVariables({});
        setCurrentSavedFilterRules(null);
        setShowSavedFilterComponent(false);

        const persistedFilter = {
            ...(getFilterObjectFromLocalStorage() || {}),
            saved_filter_items: [],
            saved_filter_predicate: null,
            saved_filter_variables: {},
            saved_filter_id: null,
            saved_filter_system_key: null,
            saved_filter_name: null,
            chip_order: chipOrder.filter((id) => !id.startsWith("saved-filter:")),
        };
        delete persistedFilter.finalFullFilter;
        setFilterObjectToLocalStorage(persistedFilter);

        setHasSearched(true);
        setRefreshKey((prev) => prev + 1);
    };

    const deleteSavedFilter = async () => {
        if (!savedFilterTobeDeleted?.id) {
            setIsDeleteSQDialogVisible(false);
            setSavedFilterTobeDeleted(null);
            return;
        }

        try {
            await deleteEntity(savedFilterTobeDeleted?.id).unwrap();
            dispatch(showToast({
                severity: "success",
                summary: ERROR_MESSAGES.DELETED,
                detail: ERROR_MESSAGES.ENTITY_DELETE,
            }));

            if (allowMultipleSavedFilters) {
                const nextItems = activeSavedFilters.filter((item: any) => String(item.data?.id) !== String(savedFilterTobeDeleted?.id));
                setActiveSavedFilters(nextItems);
                if (String(savedFilterTobeDeleted?.id) === String(currentSavedFilterData?.id)) {
                    setCurrentSavedFilterData(null);
                    setCurrentSavedFilterQuery(null);
                    setCurrentSavedFilterVariables({});
                }
                persistActiveSavedFilters(nextItems);
                setHasSearched(true);
                setRefreshKey((prev) => prev + 1);
            } else if (String(savedFilterTobeDeleted?.id) === String(currentSavedFilterData?.id)) {
                removeSavedFilter();
            }
            setIsDeleteSQDialogVisible(false);
            setSavedFilterTobeDeleted(null);
            setTimeout(() => {
                setSavedFilterFetchDataRefreshKey(prev => prev + 1)
            }, 500)
        } catch (error: any) {
            const errorMessage = error?.data?.message || error?.data?.error || error?.message || ERROR_MESSAGES.SOMETHING_WRONG;
            dispatch(showToast({
                severity: "error",
                summary: ERROR_MESSAGES.DELETE_FAIELD,
                detail: errorMessage,
            }));
        }
    }
    const handleSaveFilter = async (formValues: any) => {
        setShowSaveFilterPopup(false)

        try {
            if (formValues.id) {
                const filterJson = currentSavedFilterQuery;
                const formData = new FormData();
                formData.append("name", formValues.name);
                formData.append("filterQueryJson", JSON.stringify(filterJson, null, 2));
                formData.append("modelId", viewData?.data?.solidView?.model?.id);
                formData.append("viewId", viewData?.data?.solidView?.id);
                formData.append("isPrivate", formValues.isPrivate);
                formData.append("userId", user?.id);

                await updateEntity({ id: +formValues.id, data: formData }).unwrap();
                dispatch(showToast({
                    severity: "success",
                    summary: ERROR_MESSAGES.SAVED_FILTER_UPDATED,
                    detail: ERROR_MESSAGES.SAVED_FILTER_UPDATED_SUCCESSFULLY,
                }));

                if (!allowMultipleSavedFilters) {
                    setSearchChips([]);
                    setSearchFilter(null);
                    setFilterRules(initialState);
                    setCustomFilter(null)
                    setPredefinedSearchChip(null);
                    setPredefinedSearchBaseFilter(null);
                }
                // Apply the rename immediately, both to the active filter and to
                // the cached list — otherwise the list still holds the pre-rename
                // entry, which wins the id-based lookup the next time saved-filter
                // state gets re-derived from it, reverting the name until a real
                // refetch lands (e.g. only after removing and reapplying).
                const savedFilterRecord = { id: formValues.id, name: formValues.name, isPrivate: formValues.isPrivate, filterQueryJson: JSON.stringify(filterJson, null, 2) };
                setSavedFilters((prev) => prev.map((f: any) => String(f?.id) === String(formValues.id) ? { ...f, ...savedFilterRecord } : f));
                setCurrentSavedFilterData(savedFilterRecord);
                setCurrentSavedFilterQuery(filterJson);
                if (allowMultipleSavedFilters) {
                    const nextItems = activeSavedFilters.map((item: any) =>
                        getSavedFilterKey(item.data) === getSavedFilterKey(savedFilterRecord)
                            ? { data: savedFilterRecord, query: filterJson, variables: currentSavedFilterVariables }
                            : item
                    );
                    setActiveSavedFilters(nextItems);
                    persistActiveSavedFilters(nextItems);
                } else {
                    persistActiveSavedFilter(savedFilterRecord, filterJson, currentSavedFilterVariables);
                }
                setHasSearched(true);
                setRefreshKey((prev) => prev + 1);
            } else {

                const filterJson = customFilter;
                const formData = new FormData();
                formData.append("name", formValues.name);
                formData.append("filterQueryJson", JSON.stringify(filterJson, null, 2));
                formData.append("modelId", viewData?.data?.solidView?.model?.id);
                formData.append("viewId", viewData?.data?.solidView?.id);
                formData.append("isPrivate", formValues.isPrivate);
                formData.append("userId", user?.id);
                const result = await createEntity(formData).unwrap();
                dispatch(showToast({
                    severity: "success",
                    summary: ERROR_MESSAGES.SAVED_FILTER_CREATED,
                    detail: ERROR_MESSAGES.SAVED_FILTER_CREATED_SUCCESSFULLY,
                }));

                setSearchChips([]);
                setSearchFilter(null);
                setFilterRules(initialState);
                setCustomFilter(null)
                setPredefinedSearchChip(null);
                setPredefinedSearchBaseFilter(null);
                // The custom filter just became this saved filter — apply it, and
                // seed the cached list with it, immediately (see rename branch above).
                // A newly created saved filter replaces any other active filters/saved
                // filters rather than joining them — only applying an existing saved
                // filter is additive when allowMultipleSavedFilters is on.
                const savedFilterRecord = { id: result.data.id, name: formValues.name, isPrivate: formValues.isPrivate, filterQueryJson: JSON.stringify(filterJson, null, 2) };
                setSavedFilters((prev) => [savedFilterRecord, ...prev]);
                setCurrentSavedFilterData(savedFilterRecord);
                setCurrentSavedFilterQuery(filterJson);
                setCurrentSavedFilterVariables({});
                if (allowMultipleSavedFilters) {
                    const nextItems = [{ data: savedFilterRecord, query: filterJson, variables: {} }];
                    setActiveSavedFilters(nextItems);
                    persistActiveSavedFilters(nextItems);
                } else {
                    persistActiveSavedFilter(savedFilterRecord, filterJson, {});
                }
                setHasSearched(true);
                setRefreshKey((prev) => prev + 1);
            }
        } catch (error: any) {
            const errorMessage = error?.data?.message || error?.data?.error || error?.message || ERROR_MESSAGES.SOMETHING_WRONG;
            dispatch(showToast({
                severity: "error",
                summary: ERROR_MESSAGES.ERROR,
                detail: errorMessage,
            }));
        }
    }



    useEffect(() => {
        // Explicitly type the event as a MouseEvent
        function handleClickOutside(event: MouseEvent) {
            if (overlayRef.current && !overlayRef.current.contains(event.target as Node)) {
                setShowOverlay(false);
            }
        }
        if (showOverlay) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [showOverlay]);

    useEffect(() => {
        function handleChipManagerClickOutside(event: MouseEvent) {
            const targetNode = event.target as Node;
            if (chipManagerRef.current?.contains(targetNode)) return;
            if (chipManagerTriggerRef.current?.contains(targetNode)) return;
            setShowChipManager(false);
        }

        if (showChipManager) {
            document.addEventListener("mousedown", handleChipManagerClickOutside);
        }

        return () => {
            document.removeEventListener("mousedown", handleChipManagerClickOutside);
        };
    }, [showChipManager]);

    const CustomChip = () => {
        // console.log("customFilter", customFilter);
        const ruleCount =
            customFilter?.$or?.length ??
            customFilter?.$and?.length ??
            Object.keys(customFilter || {}).length;

        return (
            <li>
                <div className="custom-filter-chip-type">
                    <div className="flex items-center gap-2 text-base">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"
                            onClick={() => {
                                setShowGlobalSearchElement(true)
                            }
                            }>
                            <rect width="20" height="20" rx="4" fill="var(--primary-color, var(--primary))" />
                            <path d="M8.66667 15V13.3333H11.3333V15H8.66667ZM6 10.8333V9.16667H14V10.8333H6ZM4 6.66667V5H16V6.66667H4Z"
                                fill="white" />
                        </svg>
                        <span><strong>{ruleCount}</strong> rules applied</span>
                    </div>

                    {/* button to clear filter */}
                    <button type="button" onClick={clearCustomFilter} style={{ cursor: "pointer" }} className="ml-1">
                        <X size={14} />
                    </button>
                </div>
            </li>
        )
    };


    //saved filter related code start

    const applySavedFilter = (savedfilter: any, variables: Record<string, any> = {}) => {
        if (!savedfilter?.id && !savedfilter?.systemKey) {
            console.error(ERROR_MESSAGES.SAVE_FILTER_UNDEFINED_NULL);
            return false;
        }

        let filterJson: any;
        try {
            filterJson = parseSavedFilterQueryJson(savedfilter?.filterQueryJson);
        } catch {
            console.error(ERROR_MESSAGES.SAVE_FILTER_UNDEFINED_NULL);
            return false;
        }

        const resolved = resolveSavedFilterVariables(filterJson, user?.id, variables);
        if (resolved.missingVariables.length > 0) {
            console.error(`Unable to apply saved filter '${savedfilter?.name}': missing variables ${resolved.missingVariables.join(", ")}`);
            return false;
        }

        if (allowMultipleSavedFilters) {
            const key = getSavedFilterKey(savedfilter);
            const nextItem = { data: savedfilter, query: filterJson, variables };
            const existingItem = activeSavedFilters.find((item: any) => getSavedFilterKey(item.data) === key);
            markAppliedChip(getSavedFilterChipId(savedfilter));
            if (existingItem && areFilterStateValuesEqual(existingItem.query, filterJson) && areFilterStateValuesEqual(existingItem.variables, variables)) {
                return true;
            }
            const nextItems = existingItem
                ? activeSavedFilters.map((item: any) => getSavedFilterKey(item.data) === key ? nextItem : item)
                : [...activeSavedFilters, nextItem];
            setActiveSavedFilters(nextItems);
            setCurrentSavedFilterData(savedfilter);
            setCurrentSavedFilterQuery(filterJson);
            setCurrentSavedFilterVariables(variables);
            setEditingSavedFilterKey(null);
            persistActiveSavedFilters(nextItems);
            setShowOverlay(false);
            setHasSearched(true);
            setRefreshKey((prev) => prev + 1);
            return true;
        }

        // Applying the already-active filter must be a no-op. This is important
        // for lifecycle extensions: applying a filter causes a new list load,
        // which invokes onBeforeListDataLoad/onListLoad again.
        const sameSavedFilterReference =
            (currentSavedFilterData?.id != null &&
                savedfilter?.id != null &&
                areFilterStateValuesEqual(currentSavedFilterData.id, savedfilter.id)) ||
            (currentSavedFilterData?.systemKey != null &&
                savedfilter?.systemKey != null &&
                areFilterStateValuesEqual(currentSavedFilterData.systemKey, savedfilter.systemKey));
        const sameSavedFilter =
            sameSavedFilterReference &&
            areFilterStateValuesEqual(currentSavedFilterQuery, filterJson) &&
            areFilterStateValuesEqual(currentSavedFilterVariables, variables);

        if (sameSavedFilter) {
            return true;
        }

        setSearchChips([]);
        setSearchFilter(null);
        setFilterRules(initialState);
        setCustomFilter(null)
        setPredefinedSearchChip(null);
        setPredefinedSearchBaseFilter(null);
        setCurrentSavedFilterData(savedfilter);
        setCurrentSavedFilterQuery(filterJson);
        setCurrentSavedFilterVariables(variables);
        setChipOrder([getSavedFilterChipId(savedfilter)]);
        persistActiveSavedFilter(savedfilter, filterJson, variables);
        setShowOverlay(false);
        setHasSearched(true);
        setRefreshKey((prev) => prev + 1);
        return true;
    }

    const removeSavedFilter = () => {
        if (allowMultipleSavedFilters) {
            const key = getSavedFilterKey(currentSavedFilterData);
            const nextItems = activeSavedFilters.filter((item: any) => getSavedFilterKey(item.data) !== key);
            setActiveSavedFilters(nextItems);
            setCurrentSavedFilterData(null);
            setCurrentSavedFilterQuery(null);
            setCurrentSavedFilterVariables({});
            setEditingSavedFilterKey(null);
            persistActiveSavedFilters(nextItems);
            setHasSearched(true);
            setRefreshKey((prev) => prev + 1);
            return;
        }
        clearActiveSavedFilter();
    }

    const SavedFiltersChip = () => {

        return (
            <li>
                <div className="custom-filter-chip-type">
                    <div className="flex items-center gap-2 text-base">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"
                            onClick={() => {
                                const fn = async () => {
                                    if (currentSavedFilterQuery) {
                                        const rules: FilterRule = transformFiltersToRules(currentSavedFilterQuery ? currentSavedFilterQuery : null);
                                        const hydratedRules = await hydrateRelationRules(
                                            [rules],
                                            viewData
                                        );
                                        setCurrentSavedFilterRules(hydratedRules ? hydratedRules : initialState);
                                        setShowSavedFilterComponent(true)
                                    }
                                }
                                fn()
                            }
                            }
                        >
                            <rect width="20" height="20" rx="4" fill="var(--primary-color, var(--primary))" />
                            <path d="M8.66667 15V13.3333H11.3333V15H8.66667ZM6 10.8333V9.16667H14V10.8333H6ZM4 6.66667V5H16V6.66667H4Z"
                                fill="white" />
                        </svg>
                        <span><strong>{currentSavedFilterData?.name}</strong></span>
                    </div>

                    {/* button to clear filter */}
                    <button type="button" onClick={removeSavedFilter} style={{ cursor: "pointer" }} className="ml-1">
                        <X size={14} />
                    </button>
                </div>
            </li>
        )
    };

    const removeGrouping = () => {
        setGroupingRules(defaultGroupingRules);
        setAggregationRules(defaultAggregationRules);
        setHasSearched(true);
        setRefreshKey((prev) => prev + 1)
    }

    const GroupingChip = () => {
        return (
            <li className="solid-global-search-chip">
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2">
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"

                            onClick={() => setShowGroupFilterElement(true)}
                        >
                            <rect width="20" height="20" rx="4" fill="var(--primary-color, var(--primary))" />
                            <path d="M8.66667 15V13.3333H11.3333V15H8.66667ZM6 10.8333V9.16667H14V10.8333H6ZM4 6.66667V5H16V6.66667H4Z"
                                fill="white" />
                        </svg>
                        <span><strong>{groupingRules.length}</strong> Grouping rules applied</span>
                    </div>

                    {/* button to clear filter */}
                    <button type="button" onClick={removeGrouping} style={{ cursor: "pointer" }} className="ml-1">
                        <X size={14} />
                    </button>
                </div>
            </li>
        )
    };




    //saved filter related code end


    // search related code start

    const handleRemoveChipGroup = (columnName: string) => {
        const updatedChips = searchChips.filter(chip => chip.columnName !== columnName);
        setSearchChips(updatedChips);
        setHasSearched(true);
        setRefreshKey((prev) => prev + 1)

    };

    const groupedSearchChips = searchChips.reduce((acc: Record<string, string[]>, chip) => {
        const key = chip.columnName;
        if (!key) return acc; // skip if undefined

        if (!acc[key]) {
            acc[key] = [];
        }
        acc[key].push(chip.value);
        return acc;
    }, {});

    const customRuleCount =
        customFilter?.$or?.length ??
        customFilter?.$and?.length ??
        Object.keys(customFilter || {}).length;

    const managedChipItems = useMemo<ManagedChipItem[]>(() => {
        const items: ManagedChipItem[] = [];

        const savedItems = allowMultipleSavedFilters
            ? activeSavedFilters
            : (currentSavedFilterData?.name ? [{ data: currentSavedFilterData }] : []);
        savedItems.forEach((item: any) => {
            if (item.data?.name) {
                items.push({
                    id: `saved-filter:${getSavedFilterKey(item.data)}`,
                    type: "saved",
                    label: `Saved: ${item.data.name}`,
                    onRemove: () => {
                        if (!allowMultipleSavedFilters) {
                            removeSavedFilter();
                            return;
                        }
                        const nextItems = activeSavedFilters.filter((active: any) => getSavedFilterKey(active.data) !== getSavedFilterKey(item.data));
                        setActiveSavedFilters(nextItems);
                        if (getSavedFilterKey(currentSavedFilterData) === getSavedFilterKey(item.data)) {
                            setCurrentSavedFilterData(null);
                            setCurrentSavedFilterQuery(null);
                            setCurrentSavedFilterVariables({});
                        }
                        persistActiveSavedFilters(nextItems);
                        setHasSearched(true);
                        setRefreshKey((prev) => prev + 1);
                    },
                    ...(allowMultipleSavedFilters ? { onOpen: () => openSavedCustomFilter(item.data) } : {}),
                });
            }
        });

        if (predefinedSearchChip?.name && predefinedSearchChip?.value) {
            items.push({
                id: "predefined-search",
                type: "predefined",
                label: `Predefined: ${predefinedSearchChip.name} (${predefinedSearchChip.value})`,
                onRemove: () => removePredefinedSearchChip(),
            });
        }

        if (customFilter && customRuleCount > 0) {
            items.push({
                id: "custom-filter",
                type: "custom",
                label: `${customRuleCount} custom rules applied`,
                onRemove: () => clearCustomFilter(),
                onOpen: () => setShowGlobalSearchElement(true)
            });
        }

        if (groupingRules.length > 0 && groupingRules.some((r) => r.fieldName !== null)) {
            items.push({
                id: "grouping-rules",
                type: "grouping",
                label: `${groupingRules.length} grouping rules applied`,
                onRemove: () => removeGrouping(),
                onOpen: () => setShowGroupFilterElement(true)

            });
        }

        Object.entries(groupedSearchChips).forEach(([column, values]) => {
            const fieldMeta = searchableFields.find((field) => field.fieldName === column);
            const columnDisplayName = fieldMeta?.displayName || column;
            items.push({
                id: `search:${column}`,
                type: "search",
                label: `${columnDisplayName}: ${values.join(" or ")}`,
                onRemove: () => handleRemoveChipGroup(column),
            });
        });

        const orderedChipIds = getOrderedChipIds(items.map((item) => item.id), chipOrder);

        return items
            .map((item, index) => ({ item, index }))
            .sort((a, b) => {
                const orderA = orderedChipIds.indexOf(a.item.id);
                const orderB = orderedChipIds.indexOf(b.item.id);
                if (orderA !== -1 && orderB !== -1 && orderA !== orderB) return orderA - orderB;
                if (orderA !== -1 && orderB === -1) return -1;
                if (orderA === -1 && orderB !== -1) return 1;
                return a.index - b.index;
            })
            .map(({ item }) => item);
    }, [
        currentSavedFilterData,
        activeSavedFilters,
        allowMultipleSavedFilters,
        predefinedSearchChip,
        customFilter,
        customRuleCount,
        groupingRules,
        groupedSearchChips,
        searchableFields,
        chipOrder,
    ]);

    const MAX_VISIBLE_CHIPS = 3;
    const visibleChipItems = managedChipItems.slice(0, MAX_VISIBLE_CHIPS);
    const hiddenChipItems = managedChipItems.slice(MAX_VISIBLE_CHIPS);
    const hiddenChipCount = hiddenChipItems.length;

    const handleManagedChipOpen = (chip: ManagedChipItem) => {
        if (!chip.onOpen) return;
        chip.onOpen();
    };

    const clearAllAppliedChips = () => {
        if (managedChipItems.length === 0) return;
        resetAppliedFilters();
    };

    useEffect(() => {
        if (managedChipItems.length === 0 && showChipManager) {
            setShowChipManager(false);
        }
    }, [managedChipItems.length, showChipManager]);


    const overlayOptions = useMemo<OverlayOption[]>(() => {
        const currentValue = inputValue?.trim() || "";
        const fields: OverlayOption[] = currentValue
            ? searchableFields.map((field: any) => ({
                id: `field:${field.fieldName}`,
                kind: "field" as const,
                field
            }))
            : [];
        const predefined: OverlayOption[] =
            currentValue && predefinedSearches?.length
                ? predefinedSearches.map((p: any, idx: number) => ({
                    id: `predefined:${p.name || idx}`,
                    kind: "predefined" as const,
                    predefined: p,
                }))
                : [];
        const saved: OverlayOption[] = (selectableSavedFilters || []).map((s: any) => ({
            id: `saved:${s.id}`,
            kind: "saved" as const,
            saved: s,
        }));
        const custom: OverlayOption[] = [{
            id: "footer:custom",
            kind: "custom" as const,
        }];
        const grouping: OverlayOption[] =
            viewType === "tree"
                ? [{
                    id: "footer:grouping",
                    kind: "grouping" as const,
                }]
                : [];

        return [...predefined, ...fields, ...saved, ...custom, ...grouping];
    }, [inputValue, searchableFields, predefinedSearches, selectableSavedFilters, viewType]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        const currentValue = inputValue?.trim() || "";

        const applyFieldOption = (value: any) => {
            const trimmed = inputValue?.trim();
            if (!trimmed) return;
            const values = trimmed.split(",").map((v) => v.trim()).filter((v) => v !== "");
            markAppliedChip(getSearchChipId(value.fieldName));
            const chipsToAdd = values.map(v => ({
                columnName: value.fieldName,
                value: v,
                columnDisplayName: value.displayName,
                searchField: value.searchField,
                matchMode: value.matchMode
            }));
            setSearchChips((prev) => [...prev, ...chipsToAdd]);
            setInputValue("");
            setHasSearched(true);
            setRefreshKey((prev) => prev + 1);
            setShowOverlay(false);
        };

        if (e.key === "Escape") {
            e.preventDefault();
            setShowOverlay(false);
            return;
        }

        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && overlayOptions.length > 0) {
            e.preventDefault();
            setShowOverlay(true);
            const nextIndex =
                e.key === "ArrowDown"
                    ? (focusedIndex + 1) % overlayOptions.length
                    : (focusedIndex <= 0 ? overlayOptions.length - 1 : focusedIndex - 1);
            setFocusedIndex(nextIndex);
            return;
        }

        if ((e.key === "Home" || e.key === "End") && showOverlay && overlayOptions.length > 0) {
            e.preventDefault();
            setFocusedIndex(e.key === "Home" ? 0 : overlayOptions.length - 1);
            return;
        }

        if (e.key === "Enter") {
            if (currentValue || focusedIndex >= 0) {
                e.preventDefault();
                const activeOption = overlayOptions[focusedIndex] || (currentValue
                    ? overlayOptions.find((option) => option.kind === "field" || option.kind === "predefined")
                    : null);

                if (activeOption?.kind === "field") {
                    applyFieldOption(activeOption.field);
                } else if (activeOption?.kind === "predefined") {
                    handlePredefinedSearch(activeOption.predefined);
                } else if (activeOption?.kind === "saved") {
                    applySavedFilter(activeOption.saved);
                } else if (activeOption?.kind === "custom") {
                    openCustomFilterDialog();
                } else if (activeOption?.kind === "grouping") {
                    openGroupingDialog();
                } else if (currentValue) {
                    handleAddChip();
                    setShowOverlay(false);
                }
            }
        } else if (e.key === "Backspace" && inputValue === "") {
            if (searchChips.length > 0) {
                setSearchChips((prev) => prev.slice(0, -1));
            } else if (customFilter) {
                setCustomFilter(null);
                setFilterRules(initialState);
            } else if (predefinedSearchChip) {
                setPredefinedSearchChip(null);
                setPredefinedSearchBaseFilter(null);
            } else if (currentSavedFilterData) {
                removeSavedFilter();
            }
            setHasSearched(true);
            setRefreshKey((prev) => prev + 1);
        }
    };

    useEffect(() => {
        if (!showOverlay) {
            setFocusedIndex(-1);
        }
    }, [showOverlay]);

    const SearchChip = () => (
        <>
            {Object.entries(groupedSearchChips).map(([column, values]) => {
                const fieldMeta = searchableFields.find(f => f.fieldName === column);
                const columnDisplayName = fieldMeta?.displayName || column;

                return (
                    <li key={column}>
                        <div className="search-filter-chip-type">
                            <div>{columnDisplayName}</div>
                            {values.map((value, index) => (
                                <React.Fragment>
                                    {/* displayname */}
                                    <span key={index} className="custom-chip-value">{value}
                                    </span>
                                    {index < values.length - 1 &&
                                        <span className="custom-chip-or">or</span>
                                    }
                                </React.Fragment>
                            ))}
                            {/* button to clear filter */}
                            <button type="button" className="ml-1" style={{ cursor: "pointer" }} onClick={() => handleRemoveChipGroup(column)}>
                                <X size={14} />
                            </button>
                        </div>
                    </li>
                )
            })}
        </>
    );

    // search related code end


    // predefinedfilter related code start

    const handlePredefinedSearch = (predefinedSearch: any) => {
        if (!inputValue?.trim()) return;

        if (!predefinedSearch?.filters) {
            console.error('Invalid predefined search: missing filters', predefinedSearch);
            return;
        }

        try {
            // Replace {{ search }} placeholders with actual search value
            const processedFilter = replacePlaceholders(predefinedSearch.filters, inputValue.trim());

            // Clear all existing filters and searches
            // setSearchChips([]);
            // setSearchFilter(null);
            // setFilterRules(initialState);
            // setCustomFilter(null)
            // removeSavedFilter();
            // Set the predefined search chip
            setPredefinedSearchChip({
                name: predefinedSearch.name,
                value: inputValue.trim()
            });
            markAppliedChip("predefined-search");

            setPredefinedSearchBaseFilter(processedFilter);

            // Apply the predefined search filter as custom filter
            // setCustomFilter(processedFilter);

            // Clear input and close overlay
            setInputValue("");
            setShowOverlay(false);
            setHasSearched(true);
            setRefreshKey((prev) => prev + 1)
        } catch (error) {
            console.error('Error applying predefined search:', error);
            // Optionally show user-friendly error message
        }
    };


    const removePredefinedSearchChip = () => {
        setPredefinedSearchChip(null);
        setPredefinedSearchBaseFilter(null)
        setHasSearched(true);
        setRefreshKey((prev) => prev + 1)
    };

    const PredefinedSearchChip = () => (
        <li>
            <div className="search-filter-chip-type">
                <div className="flex items-center gap-2">
                    <strong>{predefinedSearchChip?.name}:</strong>
                    <span className="custom-chip-value">{predefinedSearchChip?.value}</span>
                </div>
                {/* button to clear filter */}
                <button type="button" className="ml-1" style={{ cursor: "pointer" }} onClick={removePredefinedSearchChip}>
                    <X size={14} />
                </button>
            </div>
        </li>
    );

    // predefinedfilter related code end

    return (
        <>
            <div className="relative flex justify-center solid-custom-filter-wrapper">
                <div className="solid-global-search-element">
                    <ul className="solid-global-search-chip-list">
                        {visibleChipItems.map((chip) => (
                            <li key={chip.id}>
                                <div className={`search-filter-chip-type solid-chip-pill solid-chip-tone-${chip.type}`}>
                                    {chip.onOpen ? (
                                        <button
                                            type="button"
                                            className="solid-chip-label-button"
                                            title={chip.label}
                                            aria-label={`Open ${chip.label}`}
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => handleManagedChipOpen(chip)}
                                        >
                                            <span className="custom-chip-value solid-chip-pill-label" title={chip.label}>
                                                {chip.label}
                                            </span>
                                        </button>
                                    ) : (
                                        <span className="custom-chip-value solid-chip-pill-label" title={chip.label}>
                                            {chip.label}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        className="solid-chip-pill-remove"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={chip.onRemove}
                                        aria-label={`Remove ${chip.label}`}
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            </li>
                        ))}
                        {hiddenChipCount > 0 && (
                            <li>
                                <button
                                    type="button"
                                    ref={chipManagerTriggerRef}
                                    className="solid-chip-manage-trigger"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => setShowChipManager((prev) => !prev)}
                                >
                                    +{hiddenChipCount} more
                                </button>
                            </li>
                        )}
                        {/* {managedChipItems.length > 0 && hiddenChipCount === 0 && (
                            <li>
                                <button
                                    type="button"
                                    ref={chipManagerTriggerRef}
                                    className="solid-chip-manage-trigger solid-chip-manage-trigger-secondary"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => setShowChipManager((prev) => !prev)}
                                >
                                    Manage
                                </button>
                            </li>
                        )} */}
                        <li ref={chipsRef} className="solid-global-search-input-item">
                            <div className="relative solid-global-search-element-wrapper">
                                <SolidInput
                                    ref={searchInputRef}
                                    className="solid-global-search-input"
                                    value={inputValue || ""}
                                    placeholder="Search…"
                                    role="combobox"
                                    aria-label="Search and filter"
                                    aria-autocomplete="list"
                                    aria-expanded={showOverlay}
                                    aria-controls={showOverlay ? overlayListboxId : undefined}
                                    aria-activedescendant={showOverlay && focusedIndex >= 0 ? getOverlayOptionId(focusedIndex) : undefined}
                                    onChange={(e) => {
                                        setInputValue(e.target.value);
                                        setShowChipManager(false);
                                        setShowOverlay(true);
                                        setFocusedIndex(-1);
                                    }}
                                    onFocus={() => {
                                        setShowChipManager(false);
                                        if (inputValue?.trim()) setShowOverlay(true);
                                    }}
                                    onBlur={() => {
                                        // Delay so you can click buttons inside overlay
                                        setTimeout(() => setShowOverlay(false), 150);
                                    }}

                                    onKeyDown={handleKeyDown}
                                />
                                <SolidButton
                                    variant="outline"
                                    onMouseDown={(e) => {
                                        // Preserve input focus so overlay keyboard navigation continues to work.
                                        e.preventDefault();
                                    }}
                                    onClick={() => {
                                        setShowChipManager(false);
                                        setShowOverlay(true);
                                        focusSearchInput();
                                    }}
                                    className="custom-filter-button solid-global-search-trigger"
                                    aria-label="Open search options"
                                >
                                    <Search size={14} />
                                </SolidButton>
                            </div>
                        </li>
                    </ul>
                </div>

                {/* {showChipManager && managedChipItems.length > 0 && (
                    <div ref={chipManagerRef} className="absolute z-5 solid-chip-manager-panel">
                        <div className="solid-chip-manager-header">
                            <div className="solid-chip-manager-title">Applied chips ({managedChipItems.length})</div>
                            <button type="button" className="solid-chip-manager-clear-btn" onClick={clearAllAppliedChips}>
                                Clear all
                            </button>
                        </div>
                        <div className="solid-chip-manager-body">
                            {managedChipItems.map((chip) => (
                                <div key={`manage-${chip.id}`} className={`solid-chip-manager-item solid-chip-tone-${chip.type}`} onClick={() => {
                                    if (chip.id == "custom-filter" || chip.id == "grouping-rules") {
                                        if(chip.onOpen){
                                            chip.onOpen()
                                        }
                                    }
                                }
                                }>
                                    <span className="solid-chip-manager-item-label" title={chip.label}>
                                        {chip.label}
                                    </span>
                                    <button
                                        type="button"
                                        className="solid-chip-manager-item-remove"
                                        onClick={chip.onRemove}
                                        aria-label={`Remove ${chip.label}`}
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )} */}

                {showOverlay && (
                    <div
                        ref={overlayRef}
                        id={overlayListboxId}
                        role="listbox"
                        aria-label="Search and filter options"
                        className="solid-search-overlay-panel"
                    >
                        <div className="solid-search-overlay-scroll">
                            {inputValue ? (
                                <>
                                    {predefinedSearches && predefinedSearches.length > 0 && (
                                        <>
                                            <div className="solid-search-overlay-section solid-search-overlay-section--predefined">
                                                <h6 className="my-1 solid-search-overlay-heading solid-search-overlay-section-title solid-search-overlay-heading-with-icon">
                                                    <Sparkles size={14} />
                                                    <span>Suggested searches</span>
                                                    <span className="solid-search-overlay-section-count">{predefinedSearches.length}</span>
                                                </h6>
                                                {predefinedSearches.map((predefinedSearch: any, index: number) => {
                                                    const optionIndex = overlayOptions.findIndex((option) => option.id === `predefined:${predefinedSearch.name || index}`);
                                                    return (
                                                        <SolidButton
                                                            key={index}
                                                            id={getOverlayOptionId(optionIndex)}
                                                            role="option"
                                                            aria-selected={focusedIndex === optionIndex}
                                                            variant="ghost"
                                                            className={`text-color solid-search-overlay-option ${focusedIndex === optionIndex ? "solid-search-overlay-option-active" : ""}`}
                                                            onMouseDown={(e) => {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                            }}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handlePredefinedSearch(predefinedSearch);
                                                            }}
                                                            onMouseEnter={() => setFocusedIndex(optionIndex)}
                                                        >
                                                            <span className="solid-search-overlay-option-content">
                                                                <span className="solid-search-overlay-option-icon" aria-hidden="true">
                                                                    <Sparkles size={15} />
                                                                </span>
                                                                <span className="solid-search-overlay-option-copy">
                                                                    <span className="solid-search-overlay-option-title">{predefinedSearch.name}</span>
                                                                    <span className="solid-search-overlay-option-description">
                                                                        Search for “{inputValue}”{predefinedSearch.description ? ` — ${predefinedSearch.description}` : ""}
                                                                    </span>
                                                                </span>
                                                            </span>
                                                        </SolidButton>
                                                    );
                                                })}
                                            </div>
                                            <hr className="solid-search-overlay-section-separator" />
                                        </>
                                    )}
                                    <div className="solid-search-overlay-section solid-search-overlay-section--search">
                                        <h6 className="my-1 solid-search-overlay-heading solid-search-overlay-section-title solid-search-overlay-heading-with-icon">
                                            <Search size={13} />
                                            <span>Search individual fields</span>
                                            <span className="solid-search-overlay-section-count">{searchableFields.length}</span>
                                        </h6>
                                        {searchableFields.length > 0 ? (
                                            searchableFields.map((value: any, index: number) => {
                                                const optionIndex = overlayOptions.findIndex((option) => option.id === `field:${value.fieldName}`);
                                                return (
                                                    <SolidButton
                                                        key={index}
                                                        id={getOverlayOptionId(optionIndex)}
                                                        role="option"
                                                        aria-selected={focusedIndex === optionIndex}
                                                        variant="ghost"
                                                        className={`text-color solid-search-overlay-option ${focusedIndex === optionIndex ? "solid-search-overlay-option-active" : ""}`}
                                                        onMouseDown={(e) => {
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                        }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const currentValue = inputValue?.trim();
                                                            if (currentValue) {
                                                                const values = currentValue.split(",").map((v) => v.trim()).filter((v) => v !== "");
                                                                const chipsToAdd = values.map(v => ({
                                                                    columnName: value.fieldName,
                                                                    value: v,
                                                                    columnDisplayName: value.displayName,
                                                                    searchField: value.searchField,
                                                                    matchMode: value.matchMode
                                                                }));
                                                                setSearchChips((prev) => [...prev, ...chipsToAdd]);
                                                                setInputValue("");
                                                                setHasSearched(true);
                                                                setRefreshKey((prev) => prev + 1)
                                                                setShowOverlay(false);
                                                            }
                                                        }}
                                                        onMouseEnter={() => setFocusedIndex(optionIndex)}
                                                    >
                                                        <span className="solid-search-overlay-option-content">
                                                            <span className="solid-search-overlay-option-icon" aria-hidden="true">
                                                                <Search size={15} />
                                                            </span>
                                                            <span className="solid-search-overlay-option-copy">
                                                                <span className="solid-search-overlay-option-title">{toTitleCase(value.displayName.trim())}</span>
                                                                <span className="solid-search-overlay-option-description">Search for “{inputValue}”</span>
                                                            </span>
                                                        </span>
                                                    </SolidButton>
                                                )
                                            })
                                        ) : (
                                            <div className="solid-search-overlay-no-fields">
                                                <div className="solid-search-overlay-no-fields-icon">
                                                    <SearchX size={14} />
                                                </div>
                                                <div className="solid-search-overlay-no-fields-text">
                                                    No fields configured for search.
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </>
                            ) :
                                <>
                                    <div className="solid-search-overlay-empty">
                                        <div className="solid-search-overlay-panel-callout">
                                            <div className="solid-search-overlay-panel-callout-icon">
                                                <Search size={13} />
                                            </div>
                                            <div className="solid-search-overlay-panel-callout-copy">
                                                <div className="solid-search-overlay-empty-title">
                                                    Start typing to search
                                                </div>
                                                <div className="solid-search-overlay-empty-subtitle">
                                                    Enter a value to see suggested searches and searchable {searchableEntityLabel} fields.
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            }
                            {selectableSavedFilters.length > 0 &&
                                <>
                                    <hr className="solid-search-overlay-section-separator" />
                                    <div className="solid-search-overlay-section solid-search-overlay-section--saved">
                                        <div className="solid-search-overlay-panel-callout solid-search-overlay-panel-callout-compact items-center">
                                            <div className="solid-search-overlay-panel-callout-icon">
                                                <Bookmark size={13} />
                                            </div>
                                            <div className="solid-search-overlay-panel-callout-copy">
                                                <p className="solid-search-overlay-heading solid-search-overlay-section-title">
                                                    <span>Saved filters</span>
                                                    <span className="solid-search-overlay-section-count">{selectableSavedFilters.length}</span>
                                                </p>
                                            </div>
                                        </div>
                                        <div className="solid-search-overlay-saved-list">
                                            {selectableSavedFilters.map((savedfilter: any, index: number) => (
                                                <SavedFilterList
                                                    key={savedfilter.id}
                                                    savedfilter={savedfilter}
                                                    activeSavedFilterReference={currentSavedFilterData?.systemKey || currentSavedFilterData?.id}
                                                    activeSavedFilterReferences={allowMultipleSavedFilters ? activeSavedFilters.map((item: any) => getSavedFilterKey(item.data)) : undefined}
                                                    applySavedFilter={applySavedFilter}
                                                    openSavedCustomFilter={openSavedCustomFilter}
                                                    setSavedFilterTobeDeleted={setSavedFilterTobeDeleted}
                                                    setIsDeleteSQDialogVisible={setIsDeleteSQDialogVisible}
                                                    isFocused={overlayOptions[focusedIndex]?.id === `saved:${savedfilter.id}`}
                                                    onMouseEnter={() => {
                                                        const optIndex = overlayOptions.findIndex(o => o.id === `saved:${savedfilter.id}`);
                                                        if (optIndex !== -1) setFocusedIndex(optIndex);
                                                    }}
                                                    optionId={getOverlayOptionId(overlayOptions.findIndex(o => o.id === `saved:${savedfilter.id}`))}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </>
                            }
                        </div>

                        <div className="solid-search-overlay-footer">
                            <button
                                type="button"
                                id={getOverlayOptionId(overlayOptions.findIndex((option) => option.id === "footer:custom"))}
                                role="option"
                                aria-selected={overlayOptions[focusedIndex]?.id === "footer:custom"}
                                className={`solid-search-overlay-footer-action solid-search-overlay-footer-action--custom ${overlayOptions[focusedIndex]?.id === "footer:custom" ? "solid-search-overlay-option-active" : ""}`}
                                onMouseDown={(event) => {
                                    event.preventDefault();
                                    openCustomFilterDialog();
                                }}
                                onMouseEnter={() => {
                                    const optIndex = overlayOptions.findIndex((o) => o.id === "footer:custom");
                                    if (optIndex !== -1) setFocusedIndex(optIndex);
                                }}
                            >
                                <div className="solid-search-overlay-footer-action-main">
                                    <div className="solid-search-overlay-panel-callout-icon">
                                        <Filter size={14} />
                                    </div>
                                    <div className="solid-search-overlay-panel-callout-copy">
                                        <div className="solid-search-overlay-footer-title solid-search-overlay-section-title">
                                            Advanced filters
                                        </div>
                                        <div className="solid-search-overlay-footer-subtitle">
                                            Combine fields, operators and values.
                                        </div>
                                    </div>
                                </div>
                            </button>
                            {viewType === "tree" && (
                                <button
                                    type="button"
                                    id={getOverlayOptionId(overlayOptions.findIndex((option) => option.id === "footer:grouping"))}
                                    role="option"
                                    aria-selected={overlayOptions[focusedIndex]?.id === "footer:grouping"}
                                    className={`solid-search-overlay-footer-action solid-search-overlay-footer-action-secondary ${overlayOptions[focusedIndex]?.id === "footer:grouping" ? "solid-search-overlay-option-active" : ""}`}
                                    onMouseDown={(event) => {
                                        event.preventDefault();
                                        openGroupingDialog();
                                    }}
                                    onMouseEnter={() => {
                                        const optIndex = overlayOptions.findIndex((o) => o.id === "footer:grouping");
                                        if (optIndex !== -1) setFocusedIndex(optIndex);
                                    }}
                                >
                                    <div className="solid-search-overlay-footer-action-main">
                                        <div className="solid-search-overlay-panel-callout-icon">
                                            <Plus size={14} />
                                        </div>
                                        <div className="solid-search-overlay-panel-callout-copy">
                                            <div className="solid-search-overlay-footer-title solid-search-overlay-section-title">
                                                Group and aggregate
                                            </div>
                                            <div className="solid-search-overlay-footer-subtitle">
                                                Organise records and calculate aggregate values.
                                            </div>
                                        </div>
                                    </div>
                                </button>
                            )}
                        </div>
                    </div>
                )
                }
                <SolidDialog open={showGlobalSearchElement} onOpenChange={setShowGlobalSearchElement} className="solid-global-search-filter solid-filter-dialog-shell" style={{ width: "min(960px, calc(100vw - 2rem))" }}>
                    <SolidDialogHeader className="solid-filter-dialog-head">
                        <div>
                            <SolidDialogTitle className="solid-filter-dialog-title m-0">Add Custom Filter</SolidDialogTitle>
                            <SolidDialogDescription className="solid-filter-dialog-subtitle m-0">Apply conditions on any field with operators.</SolidDialogDescription>
                        </div>
                        <SolidDialogClose className="solid-filter-dialog-close" />
                    </SolidDialogHeader>
                    <SolidDialogSeparator className="solid-filter-dialog-sep" />
                    <SolidDialogBody className="solid-filter-dialog-body">
                        {fields.length > 0 &&
                            <FilterComponent viewData={viewData} fields={fields} filterRules={filterRules} setFilterRules={setFilterRules} transformFilterRules={transformCustomFilterRules} closeDialog={() => setShowGlobalSearchElement(false)}></FilterComponent>
                        }
                    </SolidDialogBody>
                </SolidDialog>
                <SolidDialog open={showGroupFilterElement} onOpenChange={setShowGroupFilterElement} className="solid-global-search-filter solid-filter-dialog-shell solid-filter-dialog-shell-grouping" style={{ width: "min(560px, calc(100vw - 2rem))" }}>
                    <SolidDialogHeader className="solid-filter-dialog-head">
                        <div>
                            <SolidDialogTitle className="solid-filter-dialog-title m-0">Grouping</SolidDialogTitle>
                            <SolidDialogDescription className="solid-filter-dialog-subtitle m-0">Configure grouping and aggregation.</SolidDialogDescription>
                        </div>
                        <SolidDialogClose className="solid-filter-dialog-close" />
                    </SolidDialogHeader>
                    <SolidDialogSeparator className="solid-filter-dialog-sep" />
                    <SolidDialogBody className="solid-filter-dialog-body">
                        {groupableFields.length > 0 &&
                            <GroupingComponent
                                viewData={viewData}
                                fields={groupableFields}
                                groupingRules={groupingRules}
                                setGroupingRules={setGroupingRules}
                                aggregationRules={aggregationRules}
                                setAggregationRules={setAggregationRules}
                                applyGrouping={applyGrouping}
                                closeDialog={() => setShowGroupFilterElement(false)}
                            ></GroupingComponent>
                        }
                    </SolidDialogBody>
                </SolidDialog >
                <SolidDialog open={showSavedFilterComponent} onOpenChange={setShowSavedFilterComponent} className="solid-global-search-filter solid-filter-dialog-shell" style={{ width: "min(960px, calc(100vw - 2rem))" }}>
                    <SolidDialogHeader className="solid-filter-dialog-head">
                        <div>
                            <SolidDialogTitle className="solid-filter-dialog-title m-0">Saved Filter</SolidDialogTitle>
                            <SolidDialogDescription className="solid-filter-dialog-subtitle m-0">Review and refine the saved filter conditions.</SolidDialogDescription>
                        </div>
                        <SolidDialogClose className="solid-filter-dialog-close" />
                    </SolidDialogHeader>
                    <SolidDialogSeparator className="solid-filter-dialog-sep" />
                    <SolidDialogBody className="solid-filter-dialog-body">
                        {fields.length > 0 &&
                            <FilterComponent viewData={viewData} fields={fields} filterRules={currentSavedFilterRules} setFilterRules={setCurrentSavedFilterRules} transformFilterRules={transformSavedFilterRules} closeDialog={() => setShowSavedFilterComponent(false)}></FilterComponent>
                        }
                    </SolidDialogBody>
                </SolidDialog>
                <SolidDialog open={showSaveFilterPopup} onOpenChange={setShowSaveFilterPopup} className="solid-custom-filter-dialog solid-save-filter-dialog" style={{ width: "min(420px, calc(100vw - 2rem))" }}>
                    <SolidDialogHeader className="solid-filter-dialog-head">
                        <div>
                            <SolidDialogTitle className="solid-filter-dialog-title m-0">Save Custom Filter</SolidDialogTitle>
                            <SolidDialogDescription className="solid-filter-dialog-subtitle m-0">Name this filter so you can reuse it later.</SolidDialogDescription>
                        </div>
                        <SolidDialogClose className="solid-filter-dialog-close" />
                    </SolidDialogHeader>
                    <SolidDialogSeparator className="solid-filter-dialog-sep" />
                    <SolidDialogBody className="solid-filter-dialog-body">
                        <SolidSaveCustomFilterForm currentSavedFilterData={currentSavedFilterData} handleSaveFilter={handleSaveFilter} closeDialog={() => setShowSaveFilterPopup(false)}></SolidSaveCustomFilterForm>
                    </SolidDialogBody>
                </SolidDialog>

                <SolidDialog
                    open={isDeleteSQDialogVisible}
                    onOpenChange={(open) => {
                        setIsDeleteSQDialogVisible(open);
                        if (!open) {
                            setSavedFilterTobeDeleted(null);
                        }
                    }}
                    className="solid-confirm-dialog"
                    style={{ width: "min(420px, calc(100vw - 2rem))" }}
                >
                    <SolidDialogHeader>
                        <div>
                            <SolidDialogTitle>Confirm Delete</SolidDialogTitle>
                            <SolidDialogDescription>Are you sure you want to delete the {savedFilterTobeDeleted?.name} saved query?</SolidDialogDescription>
                        </div>
                        <SolidDialogClose />
                    </SolidDialogHeader>
                    <SolidDialogSeparator />
                    <SolidDialogFooter className="justify-center">
                        <SolidButton variant="destructive" onClick={deleteSavedFilter}>
                            <Check size={14} />
                            Yes
                        </SolidButton>
                        <SolidButton
                            variant="outline"
                            onClick={() => {
                                setIsDeleteSQDialogVisible(false);
                                setSavedFilterTobeDeleted(null);
                            }}
                        >
                            <X size={14} />
                            No
                        </SolidButton>
                    </SolidDialogFooter>
                </SolidDialog>
            </div >
        </>
    )
});
