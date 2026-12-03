import { getListView, getRegisteredListViewIds } from "../../../list/listViewRegistry";
import type { SolidBeforeListDataLoad } from "../../../../../types/solid-core";

const SAVED_FILTER_NAME = "Agent Processes: Ready";

const hasPredicate = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number" || typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.some(hasPredicate);

  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(([key, nestedValue]) => {
      if (key === "matchMode" || key === "operator") return false;

      if (key === "$and" || key === "$or") {
        return Array.isArray(nestedValue)
          ? nestedValue.some(hasPredicate)
          : hasPredicate(nestedValue);
      }

      return hasPredicate(nestedValue);
    });
  }

  return true;
};

const agentProcessDefaultReadyFilterOnBeforeListDataLoad = (event: SolidBeforeListDataLoad): void => {
  if (event.isInitialLoad !== true) return;

  const moduleName = event.params?.moduleName ?? "solid-core";
  const modelName = event.params?.modelName ?? "agentProcess";
  const listPrefix = `page:${moduleName}:${modelName}:`;
  const listId = getRegisteredListViewIds().find((id) => id.startsWith(listPrefix));
  const listView = listId ? getListView(listId) : undefined;

  if (!listView) return;

  const predicates = listView.getState().filterPredicates;
  const hasExistingFilter = [
    "custom_filter_predicate",
    "search_predicate",
    "saved_filter_predicate",
    "predefined_search_predicate",
  ].some((key) => hasPredicate(predicates?.[key]));

  if (hasExistingFilter) return;

  listView.applySavedFilter(SAVED_FILTER_NAME);
};

export default agentProcessDefaultReadyFilterOnBeforeListDataLoad;
