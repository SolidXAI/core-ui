import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(["./displayName", "./toolsHubData", "./toolGroupSecrets", "./toolGroupConnections"].includes(name) ? `${name}.ts` : name, context) });
const { describeSetting, draftFrom, readDraft, valuesKeptBySchemaChange, valuesLostBySchemaChange } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupConfiguration.ts");

const fields = [
    { name: "baseUrl", displayName: "Jira URL", type: "shortText", required: true, regexPattern: "^https://", regexPatternNotMatchingErrorMsg: "Start with https://" },
    { name: "token", type: "secret", required: true },
    { name: "authType", type: "selectionStatic", selectionStaticValues: ["basic:Basic", "oauth:OAuth: v2"], defaultValue: "basic" },
    { name: "email", type: "email", required: true, visibleWhen: { authType: "basic" } },
    { name: "pageSize", type: "int", defaultValue: 50, min: 1, max: 100 },
    { name: "archived", type: "boolean" },
    { name: "mapping", type: "json" },
    { name: "apiVersion", type: "shortText", defaultValue: "3", readonly: true },
    { name: "internal", type: "shortText", visible: false, required: true },
];
const filled = { baseUrl: "https://acme.test", token: "$JIRA", email: "a@b.co" };

describe("tool group configuration form", () => {
    it("opens with defaults and saves typed values", () => {
        const { values, errors, shown } = readDraft(fields, { ...draftFrom(fields, {}), ...filled, mapping: '{"a":1}' }, {});
        assert.deepEqual(errors, {});
        assert.deepEqual(values, { ...filled, authType: "basic", pageSize: 50, archived: false, mapping: { a: 1 } });
        assert.equal(shown.some((field) => field.name === "internal"), false);
    });

    it("saves an unchanged form as it was", () => {
        const saved = { ...filled, authType: "basic", pageSize: 20, archived: true, mapping: [1], internal: "kept", apiVersion: "2" };
        assert.deepEqual(readDraft(fields, draftFrom(fields, saved), saved).values, saved);
        const dates = [{ name: "from", type: "datetime" }, { name: "tags", type: "selectionStatic", isMultiSelect: true, selectionStaticValues: ["a:A", "b:B"] }];
        const savedDates = { from: "2026-01-01T09:30:00.000Z", tags: ["b"] };
        assert.deepEqual(readDraft(dates, draftFrom(dates, savedDates), savedDates).values, savedDates);
    });

    it("says what is wrong", () => {
        const draft = { ...draftFrom(fields, {}), baseUrl: "acme", email: "nope", pageSize: "500", mapping: "{" };
        assert.deepEqual(Object.keys(readDraft(fields, draft, {}).errors), ["baseUrl", "token", "email", "pageSize", "mapping"]);
        assert.equal(readDraft(fields, draft, {}).errors.baseUrl, "Start with https://");
        assert.equal(readDraft(fields, { ...draft, pageSize: "1.5" }, {}).errors.pageSize, "Enter a whole number.");
    });

    it("neither asks for nor saves a setting another choice hides", () => {
        const { values, errors } = readDraft(fields, { ...draftFrom(fields, filled), authType: "oauth" }, filled);
        assert.deepEqual(errors, {});
        assert.equal("email" in values, false);
    });

    it("names the values a schema change removes", () => {
        const next = [{ ...fields[1], type: "shortText" }, { ...fields[2], selectionStaticValues: ["oauth:OAuth"] }, { ...fields[3], displayName: "Mail" }, { name: "added", type: "int" }];
        assert.deepEqual(valuesLostBySchemaChange(fields, next, { ...filled, authType: "basic" }), ["Jira URL", "token", "authType"]);
        assert.deepEqual(valuesLostBySchemaChange(fields, [], {}), []);
    });

    it("replaces a value the schema now fixes", () => {
        const [url] = fields;
        const fixed = { ...url, readonly: true, defaultValue: "https://b" };
        assert.deepEqual(valuesLostBySchemaChange([url], [fixed], { baseUrl: "https://a" }), ["Jira URL"]);
        assert.deepEqual(valuesLostBySchemaChange([url], [fixed], { baseUrl: "https://b" }), []);
        assert.deepEqual(valuesLostBySchemaChange([fixed], [fixed], { baseUrl: "https://a" }), []);
    });

    it("keeps the values that still fit the new schema", () => {
        const values = { baseUrl: "https://a", token: "$KEY", pageSize: 20, email: "" };
        assert.deepEqual(valuesKeptBySchemaChange(fields, [{ ...fields[1], displayName: "Token" }, { ...fields[4], type: "shortText" }], values), { token: "$KEY" });
    });

    it("says what a setting is set to", () => {
        const saved = { token: "$JIRA", authType: "oauth", archived: false };
        assert.deepEqual(fields.slice(0, 6).map((field) => describeSetting(field, saved)), [
            { text: "Not set", state: "empty" }, { text: "JIRA", state: "set" }, { text: "OAuth: v2", state: "set" },
            { text: "Not set", state: "empty" }, { text: "50", state: "default" }, { text: "Off", state: "set" },
        ]);
    });
});

describe("shared connection settings", () => {
    const mailbox = { name: "mailbox", displayName: "Mailbox", type: "sharedExternalConnection", providerCode: "google" };

    it("saves the slug, or nothing", () => {
        assert.deepEqual(readDraft([mailbox], { mailbox: "team-mail" }, {}).values, { mailbox: "team-mail" });
        assert.deepEqual(readDraft([mailbox], { mailbox: "" }, { mailbox: "team-mail" }).values, {});
        assert.ok(readDraft([{ ...mailbox, required: true }], { mailbox: "" }, {}).errors.mailbox);
        assert.deepEqual(describeSetting(mailbox, { mailbox: "team-mail" }), { text: "team-mail", state: "set" });
    });

    it("drops the choice when the provider changes, as the API does", () => {
        const values = { mailbox: "team-mail" };
        assert.deepEqual(valuesLostBySchemaChange([mailbox], [{ ...mailbox, providerCode: "github" }], values), ["Mailbox"]);
        assert.deepEqual(valuesKeptBySchemaChange([mailbox], [{ ...mailbox, displayName: "Inbox" }], values), values);
    });
});
