"use client";

import { useMemo, useState } from "react";
import { Ban, Check, Loader2, Minus, PackageCheck, Plus, Send, Undo2, X } from "lucide-react";
import { cancelInventoryRequestAction, createInventoryRequestAction, issueInventoryRequestAction, rejectInventoryRequestAction, returnInventoryItemAction } from "@/actions/inventory-requests";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

const fmt = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** items: [{ id, name, unit, quantity, categoryName }] the person may request. */
export function NewRequestDialog({ items }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState([{ itemId: "", quantity: "1" }]);
  const [purpose, setPurpose] = useState("");
  const byId = useMemo(() => new Map(items.map((i) => [String(i.id), i])), [items]);
  const groups = useMemo(() => Object.entries(items.reduce((a, i) => ((a[i.categoryName] ||= []).push(i), a), {})), [items]);
  const { run, pending } = useServerAction(createInventoryRequestAction, {
    onSuccess: () => {
      setOpen(false);
      setLines([{ itemId: "", quantity: "1" }]);
      setPurpose("");
    },
  });
  const set = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={!items.length}>
          <Plus /> New request
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Request items</DialogTitle>
          <DialogDescription>Ask for one or more items. You&apos;ll be notified when they are issued.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run({ purpose, lines: lines.filter((l) => l.itemId).map((l) => ({ itemId: Number(l.itemId), quantity: l.quantity })) });
          }}
        >
          <div className="grid gap-2">
            {lines.map((l, i) => {
              const item = byId.get(l.itemId);
              return (
                <div key={i} className="grid grid-cols-[1fr_110px_auto] items-end gap-2">
                  <Field label={i === 0 ? "Item" : undefined}>
                    <NativeSelect value={l.itemId} onChange={(e) => set(i, { itemId: e.target.value })} aria-label="Item">
                      <option value="">Select an item</option>
                      {groups.map(([cat, list]) => (
                        <optgroup key={cat} label={cat}>
                          {list.map((it) => (
                            <option key={it.id} value={it.id} disabled={lines.some((x, j) => j !== i && x.itemId === String(it.id))}>
                              {it.name} ({fmt(it.quantity)} {it.unit} in stock)
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label={i === 0 ? "Quantity" : undefined}>
                    <Input type="number" min="0" step="0.01" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} aria-label={`Quantity${item ? ` in ${item.unit}` : ""}`} />
                  </Field>
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls))} aria-label="Remove line" disabled={lines.length === 1}>
                    <Minus />
                  </Button>
                </div>
              );
            })}
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setLines((ls) => [...ls, { itemId: "", quantity: "1" }])}>
              <Plus /> Add another item
            </Button>
          </div>
          <Field label="Purpose" htmlFor="req-purpose">
            <Input id="req-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Optional, e.g. client meeting on Friday" maxLength={255} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !lines.some((l) => l.itemId)}>
              {pending ? <Loader2 className="animate-spin" /> : <Send />} Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** request: { id, requesterName, lines: [{ id, itemName, unit, requested, approved, issued, returned, stock }] } */
export function IssueDialog({ request }) {
  const [open, setOpen] = useState(false);
  const outstanding = (l) => Math.max(0, Math.round(((l.approved ?? l.requested) - l.issued) * 100) / 100);
  const [qty, setQty] = useState(() => Object.fromEntries(request.lines.map((l) => [l.id, String(Math.min(outstanding(l), l.stock))])));
  const { run, pending } = useServerAction(issueInventoryRequestAction, { onSuccess: () => setOpen(false) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PackageCheck /> Issue
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Issue request #{request.id}</DialogTitle>
          <DialogDescription>For {request.requesterName}. Stock goes down by what you issue; anything left stays open.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {request.lines.map((l) => (
            <div key={l.id} className="grid grid-cols-[1fr_110px] items-center gap-3 text-sm">
              <span>
                <span className="font-medium">{l.itemName}</span>
                <span className="block text-xs text-muted-foreground">
                  Asked {fmt(l.requested)} · issued {fmt(l.issued)} · {fmt(l.stock)} {l.unit} in stock
                </span>
              </span>
              <Input type="number" min="0" step="0.01" max={outstanding(l)} value={qty[l.id]} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} aria-label={`Issue ${l.itemName}`} disabled={!outstanding(l)} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => run(request.id, Object.fromEntries(Object.entries(qty).map(([k, v]) => [k, Number(v) || 0])))}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} Issue items
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RejectButton({ request, close = false }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useServerAction(rejectInventoryRequestAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <X /> {close ? "Close" : "Reject"}
      </Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={close ? `Close request #${request.id}?` : `Reject request #${request.id}?`} description={close ? `Nothing more will be issued. ${request.requesterName} keeps what was already issued and will be notified.` : `${request.requesterName} will be notified.`} confirmLabel={close ? "Close request" : "Reject"} destructive pending={pending} onConfirm={() => run(request.id, reason)}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" maxLength={255} />
      </ConfirmDialog>
    </>
  );
}

export function CancelRequestButton({ id }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useServerAction(cancelInventoryRequestAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Ban /> Cancel
      </Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={`Cancel request #${id}?`} confirmLabel="Cancel request" destructive pending={pending} onConfirm={() => run(id)} />
    </>
  );
}

/** line: { id, itemName, unit, issued, returned } */
export function ReturnButton({ line }) {
  const [open, setOpen] = useState(false);
  const open_ = Math.round((line.issued - line.returned) * 100) / 100;
  const [qty, setQty] = useState(String(open_));
  const [note, setNote] = useState("");
  const { run, pending } = useServerAction(returnInventoryItemAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Undo2 /> Return
      </Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={`Return ${line.itemName} to stock`} description={`Up to ${fmt(open_)} ${line.unit} can be returned.`} confirmLabel="Record return" pending={pending} onConfirm={() => run(line.id, qty, note)}>
        <div className="grid gap-2">
          <Input type="number" min="0" step="0.01" max={open_} value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity returned" />
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={255} />
        </div>
      </ConfirmDialog>
    </>
  );
}
