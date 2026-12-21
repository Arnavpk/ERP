"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { withdrawRequestAction } from "@/actions/boardroom";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";

export function WithdrawButton({ bookingId, title }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useServerAction(withdrawRequestAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Undo2 /> Withdraw
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Withdraw this request?"
        description={`“${title}” will be cancelled. You can submit a new request any time.`}
        confirmLabel="Withdraw request"
        destructive
        pending={pending}
        onConfirm={() => run(bookingId)}
      />
    </>
  );
}
