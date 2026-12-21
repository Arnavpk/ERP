"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";

/**
 * Search box + optional selects + optional date range, all synced to the URL.
 * filters: [{ name, label, options: [{ value, label }] }]
 */
export function FilterBar({ placeholder = "Search…", filters = [], dateRange = false, showSearch = true }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(sp.get("q") || "");

  useEffect(() => setQ(sp.get("q") || ""), [sp]);

  function update(changes) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  // Debounced search
  useEffect(() => {
    if (!showSearch) return;
    if ((sp.get("q") || "") === q) return;
    const t = setTimeout(() => update({ q: q.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = sp.get("q") || filters.some((f) => sp.get(f.name)) || (dateRange && (sp.get("from") || sp.get("to")));

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {showSearch && (
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="pl-9" aria-label="Search" />
        </div>
      )}
      {filters.map((f) => (
        <div key={f.name} className="sm:w-48">
          <NativeSelect value={sp.get(f.name) || ""} onChange={(e) => update({ [f.name]: e.target.value })} aria-label={f.label}>
            <option value="">{f.label}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      ))}
      {dateRange && (
        <div className="flex items-center gap-2">
          <Input type="date" value={sp.get("from") || ""} onChange={(e) => update({ from: e.target.value })} aria-label="From date" className="w-full sm:w-40" />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" value={sp.get("to") || ""} onChange={(e) => update({ to: e.target.value })} aria-label="To date" className="w-full sm:w-40" />
        </div>
      )}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            update({ q: "", from: "", to: "", ...Object.fromEntries(filters.map((f) => [f.name, ""])) });
          }}
        >
          <X /> Clear
        </Button>
      )}
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
    </div>
  );
}
