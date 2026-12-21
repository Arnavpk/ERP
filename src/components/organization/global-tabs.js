import { TabLinks } from "@/components/common/tab-links";

export function GlobalTabs({ active }) {
  return (
    <TabLinks
      active={active}
      tabs={[
        { value: "brands", label: "Brands", href: "/global/brands" },
        { value: "locations", label: "Locations", href: "/global/locations" },
        { value: "offices", label: "Offices", href: "/global/offices" },
        { value: "assignments", label: "Admin assignments", href: "/global/admin-assignments" },
      ]}
    />
  );
}
