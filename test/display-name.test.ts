import assert from "node:assert/strict";
import { test } from "node:test";
import { displayNameFilters, displayNameOf, displayNameToSave, nameFromTechnical } from "../src/routes/pages/admin/core/agent-hub/displayName.ts";

test("makes a readable name from a technical one", () => {
    const names: Record<string, string> = {
        search_jira_issues: "Search Jira Issues", "reply-style": "Reply Style", createIssue: "Create Issue", bash: "Bash",
        custom_api_request: "Custom API Request", run_read_only_mssql: "Run Read Only MSSQL", list_of_values: "List of Values",
        extract_from_files: "Extract from Files", from_url: "From URL", solidx_ui_discovery: "SolidX UI Discovery", run_solidctl: "Run solidctl", solidctl: "solidctl", "": "",
    };
    for (const [name, label] of Object.entries(names)) assert.equal(nameFromTechnical(name), label);
});

test("prefers the name someone gave", () => {
    assert.equal(displayNameOf({ name: "gmail_send", displayName: " Send an email " }), "Send an email");
    assert.equal(displayNameOf({ name: "gmail_send", displayName: null }), "Gmail Send");
    assert.equal(displayNameOf({ id: 4 }), "#4");
    assert.equal(displayNameOf(undefined), "");
});

test("saves only a name that differs from the automatic one", () => {
    assert.equal(displayNameToSave(" Send an email ", "gmail_send"), "Send an email");
    assert.equal(displayNameToSave("Gmail Send", "gmail_send"), null);
    assert.equal(displayNameToSave("  ", "gmail_send"), null);
});

test("finds technical names by the words people see", () => {
    const names = (search: string) => displayNameFilters(search).flatMap((filter: any) => filter.name ? [filter.name.$containsi] : []);
    assert.deepEqual(names("jira"), ["jira"]);
    assert.deepEqual(names("Search issues"), ["Search issues", "Search_issues", "Search-issues"]);
});
