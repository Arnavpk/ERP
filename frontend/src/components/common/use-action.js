"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * Runs a server action from a form/button, shows a toast, and exposes field errors.
 * onSuccess receives the action result.
 */
export function useServerAction(action, { successMessage, onSuccess } = {}) {
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState({});

  function run(...args) {
    return new Promise((resolve) => {
      startTransition(async () => {
        const res = await action(...args);
        if (res?.ok) {
          setFieldErrors({});
          const msg = res.message || (typeof successMessage === "function" ? successMessage(res) : successMessage);
          if (msg) toast.success(msg);
          // Saved, but something the user must act on didn't happen.
          if (res.warning) toast.warning(res.warning, { duration: 15000 });
          onSuccess?.(res);
        } else {
          setFieldErrors(res?.fieldErrors || {});
          toast.error(res?.error || "Something went wrong.");
        }
        resolve(res);
      });
    });
  }

  return { run, pending, fieldErrors, setFieldErrors };
}
