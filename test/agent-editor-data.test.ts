import assert from "node:assert/strict";
import { test } from "node:test";
import { compactNumber, describeEvent, duration, estimatedTokens, insertReference, jobStatus, joinToolCalls, processStatus, sessionStatus, slashQuery } from "../src/routes/pages/admin/core/agent-hub/agentEditorData.ts";

test("a slash opens the reference menu only at the start of a word", () => {
  assert.ok(slashQuery("Use /web", 8));
  assert.equal(slashQuery("https://example.com", 19), null);
});

test("choosing a reference replaces the typed query and keeps the rest", () => {
  const text = "Use /web now";
  const result = JSON.stringify(insertReference(text, 8, slashQuery(text, 8)!, "web_fetch"));
  assert.match(result, /Use `web_fetch` now/);
});

test("session status and counts are readable", () => {
  assert.equal(sessionStatus("awaiting_approval", false).tone, "accent");
  assert.equal(sessionStatus("failed", true).tone, "error");
  assert.equal(compactNumber(18900), "18.9k");
  assert.equal(estimatedTokens(""), 0);
});

test("a tool call and its result become one row, in the order of the calls", () => {
  const rows = joinToolCalls([
    { id: 1, eventType: "UserMessage", content: "Hi" },
    { id: 2, eventType: "ToolCalling", toolName: "search", toolArguments: "{1}", createdAt: "a" },
    { id: 3, eventType: "ToolCalling", toolName: "read", toolArguments: "{2}", createdAt: "b" },
    { id: 4, eventType: "ToolCalling", toolName: "search", toolArguments: "{3}", createdAt: "c" },
    { id: 5, eventType: "ToolResult", toolName: "search", toolOutput: "one", createdAt: "d" },
    { id: 6, eventType: "ToolResult", toolName: "search", toolOutput: "three", createdAt: "e" },
    { id: 7, eventType: "ToolResult", toolName: "write", toolOutput: "call was on the page before", createdAt: "f" },
  ]);
  assert.deepEqual(rows.map((row) => [row.id, row.toolArguments, row.toolOutput, row.createdAt]), [
    [1, undefined, undefined, undefined], [5, "{1}", "one", "a"], [3, "{2}", undefined, "b"], [6, "{3}", "three", "c"], [7, undefined, "call was on the page before", "f"],
  ]);
});

test("events read as words", () => {
  const upper = (name: string) => name.toUpperCase();
  assert.deepEqual(describeEvent({ id: 1, eventType: "ToolResult", toolName: "search", toolOutput: " found " }, upper), { kind: "tool", title: "SEARCH", text: "found" });
  assert.deepEqual(describeEvent({ id: 1, eventType: "SkillActivation", eventData: '{"skills":["a","b"]}' }, upper), { kind: "skill", title: "Loaded a skill", text: "A, B" });
  assert.equal(describeEvent({ id: 1, eventType: "LlmRawResponse", eventData: "not json" }, upper).title, "LLM raw response");
  assert.equal(describeEvent({ id: 1, eventType: "SomethingFailed" }, upper).kind, "error");
  assert.equal(describeEvent({ id: 1 }, upper).title, "Event");
});

test("durations and statuses", () => {
  assert.deepEqual([842, 2500, 30_012, 250_000, 7_500_000, 90_000_000, -1, NaN].map(duration), ["842 ms", "2.5s", "30s", "4m 10s", "2h 5m", "1d 1h", "", ""]);
  assert.deepEqual([jobStatus("succeeded").label, jobStatus(null).label, jobStatus("failed").tone], ["Done", "Queued", "error"]);
  assert.deepEqual([processStatus("ready").label, processStatus("draining").label, processStatus("dead").tone, processStatus("stopped").label], ["Running", "Stopping", "error", "Stopped"]);
});
