"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { assignAdminAction } from "@/actions/admins";
import { useServerAction } from "@/components/common/use-action";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

/**
 * Brand → Location → Office → Admin. Only active brands, locations and offices are offered
 * (the server checks again). tree: [{ id, name, locations: [{ id, name, offices: [{ id, name, admin }] }] }]
 * freeAdmins: active Admin accounts that have no office right now.
 */
export function AssignmentForm({ tree, freeAdmins, defaultOfficeId, defaultAdminId }) {
  const start = useMemo(() => {
    for (const b of tree) for (const l of b.locations) for (const o of l.offices) if (o.id === defaultOfficeId) return { brandId: b.id, locationId: l.id, officeId: o.id };
    return { brandId: tree.length === 1 ? tree[0].id : "", locationId: "", officeId: "" };
  }, [tree, defaultOfficeId]);
  const [brandId, setBrandId] = useState(start.brandId);
  const [locationId, setLocationId] = useState(start.locationId);
  const [officeId, setOfficeId] = useState(start.officeId);
  const [mode, setMode] = useState(defaultAdminId || freeAdmins.length ? "existing" : "new");
  const [formKey, setFormKey] = useState(0);

  const brand = tree.find((b) => b.id === Number(brandId));
  const location = brand?.locations.find((l) => l.id === Number(locationId));
  const office = location?.offices.find((o) => o.id === Number(officeId));

  const { run, pending, fieldErrors } = useServerAction(assignAdminAction, {
    onSuccess: () => {
      setOfficeId("");
      setFormKey((k) => k + 1);
    },
  });

  if (!tree.length) {
    return (
      <Alert variant="warning">
        <AlertTriangle />
        <span>There is no active office yet. Create a brand, a location and an office first.</span>
      </Alert>
    );
  }

  return (
    <form
      key={formKey}
      noValidate
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="1. Brand" htmlFor="as-brand" required>
          <NativeSelect
            id="as-brand"
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value);
              setLocationId("");
              setOfficeId("");
            }}
          >
            <option value="">Select a brand</option>
            {tree.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="2. Location" htmlFor="as-location" required>
          <NativeSelect
            id="as-location"
            value={locationId}
            disabled={!brand}
            onChange={(e) => {
              setLocationId(e.target.value);
              setOfficeId("");
            }}
          >
            <option value="">{brand ? (brand.locations.length ? "Select a location" : "No active locations") : "Select a brand first"}</option>
            {brand?.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="3. Office" htmlFor="as-office" error={fieldErrors.officeId} required>
          <NativeSelect id="as-office" name="officeId" value={officeId} disabled={!location} onChange={(e) => setOfficeId(e.target.value)}>
            <option value="">{location ? (location.offices.length ? "Select an office" : "No active offices") : "Select a location first"}</option>
            {location?.offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.admin ? ` (Admin: ${o.admin})` : " (no Admin)"}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      {office && (
        <>
          {office.admin ? (
            <Alert variant="warning">
              <AlertTriangle />
              <div className="grid gap-2">
                <span>
                  {office.name} already has an Admin: <strong>{office.admin}</strong>. An office can have only one Admin.
                </span>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="replace" value="1" className="size-4" /> Replace {office.admin} (they are unassigned and signed out)
                </label>
              </div>
            </Alert>
          ) : (
            <Alert variant="success">
              <CheckCircle2 />
              <span>{office.name} has no Admin yet.</span>
            </Alert>
          )}

          <div className="grid gap-4 rounded-lg border p-4">
            <p className="text-sm font-medium">4. Admin</p>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="mode" value="existing" checked={mode === "existing"} onChange={() => setMode("existing")} disabled={!freeAdmins.length} className="size-4" />
                Existing Admin{freeAdmins.length ? "" : " (none available)"}
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="mode" value="new" checked={mode === "new"} onChange={() => setMode("new")} className="size-4" />
                Create a new Admin account
              </label>
            </div>

            {mode === "existing" ? (
              <Field label="Admin" htmlFor="as-user" error={fieldErrors.userId} hint="Only active Admins who are not assigned to an office are listed." required>
                <NativeSelect id="as-user" name="userId" defaultValue={defaultAdminId ?? ""}>
                  <option value="">Select an Admin</option>
                  {freeAdmins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.email})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" htmlFor="as-name" error={fieldErrors.name} required>
                  <Input id="as-name" name="name" />
                </Field>
                <Field label="Email (login)" htmlFor="as-email" error={fieldErrors.email} required>
                  <Input id="as-email" name="email" type="email" />
                </Field>
                <Field label="Password" htmlFor="as-password" error={fieldErrors.password} hint="8+ characters, letters and numbers." required>
                  <Input id="as-password" name="password" type="text" autoComplete="new-password" className="font-mono" />
                </Field>
                <Field label="WhatsApp number" htmlFor="as-phone" error={fieldErrors.phone}>
                  <Input id="as-phone" name="phone" type="tel" placeholder="Optional" />
                </Field>
              </div>
            )}
            <Field label="Note" htmlFor="as-note" error={fieldErrors.note}>
              <Input id="as-note" name="note" placeholder="Optional, e.g. covering while Priya is on leave" />
            </Field>
          </div>

          <div>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <UserPlus />}
              Assign Admin
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
