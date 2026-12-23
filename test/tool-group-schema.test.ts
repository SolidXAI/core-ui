import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(["./toolsHubData", "./toolGroupConfiguration"].includes(name) ? `${name}.ts` : name, context) });
const { emptyRow, fieldFrom, fieldTypeLabel, keyFromLabel, rowErrors, rowFrom, withoutRow, withType } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupSchema.ts");

const fields = [
    { name: "baseUrl", displayName: "Jira URL", type: "shortText", required: true, placeholder: "https://acme.test", regexPattern: "^https://" },
    { name: "authType", displayName: "Sign-in", type: "selectionStatic", selectionStaticValues: ["basic:Basic", "oauth:OAuth"], defaultValue: "basic" },
    { name: "email", displayName: "Email", type: "email", visibleWhen: { authType: ["basic"] } },
    { name: "pageSize", displayName: "Page size", type: "int", defaultValue: 50, min: 1, max: 100 },
    { name: "mapping", displayName: "Mapping", type: "json", defaultValue: { a: 1 } },
];
const errorsOf = (rows: ReturnType<typeof rowFrom>[]) => rows.map((row) => rowErrors(rows).get(row.id) ?? {});

describe("tool group field editor", () => {
    it("keeps every attribute of fields nobody changed", () => {
        const rows = fields.map((field) => rowFrom(field));
        assert.deepEqual(JSON.parse(JSON.stringify(rows.map(fieldFrom))), fields);
        assert.equal(rowErrors(rows).size, 0);
    });

    it("names types it no longer offers", () => {
        assert.deepEqual([undefined, "decimal", "int", "json", "other"].map((type) => fieldTypeLabel(type)), ["Text", "Number", "Whole number", "JSON", "other"]);
    });

    it("makes a key from the label", () => {
        assert.deepEqual(["API token", "Jira URL", " 2nd e-mail ", "!!"].map(keyFromLabel), ["apiToken", "jiraUrl", "ndEMail", ""]);
    });

    it("wants a name for every field, each used once", () => {
        assert.deepEqual(Object.keys(errorsOf([emptyRow()])[0]), ["displayName"]);
        const named = (name: string, displayName: string) => rowFrom({ name, displayName, type: "shortText" });
        const rows = [named("apiToken", "Token"), named("apiToken", "API token"), named("url", "Site"), named("site", " site "), named("", "??"), named("ok", "Fine")];
        assert.deepEqual(errorsOf(rows).map((errors) => Boolean(errors.displayName)), [true, true, true, true, true, false]);
    });

    it("checks choices", () => {
        const choice = rowFrom(fields[1]);
        const withChoices = (...choices: [string, string][]) => ({ ...choice, choices: choices.map(([value, label], id) => ({ id, value, label, isNew: false })) });
        assert.deepEqual(fieldFrom(withChoices(["basic", "Basic"], ["oauth", "oauth"], [" ", ""])).selectionStaticValues, ["basic:Basic", "oauth"]);
        for (const row of [withChoices(), withChoices(["", "Basic"]), withChoices(["a:b", "x"]), withChoices(["a", "A"], ["a", "B"])]) assert.ok(errorsOf([row])[0].choices);
        assert.ok(errorsOf([withChoices(["oauth", ""])])[0].defaultValue);
    });

    it("checks defaults", () => {
        const size = rowFrom(fields[3]);
        assert.ok(errorsOf([{ ...size, defaultInput: "500" }])[0].defaultValue);
        assert.equal(fieldFrom({ ...size, defaultInput: "20" }).defaultValue, 20);
        assert.equal("defaultValue" in fieldFrom({ ...size, defaultInput: "" }), false);
        const onOff = rowFrom({ name: "debug", displayName: "Debug", type: "boolean" });
        assert.equal("defaultValue" in fieldFrom({ ...onOff, defaultInput: false }), false);
        assert.equal(fieldFrom({ ...onOff, defaultInput: true }).defaultValue, true);
        assert.equal(fieldFrom({ ...rowFrom({ ...onOff.field, defaultValue: true }), defaultInput: false }).defaultValue, false);
    });

    it("drops the rules of the old type", () => {
        assert.deepEqual(fieldFrom(withType(rowFrom(fields[3]), "secret")), { name: "pageSize", displayName: "Page size", type: "secret" });
    });

    it("always shows a field whose condition was removed", () => {
        const rows = fields.map((field) => rowFrom(field));
        const left = withoutRow(rows, rows[1]);
        assert.deepEqual(left.map((row) => row.field.name), ["baseUrl", "email", "pageSize", "mapping"]);
        assert.equal(left[1].field.visibleWhen, undefined);
        assert.equal(left[0], rows[0]);
    });
});
