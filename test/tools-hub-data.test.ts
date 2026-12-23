import { describe, it } from "node:test";
import assert from "node:assert/strict";
import qs from "qs";
import { agentGroupProblems, checksumOf, envVarNameFor, groupImages, toolsToAdd, groupNameFrom, groupSetup, groupToolPath, groupSource, hubGroupsQuery, looseToolsQuery, recordFrom, sortedByName, toolGroupIdFromPath, toolGroupPicker, toolIdFromProposalPath } from "../src/routes/pages/admin/core/agent-hub/toolsHubData.ts";

describe("tools hub data helpers", () => {
    it("calls a group curated when all its tools are built in", () => {
        const group = (...types: string[]) => ({ tools: types.map((type, id) => ({ id, type })) });
        assert.deepEqual([group("solidx"), group("solidx", "custom"), group()].map(groupSource), ["curated", "team", "team"]);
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

    it("hashes code like the API does", async () => {
        assert.equal(await checksumOf("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    });

    it("sorts by name without changing the list", () => {
        const records = [{ id: 1, name: "b" }, { id: 2, name: "a" }];
        assert.deepEqual(sortedByName(records).map((record) => record.id), [2, 1]);
        assert.equal(records[0].id, 1);
    });

    it("asks the API for one page of the groups that match", () => {
        const query = (filters: Partial<Parameters<typeof hubGroupsQuery>[0]>, offset = 0) => {
            const { sort, populate, populateMedia, limit, hubCounts, ...rest } = qs.parse(hubGroupsQuery({ search: "", source: "all", category: "", ...filters }, offset));
            assert.deepEqual([sort, populate, populateMedia, limit, hubCounts], [["title:asc"], ["tools", "categories"], ["image"], "12", "true"]);
            return rest;
        };
        assert.deepEqual(query({}), { offset: "0" });
        assert.deepEqual(query({ search: "a&b", source: "curated", category: "7" }, 12), { offset: "12", search: "a&b", source: "curated", category: "7" });
        assert.deepEqual(query({ category: "team" }), { offset: "0", source: "has-team-tool" });
        assert.deepEqual(query({ category: "configured", source: "team" }), { offset: "0", source: "team", setup: "configured" });
    });

    it("asks the API for tools without a group", () => {
        const filters = (...args: Parameters<typeof looseToolsQuery>) => (qs.parse(looseToolsQuery(...args), { depth: 10 }).filters as any).$and;
        assert.deepEqual(filters("custom", "", 0), [{ toolGroup: { id: { $null: "true" } } }, { type: { $ne: "solidx" } }]);
        assert.deepEqual(filters("built-in", "mail", 0).slice(1), [{ type: { $eq: "solidx" } }, { $or: [{ name: { $containsi: "mail" } }, { description: { $containsi: "mail" } }] }]);
    });

    it("reads the setup state from parsed or text configuration", () => {
        const schema = [{ name: "api_key", required: true }, { name: "region", required: true, defaultValue: "eu" }];
        assert.equal(groupSetup({}), "none");
        assert.equal(groupSetup({ configurationSchema: "not json" }), "none");
        assert.equal(groupSetup({ configurationSchema: schema }), "needs-setup");
        assert.equal(groupSetup({ configurationSchema: JSON.stringify(schema), configurationValues: "{\"api_key\":\"x\"}" }), "configured");
        for (const api_key of ["", "  ", [], null]) assert.equal(groupSetup({ configurationSchema: schema, configurationValues: { api_key } }), "needs-setup");
    });

    it("does not require a setting the form hides", () => {
        const schema = [
            { name: "authType", type: "selectionStatic", defaultValue: "basic" },
            { name: "email", required: true, visibleWhen: { authType: "basic" } },
        ];
        assert.equal(groupSetup({ configurationSchema: schema }), "needs-setup");
        assert.equal(groupSetup({ configurationSchema: schema, configurationValues: { authType: "oauth" } }), "configured");
    });

    it("finds the group secrets an agent cannot use yet", () => {
        const jira = {
            id: 5, name: "jira", tools: [{ id: 51 }, { id: 52 }],
            configurationSchema: JSON.stringify([{ name: "token", type: "secret", required: true }, { name: "note", type: "shortText" }]),
            configurationValues: JSON.stringify({ token: "$JIRA_TOKEN", note: "$5 plan" }),
        };
        const summary = (...args: Parameters<typeof agentGroupProblems>) =>
            agentGroupProblems(...args).map(({ toolIds, missingSecrets, needsSetup }) => ({ toolIds, missingSecrets, needsSetup }));
        assert.deepEqual(summary([jira], [52, 99], []), [{ toolIds: [52], missingSecrets: ["JIRA_TOKEN"], needsSetup: false }]);
        assert.deepEqual(summary([jira], [52], ["JIRA_TOKEN"]), []);
        assert.deepEqual(summary([jira], [99], []), []);
        assert.deepEqual(summary([{ ...jira, configurationValues: null }], [51], []), [{ toolIds: [51], missingSecrets: [], needsSetup: true }]);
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
        assert.deepEqual([picker.groupInfo("4").label, picker.groupInfo("4").tag, picker.groupInfo("none").label], ["Jira", "Needs setup", "Not in a group"]);
    });
});
