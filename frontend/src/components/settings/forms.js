"use client";

import { useRef } from "react";
import { Loader2 } from "lucide-react";
import { changePasswordAction, updateMyProfileAction } from "@/actions/auth";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function PasswordForm() {
  const formRef = useRef(null);
  const { run, pending, fieldErrors } = useServerAction(changePasswordAction, { onSuccess: () => formRef.current?.reset() });
  return (
    <form noValidate
      ref={formRef}
      className="grid max-w-md gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      <Field label="Current password" htmlFor="currentPassword" error={fieldErrors.currentPassword} required>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" />
      </Field>
      <Field label="New password" htmlFor="newPassword" error={fieldErrors.newPassword} hint="At least 8 characters with letters and numbers." required>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={fieldErrors.confirmPassword} required>
        <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Update password
        </Button>
      </div>
    </form>
  );
}

export function ProfileForm({ user }) {
  const { run, pending, fieldErrors } = useServerAction(updateMyProfileAction);
  return (
    <form noValidate
      className="grid max-w-md gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      <Field label="Name">
        <Input value={user.name} disabled readOnly />
      </Field>
      <Field label="Email (login)" htmlFor="email" error={fieldErrors.email} required>
        <Input id="email" name="email" type="email" defaultValue={user.email} />
      </Field>
      <Field label="Phone" htmlFor="phone" error={fieldErrors.phone}>
        <Input id="phone" name="phone" type="tel" defaultValue={user.phone || ""} />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Save profile
        </Button>
      </div>
    </form>
  );
}
