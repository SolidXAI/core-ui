import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type { HumanReview } from "../src/components/core/solid-agent/humanReview.ts";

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
const { humanReviewItem } = await import("../src/components/core/solid-agent/humanReview.ts");

const review = (changes: Partial<HumanReview>): HumanReview => ({
    requestId: 1, kind: "approval", question: "Q", toolName: "gmail_send_message", toolArguments: { to: ["a@b.co"] }, ...changes,
});

describe("approval card", () => {
    it("shows the tool's own text of what is approved, also for a CLI's call", () => {
        const text = "Send this email?\n\nFrom: me@acme.test\n<b>Hi</b>";
        assert.equal(humanReviewItem(review({ context: { preview: text } }), 0, false).eventData.preview, text);
        const acp = { in_flight: true, permission_options: [{ optionId: "approve", name: "Approve" }] };
        const item = humanReviewItem(review({ context: { acp, preview: text } }), 0, false);
        assert.equal(item.eventData.preview, text);
        assert.deepEqual(item.eventData.options, [{ label: "Approve", value: "approve" }]);
    });

    it("shows the arguments without one", () => {
        for (const context of [null, {}, { preview: " " }, { preview: { text: "x" } }]) {
            const { eventData } = humanReviewItem(review({ context }), 0, false);
            assert.equal(eventData.preview, undefined);
            assert.deepEqual(eventData.toolArguments, { to: ["a@b.co"] });
        }
    });

    it("ignores a preview on a question, whose context the model writes", () => {
        assert.equal(humanReviewItem(review({ kind: "input", context: { preview: "x" } }), 0, false).eventData.preview, undefined);
    });
});
