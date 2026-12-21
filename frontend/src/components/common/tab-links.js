import Link from "next/link";
import { cn } from "@/lib/utils";

/** URL-driven tabs: each tab is a link, so the selected tab survives refresh and can be shared. */
export function TabLinks({ tabs, active, className }) {
  return (
    <div className={cn("mb-4 flex gap-1 overflow-x-auto rounded-lg border bg-muted/50 p-1", className)}>
      {tabs.map((t) => (
        <Link
          key={t.value}
          href={t.href}
          scroll={false}
          className={cn(
            "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            active === t.value && "bg-background text-foreground shadow-xs ring-1 ring-border"
          )}
        >
          {t.label}
          {t.count != null && (
            <span className={cn("rounded-full px-1.5 text-[11px] font-semibold", t.countTone === "warning" ? "bg-amber-100 text-amber-800" : "bg-zinc-200/70 text-zinc-700")}>{t.count}</span>
          )}
        </Link>
      ))}
    </div>
  );
}
