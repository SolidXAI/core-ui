import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(["./displayName", "./toolsHubData", "./toolGroupSecrets", "./toolGroupConnections"].includes(name) ? `${name}.ts` : name, context) });
const { secretKeyFor, secretModuleOf, secretTarget } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupSecrets.ts");
const { readInput } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupConfiguration.ts");

describe("pasted secrets of a tool group", () => {
    it("names the secret after the group and the setting", () => {
        assert.equal(secretKeyFor("jira_cloud", "API token"), "JIRA_CLOUD_API_TOKEN");
        assert.equal(secretKeyFor("jira", "Jira API token"), "JIRA_API_TOKEN");
        assert.equal(secretKeyFor("", "API token"), "API_TOKEN");
        assert.equal(secretKeyFor("3scale", "Key"), "SECRET_3SCALE_KEY");
        assert.equal(secretKeyFor("jira", "秘密"), "JIRA_SECRET");
    });

    it("replaces only the secret made for the setting", () => {
        const keys = ["JIRA_TOKEN", "JIRA_TOKEN_2", "SHARED"];
        assert.deepEqual(secretTarget("JIRA_TOKEN", "$JIRA_TOKEN_2", keys), { key: "JIRA_TOKEN_2", replaces: true });
        assert.deepEqual(secretTarget("JIRA_TOKEN", "$SHARED", keys), { key: "JIRA_TOKEN_3", replaces: false });
        assert.deepEqual(secretTarget("JIRA_TOKEN", "$JIRA_TOKEN", []), { key: "JIRA_TOKEN", replaces: false });
        assert.deepEqual(secretTarget("JIRA_TOKEN", undefined, keys), { key: "JIRA_TOKEN_3", replaces: false });
    });

    it("uses the module of the group's tools", () => {
        assert.equal(secretModuleOf({ module: { name: "solid-core" }, tools: [{ module: { name: "solid-core" } }, { module: { name: "sales" } }] }), "sales");
        assert.equal(secretModuleOf({ module: { name: "sales" }, tools: [] }), "sales");
        assert.equal(secretModuleOf(undefined), "solid-core");
    });

    it("keeps the current secret while nothing is pasted", () => {
        const field = { name: "token", type: "secret" };
        assert.deepEqual(readInput(field, { pasted: "  ", keep: "$JIRA" }), { value: "$JIRA" });
        assert.deepEqual(readInput(field, { pasted: "" }), {});
        assert.deepEqual(readInput(field, { pasted: " $abc\n" }), { value: { pasted: "$abc" } });
        assert.deepEqual(readInput(field, { pasted: "new", keep: "$JIRA" }), { value: { pasted: "new", keep: "$JIRA" } });
        assert.deepEqual(readInput(field, "$JIRA"), { value: "$JIRA" });
    });
});
