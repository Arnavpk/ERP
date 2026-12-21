"use client";

import { useMemo, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { createAssetAction, updateAssetAction } from "@/actions/assets";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ASSET_CONDITION_LABEL, ASSET_CONDITIONS, ASSET_GROUP_LABEL, ASSET_STATUS_LABEL } from "@/lib/constants";

/** categories: [{ id, name, group, assignable }]. `asset` present = edit mode. */
export function AssetFormDialog({ categories, asset, trigger, open: controlledOpen, onOpenChange }) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const editing = !!asset;
  const [categoryId, setCategoryId] = useState(asset ? String(asset.categoryId) : "");
  const category = categories.find((c) => String(c.id) === categoryId);
  const locationOnly = category && !category.assignable;
  const isAssigned = asset?.status === "ASSIGNED";

  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(editing ? updateAssetAction.bind(null, asset.id) : createAssetAction, {
    onSuccess: () => setOpen(false),
  });

  const groups = useMemo(() => {
    const g = {};
    for (const c of categories) (g[c.group] ||= []).push(c);
    return Object.entries(g);
  }, [categories]);

  const statusOptions = isAssigned ? ["ASSIGNED"] : ["AVAILABLE", "UNDER_MAINTENANCE", "RETIRED"];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setFieldErrors({});
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${asset.assetTag}` : "Register asset"}</DialogTitle>
          <DialogDescription>{editing ? "Update asset details, condition or status." : "Add furniture, keys, lights or IT equipment to the asset register."}</DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Asset name" htmlFor="name" error={fieldErrors.name} required>
              <Input id="name" name="name" defaultValue={asset?.name} placeholder="e.g. Laptop" aria-invalid={!!fieldErrors.name} autoFocus />
            </Field>
            <Field label="Asset ID" htmlFor="assetTag" error={fieldErrors.assetTag} hint="Unique tag, e.g. IT-LAP-004" required>
              <Input id="assetTag" name="assetTag" defaultValue={asset?.assetTag} className="uppercase" aria-invalid={!!fieldErrors.assetTag} />
            </Field>
            <Field label="Category" htmlFor="categoryId" error={fieldErrors.categoryId} required>
              <NativeSelect id="categoryId" name="categoryId" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="" disabled>
                  Select category
                </option>
                {groups.map(([group, list]) => (
                  <optgroup key={group} label={ASSET_GROUP_LABEL[group]}>
                    {list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Brand / Model" htmlFor="brandModel" error={fieldErrors.brandModel}>
              <Input id="brandModel" name="brandModel" defaultValue={asset?.brandModel || ""} placeholder="Optional" />
            </Field>
            <Field label="Serial number" htmlFor="serialNumber" error={fieldErrors.serialNumber}>
              <Input id="serialNumber" name="serialNumber" defaultValue={asset?.serialNumber || ""} placeholder="Optional" />
            </Field>
            <Field label="Purchase date" htmlFor="purchaseDate" error={fieldErrors.purchaseDate}>
              <Input id="purchaseDate" name="purchaseDate" type="date" defaultValue={asset?.purchaseDate || ""} />
            </Field>
            <Field
              label="Location"
              htmlFor="location"
              error={fieldErrors.location}
              hint={locationOnly ? "Tracked by physical location — not assigned to employees." : "Where the asset is kept."}
              required={locationOnly}
              className="sm:col-span-2"
            >
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="location" name="location" defaultValue={asset?.location || ""} placeholder="e.g. Boardroom, 1st floor" className="pl-9" aria-invalid={!!fieldErrors.location} />
              </div>
            </Field>
            <Field label="Current condition" htmlFor="condition" error={fieldErrors.condition} required>
              <NativeSelect id="condition" name="condition" defaultValue={asset?.condition || "GOOD"}>
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CONDITION_LABEL[c]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Status" htmlFor="status" error={fieldErrors.status} hint={isAssigned ? "Mark as returned to change status." : undefined} required>
              <NativeSelect id="status" name="status" defaultValue={asset?.status || "AVAILABLE"}>
                {statusOptions.map((s) => (
                  <option key={s} value={s}>
                    {ASSET_STATUS_LABEL[s]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Remarks" htmlFor="remarks" error={fieldErrors.remarks} className="sm:col-span-2">
              <Textarea id="remarks" name="remarks" defaultValue={asset?.remarks || ""} rows={2} placeholder="Optional" />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {editing ? "Save changes" : "Register asset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
