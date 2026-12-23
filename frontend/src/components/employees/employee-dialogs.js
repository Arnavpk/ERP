"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, MoreHorizontal, Pencil, Trash2, UserCheck, UserX } from "lucide-react";
import { createEmployeeAction, deleteEmployeeAction, resetEmployeePasswordAction, setEmployeeActiveAction, updateEmployeeAction } from "@/actions/employees";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  let p = Array.from(arr, (n) => chars[n % chars.length]).join("");
  if (!/\d/.test(p)) p = p.slice(0, -1) + "7";
  if (!/[A-Za-z]/.test(p)) p = "a" + p.slice(1);
  return p;
}

function PasswordField({ error, label = "Password" }) {
  const [value, setValue] = useState("");
  return (
    <Field label={label} htmlFor="password" error={error} hint="At least 8 characters with letters and numbers. Share it with the employee securely." required>
      <div className="flex gap-2">
        <Input id="password" name="password" type="text" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="new-password" className="font-mono" />
        <Button type="button" variant="outline" onClick={() => setValue(generatePassword())}>
          Generate
        </Button>
      </div>
    </Field>
  );
}

export function EmployeeFormDialog({ employee, roles = [], canAssignRoles = false, canEmailLogin = false, trigger, open: controlledOpen, onOpenChange }) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const editing = !!employee;
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(editing ? updateEmployeeAction.bind(null, employee.id) : createEmployeeAction, {
    onSuccess: () => setOpen(false),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setFieldErrors({});
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${employee.name}` : "Add employee"}</DialogTitle>
          <DialogDescription>{editing ? "Update the employee's details." : "Create a login for a new employee."}</DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="name" error={fieldErrors.name} required>
              <Input id="name" name="name" defaultValue={employee?.name} autoFocus />
            </Field>
            <Field label="Email (login)" htmlFor="email" error={fieldErrors.email} required>
              <Input id="email" name="email" type="email" defaultValue={employee?.email} />
            </Field>
            <Field label="Department" htmlFor="department" error={fieldErrors.department}>
              <Input id="department" name="department" defaultValue={employee?.department || ""} placeholder="Optional" />
            </Field>
            <Field label="WhatsApp number" htmlFor="phone" error={fieldErrors.phone} hint="Used for WhatsApp notifications.">
              <Input id="phone" name="phone" type="tel" defaultValue={employee?.phone || ""} placeholder="+91 98765 43210" />
            </Field>
          </div>
          <ProfileFields profile={employee?.profile} errors={fieldErrors} />
          {canAssignRoles && <RolePicker roles={roles} selected={employee?.roleIds || []} />}
          {!editing && <PasswordField error={fieldErrors.password} />}
          {!editing && <LoginEmailChoice available={canEmailLogin} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {editing ? "Save changes" : "Add employee"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Send the login details by email or not. Only possible when the location has its own SMTP account. */
function LoginEmailChoice({ available }) {
  return (
    <label className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${available ? "" : "text-muted-foreground"}`}>
      <input type="checkbox" name="sendLoginEmail" value="1" defaultChecked={available} disabled={!available} className="mt-0.5 size-4 accent-zinc-900" />
      <span>
        <span className="font-medium">Email login details to the employee</span>
        <span className="block text-xs text-muted-foreground">
          {available ? "Sends their login email and password. Untick to share them yourself." : "Not available: no SMTP account is set up for this location. Share the login details yourself."}
        </span>
      </span>
    </label>
  );
}

/** Employee code, designation, joining date, alternate and emergency contact, address. */
function ProfileFields({ profile, errors }) {
  const p = profile || {};
  const anyError = ["employeeCode", "designation", "alternatePhone", "emergencyContactName", "emergencyContactPhone", "address", "dateOfJoining"].some((k) => errors[k]);
  return (
    <details className="rounded-lg border p-3 [&_summary]:cursor-pointer" open={anyError || undefined}>
      <summary className="text-sm font-medium">More details <span className="font-normal text-muted-foreground">(code, designation, emergency contact…)</span></summary>
      <input type="hidden" name="profileSubmitted" value="1" />
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <Field label="Employee code" htmlFor="employeeCode" error={errors.employeeCode}>
          <Input id="employeeCode" name="employeeCode" defaultValue={p.employeeCode || ""} placeholder="e.g. EMP-042" />
        </Field>
        <Field label="Designation" htmlFor="designation" error={errors.designation}>
          <Input id="designation" name="designation" defaultValue={p.designation || ""} />
        </Field>
        <Field label="Date of joining" htmlFor="dateOfJoining" error={errors.dateOfJoining}>
          <Input id="dateOfJoining" name="dateOfJoining" type="date" defaultValue={p.dateOfJoining || ""} />
        </Field>
        <Field label="Alternate phone" htmlFor="alternatePhone" error={errors.alternatePhone}>
          <Input id="alternatePhone" name="alternatePhone" type="tel" defaultValue={p.alternatePhone || ""} />
        </Field>
        <Field label="Emergency contact name" htmlFor="emergencyContactName" error={errors.emergencyContactName}>
          <Input id="emergencyContactName" name="emergencyContactName" defaultValue={p.emergencyContactName || ""} />
        </Field>
        <Field label="Emergency contact phone" htmlFor="emergencyContactPhone" error={errors.emergencyContactPhone}>
          <Input id="emergencyContactPhone" name="emergencyContactPhone" type="tel" defaultValue={p.emergencyContactPhone || ""} />
        </Field>
        <Field label="Address" htmlFor="address" error={errors.address} className="sm:col-span-2">
          <Input id="address" name="address" defaultValue={p.address || ""} />
        </Field>
      </div>
    </details>
  );
}

/** Checkbox list of the office's custom roles. Permissions come only from these roles. */
function RolePicker({ roles, selected }) {
  return (
    <fieldset className="grid gap-2">
      <input type="hidden" name="rolesSubmitted" value="1" />
      <legend className="mb-1 text-sm font-medium">Roles</legend>
      {roles.length === 0 ? (
        <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No roles in this office yet. Create roles first; until then this person can only see their own account.</p>
      ) : (
        <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
          {roles.map((r) => (
            <label key={r.id} className="flex items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
              <input type="checkbox" name="roleIds" value={r.id} defaultChecked={selected.includes(r.id)} className="mt-0.5 size-4 accent-zinc-900" />
              <span>
                <span className="font-medium">{r.name}</span>
                {r.description && <span className="block text-xs text-muted-foreground">{r.description}</span>}
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

export function EmployeeRowActions({ employee, roles = [], canAssignRoles = false, canEdit = true, canDeactivate = true, canDelete = false, afterDeleteHref }) {
  const [dialog, setDialog] = useState(null);
  const reset = useServerAction(resetEmployeePasswordAction.bind(null, employee.id), { onSuccess: () => setDialog(null) });
  const toggle = useServerAction(setEmployeeActiveAction, { onSuccess: () => setDialog(null) });
  const router = useRouter();
  const remove = useServerAction(deleteEmployeeAction, {
    onSuccess: () => {
      setDialog(null);
      if (afterDeleteHref) router.push(afterDeleteHref);
    },
  });
  const set = (name) => (o) => setDialog(o ? name : null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${employee.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEdit && (
            <>
              <DropdownMenuItem onSelect={() => setDialog("edit")}>
                <Pencil /> Edit details{canAssignRoles ? " & roles" : ""}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("reset")}>
                <KeyRound /> Reset password
              </DropdownMenuItem>
            </>
          )}
          {canEdit && canDeactivate && <DropdownMenuSeparator />}
          {!canDeactivate ? null : employee.isActive ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("toggle")}>
              <UserX /> Deactivate
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => toggle.run(employee.id, true)}>
              <UserCheck /> Re-activate
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "edit" && <EmployeeFormDialog employee={employee} roles={roles} canAssignRoles={canAssignRoles} open onOpenChange={set("edit")} />}

      <Dialog open={dialog === "reset"} onOpenChange={set("reset")}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset password</DialogTitle>
            <DialogDescription>Set a new password for {employee.name}. They will be signed out of all devices.</DialogDescription>
          </DialogHeader>
          <form noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              reset.run(new FormData(e.currentTarget));
            }}
          >
            <PasswordField error={reset.fieldErrors.password} label="New password" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={reset.pending}>
                {reset.pending && <Loader2 className="animate-spin" />}
                Reset password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === "toggle"}
        onOpenChange={set("toggle")}
        title={`Deactivate ${employee.name}?`}
        description="They will be signed out and can no longer log in. Their usage, asset and booking history is kept. Pending boardroom requests are withdrawn."
        confirmLabel="Deactivate"
        destructive
        pending={toggle.pending}
        onConfirm={() => toggle.run(employee.id, false)}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={set("delete")}
        title={`Delete ${employee.name}?`}
        description="This can't be undone. Their login, contact details, profile and roles are erased, and open requests are withdrawn. Past usage, asset and booking records stay under their name. To only block sign-in, deactivate them instead."
        confirmLabel="Delete"
        destructive
        pending={remove.pending}
        onConfirm={() => remove.run(employee.id)}
      />
    </>
  );
}
