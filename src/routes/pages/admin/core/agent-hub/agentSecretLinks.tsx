import React from "react";
import { KeyRound, X } from "lucide-react";
import { solidGet, solidPost } from "../../../../../http/solidHttp";
import { groupSecretsToLink, type SecretLink, type SecretRecord, type ToolGroupWithTools } from "./toolsHubData";

type SavedSecretLink = { envVarName?: string | null; secret?: { id: number } | null };

const recordsFrom = (response: any): any[] => response?.data?.data?.records ?? response?.data?.records ?? [];

/** Links the secrets that the groups of these tools use to a saved agent, and returns the ones it added. */
export async function linkGroupSecrets(agentId: number, toolIds: number[]): Promise<SecretLink[]> {
  const [groups, secrets, links] = (await Promise.all([
    solidGet("/agent-tool-group?offset=0&limit=1000&populate[0]=tools"),
    solidGet("/secret?offset=0&limit=1000&fields[0]=id&fields[1]=key&fields[2]=status"),
    solidGet(`/agent-secret?offset=0&limit=1000&populate[0]=secret&filters[agentRegistry][id][$eq]=${agentId}`),
  ])).map(recordsFrom) as [ToolGroupWithTools[], SecretRecord[], SavedSecretLink[]];
  const added = groupSecretsToLink(groups, toolIds, secrets, links.map((link) => ({ id: link.secret?.id ?? 0, envVarName: link.envVarName ?? "" })));
  for (const { id, envVarName } of added) await solidPost("/agent-secret", { agentRegistryId: agentId, secretId: id, envVarName });
  return added;
}

/** Says which secrets came along with the tools somebody just added. */
export function LinkedSecretsNote({ secretKeys, onView, onDismiss }: { secretKeys: string[]; onView?: () => void; onDismiss: () => void }) {
  if (!secretKeys.length) return null;
  const single = secretKeys.length === 1;
  return <div className="agent-ed__linked" role="status">
    <span className="agent-ed__linked-icon" aria-hidden="true"><KeyRound size={15} /></span>
    <div className="agent-ed__row-copy">
      <span className="agent-ed__linked-title">{single ? "Secret linked for you" : `${secretKeys.length} secrets linked for you`}</span>
      <span className="agent-hub__hint">The tools you added need {single ? "it" : "them"} to work.</span>
    </div>
    <span className="agent-ed__linked-keys">{secretKeys.map((key) => <span className="agent-hub__tag agent-ed__linked-key" key={key} title={key}>{key}</span>)}</span>
    {onView && <button type="button" className="agent-ed__link" onClick={onView}>View</button>}
    <button type="button" className="agent-ed__icon-btn" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}><X size={14} /></button>
  </div>;
}
