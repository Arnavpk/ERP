"use client";

import { useState } from "react";
import { Loader2, MoreHorizontal, Pencil, Power, ShieldPlus, Trash2 } from "lucide-react";
import { createRoleAction, deleteRoleAction, setRoleActiveAction, updateRoleAction } from "@/actions/roles";
import { PERMISSION_MODULES, permissionKey } from "@/lib/permissions.mjs";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const MODULES = PERMISSION_MODULES.map((m) => ({ ...m, actions: m.actions.filter((a) => !a.retired) }));

/**
 * Checkbox permission picker, grouped by module. Inventory and asset permissions can be limited
 * to some categories (none ticked = every category).
 * grantable: keys this person may hand out (all keys for the Admin). Others are shown disabled.
 */
function PermissionPicker({ selected, onChange, grantable, categories, invCats, setInvCats, assetCats, setAssetCats }) {
  const toggle = (key) => onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  const toggleModule = (m, on) => {
    const keys = m.actions.map((a) => permissionKey(m.module, a.action)).filter((k) => grantable.includes(k));
    onChange(on ? [...new Set([...selected, ...keys])] : selected.filter((k) => !keys.includes(k)));
  };
  const toggleId = (list, set, id) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="grid gap-3">
      {MODULES.map((m) => {
        const keys = m.actions.map((a) => permissionKey(m.module, a.action));
        const count = keys.filter((k) => selected.includes(k)).length;
        const all = keys.filter((k) => grantable.includes(k)).every((k) => selected.includes(k));
        const cats = m.module === "inventory" ? categories.inventory : m.module === "assets" ? categories.asset : null;
        const [chosen, setChosen] = m.module === "inventory" ? [invCats, setInvCats] : [assetCats, setAssetCats];
        return (
          <fieldset key={m.module} className="rounded-lg border p-3">
            <legend className="flex w-full items-center justify-between gap-2 px-1">
              <span className="text-sm font-medium">
                {m.label} <span className="text-xs font-normal text-muted-foreground">{count ? `${count} of ${keys.length}` : ""}</span>
              </span>
            </legend>
            <div className="mb-2 flex justify-end">
              <button type="button" className="text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => toggleModule(m, !all)}>
                {all ? "Clear" : "Select all"}
              </button>
            </div>
            <div className="grid gap-1 sm:grid-cols-2">
              {m.actions.map((a) => {
                const key = permissionKey(m.module, a.action);
                const disabled = !grantable.includes(key);
                return (
                  <label key={key} className={`flex items-center gap-2 rounded px-2 py-1 text-sm ${disabled ? "opacity-50" : "hover:bg-accent"}`} title={disabled ? "You don't have this permission, so you can't give it." : undefined}>
                    <input type="checkbox" name="permissions" value={key} checked={selected.includes(key)} disabled={disabled && !selected.includes(key)} onChange={() => toggle(key)} className="size-4 accent-zinc-900" />
                    {a.label}
                  </label>
                );
              })}
            </div>
            {cats && count > 0 && (
              <div className="mt-3 border-t pt-3">
                <p className="mb-1.5 text-xs text-muted-foreground">Limit to these categories (leave all unticked for every category):</p>
                <div className="flex flex-wrap gap-1.5">
                  {cats.map((c) => (
                    <label key={c.id} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${chosen.includes(c.id) ? "border-zinc-900 bg-zinc-900 text-white" : "hover:bg-accent"}`}>
                      <input type="checkbox" name={m.module === "inventory" ? "inventoryCategoryIds" : "assetCategoryIds"} value={c.id} checked={chosen.includes(c.id)} onChange={() => toggleId(chosen, setChosen, c.id)} className="sr-only" />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

/** role: { id, name, description, permissions: string[], inventoryCategoryIds, assetCategoryIds } | undefined */
function RoleForm({ role, categories, grantable, action, onDone }) {
  const [selected, setSelected] = useState(role?.permissions || []);
  const [invCats, setInvCats] = useState(role?.inventoryCategoryIds || []);
  const [assetCats, setAssetCats] = useState(role?.assetCategoryIds || []);
  const { run, pending, fieldErrors } = useServerAction(action, { onSuccess: onDone });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role name" htmlFor="role-name" error={fieldErrors.name} required>
          <Input id="role-name" name="name" defaultValue={role?.name} placeholder="e.g. Office Boy, IT Support" autoFocus />
        </Field>
        <Field label="Description" htmlFor="role-desc" error={fieldErrors.description}>
          <Textarea id="role-desc" name="description" defaultValue={role?.description || ""} rows={1} placeholder="Optional" />
        </Field>
      </div>
      <div className="max-h-[55vh] overflow-y-auto pr-1">
        <PermissionPicker selected={selected} onChange={setSelected} grantable={grantable} categories={categories} invCats={invCats} setInvCats={setInvCats} assetCats={assetCats} setAssetCats={setAssetCats} />
      </div>
      <DialogFooter>
        <span className="mr-auto self-center text-xs text-muted-foreground">{selected.length} permission(s) selected</span>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {role ? "Save role" : "Create role"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function NewRoleDialog({ categories, grantable }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <ShieldPlus /> New role
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New role</DialogTitle>
          <DialogDescription>Tick what people with this role may do. They get the combined permissions of all their roles.</DialogDescription>
        </DialogHeader>
        {open && <RoleForm categories={categories} grantable={grantable} action={createRoleAction} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

/** role: as RoleForm plus { isActive, userCount, editable } */
export function RoleRowActions({ role, categories, grantable }) {
  const [dialog, setDialog] = useState(null);
  const set = (name) => (o) => setDialog(o ? name : null);
  const toggle = useServerAction(setRoleActiveAction, { onSuccess: () => setDialog(null) });
  const remove = useServerAction(deleteRoleAction, { onSuccess: () => setDialog(null) });
  if (!role.editable) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${role.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <Pencil /> Edit role & permissions
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {role.isActive ? (
            <DropdownMenuItem onSelect={() => setDialog("deactivate")}>
              <Power /> Deactivate
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => toggle.run(role.id, true)}>
              <Power /> Activate
            </DropdownMenuItem>
          )}
          {role.userCount === 0 && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog === "edit"} onOpenChange={set("edit")}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit {role.name}</DialogTitle>
            <DialogDescription>{role.userCount ? `Changes apply right away to the ${role.userCount} person(s) with this role.` : "Nobody has this role yet."}</DialogDescription>
          </DialogHeader>
          {dialog === "edit" && <RoleForm role={role} categories={categories} grantable={grantable} action={updateRoleAction.bind(null, role.id)} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={dialog === "deactivate"}
        onOpenChange={set("deactivate")}
        title={`Deactivate ${role.name}?`}
        description={`The ${role.userCount} person(s) with this role lose its permissions until you activate it again. Nothing is deleted.`}
        confirmLabel="Deactivate"
        destructive
        pending={toggle.pending}
        onConfirm={() => toggle.run(role.id, false)}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={set("delete")}
        title={`Delete ${role.name}?`}
        description="Nobody has this role, so it can be removed completely."
        confirmLabel="Delete"
        destructive
        pending={remove.pending}
        onConfirm={() => remove.run(role.id)}
      />
    </>
  );
}
