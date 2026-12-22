import assert from "node:assert/strict";
import { test } from "node:test";
import { compactNumber, estimatedTokens, insertReference, sessionStatus, slashQuery } from "../src/routes/pages/admin/core/agent-hub/agentEditorData.ts";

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
