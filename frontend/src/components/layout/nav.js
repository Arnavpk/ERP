"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, BarChart3, Building, CalendarClock, CalendarDays, CalendarPlus, ClipboardList, DoorOpen, FileSpreadsheet, FolderTree, History, Laptop, LayoutDashboard, Mail, MapPin, MessageCircle, Package, Plane, ScrollText, Settings, ShieldCheck, Tags, UserCheck, UserCog, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  dashboard: LayoutDashboard,
  inventory: Package,
  assets: Laptop,
  myAssets: Laptop,
  boardroom: CalendarDays,
  book: CalendarPlus,
  requests: ClipboardList,
  travel: Plane,
  users: Users,
  reports: BarChart3,
  settings: Settings,
  building: Building,
  audit: ScrollText,
  brand: Tags,
  location: MapPin,
  assign: UserCheck,
  admins: UserCog,
  roles: ShieldCheck,
  categories: FolderTree,
  excel: FileSpreadsheet,
  history: History,
  transfer: ArrowLeftRight,
  rooms: DoorOpen,
  availability: CalendarClock,
  mail: Mail,
  whatsapp: MessageCircle,
};

/** `groups` comes from lib/navigation.js (built on the server from the user's permissions). */
export function NavLinks({ groups = [], badges = {}, onNavigate }) {
  const pathname = usePathname();
  const items = groups.flatMap((g) => g.items);
  const activeHref = items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className="grid gap-4">
      {groups.map((group, gi) => (
        <div key={group.label || gi} className="grid gap-0.5">
          {group.label && <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/80">{group.label}</p>}
          {group.items.map(({ href, label, icon, soon }) => {
        const Icon = ICONS[icon] || LayoutDashboard;
        const active = href === activeHref;
        const badge = badges[href];
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              active && "bg-white text-foreground shadow-xs ring-1 ring-border"
            )}
          >
            <Icon className="size-4" />
            <span className="flex-1">{label}</span>
            {soon && <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Soon</span>}
            {badge > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">{badge}</span>
            )}
          </Link>
        );
          })}
        </div>
      ))}
    </nav>
  );
}
