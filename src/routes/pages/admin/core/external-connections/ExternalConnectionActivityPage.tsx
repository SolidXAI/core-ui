import React from "react";
import qs from "qs";
import { Activity, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { userApi } from "../../../../../redux/api/userApi";
import { EditorModal, EditorSelect, EmptyState, SkeletonRows } from "../agent-hub/EditorKit";
import { requestExternal } from "./externalConnectionApi";
import { formatDate, statusLabel, activityQuery, emptyActivityFilters, ACTIVITY_PAGE_SIZE, type Connection } from "./externalConnectionData";
import "./externalConnections.css";

type ActivityRow = { id: number; executionId: string; connectionSlug: string | null; providerSlug: string | null; actorUserId: number | null; apiKeyId: number | null; source: string; correlationId: string | null; eventType: string; api: string | null; operation: string | null; httpMethod: string | null; requestPath: string | null; status: string; httpStatus: number | null; startedAt: string; completedAt: string | null; durationMs: number | null; tokenRefreshed: boolean; retryCount: number; requestSizeBytes: number | null; responseSizeBytes: number | null; errorCode: string | null; errorMessage: string | null };
type Option = { slug: string; name: string; providerSlug?: string };
type ActivityPage = { records: ActivityRow[]; meta: { totalRecords: number }; filterOptions: { providers: Option[]; connections: Option[] } };
const PAGE_SIZE = ACTIVITY_PAGE_SIZE;
const listPermission = "ExternalConnectionActivityController.findMany";
const emptyFilters = emptyActivityFilters;
export function useActivityAccess(connection?: Connection) {
  const names = [listPermission, "external-connection:connection:*:activity:view", ...(connection?.slug ? [`external-connection:connection:${connection.slug}:activity:view`] : [])];
  const query = userApi.useCheckIfPermissionExistsQuery(qs.stringify({permissionNames:names},{encodeValuesOnly:true}), {refetchOnMountOrArgChange:true});
  const allowed: string[] = Array.isArray(query.data?.data) ? query.data.data : [];
  return { loading: query.isLoading, allowed: allowed.includes(listPermission) && (!connection || connection.ownershipType === "personal" || allowed.includes(names[1]) || (names[2] && allowed.includes(names[2]))) };
}
const duration = (n: number | null) => n == null ? "—" : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(2)} s`;
const tone = (s: string) => s === "success" ? "ok" : s === "failed" || s === "denied" || s === "timeout" || s === "outcome_unknown" ? "err" : "warn";
const operation = (r: ActivityRow) => r.operation || statusLabel(r.eventType.replace(/_/g," "));
function ActivityDetails({row,close}:{row:ActivityRow;close:()=>void}) {
  const fields: [string, React.ReactNode][] = [["Execution ID",row.executionId],["Provider",row.providerSlug],["Connection",row.connectionSlug],["Actor user ID",row.actorUserId],["SolidX API key ID",row.apiKeyId],["Source",row.source],["Event",row.eventType],["Operation",row.operation],["API",row.api],["Method",row.httpMethod],["Path template",row.requestPath],["Started",formatDate(row.startedAt)],["Completed",formatDate(row.completedAt)],["Duration",duration(row.durationMs)],["HTTP status",row.httpStatus],["Token refreshed",row.tokenRefreshed?"Yes":"No"],["Retries",row.retryCount],["Request bytes",row.requestSizeBytes],["Response bytes",row.responseSizeBytes],["Correlation ID",row.correlationId],["Error code",row.errorCode],["Error message",row.errorMessage]];
  return <EditorModal open title="Activity details" onClose={close} footer={<button type="button" className="agent-hub__btn" onClick={close}>Close</button>}><div className="ext-activity-detail"><span className={`agent-hub__pill agent-hub__pill--${tone(row.status)}`}>{statusLabel(row.status.replace(/_/g," "))}</span><dl className="ext-details">{fields.map(([label,value])=><React.Fragment key={label}><dt>{label}</dt><dd>{value ?? "—"}</dd></React.Fragment>)}</dl></div></EditorModal>;
}
/** Shared read-only collection. A connection tab fixes the slug on every request. */
export function ExternalActivityCollection({connectionSlug}:{connectionSlug?:string}) {
  const [filters,setFilters]=React.useState(emptyFilters), [offset,setOffset]=React.useState(0), [version,setVersion]=React.useState(0);
  const [data,setData]=React.useState<ActivityPage>(), [loading,setLoading]=React.useState(true), [error,setError]=React.useState(""), [detail,setDetail]=React.useState<ActivityRow>();
  const invalidDate=Boolean(filters.from&&filters.to&&filters.from>filters.to);
  const invalidActor=Boolean(filters.actorUserId && (!/^\d+$/.test(filters.actorUserId)||Number(filters.actorUserId)<1||!Number.isSafeInteger(Number(filters.actorUserId))));
  const query=activityQuery(filters,offset,connectionSlug);
  React.useEffect(()=>{const c=new AbortController();setLoading(true);setError("");if(invalidDate||invalidActor){setLoading(false);setData(undefined);return;}
    requestExternal<ActivityPage>(`external-connection-activity?${query}`,"GET",undefined,c.signal).then(r=>{if(!c.signal.aborted)setData(r);}).catch(e=>{if(!c.signal.aborted){setData(undefined);setError(e.message);}}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[query,version,invalidDate,invalidActor]);
  const update=(key:keyof typeof emptyFilters,value:string)=>{setOffset(0);setFilters(f=>({...f,[key]:value,...(key==="providerSlug"?{connectionSlug:""}:{})}));};
  const clear=()=>{setFilters(emptyFilters);setOffset(0);};
  const options=data?.filterOptions, total=data?.meta.totalRecords??0;
  const providerNames=new Map(options?.providers.map(p=>[p.slug,p.name]));
  const connectionNames=new Map(options?.connections.map(p=>[p.slug,p.name]));
  const choices=(rows:Option[]|undefined, all:string)=>[{value:"",label:all},...(rows??[]).slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>({value:r.slug,label:`${r.name} (${r.slug})`}))];
  const select=(key:keyof typeof emptyFilters,label:string,opts:{value:string;label:string}[]) => <label className="agent-ed__field"><span className="agent-ed__label">{label}</span><EditorSelect label={label} value={filters[key]} options={opts} onChange={v=>update(key,v)}/></label>;
  return <section className="ext-activity"><div className="agent-hub__card ext-activity-filters">
    {!connectionSlug&&select("providerSlug","Provider",choices(options?.providers,"All providers"))}
    {!connectionSlug&&select("connectionSlug","Connection",choices(options?.connections.filter(c=>!filters.providerSlug||c.providerSlug===filters.providerSlug),"All connections"))}
    {select("status","Status",["","started","success","failed","denied","timeout","outcome_unknown"].map(v=>({value:v,label:v?statusLabel(v.replace(/_/g," ")):"All statuses"})))}
    {select("eventType","Event",["","execute","authorize","set_credential","test","refresh","revoke"].map(v=>({value:v,label:v?statusLabel(v.replace(/_/g," ")):"All events"})))}
    <label className="agent-ed__field"><span className="agent-ed__label">Actor user ID</span><input className="agent-ed__input" type="number" min="1" step="1" placeholder="Any user" value={filters.actorUserId} onChange={e=>update("actorUserId",e.target.value)}/></label>
    <label className="agent-ed__field"><span className="agent-ed__label">From</span><input className="agent-ed__input" type="date" value={filters.from} onChange={e=>update("from",e.target.value)}/></label>
    <label className="agent-ed__field"><span className="agent-ed__label">To</span><input className="agent-ed__input" type="date" value={filters.to} onChange={e=>update("to",e.target.value)}/></label>
    <div className="ext-activity-buttons"><button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={clear}>Clear filters</button><button type="button" className="agent-hub__btn agent-hub__btn--sm" aria-label="Refresh activity" disabled={loading} onClick={()=>setVersion(v=>v+1)}><RefreshCw size={14}/> Refresh</button></div>
  </div>
  {invalidDate?<EmptyState alert icon={<Activity size={22}/>} title="Invalid date range">The end date must be on or after the start date.</EmptyState>:invalidActor?<EmptyState alert icon={<Activity size={22}/>} title="Invalid user ID">Enter a positive whole-number user ID.</EmptyState>:loading?<SkeletonRows label="Loading activity" count={5}/>:error?<EmptyState alert icon={<Activity size={22}/>} title="Unable to load activity" action={<button type="button" className="agent-hub__btn" onClick={()=>setVersion(v=>v+1)}>Retry</button>}>{error}</EmptyState>:!data?.records.length?<EmptyState title="No activity found" icon={<Activity size={22}/>}>No activity matches the selected filters.{offset>0&&<button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={()=>setOffset(0)}>Return to first page</button>}</EmptyState>:<>
    <div className="agent-hub__card agent-ed__table-wrap"><table className="agent-ed__table"><thead><tr><th>Started</th>{!connectionSlug&&<><th>Provider</th><th>Connection</th></>}<th>Operation</th><th>Actor</th><th>Status</th><th>HTTP</th><th>Duration</th><th>Details</th></tr></thead><tbody>{data.records.map(r=><tr key={r.id} onClick={()=>setDetail(r)}><td>{formatDate(r.startedAt)}</td>{!connectionSlug&&<><td>{r.providerSlug?providerNames.get(r.providerSlug)||r.providerSlug:"—"}</td><td>{r.connectionSlug?connectionNames.get(r.connectionSlug)||r.connectionSlug:"—"}</td></>}<td>{operation(r)}</td><td>{r.actorUserId??"—"}</td><td><span className={`agent-hub__pill agent-hub__pill--${tone(r.status)}`}>{statusLabel(r.status.replace(/_/g," "))}</span></td><td>{r.httpStatus??"—"}</td><td>{duration(r.durationMs)}</td><td><button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={e=>{e.stopPropagation();setDetail(r);}}>View</button></td></tr>)}</tbody></table></div>
    <div className="agent-hub-page__pager"><span className="agent-hub__hint">{offset+1}–{Math.min(offset+PAGE_SIZE,total)} of {total}</span><div className="agent-hub__row"><button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={!offset} onClick={()=>setOffset(o=>Math.max(0,o-PAGE_SIZE))}><ChevronLeft size={14}/> Previous</button><button type="button" className="agent-hub__btn agent-hub__btn--sm" disabled={offset+PAGE_SIZE>=total} onClick={()=>setOffset(o=>o+PAGE_SIZE)}>Next <ChevronRight size={14}/></button></div></div></>}
  {detail&&<ActivityDetails row={detail} close={()=>setDetail(undefined)}/>}
  </section>;
}
export default function ExternalConnectionActivityPage() {
  const access=useActivityAccess();
  return <main className="agent-hub-page-scroll ext-hub-scroll"><div className="agent-hub agent-hub-page ext-hub"><header className="agent-hub-page__head"><div><h1 className="agent-hub-page__title">External Connection Activity</h1><p className="agent-hub__meta">Review external API executions and connection lifecycle events.</p></div></header>{access.loading?<SkeletonRows label="Loading permissions"/>:access.allowed?<ExternalActivityCollection/>:<EmptyState alert icon={<Activity size={22}/>} title="Access unavailable">You do not have permission to view external connection activity.</EmptyState>}</div></main>;
}
