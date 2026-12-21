// Meeting room recommendation (pure).
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankRooms } from "../src/lib/room-recommend.mjs";

const SCREEN = 1, BOARD = 2, PROJ = 3;
const room = (id, name, capacity, amenityIds = [], extra = {}) => ({ id, name, capacity, amenityIds, isActive: true, openMinute: 540, closeMinute: 1140, workingDays: [1, 2, 3, 4, 5], ...extra });
const A = room(1, "Room A", 4);
const B = room(2, "Room B", 8, [SCREEN]);
const C = room(3, "Room C", 15, [SCREEN, BOARD, PROJ]);
const rooms = [C, A, B];

test("the brief's example: 3 attendees → Room A, the others as alternatives", () => {
  const r = rankRooms(rooms, { attendees: 3 });
  assert.equal(r.recommended.name, "Room A");
  assert.deepEqual(r.alternatives.map((x) => x.name), ["Room B", "Room C"]);
});

test("too small rooms are left out with a reason", () => {
  const r = rankRooms(rooms, { attendees: 6 });
  assert.equal(r.recommended.name, "Room B");
  assert.deepEqual(r.unavailable.map((u) => [u.room.name, u.reason]), [["Room A", "Seats only 4"]]);
});

test("requested facilities must all be there", () => {
  const r = rankRooms(rooms, { attendees: 2, amenityIds: [PROJ] }, { amenityName: (id) => ({ 3: "Projector" })[id] });
  assert.equal(r.recommended.name, "Room C");
  assert.match(r.unavailable[0].reason, /No Projector/);
});

test("same capacity: the room with fewer unrequested facilities wins", () => {
  const plain = room(4, "Room D", 8);
  const r = rankRooms([B, plain], { attendees: 5 });
  assert.equal(r.recommended.name, "Room D");
});

test("booked, closed and inactive rooms are not recommended", () => {
  const off = room(5, "Room E", 2, [], { isActive: false });
  const r = rankRooms([...rooms, off], { attendees: 2, weekday: 2, startMinute: 600, endMinute: 660 }, { busy: new Set([1]), pending: new Set([2]) });
  assert.equal(r.recommended.name, "Room B");
  assert.equal(r.recommended.hasPendingRequest, true);
  assert.deepEqual(r.unavailable.map((u) => u.reason).sort(), ["Already booked at this time", "Not accepting bookings"]);
  assert.equal(rankRooms(rooms, { attendees: 2, weekday: 0 }).recommended, null);
  assert.equal(rankRooms(rooms, { attendees: 2, startMinute: 1110, endMinute: 1200 }).recommended, null);
});

test("nothing fits → no recommendation", () => {
  const r = rankRooms(rooms, { attendees: 40 });
  assert.equal(r.recommended, null);
  assert.equal(r.unavailable.length, 3);
});
