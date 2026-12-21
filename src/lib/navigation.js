import "server-only";
import { can, canAny, isOfficeAdmin, isSuperAdmin } from "./auth";

const INVENTORY_KEYS = ["inventory.view", "inventory.request", "inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];
const ASSET_KEYS = ["assets.view", "assets.create", "assets.edit", "assets.delete", "assets.assign", "assets.unassign", "assets.transfer"];

/**
 * The sidebar for this user, built on the server from their permissions. Pages and actions check
 * permissions again on their own: hiding a link is only for convenience, never security.
 * Icons are names (see ICONS in components/layout/nav.js) so the result can go to a client component.
 */
export function buildNavigation(user) {
  if (isSuperAdmin(user)) {
    return [
      { items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }] },
      {
        label: "Global settings",
        items: [
          { href: "/global/brands", label: "Brands", icon: "brand" },
          { href: "/global/locations", label: "Locations", icon: "location" },
          { href: "/global/offices", label: "Offices", icon: "building" },
          { href: "/global/admin-assignments", label: "Admin assignments", icon: "assign" },
        ],
      },
      {
        label: "User management",
        items: [
          { href: "/admins", label: "Admin management", icon: "admins" },
          { href: "/users", label: "All users", icon: "users" },
        ],
      },
      {
        label: "Communication settings",
        items: [
          { href: "/communication/smtp", label: "SMTP configuration", icon: "mail" },
          { href: "/communication/whatsapp", label: "WhatsApp configuration", icon: "whatsapp" },
        ],
      },
      { label: "Insights", items: [
        { href: "/reports", label: "Reports & analytics", icon: "reports" },
        { href: "/audit-logs", label: "Audit logs", icon: "audit" },
      ] },
    ];
  }

  const groups = [
    { items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }] },
    {
      label: "People",
      items: [
        can(user, "employees.view") && { href: "/employees", label: "Employees", icon: "users" },
        canAny(user, ["roles.view", "roles.manage"]) && { href: "/roles", label: "Roles & permissions", icon: "roles" },
      ],
    },
    {
      label: "Inventory",
      items: [
        canAny(user, INVENTORY_KEYS) && { href: "/inventory", label: "Inventory items", icon: "inventory" },
        canAny(user, ["inventory.request", "inventory.issue", "inventory.return"]) && { href: "/inventory/requests", label: "Inventory requests", icon: "requests" },
        isOfficeAdmin(user) && { href: "/inventory/categories", label: "Categories", icon: "categories" },
        can(user, "inventory.import_export") && { href: "/inventory/excel", label: "Excel import / export", icon: "excel" },
      ],
    },
    {
      label: "Assets",
      items: [
        canAny(user, ASSET_KEYS) && { href: "/assets", label: "Asset master", icon: "assets" },
        canAny(user, ["assets.view", "assets.assign", "assets.unassign", "assets.transfer"]) && { href: "/assets/assignments", label: "Asset assignments", icon: "transfer" },
        can(user, "assets.view") && { href: "/assets/history", label: "Asset history", icon: "history" },
        isOfficeAdmin(user) && { href: "/assets/categories", label: "Asset categories", icon: "categories" },
        { href: "/my-assets", label: "My assets", icon: "myAssets" },
      ],
    },
    {
      label: "Meeting rooms",
      items: [
        isOfficeAdmin(user) && { href: "/meeting-rooms", label: "Room configuration", icon: "rooms" },
        canAny(user, ["meeting_rooms.approve", "meeting_rooms.manage"]) && { href: "/boardroom", label: "Booking requests", icon: "boardroom" },
        canAny(user, ["meeting_rooms.approve", "meeting_rooms.manage"]) && { href: "/boardroom/availability", label: "Room availability", icon: "availability" },
        canAny(user, ["meeting_rooms.approve", "meeting_rooms.manage"]) && { href: "/boardroom/history", label: "Booking history", icon: "history" },
        can(user, "meeting_rooms.request") && { href: "/boardroom/book", label: "Book a room", icon: "book" },
        can(user, "meeting_rooms.request") && { href: "/my-requests", label: "My requests", icon: "requests" },
      ],
    },
    { label: "Travel", items: [{ href: "/travel", label: "Travel Booking", icon: "travel", soon: true }] },
    {
      label: "Office",
      items: [
        can(user, "reports.view") && { href: "/reports", label: "Reports", icon: "reports" },
        isOfficeAdmin(user) && { href: "/settings", label: "Settings", icon: "settings" },
      ],
    },
  ];
  return groups.map((g) => ({ ...g, items: g.items.filter(Boolean) })).filter((g) => g.items.length);
}
