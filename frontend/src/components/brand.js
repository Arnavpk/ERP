import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ className, compact = false }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Building2 className="size-4" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-sm font-semibold">Office Manager</div>
          <div className="text-xs text-muted-foreground">Office management</div>
        </div>
      )}
    </div>
  );
}
