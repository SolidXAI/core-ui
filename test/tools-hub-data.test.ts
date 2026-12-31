import { describe, it } from "node:test";
import assert from "node:assert/strict";
import qs from "qs";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(name === "./displayName" ? `${name}.ts` : name, context) });
const { agentGroupProblems, checksumOf, envVarNameFor, groupImages, toolsToAdd, groupNameFrom, groupSecretsToLink, groupSetup, groupToolPath, groupSource, isBuiltInGroup, isPlannedGroup, isPlannedTool, toolStatusPresentation, filtersRelations, hubGroupsQuery, looseToolsQuery, missingSettings, recordFrom, sortedByName, toolGroupIdFromPath, toolDeleteSummary, toolGroupPicker, toolIdFromProposalPath } = await import("../src/routes/pages/admin/core/agent-hub/toolsHubData.ts");

describe("tools hub data helpers", () => {
    it("calls a group curated when all its tools are built in", () => {
        const group = (...types: string[]) => ({ tools: types.map((type, id) => ({ id, type })) });
        assert.deepEqual([group("solidx"), group("solidx", "custom"), group()].map(groupSource), ["curated", "team", "team"]);
        // Read only, also when somebody already added a tool of their own.
        assert.deepEqual([group("solidx"), group("solidx", "custom"), group("custom"), group(), {}].map(isBuiltInGroup), [true, true, false, false, false]);
    });

    it("shows a group's newest image", () => {
        assert.deepEqual(groupImages({}), []);
        assert.deepEqual(groupImages({ _media: { image: [{ id: 3, _full_url: "a" }, { id: 9, _full_url: "b" }, { id: 11 }] } }), [{ id: 9, url: "b" }, { id: 3, url: "a" }]);
    });

    it("adds only published tools the agent does not have", () => {
        const tools = [{ id: 1, status: "active" }, { id: 2, status: "active" }, { id: 3, status: "inactive" }];
        const links = [{ agentRegistry: { id: 5 }, agentToolRegistry: { id: 1 } }, { agentRegistry: { id: 6 }, agentToolRegistry: { id: 2 } }, { agentRegistry: null }];
        assert.deepEqual(toolsToAdd(tools, links, 5).map((tool) => tool.id), [2]);
        assert.deepEqual(toolsToAdd(tools, links, 7).map((tool) => tool.id), [1, 2]);
    });

    it("names the tools and affected agents before a delete", () => {
        const one = toolDeleteSummary([{ id: 1, name: "jira_search" }], [{ id: 5, name: "helper", title: "Helper", status: "active" }]);
        assert.deepEqual(one, { title: "Delete tool?", tools: "Jira Search", agentsIntro: "1 agent will lose this tool, and live ones go back to draft:", agents: "Helper" });
        const agents = Array.from({ length: 10 }, (_, id) => ({ id, name: `a${id}`, status: "draft" }));
        const many = toolDeleteSummary([{ id: 1, name: "x" }, { id: 2 }], agents);
        assert.equal(many.title, "Delete 2 tools?");
        assert.equal(many.tools, "X, tool #2");
        assert.equal(many.agentsIntro, "10 agents will lose these tools:");
        assert.equal(many.agents, "a0, a1, a2, a3, a4, a5, a6, a7 and 2 more");
        assert.equal(toolDeleteSummary([{ id: 1, name: "x" }], []).agents, "");
    });

    it("tells built-in tools that are not built yet from drafts", () => {
        const planned = { id: 1, type: "solidx", status: "inactive" }, draft = { id: 2, type: "custom", status: "inactive" }, ready = { id: 3, type: "solidx", status: "active" };
        assert.deepEqual([planned, draft, ready].map(isPlannedTool), [true, false, false]);
        assert.equal(toolStatusPresentation("inactive", "solidx").label, "Coming soon");
        assert.equal(toolStatusPresentation("inactive", "custom").label, "Draft");
        assert.deepEqual([[planned], [planned, ready], []].map((tools) => isPlannedGroup({ tools })), [true, false, false]);
    });

    it("hashes code like the API does", async () => {
        assert.equal(await checksumOf("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    });

    it("sorts by name without changing the list", () => {
        const records = [{ id: 1, name: "b" }, { id: 2, name: "a" }];
        assert.deepEqual(sortedByName(records).map((record) => record.id), [2, 1]);
        assert.equal(records[0].id, 1);
    });

    it("asks the API for one page of the groups that match", () => {
        const query = (filters: Partial<Parameters<typeof hubGroupsQuery>[0]>, offset = 0) =>
            qs.parse(hubGroupsQuery({ search: "", source: "all", category: "", ...filters }, offset), { depth: 10 }) as any;
        assert.deepEqual(query({}, 12), { offset: "12", limit: "24", sort: ["title:asc"], populate: ["tools", "categories"], populateMedia: ["image"] });
        const custom = { tools: { type: { $ne: "solidx" } } };
        assert.deepEqual(query({ search: "a&b", source: "curated", category: "7" }).filters.$and, [
            { $or: [{ title: { $containsi: "a&b" } }, { name: { $containsi: "a&b" } }, { description: { $containsi: "a&b" } },
                { tools: { displayName: { $containsi: "a&b" } } }, { tools: { name: { $containsi: "a&b" } } }, { tools: { description: { $containsi: "a&b" } } }] },
            { tools: { type: { $eq: "solidx" } } }, { categories: { id: { $eq: "7" } } },
        ]);
        assert.deepEqual(query({ category: "team" }).filters.$and, [custom]);
        assert.deepEqual(query({ category: "configured", source: "team" }).filters.$and,
            [{ $or: [custom, { tools: { id: { $null: "true" } } }] }, { configured: { $eq: "true" } }, { configurationSchema: { $containsi: "name" } }]);
    });

    it("loads groups again only when a filter leaves out some of their tools or categories", () => {
        const none = { search: "", source: "all", category: "" } as const;
        assert.deepEqual([none, { ...none, category: "configured" }].map(filtersRelations), [false, false]);
        assert.deepEqual([{ ...none, search: "a" }, { ...none, source: "team" } as const, { ...none, category: "7" }].map(filtersRelations), [true, true, true]);
    });

    it("asks the API for tools without a group", () => {
        const filters = (...args: Parameters<typeof looseToolsQuery>) => (qs.parse(looseToolsQuery(...args), { depth: 10 }).filters as any).$and;
        assert.deepEqual(filters("custom", "", 0), [{ toolGroup: { id: { $null: "true" } } }, { type: { $ne: "solidx" } }]);
        assert.deepEqual(filters("built-in", "mail", 0).slice(1), [{ type: { $eq: "solidx" } }, { $or: [{ displayName: { $containsi: "mail" } }, { name: { $containsi: "mail" } }, { description: { $containsi: "mail" } }] }]);
    });

    it("takes the setup state from the API's flag", () => {
        const schema = [{ name: "api_key", required: true }];
        assert.equal(groupSetup({ configured: true }), "none");
        assert.equal(groupSetup({ configurationSchema: "not json", configured: true }), "none");
        assert.equal(groupSetup({ configurationSchema: schema, configured: false }), "needs-setup");
        assert.equal(groupSetup({ configurationSchema: JSON.stringify(schema), configured: true }), "configured");
    });

    it("finds missing settings in parsed or text configuration", () => {
        const schema = [{ name: "api_key", required: true }, { name: "region", required: true, defaultValue: "eu" }];
        const missing = (group: Parameters<typeof missingSettings>[0]) => missingSettings(group).map((field) => field.name);
        assert.deepEqual(missing({}), []);
        assert.deepEqual(missing({ configurationSchema: "not json" }), []);
        assert.deepEqual(missing({ configurationSchema: schema }), ["api_key"]);
        assert.deepEqual(missing({ configurationSchema: JSON.stringify(schema), configurationValues: "{\"api_key\":\"x\"}" }), []);
        for (const api_key of ["", "  ", [], null]) assert.deepEqual(missing({ configurationSchema: schema, configurationValues: { api_key } }), ["api_key"]);
    });

    it("does not require a setting the form hides", () => {
        const schema = [
            { name: "authType", type: "selectionStatic", defaultValue: "basic" },
            { name: "email", required: true, visibleWhen: { authType: "basic" } },
        ];
        assert.equal(missingSettings({ configurationSchema: schema }).length, 1);
        assert.equal(missingSettings({ configurationSchema: schema, configurationValues: { authType: "oauth" } }).length, 0);
    });

    it("finds the group secrets an agent cannot use yet", () => {
        const jira = {
            id: 5, name: "jira", configured: true, tools: [{ id: 51 }, { id: 52 }],
            configurationSchema: JSON.stringify([{ name: "token", type: "secret", required: true }, { name: "note", type: "shortText" }]),
            configurationValues: JSON.stringify({ token: "$JIRA_TOKEN", note: "$5 plan" }),
        };
        const summary = (...args: Parameters<typeof agentGroupProblems>) =>
            agentGroupProblems(...args).map(({ toolIds, missingSecrets, needsSetup }) => ({ toolIds, missingSecrets, needsSetup }));
        assert.deepEqual(summary([jira], [52, 99], []), [{ toolIds: [52], missingSecrets: ["JIRA_TOKEN"], needsSetup: false }]);
        assert.deepEqual(summary([jira], [52], ["JIRA_TOKEN"]), []);
        assert.deepEqual(summary([jira], [99], []), []);
        assert.deepEqual(summary([{ ...jira, configured: false, configurationValues: null }], [51], []), [{ toolIds: [51], missingSecrets: [], needsSetup: true }]);
    });

    it("turns a secret key into a valid variable name", () => {
        assert.deepEqual(["JIRA_TOKEN", "jira-token", "smtp.password", "2fa"].map(envVarNameFor), ["JIRA_TOKEN", "jira_token", "smtp_password", "_2fa"]);
    });

    it("reads the tool id from a tool proposal path only", () => {
        assert.equal(toolIdFromProposalPath("/admin/core/solid-core/agent-tool-registry/propose/17?x=1"), 17);
        assert.equal(toolIdFromProposalPath("/admin/core/solid-core/agent-tool-registry/propose/new"), null);
        assert.equal(toolIdFromProposalPath("/admin/core/solid-core/agent-registry/propose/17"), null);
    });
});

describe("tool group helpers", () => {
    it("reads the group id from a tool group path only", () => {
        assert.equal(toolGroupIdFromPath("/admin/core/solid-core/agent-tool-group/propose/9"), 9);
        assert.equal(toolGroupIdFromPath("/admin/core/solid-core/agent-tool-group/propose/new"), null);
        assert.equal(toolGroupIdFromPath("/admin/core/solid-core/agent-tool-registry/propose/9"), null);
    });

    it("opens a tool in its group by name", () => {
        assert.equal(toolGroupIdFromPath(groupToolPath(9, "jira_search")), 9);
        assert.equal(groupToolPath(9, "jira_search"), "/admin/core/solid-core/agent-tool-group/propose/9?tool=jira_search");
    });

    it("makes a group name from its title", () => {
        assert.deepEqual(["Jira", " Jira Cloud (EU) ", "!!"].map(groupNameFrom), ["jira", "jira_cloud_eu", ""]);
    });

    it("finds the record in a wrapped answer", () => {
        assert.deepEqual(recordFrom({ data: { statusCode: 200, data: { id: 3 } } }), { id: 3 });
        assert.equal(recordFrom(undefined), undefined);
    });

    it("sorts picker rows under their tool group", () => {
        const picker = toolGroupPicker([{ id: 4, name: "jira", title: "Jira", configurationSchema: '[{"name":"url","required":true}]', tools: [{ id: 1 }] }]);
        assert.deepEqual([1, 2].map((id) => picker.groupOf({ id })), ["4", "none"]);
        assert.deepEqual([picker.groupInfo("4").label, picker.groupInfo("4").tag, picker.groupInfo("none").label], ["Jira", "Needs setup", "Without a group"]);
    });

    it("links the secrets of added tools once, under a free name", () => {
        const schema = [{ name: "token", type: "secret" }];
        const groups = [
            { id: 1, name: "jira", configurationSchema: schema, configurationValues: { token: "$JIRA-KEY" }, tools: [{ id: 10 }] },
            { id: 2, name: "slack", configurationSchema: schema, configurationValues: { token: "$SLACK" }, tools: [{ id: 20 }] },
        ];
        const secrets = [{ id: 1, key: "JIRA-KEY", status: "active" }, { id: 2, key: "SLACK", status: "inactive" }, { id: 3, key: "OTHER", status: "active" }];
        assert.deepEqual(groupSecretsToLink(groups, [10], secrets, []), [{ id: 1, key: "JIRA-KEY", envVarName: "JIRA_KEY" }]);
        assert.deepEqual(groupSecretsToLink(groups, [10], secrets, [{ id: 3, envVarName: "JIRA_KEY" }]), [{ id: 1, key: "JIRA-KEY", envVarName: "JIRA_KEY_2" }]);
        assert.deepEqual(groupSecretsToLink(groups, [10], secrets, [{ id: 1, envVarName: "X" }]), []);
        assert.deepEqual(groupSecretsToLink(groups, [20], secrets, []), []);
    });
});
