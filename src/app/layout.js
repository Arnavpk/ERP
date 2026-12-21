import "@fontsource-variable/inter";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata = {
  title: { default: "Office Manager", template: "%s · Office Manager" },
  description: "Inventory, assets and boardroom bookings in one place.",
};

export const viewport = { themeColor: "#ffffff" };

// Every page reads the session and live database data.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
