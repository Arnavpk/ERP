"use client";

import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { markAllNotificationsReadAction } from "@/actions/notifications";
import { Button } from "@/components/ui/button";

export function MarkAllReadButton() {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await markAllNotificationsReadAction();
        router.refresh();
      }}
    >
      <CheckCheck /> Mark all as read
    </Button>
  );
}
