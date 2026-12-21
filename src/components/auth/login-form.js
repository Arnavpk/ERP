"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { loginAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";

export function LoginForm({ next }) {
  const [state, formAction, pending] = useActionState(loginAction, null);
  const errors = state?.fieldErrors || {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state?.error && (
        <Alert variant="danger">
          <AlertCircle />
          <span>{state.error}</span>
        </Alert>
      )}
      <input type="hidden" name="next" value={next || ""} />
      <Field label="Email" htmlFor="email" error={errors.email}>
        <Input id="email" name="email" type="email" autoComplete="username" placeholder="you@company.com" defaultValue={state?.email} required autoFocus aria-invalid={!!errors.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!errors.password} />
      </Field>
      <Button type="submit" className="mt-1 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Sign in
      </Button>
    </form>
  );
}
