"use client";

import { useState } from "react";
import { Building2, Menu } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { NavLinks } from "./nav";
import { UserMenu } from "./user-menu";
import { NotificationBell } from "./notification-bell";

function SidebarBody({ user, nav, badges, onNavigate }) {
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Brand />
      <div className="flex-1 overflow-y-auto">
        <NavLinks groups={nav} badges={badges} onNavigate={onNavigate} />
      </div>
      <div className="border-t pt-3">
        <UserMenu user={user} />
      </div>
    </div>
  );
}

export function AppShell({ user, nav, badges, children }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r bg-sidebar lg:block">
        <SidebarBody user={user} nav={nav} badges={badges} />
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBody user={user} nav={nav} badges={badges} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur lg:px-8">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <Brand compact className="lg:hidden" />
          <span className="hidden items-center gap-1.5 rounded-md border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:flex">
            <Building2 className="size-3.5" /> {user.scopeLabel}
          </span>
          <div className="flex-1" />
          <NotificationBell />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
