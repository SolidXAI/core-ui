import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's bundler adds file extensions; plain Node needs them added here.
registerHooks({ resolve: (name, context, next) => next(["./displayName", "./toolsHubData", "./toolGroupConnections"].includes(name) ? `${name}.ts` : name, context) });
const { connectionInputsError, connectionProperties, connectionSettings, unfilledConnections } = await import("../src/routes/pages/admin/core/agent-hub/connectionInputs.ts");
const { agentGroupProblems } = await import("../src/routes/pages/admin/core/agent-hub/toolsHubData.ts");

const fills = { toolGroup: "gmail", setting: "mailbox" };
const mailbox = { name: "mailbox", dataType: "externalConnection", providerCode: "google", access: "write" as const, fills };
const gmail = {
    id: 7, name: "gmail", title: "Gmail", configured: true, tools: [{ id: 71 }], configurationValues: null as string | null,
    configurationSchema: JSON.stringify([{ name: "mailbox", displayName: "Mailbox", type: "sharedExternalConnection", providerCode: "google" }, { name: "limit", type: "int" }]),
};

describe("connection inputs of an agent", () => {
    it("keeps the connection properties of a stored input, and adds none to other types", () => {
        assert.deepEqual(connectionProperties({ ...mailbox, extra: 1 }), { providerCode: "google", access: "write", fills });
        assert.deepEqual(connectionProperties({ ...mailbox, dataType: "string" }), {});
        assert.deepEqual(connectionProperties({ dataType: "externalConnection" }), { providerCode: undefined, access: "read" });
    });

    it("offers the connection settings of tool groups, with their provider", () => {
        assert.deepEqual(connectionSettings([gmail]), [{ value: JSON.stringify(["gmail", "mailbox"]), label: "Gmail: Mailbox", providerCode: "google", fills }]);
    });

    it("asks for a setting, and allows one input for each", () => {
        assert.equal(connectionInputsError([mailbox, { name: "n", dataType: "string" }]), "");
        assert.match(connectionInputsError([{ ...mailbox, fills: undefined }]), /setting mailbox fills/);
        assert.match(connectionInputsError([mailbox, { ...mailbox, name: "other" }]), /same tool group setting/);
    });

    it("warns when a linked tool has no connection from its group or an input", () => {
        assert.deepEqual(unfilledConnections(gmail, []), ["Mailbox"]);
        assert.deepEqual(unfilledConnections(gmail, [mailbox]), []);
        assert.deepEqual(unfilledConnections({ ...gmail, configurationValues: JSON.stringify({ mailbox: "team" }) }, []), []);
        const problems = (inputs: any[], toolIds = [71]) => agentGroupProblems([gmail], toolIds, [], (group) => unfilledConnections(group, inputs)).map((problem) => problem.needsConnections);
        assert.deepEqual(problems([]), [["Mailbox"]]);
        assert.deepEqual(problems([mailbox]), []);
        assert.deepEqual(problems([], [99]), []);
    });
});
