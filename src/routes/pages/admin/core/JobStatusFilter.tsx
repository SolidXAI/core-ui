import React from "react";
import { Activity, Ban, CheckCircle2, ChevronDown, Clock3, ListFilter, Square, SquareCheck, MessageCircleQuestion, XCircle } from "lucide-react";
import { SolidButton, SolidDropdownMenu, SolidDropdownMenuCheckboxItem, SolidDropdownMenuContent,
  SolidDropdownMenuItem, SolidDropdownMenuLabel, SolidDropdownMenuSeparator, SolidDropdownMenuTrigger } from "../../../../components/shad-cn-ui";
import styles from "./AgentJobsInboxPage.module.css";

export const jobStatusOptions = [
  { value: "queued", label: "Queued", Icon: Clock3, color: "#64748b" },
  { value: "running", label: "Running", Icon: Activity, color: "#7c3aed" },
  { value: "awaiting_input", label: "Awaiting input or approval", Icon: MessageCircleQuestion, color: "#b45309" },
  { value: "succeeded", label: "Completed", Icon: CheckCircle2, color: "#15803d" },
  { value: "failed", label: "Failed", Icon: XCircle, color: "#b91c1c" },
  { value: "cancelled", label: "Cancelled", Icon: Ban, color: "#64748b" },
];

export function readJobStatuses(value: string) {
  const values = new Set(value.split(","));
  return jobStatusOptions.filter((option) => values.has(option.value)).map((option) => option.value);
}

export function JobStatusFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const selected = readJobStatuses(value);
  return <SolidDropdownMenu>
    <SolidDropdownMenuTrigger asChild>
      <SolidButton variant="secondary" size="sm" leftIcon={<ListFilter size={16} />} rightIcon={<ChevronDown size={14} />}
        aria-label={selected.length ? `Job status, ${selected.length} selected` : "Filter by job status"}>
        Job status{selected.length > 0 && <span className={styles.statusFilterCount}>{selected.length}</span>}
      </SolidButton>
    </SolidDropdownMenuTrigger>
    <SolidDropdownMenuContent className={styles.statusMenu} align="end" aria-label="Job status filters">
      <SolidDropdownMenuLabel>Job status</SolidDropdownMenuLabel>
      <p className={styles.statusMenuHint}>Choose one or more. Updates instantly.</p>
      <SolidDropdownMenuSeparator />
      {jobStatusOptions.map(({ value: status, label: title, Icon, color }) => <SolidDropdownMenuCheckboxItem key={status}
        checked={selected.includes(status)} icon={selected.includes(status) ? <SquareCheck size={16} aria-hidden="true" /> : <Square size={16} aria-hidden="true" />} onSelect={(event) => event.preventDefault()}
        onCheckedChange={(checked) => onChange(jobStatusOptions.filter((option) => option.value === status ? checked : selected.includes(option.value)).map((option) => option.value).join(","))}>
        <span className={styles.statusMenuOption}><Icon size={16} color={color} aria-hidden="true" />{title}</span>
      </SolidDropdownMenuCheckboxItem>)}
      <SolidDropdownMenuSeparator />
      <SolidDropdownMenuItem disabled={selected.length === 0} onSelect={(event) => { event.preventDefault(); onChange(""); }}>
        Clear all
      </SolidDropdownMenuItem>
    </SolidDropdownMenuContent>
  </SolidDropdownMenu>;
}
