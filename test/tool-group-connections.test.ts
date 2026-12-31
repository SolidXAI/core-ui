import { describe, it } from "node:test";
import assert from "node:assert/strict";

const { availableConnectionsPath, connectionChoices, connectionHint, connectionOptions } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupConnections.ts");

const connection = (slug: string, status = "connected", externalAccountName: string | null = null) =>
    ({ id: 1, slug, name: slug.toUpperCase(), providerCode: "google", externalAccountName, status, ownershipType: "shared" as const });

describe("choosing a connection when a chat starts", () => {
    const own = { ...connection("mine"), ownershipType: "personal" as const, canRead: true, canWrite: true };
    const shared = { ...connection("team"), canRead: true, canWrite: false };

    it("separates the user's own connections from the shared ones", () => {
        assert.deepEqual(connectionChoices([shared, own], "read").map((group) => [group.label, group.options.map((option) => option.value)]),
            [["Your connections", ["mine"]], ["Shared connections", ["team"]]]);
    });

    it("leaves out connections without the access the agent needs", () => {
        assert.deepEqual(connectionChoices([shared, own], "write").flatMap((group) => group.options.map((option) => option.value)), ["mine"]);
        assert.deepEqual(connectionChoices([{ ...own, canRead: false }], "read"), []);
    });

    it("shows one that has to be connected again, but does not let the user pick it", () => {
        const [option] = connectionChoices([{ ...own, status: "expired" }], "read")[0].options;
        assert.equal(option.disabled, true);
        assert.match(option.label, /connected again/);
    });
});

describe("shared connection picker", () => {
    it("asks only for shared connections of the provider", () => {
        const query = new URL(availableConnectionsPath("google", true, 100), "http://x").searchParams;
        assert.deepEqual(Object.fromEntries(query), { ownershipType: "shared", providerCode: "google", limit: "100", offset: "100" });
        assert.equal(new URL(availableConnectionsPath("google", false), "http://x").searchParams.has("ownershipType"), false);
    });

    it("shows the external account, and does not offer one that has to be connected again", () => {
        const [none, ready, expired] = connectionOptions([connection("a", "connected", "team@acme.test"), connection("b", "expired")], "");
        assert.deepEqual([none.value, ready.label, ready.disabled], ["", "A (team@acme.test)", false]);
        assert.equal(expired.disabled, true);
        assert.match(expired.label, /connected again/);
    });

    it("keeps the current choice, also when it is expired or hidden from this user", () => {
        assert.equal(connectionOptions([connection("b", "expired")], "b")[1].disabled, false);
        assert.match(connectionHint([connection("b", "expired")], "b"), /connected again/);
        assert.deepEqual(connectionOptions([], "gone").map((option) => option.value), ["", "gone"]);
        assert.match(connectionHint([], "gone"), /cannot see/);
        assert.match(connectionHint([], ""), /no shared connection/);
        assert.equal(connectionHint([connection("a")], "a"), "");
    });
});
