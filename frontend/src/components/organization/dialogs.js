"use client";

import Link from "next/link";
import { useState } from "react";
import { Building, KeyRound, Loader2, MapPin, MoreHorizontal, Pencil, Plus, Power, Tags, Trash2, UserMinus, UserPlus } from "lucide-react";
import { createBrandAction, createLocationAction, createOfficeAction, setBrandActiveAction, setLocationActiveAction, setOfficeActiveAction, updateBrandAction, updateLocationAction, updateOfficeAction } from "@/actions/organization";
import { deleteAdminAction, endAdminAssignmentAction, resetAdminPasswordAction, setAdminActiveAction, updateAdminAction } from "@/actions/admins";
import { useServerAction } from "@/components/common/use-action";
import { FormDialog, RowMenu, useToggle } from "@/components/common/form-dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

// ─────────────── Brands ───────────────

function BrandFields({ brand, errors }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <Field label="Brand name" htmlFor="brand-name" error={errors.name} required>
          <Input id="brand-name" name="name" defaultValue={brand?.name} autoFocus />
        </Field>
        <Field label="Code" htmlFor="brand-code" error={errors.code} hint="Short unique code" required>
          <Input id="brand-code" name="code" defaultValue={brand?.code} className="uppercase" placeholder="e.g. IMGW" />
        </Field>
      </div>
      <Field label="Description" htmlFor="brand-desc" error={errors.description}>
        <Textarea id="brand-desc" name="description" defaultValue={brand?.description || ""} rows={2} placeholder="Optional" />
      </Field>
    </>
  );
}

export function NewBrandDialog() {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen} title="Add brand" action={createBrandAction} submitLabel="Create brand" trigger={<Button><Tags /> Add brand</Button>}>
      {(errors) => <BrandFields errors={errors} />}
    </FormDialog>
  );
}

export function BrandRowActions({ brand }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setBrandActiveAction, brand.id);
  return (
    <>
      <RowMenu label={brand.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/global/locations?brand=${brand.id}`}>
            <MapPin /> View locations
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {brand.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Activate
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${brand.name}`} action={updateBrandAction.bind(null, brand.id)}>
        {(errors) => <BrandFields brand={brand} errors={errors} />}
      </FormDialog>
      <ConfirmDialog
        open={t.confirm}
        onOpenChange={t.setConfirm}
        title={`Deactivate ${brand.name}?`}
        description={`Everyone in its ${brand.officeCount} office(s) is signed out and can't sign in, and no new Admins can be assigned there. Nothing is deleted; you can activate it again any time.`}
        confirmLabel="Deactivate"
        destructive
        pending={t.toggle.pending}
        onConfirm={t.deactivate}
      />
    </>
  );
}

// ─────────────── Locations ───────────────

function LocationFields({ location, brands, errors, fixedBrand }) {
  return (
    <>
      <Field label="Brand" htmlFor="loc-brand" error={errors.brandId} required>
        {fixedBrand ? (
          <>
            <input type="hidden" name="brandId" value={location.brandId} />
            <Input id="loc-brand" value={location.brandName} disabled />
          </>
        ) : (
          <NativeSelect id="loc-brand" name="brandId" defaultValue={location?.brandId ?? ""}>
            <option value="">Select a brand</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field label="Location name" htmlFor="loc-name" error={errors.name} required>
        <Input id="loc-name" name="name" defaultValue={location?.name} placeholder="e.g. Mumbai" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City" htmlFor="loc-city" error={errors.city}>
          <Input id="loc-city" name="city" defaultValue={location?.city || ""} />
        </Field>
        <Field label="State" htmlFor="loc-state" error={errors.state}>
          <Input id="loc-state" name="state" defaultValue={location?.state || ""} />
        </Field>
        <Field label="Country" htmlFor="loc-country" error={errors.country}>
          <Input id="loc-country" name="country" defaultValue={location?.country || ""} />
        </Field>
      </div>
    </>
  );
}

/** brands: active brands only (inactive brands can't get new locations). */
export function NewLocationDialog({ brands, defaultBrandId }) {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Add location"
      action={createLocationAction}
      submitLabel="Create location"
      wide
      trigger={
        <Button disabled={!brands.length} title={brands.length ? undefined : "Add an active brand first"}>
          <MapPin /> Add location
        </Button>
      }
    >
      {(errors) => <LocationFields location={defaultBrandId ? { brandId: defaultBrandId } : null} brands={brands} errors={errors} />}
    </FormDialog>
  );
}

export function LocationRowActions({ location }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setLocationActiveAction, location.id);
  return (
    <>
      <RowMenu label={location.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/global/offices?location=${location.id}`}>
            <Building /> View offices
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {location.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Activate
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${location.name}`} action={updateLocationAction.bind(null, location.id)} wide>
        {(errors) => <LocationFields location={location} errors={errors} fixedBrand />}
      </FormDialog>
      <ConfirmDialog
        open={t.confirm}
        onOpenChange={t.setConfirm}
        title={`Deactivate ${location.name}?`}
        description={`Everyone in its ${location.officeCount} office(s) is signed out and can't sign in, and no new Admins can be assigned there. Nothing is deleted.`}
        confirmLabel="Deactivate"
        destructive
        pending={t.toggle.pending}
        onConfirm={t.deactivate}
      />
    </>
  );
}

// ─────────────── Offices ───────────────

/** locations: [{ id, name, brandId, brandName }] — active ones only. */
function OfficeFields({ office, locations, errors }) {
  const groups = Object.values(
    locations.reduce((acc, l) => {
      (acc[l.brandId] ||= { brandName: l.brandName, items: [] }).items.push(l);
      return acc;
    }, {})
  );
  return (
    <>
      <Field label="Brand · Location" htmlFor="office-loc" error={errors.locationId} required>
        <NativeSelect id="office-loc" name="locationId" defaultValue={office?.locationId ?? ""}>
          <option value="">Select a location</option>
          {groups.map((g) => (
            <optgroup key={g.brandName} label={g.brandName}>
              {g.items.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Office name" htmlFor="office-name" error={errors.name} required>
        <Input id="office-name" name="name" defaultValue={office?.name} placeholder="e.g. Andheri Office" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" htmlFor="office-city" error={errors.city}>
          <Input id="office-city" name="city" defaultValue={office?.city || ""} placeholder="Defaults to the location's city" />
        </Field>
        <Field label="Address" htmlFor="office-address" error={errors.address}>
          <Input id="office-address" name="address" defaultValue={office?.address || ""} placeholder="Optional" />
        </Field>
      </div>
    </>
  );
}

export function NewOfficeDialog({ locations, defaultLocationId }) {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Add office"
      description="New offices start with standard inventory and asset categories and one meeting room. Assign the Admin next."
      action={createOfficeAction}
      submitLabel="Create office"
      wide
      trigger={
        <Button disabled={!locations.length} title={locations.length ? undefined : "Add an active location first"}>
          <Plus /> Add office
        </Button>
      }
    >
      {(errors) => <OfficeFields office={defaultLocationId ? { locationId: defaultLocationId } : null} locations={locations} errors={errors} />}
    </FormDialog>
  );
}

/** office: { id, name, city, address, locationId, isActive, hasAdmin }; locations: same brand, active. */
export function OfficeRowActions({ office, locations }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setOfficeActiveAction, office.id);
  const editLocations = locations.some((l) => l.id === office.locationId) ? locations : [...locations, { id: office.locationId, name: office.locationName, brandId: office.brandId, brandName: office.brandName }];
  return (
    <>
      <RowMenu label={office.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        {!office.hasAdmin && office.isActive && (
          <DropdownMenuItem asChild>
            <Link href={`/global/admin-assignments?office=${office.id}`}>
              <UserPlus /> Assign Admin
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {office.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Activate
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${office.name}`} action={updateOfficeAction.bind(null, office.id)} wide>
        {(errors) => <OfficeFields office={office} locations={editLocations} errors={errors} />}
      </FormDialog>
      <ConfirmDialog
        open={t.confirm}
        onOpenChange={t.setConfirm}
        title={`Deactivate ${office.name}?`}
        description="Everyone in this office is signed out and can't sign in. No data is deleted; you can activate it again any time."
        confirmLabel="Deactivate"
        destructive
        pending={t.toggle.pending}
        onConfirm={t.deactivate}
      />
    </>
  );
}

// ─────────────── Admin assignments & admin accounts ───────────────

export function EndAssignmentButton({ assignment }) {
  const [open, setOpen] = useState(false);
  const end = useServerAction(endAdminAssignmentAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <UserMinus /> Unassign
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Unassign ${assignment.adminName}?`}
        description={`${assignment.adminName} stops being the Admin of ${assignment.officeName} and is signed out. Their account is kept and can be assigned to another office. The assignment stays in the history.`}
        confirmLabel="Unassign"
        destructive
        pending={end.pending}
        onConfirm={() => end.run(assignment.id)}
      />
    </>
  );
}

/** admin: { id, name, email, phone, isActive, officeName } */
export function AdminRowActions({ admin }) {
  const [dialog, setDialog] = useState(null);
  const set = (name) => (o) => setDialog(o ? name : null);
  const t = useToggle(setAdminActiveAction, admin.id);
  const remove = useServerAction(deleteAdminAction, { onSuccess: () => setDialog(null) });
  return (
    <>
      <RowMenu label={admin.name}>
        <DropdownMenuItem onSelect={() => setDialog("edit")}>
          <Pencil /> Edit details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDialog("reset")}>
          <KeyRound /> Reset password
        </DropdownMenuItem>
        {admin.isActive && !admin.officeName && (
          <DropdownMenuItem asChild>
            <Link href={`/global/admin-assignments?admin=${admin.id}`}>
              <UserPlus /> Assign to an office
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {admin.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Re-activate
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </RowMenu>
      <FormDialog open={dialog === "edit"} onOpenChange={set("edit")} title={`Edit ${admin.name}`} action={updateAdminAction.bind(null, admin.id)}>
        {(errors) => (
          <>
            <Field label="Name" htmlFor={`an-${admin.id}`} error={errors.name} required>
              <Input id={`an-${admin.id}`} name="name" defaultValue={admin.name} />
            </Field>
            <Field label="Email (login)" htmlFor={`ae-${admin.id}`} error={errors.email} required>
              <Input id={`ae-${admin.id}`} name="email" type="email" defaultValue={admin.email} />
            </Field>
            <Field label="WhatsApp number" htmlFor={`ap-${admin.id}`} error={errors.phone}>
              <Input id={`ap-${admin.id}`} name="phone" type="tel" defaultValue={admin.phone || ""} />
            </Field>
          </>
        )}
      </FormDialog>
      <FormDialog open={dialog === "reset"} onOpenChange={set("reset")} title={`Reset password for ${admin.name}`} description="They are signed out of all devices." action={resetAdminPasswordAction.bind(null, admin.id)} submitLabel="Reset password">
        {(errors) => (
          <Field label="New password" htmlFor={`apw-${admin.id}`} error={errors.password} hint="8+ characters, letters and numbers." required>
            <Input id={`apw-${admin.id}`} name="password" type="text" autoComplete="new-password" className="font-mono" />
          </Field>
        )}
      </FormDialog>
      <ConfirmDialog
        open={t.confirm}
        onOpenChange={t.setConfirm}
        title={`Deactivate ${admin.name}?`}
        description={`They are signed out and can't sign in.${admin.officeName ? ` They are also unassigned from ${admin.officeName}, so you can assign a new Admin there.` : ""} History is kept.`}
        confirmLabel="Deactivate"
        destructive
        pending={t.toggle.pending}
        onConfirm={t.deactivate}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={set("delete")}
        title={`Delete ${admin.name}?`}
        description={`This can't be undone. Their login and contact details are erased.${admin.officeName ? ` ${admin.officeName} is left without an Admin until you assign a new one.` : ""} Past records stay under their name.`}
        confirmLabel="Delete"
        destructive
        pending={remove.pending}
        onConfirm={() => remove.run(admin.id)}
      />
    </>
  );
}
