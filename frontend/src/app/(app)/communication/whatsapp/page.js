import { getView } from "@/lib/api";
import { CommunicationPage } from "@/components/communication/config-page";

export const metadata = { title: "WhatsApp configuration" };

export default async function Page() {
  const data = await getView("/communication/whatsapp");
  return <CommunicationPage kind="whatsapp" {...data} />;
}
