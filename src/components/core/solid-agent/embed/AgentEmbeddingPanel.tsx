import React from "react";
import { Check, Copy } from "lucide-react";
import { env } from "../../../../adapters/env";
import { SolidCodeEditor } from "../../../shad-cn-ui";
import { SectionHead } from "../../../../routes/pages/admin/core/agent-hub/AgentEditorParts";
import { CardHead, EditorSelect, Segmented } from "../../../../routes/pages/admin/core/agent-hub/EditorKit";
import type { AgentInputDefinition } from "./agentEmbedProtocol";
import { embedSamples } from "./agentEmbedSamples";

const SERVERS = [["express", "Express", "javascript"], ["nestjs", "NestJS", "typescript"], ["python", "Python (FastAPI)", "python"], ["java", "Java (Spring Boot)", "java"], ["dotnet", ".NET (ASP.NET Core)", "csharp"]] as const;
const PAGES = [["javascript", "Launcher", "html"], ["inline", "Inline", "html"], ["react", "React", "javascript"]] as const;
const SERVER_SETTINGS = "AGENT_HUB_API_KEY=\nAGENT_HUB_AGENT_ID=";
const defaultOf = (value: unknown) => value == null ? "None" : typeof value === "string" ? value : JSON.stringify(value);

function CodeBlock({ code, language, onError }: { code: string; language: string; onError: (message: string) => void }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); onError(""); }
    catch { onError("The browser does not allow copying here. Select the code and copy it."); }
  };
  // Short samples show in full; long ones scroll.
  const height = `${Math.min(code.split("\n").length * 18 + 20, 380)}px`;
  return <div className="agent-ed__code">
    <SolidCodeEditor readOnly value={code} language={language} fontSize={12} height={height} lineNumbers="off"
      onMount={(editor) => editor.updateOptions({ padding: { top: 10, bottom: 10 }, renderLineHighlight: "none", hideCursorInOverviewRuler: true, overviewRulerLanes: 0, links: false, folding: false, lineDecorationsWidth: 12 })} />
    <button type="button" className="agent-hub__btn agent-hub__btn--sm" onClick={() => void copy()}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "Copied" : "Copy"}</button>
  </div>;
}

/** How to put the agent's chat on a site: three steps with code to copy. The finer points are folded away below each step. */
export function AgentEmbeddingPanel({ agentId, fields, hubUrl, active }: { agentId: number; fields: AgentInputDefinition[]; hubUrl: string; active: boolean }) {
  const [page, setPage] = React.useState<typeof PAGES[number][0]>("javascript");
  const [server, setServer] = React.useState<typeof SERVERS[number][0]>("express");
  const [copyError, setCopyError] = React.useState("");
  const sdkUrl = `${env("NEXT_PUBLIC_BACKEND_API_URL").replace(/\/$/, "")}/api/agent-embed/sdk.js?v=4`;
  const runtimeUrl = hubUrl || "https://agenthub.example.com";
  const samples = embedSamples(agentId, fields, sdkUrl, runtimeUrl);
  const settings = `${SERVER_SETTINGS}${agentId}\nAGENT_HUB_BACKEND_URL=${runtimeUrl}`;
  const step = (number: number) => <b className="agent-ed__step">{number}</b>;
  return <>
    <SectionHead title="Web chat" meta="Put this agent's chat on your site or app in three steps." />
    {!active && <div className="agent-ed__callout is-warn" role="status">Publish this agent first. The chat only works with a live agent, and the samples use its saved version.</div>}
    {copyError && <div className="agent-ed__callout is-err" role="alert">{copyError}</div>}
    <section className="agent-hub__card" aria-label="Step 1">
      <CardHead icon={step(1)} title="Add the settings to your server" sub="The API key stays on your server. Never put it in browser code." />
      <div className="agent-ed__form"><CodeBlock code={settings} language="plaintext" onError={setCopyError} /></div>
    </section>
    <section className="agent-hub__card" aria-label="Step 2">
      <CardHead icon={step(2)} title="Create a token endpoint" sub="Your API asks AgentHub for a short-lived token and passes it on to the chat.">
        <EditorSelect small label="Server" value={server} options={SERVERS.map(([value, label]) => ({ value, label }))} onChange={(next) => setServer(next as typeof server)} /></CardHead>
      <div className="agent-ed__form"><CodeBlock key={server} code={samples[server]} language={SERVERS.find(([value]) => value === server)![2]} onError={setCopyError} />
        <details className="agent-ed__details"><summary>Good to know</summary><ul>
          <li>Return the JSON response unchanged with <code>Cache-Control: no-store</code>. Never cache or log keys or tokens.</li>
          <li>Ignore any agent, backend or API key the browser sends. Use the configured agent ID to call <code>/api/agent/api-keys/embedded/me</code>.</li>
          <li>A public chat can leave this endpoint open: add rate limiting. For signed-in users, apply your app's own authorization.</li>
          <li><code>externalUserId</code> is optional. Send a stable, namespaced ID for signed-in users and leave it out for anonymous visitors.</li>
        </ul></details></div>
    </section>
    <section className="agent-hub__card" aria-label="Step 3">
      <CardHead icon={step(3)} title="Add the chat to your page" sub={page === "inline" ? "Fills a container of your page. You decide its size." : page === "react" ? "Keep it mounted while people move between pages, so the chat stays open." : "A floating button that opens the chat."}>
        <Segmented label="Page" value={page} options={PAGES.map(([value, label]) => ({ value, label }))} onChange={setPage} /></CardHead>
      <div className="agent-ed__form"><CodeBlock key={page} code={samples[page]} language={PAGES.find(([value]) => value === page)![2]} onError={setCopyError} />
        <details className="agent-ed__details"><summary>Good to know</summary><ul>
          <li>Use a path on your own site for <code>tokenEndpoint</code>, such as <code>/api/agent-chat/token</code>. For an API on another origin, use its full URL and allow your site in its CORS policy.</li>
          <li>For signed-in users, <code>getTokenHeaders</code> adds your app's own bearer or CSRF header to that request. Never send the AgentHub API key from the browser.</li>
          <li>The SDK renews tokens and needs no npm package.</li>
          <li>The chat's address comes from <code>AGENT_EMBED_UI_URL</code> on the SolidX API that serves the SDK, not from your page. Both must belong to the same SolidX deployment.</li>
        </ul></details></div>
    </section>
    {fields.length > 0 && <section className="agent-hub__card" aria-label="Inputs">
      <CardHead title="Inputs to pass" sub="Give the values of the current page in inputs. They describe the task and do not grant access to data." />
      <div className="agent-ed__rows">{fields.map((field) => <div className="agent-ed__row" key={field.name}><div className="agent-ed__row-copy">
        <span className="agent-hub__row"><span className="agent-ed__mono-name">{field.name}</span>{field.optional && <span className="agent-hub__tag">Optional</span>}</span>
        <span className="agent-hub__hint">{[field.dataType, field.description, `default ${defaultOf(field.defaultValue)}`].filter(Boolean).join(" · ")}</span></div></div>)}
        <p className="agent-ed__row agent-ed__row--tight agent-hub__hint">Inputs are fixed after the first message. Start a new chat to change them.</p></div>
    </section>}
    <details className="agent-ed__details"><summary>Before you go live</summary><ul>
      <li>Use HTTPS for your page, the SDK, the hosted chat and the runtime.</li>
      <li>Make <code>/embed/agent/{agentId}</code> available on the hosted chat, and allow your site in its frame-ancestors policy.</li>
      <li>Allow the AgentHub Runtime origin in its CORS configuration, and the SDK, API and chat origins in your site's CSP.</li>
    </ul></details>
  </>;
}
