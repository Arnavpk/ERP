// Formatting helpers shared by the backend and the frontend (no framework imports).

/** Prisma Decimal / string / number → plain number (safe to pass to client components). */
export function toNum(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

/** 12 → "12", 2.5 → "2.5", 1200 → "1,200" */
export function fmtQty(value) {
  const n = Number(value);
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

/** Read a single string value out of Next.js searchParams. */
export function param(searchParams, key, fallback = "") {
  const v = searchParams?.[key];
  if (Array.isArray(v)) return v[0] ?? fallback;
  return v ?? fallback;
}

export function pluralize(count, word, plural = `${word}s`) {
  return `${count} ${count === 1 ? word : plural}`;
}

/** Rows per page in paginated lists (the backend's skip/take and the frontend's page links agree). */
export const PAGE_SIZE = 25;

export function pageFromParams(sp) {
  const p = Number(sp?.page);
  return Number.isInteger(p) && p > 0 ? p : 1;
}
