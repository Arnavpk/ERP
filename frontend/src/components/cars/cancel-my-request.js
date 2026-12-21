"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { cancelMyCarRequestAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";

export function CancelMyCarRequest({ requestId, assigned }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useServerAction(cancelMyCarRequestAction, { onSuccess: () => setOpen(false) });
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Undo2 /> Cancel
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={assigned ? "Cancel this trip?" : "Cancel this request?"}
        description={assigned ? "The admin will be told the car is no longer needed." : "You can submit a new request any time."}
        confirmLabel={assigned ? "Cancel trip" : "Cancel request"}
        destructive
        pending={pending}
        onConfirm={() => run(requestId)}
      />
    </>
  );
}
