import { requireSuperAdmin } from "@/lib/auth";
import { CommunicationPage } from "@/components/communication/config-page";

export const metadata = { title: "SMTP configuration" };

export default async function Page() {
  await requireSuperAdmin();
  return <CommunicationPage kind="smtp" />;
}
