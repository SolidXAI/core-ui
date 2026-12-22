import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    agentStatusPresentation, assignableRoles, isAdminRole, proposalIdFromPath, shortModelLabel, summarizeSystemPrompt,
} from "../src/routes/pages/admin/core/agent-hub/agentHubData.ts";

describe("agent hub data helpers", () => {
    it("reads the proposed agent id from a proposal path only", () => {
        assert.equal(proposalIdFromPath("/admin/core/solid-core/agent-registry/propose/17"), 17);
        assert.equal(proposalIdFromPath("/admin/core/solid-core/agent-registry/propose/17/?x=1"), 17);
        assert.equal(proposalIdFromPath("/admin/core/solid-core/agent-registry/propose/new"), null);
        assert.equal(proposalIdFromPath("/admin/core/solid-core/agent-registry/editor/17"), null);
    });

    it("offers every role but Internal User, and recognises the admin role", () => {
        const roles = [{ name: "Admin" }, { name: "Internal User" }, { name: "Public" }];
        assert.deepEqual(assignableRoles(roles).map((role) => role.name), ["Admin", "Public"]);
        assert.deepEqual(roles.map(isAdminRole), [true, false, false]);
        assert.equal(isAdminRole(undefined), false);
    });

    it("maps statuses to hub labels", () => {
        assert.deepEqual(agentStatusPresentation("active"), { label: "Live", tone: "ok" });
        assert.deepEqual(agentStatusPresentation("disabled"), { label: "Archived", tone: "muted" });
        assert.deepEqual(agentStatusPresentation("proposed"), { label: "Proposed", tone: "accent" });
        assert.deepEqual(agentStatusPresentation(undefined), { label: "Draft", tone: "neutral" });
    });

    it("shortens provider-qualified model keys", () => {
        assert.equal(shortModelLabel("anthropic:claude-sonnet-5-5"), "claude-sonnet-5-5");
        assert.equal(shortModelLabel("gpt"), "gpt");
        assert.equal(shortModelLabel(null), "");
    });

    it("summarizes the first sentences in prompt order", () => {
        assert.deepEqual(summarizeSystemPrompt("# Role\nYou triage tickets.\n- Read **advisories**.\n- Open a `Jira` issue.\n1. Report back.\n2. Close the ticket."),
            ["You triage tickets.", "Read advisories.", "Open a Jira issue.", "Report back."]);
        assert.deepEqual(summarizeSystemPrompt("You triage tickets. You reply politely! Never close them?", 2),
            ["You triage tickets.", "You reply politely!"]);
        assert.deepEqual(summarizeSystemPrompt("   "), []);
        assert.equal(summarizeSystemPrompt(`- ${"x".repeat(300)}`)[0].length, 160);
    });
});
