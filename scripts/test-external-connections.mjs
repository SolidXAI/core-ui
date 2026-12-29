// Lightweight tests for the pure UI configuration and callback-routing contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(relative) {
  const file = new URL(relative, import.meta.url);
  const js = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function("exports", "module", "require", js)(module.exports, module, require);
  return module.exports;
}
const data = load("../src/routes/pages/admin/core/external-connections/externalConnectionData.ts");
const nav = load("../src/helpers/externalConnectionNavigation.ts");
// Use the authoritative Core definitions, not duplicated frontend test values.
const codes = ["google", "microsoft", "facebook", "linkedin", "x", "github", "slack", "atlassian"];
const definitions = codes.map(code => load(`../../solid-core-module/src/adapters/external-authentication/providers/${code}/definition.ts`).definition);
const google = data.newProvider(data.findPreset(definitions, "google"));
assert.equal(google.code, "google");
assert.equal(google.scopes, "openid email profile");
assert.equal(google.authorizationUrl, "https://accounts.google.com/o/oauth2/v2/auth");
assert.equal(data.otherProvider().code, "");
assert.equal(data.otherProvider().clientSecret, "");
assert.equal(data.validCode("my-service"), true);
assert.equal(data.validCode("https://evil.invalid"), false);
assert.deepEqual(data.scopesOf("openid https://www.googleapis.com/auth/userinfo.email email"), ["openid", "email"]);
assert.equal(data.providerSavePayload({ ...google, clientSecret: "test-only" }, true).clientSecret, "test-only");
assert.deepEqual(data.providerSavePayload({ ...google, clientSecret: "test-only" }, false), { name: google.name, description: google.description, isActive: true, authenticationTypes: ["oauth2_authorization_code"] });
assert.deepEqual(data.connectionSavePayload({ name: "Test", providerId: "42", ownershipType: "personal" }, false), { name: "Test" });
assert.deepEqual(data.connectionLifecycleActions({ status: "pending", hasCredential: false }), ["authorize"]);
assert.deepEqual(data.connectionLifecycleActions({ status: "connected", hasCredential: true }), ["test", "refresh", "revoke"]);
assert.deepEqual(data.connectionLifecycleActions({ status: "revoked", hasCredential: true }), ["authorize"]);
const editor = "/admin/core/solid-core/external-connection/editor/1";
const form = "/admin/core/solid-core/external-connection/form/1";
assert.equal(nav.externalConnectionCompletionPath("1", editor + "?menuItemId=100"), editor + "?menuItemId=100");
assert.equal(nav.externalConnectionCompletionPath("1", form), form);
assert.equal(nav.externalConnectionCompletionPath("1", "https://evil.invalid"), editor);
assert.equal(nav.externalConnectionCompletionPath("1", "/admin/core/solid-core/external-connection/editor/2"), editor);
assert.equal(nav.externalConnectionCompletionPath("bad", editor), "/admin/core/solid-core/external-connection/hub");
assert.equal(data.menuContext("?menuItemId=100&menuItemName=Connections&recordUserKey=old&viewMode=edit"), "?menuItemId=100&menuItemName=Connections");
assert.equal(data.presetOptions(definitions).length, 9);
for (const code of codes) {
  const p = data.newProvider(data.findPreset(definitions, code));
  assert.equal(p.code, code);
  assert.equal(p.clientSecret, "");
  assert.equal(data.missingScopes(definitions, code, p.scopes).length, 0);
  assert.ok(p.authorizationUrl.startsWith("https://"));
  assert.ok(data.findPreset(definitions, code).guide.docs.startsWith("https://"));
  assert.equal(Object.hasOwn(p, "guide"), false);
}
assert.deepEqual(data.connectionLifecycleActions({ status: "connected", hasCredential: true, canRefresh: false }), ["test", "revoke"]);
assert.deepEqual(data.connectionLifecycleActions({ status: "expired", hasCredential: true, canRefresh: false }), ["authorize", "test", "revoke"]);
assert.deepEqual(data.missingScopes(definitions, "x", "tweet.read users.read"), ["offline.access"]);
assert.equal(data.newProvider(data.findPreset(definitions, "custom")).code, "");
console.log("External connection UI configuration, lifecycle, eight presets and callback routing passed.");

const activityParams = new URLSearchParams(data.activityQuery({...data.emptyActivityFilters,providerSlug:"google-mail",connectionSlug:"different-connection",eventType:"execute",status:"outcome_unknown",from:"2026-12-01",to:"2026-12-26"},25,"accounts-mail"));
assert.equal(activityParams.get("connectionSlug"),"accounts-mail");
assert.equal(activityParams.get("providerSlug"),"google-mail");
assert.equal(activityParams.get("status"),"outcome_unknown");
assert.equal(activityParams.get("offset"),"25");
assert.equal(activityParams.get("from"),new Date("2026-12-01T00:00:00").toISOString());
assert.equal(activityParams.get("to"),new Date("2026-12-27T00:00:00").toISOString());
assert.equal(new URLSearchParams(data.activityQuery(data.emptyActivityFilters,0)).has("connectionSlug"),false);
console.log("Activity query filters, inclusive local date range and connection-tab scope passed.");

// API keys: offered only by definitions that support them, never mixed with OAuth fields or actions.
const [oauthType, keyType] = [data.OAUTH, data.API_KEY];
assert.deepEqual(definitions.filter(d => d.apiKey).map(d => d.code), ["github"]);
const github = data.newProvider(data.findPreset(definitions, "github"));
assert.deepEqual(github.authenticationTypes, [oauthType]);
assert.deepEqual(data.toggleMethod([oauthType], keyType), [oauthType, keyType]);
assert.deepEqual(data.toggleMethod([keyType], oauthType), [oauthType, keyType]);
assert.deepEqual(data.toggleMethod([oauthType, keyType], oauthType), [keyType]);
assert.deepEqual(Object.keys(data.providerSavePayload({ ...github, authenticationTypes: [keyType] }, true)).sort(), ["authenticationTypes", "baseUrl", "code", "description", "isActive", "name"]);
assert.equal(data.providerSavePayload({ ...github, authenticationTypes: [oauthType, keyType], clientId: "c" }, true).clientId, "c");
assert.equal(data.connectionSavePayload({ name: "T", providerId: "1", authenticationType: keyType, ownershipType: "personal" }, true).authenticationType, keyType);
assert.deepEqual(data.connectionSavePayload({ name: "T", providerId: "1", authenticationType: keyType, ownershipType: "personal" }, false), { name: "T" });
const keyRecord = { authenticationType: keyType, status: "connected", hasCredential: true, canRefresh: false };
assert.deepEqual(data.connectionLifecycleActions({ ...keyRecord, status: "pending", hasCredential: false }), ["credential"]);
assert.deepEqual(data.connectionLifecycleActions(keyRecord), ["test", "credential", "revoke"]);
assert.deepEqual(data.connectionLifecycleActions({ ...keyRecord, status: "expired" }), ["test", "credential", "revoke"]);
assert.deepEqual(data.connectionLifecycleActions({ ...keyRecord, providerActive: false }), ["revoke"]);
assert.equal(data.actionInfo("credential", keyRecord).title, "Replace key");
assert.equal(data.actionInfo("revoke", keyRecord).title, "Disconnect");
assert.equal(data.actionInfo("revoke", { remoteRevocationSupported: false }).title, "Disconnect locally");
assert.equal(data.actionMethod("credential"), "setCredential");
assert.ok(data.permissionNames.includes("ExternalConnectionController.setCredential"));
assert.deepEqual(data.credentialPayload(" key\n", ""), { secret: "key" });
assert.equal(data.credentialPayload("key", "2030-01-02").expiresAt, new Date("2030-01-02T23:59:59").toISOString());
console.log("API key methods, payloads and lifecycle passed.");
