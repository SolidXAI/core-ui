import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(name === "./displayName" || name.startsWith("./tool") ? `${name}.ts` : name, context) });
const { canBeReadOnly, emptyRow, fieldFrom, fieldTypeLabel, keyFromLabel, rowErrors, rowFrom, withoutOption, withoutRow, withOption, withReadOnly, withType } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupSchema.ts");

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

    it("adds options one by one", () => {
        const empty = rowFrom({ name: "style", displayName: "Style", type: "selectionStatic" });
        assert.ok(errorsOf([empty])[0].options);
        const row = [" Plain ", "plain", "", ":", "Rich, long", "OAuth: v2"].reduce(withOption, empty);
        assert.deepEqual(fieldFrom(row).selectionStaticValues, ["Plain", "Rich, long", "OAuth v2:OAuth: v2"]);
        assert.deepEqual(errorsOf([row]), [{}]);
    });

    it("removes an option, also from the default", () => {
        const row = withoutOption(rowFrom(fields[1]), 0);
        assert.deepEqual([row.field.selectionStaticValues, "defaultValue" in fieldFrom(row)], [["oauth:OAuth"], false]);
        assert.equal(fieldFrom(withoutOption(rowFrom(fields[1]), 1)).defaultValue, "basic");
        const several = rowFrom({ ...fields[1], isMultiSelect: true, defaultValue: ["basic", "oauth"] });
        assert.deepEqual(fieldFrom(withoutOption(several, 0)).defaultValue, ["oauth"]);
        assert.ok(errorsOf([withoutOption(withoutOption(several, 0), 0)])[0].options);
    });

    it("wants a valid value for a read-only field", () => {
        const url = withReadOnly(rowFrom(fields[0]), true);
        assert.equal(url.field.required, undefined);
        assert.ok(errorsOf([url])[0].fixedValue);
        assert.ok(errorsOf([{ ...url, fixedInput: "  " }])[0].fixedValue);
        assert.equal(fieldFrom({ ...url, fixedInput: "v2" }).defaultValue, "v2");
        const size = withReadOnly(rowFrom(fields[3]), true);
        assert.ok(errorsOf([{ ...size, fixedInput: "500" }])[0].fixedValue);
        assert.equal(fieldFrom({ ...size, fixedInput: "20" }).defaultValue, 20);
        const onOff = withReadOnly(rowFrom({ name: "debug", displayName: "Debug", type: "boolean" }), true);
        assert.deepEqual([fieldFrom(onOff).defaultValue, errorsOf([onOff])[0]], [false, {}]);
        assert.deepEqual(["shortText", "secret", "selectionStatic"].map((type) => canBeReadOnly({ name: "a", type })), [true, false, false]);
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

describe("connection fields", () => {
    it("need a provider, and are never read only", () => {
        const row = withType(emptyRow(), "sharedExternalConnection");
        row.field.displayName = "Mailbox"; row.field.name = "mailbox";
        assert.deepEqual(Object.keys(errorsOf([row])[0]), ["provider"]);
        const chosen = { ...row, field: { ...row.field, providerCode: "google" } };
        assert.deepEqual(errorsOf([chosen]), [{}]);
        assert.equal(canBeReadOnly(chosen.field), false);
        assert.equal(fieldTypeLabel("sharedExternalConnection"), "Connection");
        assert.equal("providerCode" in withType(chosen, "shortText").field, false);
    });
});
