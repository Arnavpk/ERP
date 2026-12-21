import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PAGE_SIZE = 25;

export function pageFromParams(sp) {
  const p = Number(sp?.page);
  return Number.isInteger(p) && p > 0 ? p : 1;
}

/** Link-based pagination that keeps the other query params. */
export function Pagination({ page, total, pageSize = PAGE_SIZE, basePath, params = {} }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    if (p > 1) q.set("page", String(p));
    else q.delete("page");
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  return (
    <div className="flex items-center justify-between gap-2 border-t px-3 py-3 text-sm text-muted-foreground">
      <span>
        Page {page} of {pages} · {total} records
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" asChild={page > 1} disabled={page <= 1}>
          {page > 1 ? <Link href={href(page - 1)}><ChevronLeft /> Prev</Link> : <span><ChevronLeft /> Prev</span>}
        </Button>
        <Button variant="outline" size="sm" asChild={page < pages} disabled={page >= pages}>
          {page < pages ? <Link href={href(page + 1)}>Next <ChevronRight /></Link> : <span>Next <ChevronRight /></span>}
        </Button>
      </div>
    </div>
  );
}
