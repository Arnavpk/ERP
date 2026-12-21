"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { setupAdminAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";

export function SetupForm() {
  const [state, formAction, pending] = useActionState(setupAdminAction, null);
  const errors = state?.fieldErrors || {};

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state?.error && (
        <Alert variant="danger">
          <AlertCircle />
          <span>{state.error}</span>
        </Alert>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Your name" htmlFor="name" error={errors.name} required>
          <Input id="name" name="name" autoComplete="name" defaultValue={state?.name} aria-invalid={!!errors.name} />
        </Field>
        <Field label="Role">
          <Input value="Super Admin" disabled readOnly />
        </Field>
      </div>
      <Field label="Email" htmlFor="email" error={errors.email} required>
        <Input id="email" name="email" type="email" autoComplete="username" defaultValue={state?.email} aria-invalid={!!errors.email} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password} hint="At least 8 characters, with letters and numbers." required>
        <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} />
      </Field>
      <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword} required>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} />
      </Field>
      <Field label="Setup token" htmlFor="setupToken" error={errors.setupToken} hint="The SETUP_TOKEN value from the server's .env file." required>
        <Input id="setupToken" name="setupToken" type="password" autoComplete="off" aria-invalid={!!errors.setupToken} />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
        Create Super Admin account
      </Button>
    </form>
  );
}
