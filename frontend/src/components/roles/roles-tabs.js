import { TabLinks } from "@/components/common/tab-links";

export function RolesTabs({ active }) {
  return (
    <TabLinks
      active={active}
      tabs={[
        { value: "roles", label: "Roles", href: "/roles" },
        { value: "matrix", label: "Permission overview", href: "/roles/permissions" },
      ]}
    />
  );
}
