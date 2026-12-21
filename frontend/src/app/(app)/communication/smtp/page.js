import { getView } from "@/lib/api";
import { CommunicationPage } from "@/components/communication/config-page";

export const metadata = { title: "SMTP configuration" };

export default async function Page() {
  const data = await getView("/communication/smtp");
  return <CommunicationPage kind="smtp" {...data} />;
}
