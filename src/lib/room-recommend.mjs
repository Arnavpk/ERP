// Meeting room recommendation: pure ranking, no database, unit-tested.
//
// A room fits when it is active, open on that day and time, seats everyone, has every requested
// amenity and has no approved booking (or block) overlapping the time. Among rooms that fit, the
// best is the one with the LEAST sufficient capacity, then the fewest amenities nobody asked for
// (keeps the big, well-equipped rooms free), then by name.

/**
 * rooms:    [{ id, name, capacity, isActive, openMinute, closeMinute, workingDays: [0-6], amenityIds: [] }]
 * request:  { attendees, amenityIds?: [], weekday?: 0-6, startMinute?, endMinute? }  (time is optional)
 * busy:     Set of room ids with an approved booking overlapping the time
 * pending:  Set of room ids with a pending request overlapping the time (still bookable)
 * amenityName: (id) => label, for reasons
 * Returns { recommended, alternatives, unavailable: [{ room, reason }] }
 */
export function rankRooms(rooms, request, { busy = new Set(), pending = new Set(), amenityName = (id) => `amenity ${id}` } = {}) {
  const wanted = [...new Set(request.amenityIds || [])];
  const hasTime = request.startMinute != null && request.endMinute != null;
  const fit = [];
  const unavailable = [];
  for (const room of rooms) {
    const reason = whyNot(room, request, wanted, hasTime, busy, amenityName);
    if (reason) unavailable.push({ room, reason });
    else fit.push({ ...room, extraAmenities: room.amenityIds.filter((a) => !wanted.includes(a)).length, hasPendingRequest: pending.has(room.id) });
  }
  fit.sort((a, b) => a.capacity - b.capacity || a.extraAmenities - b.extraAmenities || a.name.localeCompare(b.name));
  unavailable.sort((a, b) => a.room.capacity - b.room.capacity || a.room.name.localeCompare(b.room.name));
  return { recommended: fit[0] || null, alternatives: fit.slice(1), unavailable };
}

function whyNot(room, request, wanted, hasTime, busy, amenityName) {
  if (!room.isActive) return "Not accepting bookings";
  if (request.attendees > room.capacity) return `Seats only ${room.capacity}`;
  const missing = wanted.filter((a) => !room.amenityIds.includes(a));
  if (missing.length) return `No ${missing.map(amenityName).join(", ")}`;
  if (request.weekday != null && !room.workingDays.includes(request.weekday)) return "Closed on this day";
  if (hasTime && (request.startMinute < room.openMinute || request.endMinute > room.closeMinute)) return "Closed at this time";
  if (hasTime && busy.has(room.id)) return "Already booked at this time";
  return null;
}
