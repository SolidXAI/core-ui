import assert from "node:assert/strict";
import { test } from "node:test";
import { eventTimeShift } from "../src/components/core/extension/solid-core/agentToolRegistry/agentEventTime";

const emitted = Date.parse("2026-12-22T11:45:02.226Z") / 1000;

test("a wall-clock backend's offset is found from the first event that says when it was emitted", () => {
  const events = [
    { createdAt: "2026-12-22T06:15:02.200Z", eventData: "[{\"role\":\"system\"}]" },
    { createdAt: "2026-12-22T06:15:02.230Z", eventData: JSON.stringify({ timestamp: emitted }) },
  ];
  assert.equal(eventTimeShift(events), 5.5 * 3_600_000);
});

test("correct times, and events that do not say when they were emitted, are left alone", () => {
  assert.equal(eventTimeShift([{ createdAt: "2026-12-22T11:45:02.230Z", eventData: { timestamp: emitted } }]), 0);
  assert.equal(eventTimeShift([{ createdAt: "2026-12-22T11:45:02.230Z", eventData: "not json" }, { createdAt: null }]), 0);
  assert.equal(eventTimeShift([]), 0);
});
