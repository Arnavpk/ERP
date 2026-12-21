import Link from "next/link";
import { cn } from "@/lib/utils";

const tones = {
  default: "bg-zinc-100 text-zinc-700",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-700",
  info: "bg-sky-50 text-sky-700",
};

export function StatCard({ label, value, icon: Icon, tone = "default", href, hint }) {
  const body = (
    <div className={cn("flex h-full items-start justify-between gap-3 rounded-xl border bg-card p-4 transition-colors", href && "hover:border-zinc-300 hover:bg-zinc-50/50")}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {Icon && (
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tones[tone])}>
          <Icon className="size-4" />
        </span>
      )}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
