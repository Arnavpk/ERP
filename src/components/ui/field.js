import { Label } from "./label";
import { cn } from "@/lib/utils";

/** Label + control + inline error, used by every form. */
function Field({ label, htmlFor, error, hint, required, className, children }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      {label && (
        <Label htmlFor={htmlFor}>
          {label}
          {required && <span className="text-red-500">*</span>}
        </Label>
      )}
      {children}
      {error ? <p className="text-xs text-red-600">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export { Field };
