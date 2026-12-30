import { describe, it } from "node:test";
import assert from "node:assert/strict";

const { connectionHint, connectionOptions, sharedConnectionsPath } = await import("../src/routes/pages/admin/core/agent-hub/toolGroupConnections.ts");

const connection = (slug: string, status = "connected", externalAccountName: string | null = null) =>
    ({ id: 1, slug, name: slug.toUpperCase(), providerCode: "google", externalAccountName, status, ownershipType: "shared" as const });

describe("shared connection picker", () => {
    it("asks only for shared connections of the provider", () => {
        const query = new URL(sharedConnectionsPath("google", 100), "http://x").searchParams;
        assert.deepEqual(Object.fromEntries(query), { ownershipType: "shared", providerCode: "google", limit: "100", offset: "100" });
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
