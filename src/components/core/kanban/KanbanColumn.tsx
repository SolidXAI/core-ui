import React, { useEffect, useMemo, useRef } from "react";
import { DroppableProvided } from "@hello-pangea/dnd";
import KanbanCard from "./KanbanCard";
import { asCompatibleReactNode, CompatibleDroppable } from "../common/dndCompat";
import {
  SolidButton,
  SolidDropdownMenu,
  SolidDropdownMenuContent,
  SolidDropdownMenuItem,
  SolidDropdownMenuTrigger,
  SolidIcon,
} from "../../shad-cn-ui";

// Define types for props
interface Group {
  label: string;
  count: number;
  folded: boolean;
  limit: number;
  currentPage: number;
}

interface GroupData {
  id: string;
  title: string;
  groupByField: string;
}

interface KanbanColumnProps {
  groupByField: string;
  group: Group;
  groupData: GroupData[];
  isKanbanDragEnabled?: boolean;
  cardNode?: any;
  DynamicCardWidget?: any;
  toggleFold: (groupByField: string) => void;
  handleLoadMore: (groupByField: string) => void;
  onDelete?: (record: GroupData) => void;
  onRecover?: (record: GroupData) => void;
  showArchived?: boolean;
  setLightboxUrls: any,
  setOpenLightbox: any
  recordClickAction?: "view" | "edit";
  params?: any;
  handleCustomButtonClick?: (buttonAttrs: any, event: any) => void;
  selectionEnabled?: boolean;
  selectedRecords?: GroupData[];
  onToggleLaneSelection?: (records: GroupData[], selected: boolean) => void;
  onCardSelectionChange?: (record: GroupData, selected: boolean) => void;
}

// @ts-ignore
const KanbanColumn = ({ groupByField, solidKanbanViewMetaData, group, groupData, isKanbanDragEnabled = true, cardNode, DynamicCardWidget, toggleFold, handleLoadMore, onDelete, onRecover, setLightboxUrls, setOpenLightbox, editButtonUrl, recordClickAction, showArchived, params, handleCustomButtonClick, selectionEnabled = false, selectedRecords = [], onToggleLaneSelection, onCardSelectionChange }: KanbanColumnProps) => {
  const selectableRecords = useMemo(
    () => groupData.filter((record: any) => record?.id != null && record?.deletedAt == null),
    [groupData]
  );
  const selectedIds = new Set(selectedRecords.map((record: any) => String(record?.id)));
  const selectedCount = selectableRecords.filter((record: any) => selectedIds.has(String(record.id))).length;
  const allSelected = selectableRecords.length > 0 && selectedCount === selectableRecords.length;
  const partiallySelected = selectedCount > 0 && !allSelected;
  const laneCheckboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (laneCheckboxRef.current) laneCheckboxRef.current.indeterminate = partiallySelected;
  }, [partiallySelected]);

  return (
    <div className={group.folded ? "kanban-column kanban-column-folded" : "kanban-column"}>
      <div className="kaban-heading-area">
          {selectionEnabled && (
            <div
              className="solid-kanban-lane-selection"
              onClick={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.stopPropagation()}
              onTouchStart={(event) => event.stopPropagation()}
            >
              <label className="solid-checkbox solid-kanban-lane-checkbox">
                <input
                  ref={laneCheckboxRef}
                  type="checkbox"
                  className="solid-checkbox-input"
                  checked={allSelected}
                  disabled={selectableRecords.length === 0}
                  aria-label={`Select loaded cards in ${group.label}`}
                  title={`Select loaded cards in ${group.label}`}
                  onChange={() => onToggleLaneSelection?.(selectableRecords, !allSelected)}
                />
                <span className="solid-checkbox-box" />
              </label>
            </div>
          )}
          {group.folded &&
          <a onClick={e => toggleFold(groupByField)}>
              <div className="flex items-center">
                <div className="kanban-arrow-icon-container">
                  <SolidIcon name="si-sort-up-fill" aria-hidden />
                  <SolidIcon name="si-sort-down-fill" aria-hidden />
                </div>
                <p className="kanban-group-heading">{`${group.label}`}<span className="kanban-count-badge">{group.count}</span></p>
              </div>
            </a>
          }

          {!group.folded &&
          <div className="flex items-center">
              <p className="kanban-group-heading">{`${group.label}`}<span className="kanban-count-badge">{group.count}</span></p>
            </div>
          }
        {!group.folded &&
            <SolidDropdownMenu>
              <SolidDropdownMenuTrigger asChild>
                <SolidButton
                  size="xs"
                  variant="ghost"
                  className="kanban-column-cogwheel solid-icon-button"
                  icon="si-cog"
                  aria-label={`Open ${group.label} lane options`}
                />
              </SolidDropdownMenuTrigger>
              <SolidDropdownMenuContent className="solid-custom-overlay kanban-options-panel" align="start">
                <SolidDropdownMenuItem
                  className="solid-header-dropdown-item kanban-fold-action-button"
                  onSelect={() => toggleFold(groupByField)}
                >
                  <SolidIcon name="si-angle-double-left" className="solid-header-action-button-icon" aria-hidden />
                  <span className="solid-header-action-button-label">Fold</span>
                </SolidDropdownMenuItem>
              </SolidDropdownMenuContent>
            </SolidDropdownMenu>
        }
      </div>
      {!group.folded && (
        <CompatibleDroppable droppableId={groupByField} isDropDisabled={!isKanbanDragEnabled}>
          {(provided: DroppableProvided) => (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              className="kanban-column-dropzone"
              style={{ minHeight: "100px" }}
            >
              {groupData.map((data, index) => (
                // @ts-ignore
                <KanbanCard key={data.id} data={data} solidKanbanViewMetaData={solidKanbanViewMetaData} index={index} isDragDisabled={!isKanbanDragEnabled || Boolean(data?.deletedAt)} setLightboxUrls={setLightboxUrls} setOpenLightbox={setOpenLightbox} editButtonUrl={editButtonUrl} recordClickAction={recordClickAction} groupByFieldName={groupByField} group={group} cardNode={cardNode} DynamicCardWidget={DynamicCardWidget} onDelete={onDelete} onRecover={onRecover} showArchived={showArchived} params={params} handleCustomButtonClick={handleCustomButtonClick} selectionEnabled={selectionEnabled} selected={selectedIds.has(String(data?.id))} onSelectionChange={onCardSelectionChange} />
              ))}
              {asCompatibleReactNode(provided.placeholder)}
              {group.count > 0 && (group.count > (group.limit * group.currentPage)) &&
                <SolidButton
                  type="button"
                  variant="ghost"
                  className="kaban-load-more"
                  onClick={() => handleLoadMore(groupByField)}
                >
                  {`Load more data... (${group.count - (group.limit * group.currentPage)} remaining)`}
                </SolidButton>
              }
            </div>
          )}
        </CompatibleDroppable>
      )}
    </div>
  );
};

export default KanbanColumn;
