import assert from "node:assert/strict";
import test from "node:test";
import { firstMenuPath } from "../src/helpers/menuLandingPath.ts";

test("opens the first page in menu order", () => {
  assert.equal(firstMenuPath([{ path: "/dashboard" }, { path: "/applications" }]), "/dashboard");
});

test("looks inside a group, whose own row only expands", () => {
  assert.equal(firstMenuPath([{ path: "/group", children: [{ path: "/first" }] }, { path: "/second" }]), "/first");
});

test("skips items without a page", () => {
  assert.equal(firstMenuPath([{}, { children: [{}] }, { path: "/reports", children: [] }]), "/reports");
});

test("returns nothing for an empty menu", () => {
  assert.equal(firstMenuPath([]), undefined);
  assert.equal(firstMenuPath(undefined), undefined);
});
