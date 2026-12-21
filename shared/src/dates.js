// Date helpers shared by server and client.
// Instants (createdAt etc.) are shown in the office time zone.
// Calendar dates (@db.Date columns: booking date, purchase date…) are stored as UTC midnight
// and are always handled as "YYYY-MM-DD" strings so they never shift across time zones.

// NEXT_PUBLIC_APP_TIMEZONE is inlined into the frontend bundle; the backend also accepts APP_TIMEZONE.
export const TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || process.env.APP_TIMEZONE || "Asia/Kolkata";

const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const dateOnlyFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" });
const dayLabelFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "short" });
const longDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Instant → "11 Dec 2026, 5:30 pm" in office time zone */
export function formatDateTime(value) {
  if (!value) return "—";
  return dateTimeFmt.format(new Date(value));
}

/** Instant → "11 Dec 2026" in office time zone */
export function formatDate(value) {
  if (!value) return "—";
  return dateFmt.format(new Date(value));
}

/** @db.Date value or "YYYY-MM-DD" → "11 Dec 2026" */
export function formatDateOnly(value) {
  if (!value) return "—";
  const d = typeof value === "string" ? isoToDbDate(value) : new Date(value);
  return dateOnlyFmt.format(d);
}

export function formatDayLabel(iso) {
  return dayLabelFmt.format(isoToDbDate(iso));
}

export function formatLongDay(iso) {
  return longDayFmt.format(isoToDbDate(iso));
}

function zonedParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

/** Today's date in the office time zone, "YYYY-MM-DD". */
export function todayISO(now = new Date()) {
  const p = zonedParts(now);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Minutes since midnight right now, in the office time zone. */
export function nowMinutes(now = new Date()) {
  const p = zonedParts(now);
  return p.hour * 60 + p.minute;
}

function tzOffsetMs(date) {
  const p = zonedParts(date);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(date.getTime() / 1000) * 1000;
}

/** "YYYY-MM-DD" (office time zone) → UTC instant of local midnight. Used for createdAt range filters. */
export function zonedDayStart(iso) {
  const guess = new Date(`${iso}T00:00:00.000Z`);
  return new Date(guess.getTime() - tzOffsetMs(guess));
}

/** End (exclusive) of a local day: start of the following day. */
export function zonedDayEnd(iso) {
  return zonedDayStart(addDaysISO(iso, 1));
}

export function isoToDbDate(iso) {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dbDateToISO(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

export function isValidISODate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return false;
  const d = isoToDbDate(iso);
  return !Number.isNaN(d.getTime()) && dbDateToISO(d) === iso;
}

export function addDaysISO(iso, days) {
  const d = isoToDbDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return dbDateToISO(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOfISO(iso) {
  return isoToDbDate(iso).getUTCDay();
}

/** Monday of the week containing iso. */
export function startOfWeekISO(iso) {
  const wd = weekdayOfISO(iso);
  return addDaysISO(iso, wd === 0 ? -6 : 1 - wd);
}

/** 570 → "9:30 AM" */
export function minutesToLabel(m) {
  const h = Math.floor(m / 60);
  const min = m % 60;
  const suffix = h >= 12 && h < 24 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${suffix}`;
}

/** 570 → "09:30" */
export function minutesToHHMM(m) {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "09:30" → 570, invalid → NaN */
export function hhmmToMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value || "");
  if (!match) return NaN;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return NaN;
  return h * 60 + m;
}

export function timeRangeLabel(start, end) {
  return `${minutesToLabel(start)} – ${minutesToLabel(end)}`;
}
