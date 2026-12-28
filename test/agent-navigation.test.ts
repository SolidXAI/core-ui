import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The sources import siblings without extensions, as the bundler resolves them; try ".ts" here.
registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context);
        } catch (error) {
            if (!specifier.startsWith(".") || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
            return nextResolve(`${specifier}.ts`, context);
        }
    },
});

const { resolveAdminNavigationIntent } = await import("../src/components/core/solid-agent/client/agentNavigation.ts");
const { describeToolResult, normalizeAgentFrame } = await import("../src/components/core/solid-agent/agentEvents.ts");
const { isInitialPromptConsumed, markInitialPromptConsumed } = await import("../src/components/core/solid-agent/client/agentSessionStorage.ts");

const intent = (payload: Record<string, unknown>, overrides: Record<string, unknown> = {}) =>
    ({ schemaVersion: 1 as const, kind: "navigation", domain: "solidx.admin", payload, ...overrides });

describe("resolveAdminNavigationIntent", () => {
    it("builds admin paths for every supported view", () => {
        const target = { moduleName: "sales", modelName: "order" };
        assert.deepEqual(resolveAdminNavigationIntent(intent({ ...target, viewName: "list" })), { kind: "navigate", path: "/admin/core/sales/order/list" });
        assert.deepEqual(resolveAdminNavigationIntent(intent({ ...target, viewName: "form", recordId: 42 })),
            { kind: "navigate", path: "/admin/core/sales/order/form/42?viewMode=view" });
        assert.deepEqual(resolveAdminNavigationIntent(intent({ moduleName: "sales", viewName: "dashboard", dashboardName: "overview" })),
            { kind: "navigate", path: "/admin/core/sales/dashboard/overview" });
        assert.deepEqual(resolveAdminNavigationIntent(intent({ moduleName: "solid-core", viewName: "custom",
            customRoute: "/admin/core/solid-core/agent-registry/propose/17", operation: "navigate" })),
        { kind: "navigate", path: "/admin/core/solid-core/agent-registry/propose/17" });
    });

    it("returns refresh requests for collections and records", () => {
        assert.deepEqual(resolveAdminNavigationIntent(intent({ moduleName: "sales", modelName: "order", viewName: "kanban", operation: "refresh", scope: "collection" })),
            { kind: "refresh", request: { moduleName: "sales", modelName: "order", viewName: "kanban", scope: "collection" } });
        assert.deepEqual(resolveAdminNavigationIntent(intent({ moduleName: "sales", modelName: "order", viewName: "form", recordId: 7, operation: "refresh", scope: "record" })),
            { kind: "refresh", request: { moduleName: "sales", modelName: "order", viewName: "form", scope: "record", recordId: "7" } });
        assert.equal(resolveAdminNavigationIntent(intent({ moduleName: "sales", modelName: "order", viewName: "form", operation: "refresh", scope: "collection" })), null);
    });

    it("rejects other envelopes, unsafe segments and routes outside /admin/", () => {
        const list = { moduleName: "sales", modelName: "order", viewName: "list" };
        assert.equal(resolveAdminNavigationIntent(intent(list, { schemaVersion: 2 })), null);
        assert.equal(resolveAdminNavigationIntent(intent(list, { domain: "portal" })), null);
        assert.equal(resolveAdminNavigationIntent(intent(list, { kind: "other" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ ...list, moduleName: "../bad" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ ...list, operation: "delete" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ ...list, viewName: "form", recordId: "4/2" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ moduleName: "sales", viewName: "custom", customRoute: "https://example.com/admin/x" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ moduleName: "sales", viewName: "custom", customRoute: "//evil/admin/x" })), null);
        assert.equal(resolveAdminNavigationIntent(intent({ moduleName: "sales", viewName: "custom", customRoute: "/settings" })), null);
        assert.equal(resolveAdminNavigationIntent(null), null);
    });
});

describe("describeToolResult", () => {
    it("reads the outcome from the return code and falls back to the preceding tool name", () => {
        assert.deepEqual(describeToolResult(normalizeAgentFrame({ type: "ToolResult", data: { returncode: 0 } }), "content_crud"),
            { toolName: "content_crud", status: "completed", toolCallId: null });
        assert.deepEqual(describeToolResult(normalizeAgentFrame({ type: "ToolResult", data: { tool_name: "run_sql", returncode: 1, tool_call_id: "c1" } }), "other"),
            { toolName: "run_sql", status: "failed", toolCallId: "c1" });
        assert.deepEqual(describeToolResult(normalizeAgentFrame({ type: "ToolResult", data: { status: "timeout" } })),
            { toolName: null, status: "timeout", toolCallId: null });
        assert.equal(describeToolResult(normalizeAgentFrame({ type: "ToolResult", data: { error: "boom" } })).status, "failed");
    });
});

describe("initial prompt keys", () => {
    it("are remembered per tab once consumed", () => {
        const store = new Map<string, string>();
        const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
        Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => { store.set(key, value); },
        } });
        try {
            assert.equal(isInitialPromptConsumed("draft-1"), false);
            markInitialPromptConsumed("draft-1");
            assert.equal(isInitialPromptConsumed("draft-1"), true);
            assert.equal(isInitialPromptConsumed("draft-2"), false);
            assert.ok(store.has("solid-agent.initial-prompt.draft-1"));
        } finally {
            if (original) Object.defineProperty(globalThis, "sessionStorage", original);
        }
    });
});
