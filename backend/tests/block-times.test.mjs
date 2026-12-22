// Default date and start times offered when an Admin blocks a room (office time zone, IST by default).
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultBlockDate, upcomingStartTimes } from "@oms/shared/boardroom.js";

const room = { openMinute: 540, closeMinute: 1140 }; // 9:00 AM – 7:00 PM
const ist = (time) => new Date(`2026-12-22T${time}:00+05:30`);

test("during the day: today, starting from the next slot", () => {
  assert.equal(defaultBlockDate(room, ist("10:57")), "2026-12-22");
  assert.equal(upcomingStartTimes(room, "2026-12-22", ist("10:57"))[0], 660);
});

test("a slot that starts exactly now has already started", () => {
  assert.equal(upcomingStartTimes(room, "2026-12-22", ist("11:00"))[0], 690);
});

test("before opening, and on later days, every slot is offered", () => {
  assert.equal(upcomingStartTimes(room, "2026-12-22", ist("07:00")).length, 20);
  assert.equal(upcomingStartTimes(room, "2026-12-23", ist("18:00")).length, 20);
});

test("once the last slot has started, the default moves to tomorrow", () => {
  assert.equal(defaultBlockDate(room, ist("18:29")), "2026-12-22");
  assert.equal(defaultBlockDate(room, ist("18:30")), "2026-12-23");
});

test("the date is the office's, not UTC's", () => {
  assert.equal(defaultBlockDate(room, ist("02:00")), "2026-12-22");
});
