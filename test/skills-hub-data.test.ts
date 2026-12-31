import { describe, it } from "node:test";
import assert from "node:assert/strict";
import qs from "qs";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(name === "./displayName" ? `${name}.ts` : name, context) });
const { formatMarkdown, isBuiltInSkill, skillIdFromPath, skillPath, skillsQuery, skillTabCounts, textSize } = await import("../src/routes/pages/admin/core/agent-hub/skillsHubData.ts");

describe("skills hub data helpers", () => {
    it("reads the skill id only from a skill page path", () => {
        assert.equal(skillIdFromPath(skillPath(12)), 12);
        assert.equal(skillIdFromPath(`${skillPath(12)}/?x=1`), 12);
        assert.equal(skillIdFromPath(skillPath("new")), null);
        assert.equal(skillIdFromPath("/admin/core/solid-core/agent-tool-registry/propose/12"), null);
    });

    it("asks the API to filter, search and page", () => {
        const query = qs.parse(skillsQuery("custom", "jira", 12, 12), { depth: 10 }) as any;
        assert.equal(query.offset, "12");
        assert.deepEqual(query.filters.$and, [
            { type: { $ne: "solidx" } },
            { $or: [{ displayName: { $containsi: "jira" } }, { name: { $containsi: "jira" } }, { description: { $containsi: "jira" } }] },
        ]);
        assert.deepEqual([query.populate, query.fields], [["tags", "agentSkills"], undefined]);
        assert.equal((qs.parse(skillsQuery("all", "", 0, 12)) as any).filters, undefined);
    });

    it("counts third-party skills as custom", () => {
        assert.deepEqual(skillTabCounts([{ groupValue: "solidx", count: "88" }, { groupValue: "custom", count: 7 }, { groupValue: "thirdparty", count: 1 }]),
            { all: 96, custom: 8, "built-in": 88 });
        assert.equal(isBuiltInSkill({ type: "thirdparty" }), false);
    });

    it("measures the text", () => {
        assert.deepEqual(textSize("  one two\nthree "), { words: 3, tokens: 4 });
        assert.deepEqual(textSize("  "), { words: 0, tokens: 0 });
    });

    it("adds and removes Markdown formats", () => {
        for (const format of ["bold", "italic", "code"] as const) assert.equal(formatMarkdown(format, formatMarkdown(format, "text")), "text");
        assert.equal(formatMarkdown("bold", ""), "****");
        assert.equal(formatMarkdown("code", "a\nb"), "```\na\nb\n```");
        assert.equal(formatMarkdown("list", "a\n\n  b"), "- a\n\n  - b");
        assert.equal(formatMarkdown("list", "- a\n\n  - b"), "a\n\n  b");
        assert.equal(formatMarkdown("list", "- a\nb"), "- a\n- b");
        assert.equal(formatMarkdown("list", ""), "- ");
    });
});
