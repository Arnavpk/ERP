// Shared server view for the SMTP and WhatsApp settings pages (Super Admin).
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { ConfigRowActions, NewConfigDialog } from "@/components/communication/config-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Mail, MessageCircle } from "lucide-react";

/** Only what the browser may see: never the encrypted values, just whether they are set. */
function publicConfig(kind, c) {
  const base = { id: c.id, brandId: c.brandId, locationId: c.locationId, isActive: c.isActive, lastTestedAt: c.lastTestedAt, lastTestOk: c.lastTestOk, lastTestMessage: c.lastTestMessage };
  if (kind === "smtp") return { ...base, provider: c.provider, host: c.host, port: c.port, secure: c.secure, username: c.username, fromEmail: c.fromEmail, fromName: c.fromName, replyToEmail: c.replyToEmail, replyToName: c.replyToName, hasPassword: !!c.passwordEnc };
  return { ...base, provider: c.provider, senderId: c.senderId, apiUrl: c.apiUrl, authType: c.authType, authHeaderName: c.authHeaderName, phoneNumberId: c.phoneNumberId, businessAccountId: c.businessAccountId, hasKey: !!c.authKeyEnc, hasWebhookToken: !!c.webhookVerifyTokenEnc };
}

export async function CommunicationPage({ kind }) {
  const smtp = kind === "smtp";
  const model = smtp ? prisma.smtpConfiguration : prisma.whatsAppConfiguration;
  const [configs, brands, logs] = await Promise.all([
    model.findMany({ include: { brand: true, location: true, updatedBy: { select: { name: true } } }, orderBy: [{ isActive: "desc" }, { brand: { name: "asc" } }, { locationId: "asc" }] }),
    prisma.brand.findMany({ include: { locations: { where: { isActive: true }, orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }),
    prisma.notificationLog.findMany({ where: { channel: smtp ? "EMAIL" : "WHATSAPP" }, include: { triggeredBy: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const brandOptions = brands.map((b) => ({ id: b.id, name: b.name, isActive: b.isActive, locations: b.locations.map((l) => ({ id: l.id, name: l.name })) }));

  return (
    <>
      <PageHeader
        title={smtp ? "SMTP configuration" : "WhatsApp configuration"}
        description={smtp ? "Email accounts used to send notifications, per brand. A location can have its own account." : "WhatsApp Business API credentials per brand. A location can have its own."}
        actions={<NewConfigDialog kind={kind} brands={brandOptions} />}
      />
      <TabLinks
        active={kind}
        tabs={[
          { value: "smtp", label: "SMTP (email)", href: "/communication/smtp" },
          { value: "whatsapp", label: "WhatsApp", href: "/communication/whatsapp" },
        ]}
      />
      <Card className="mb-6">
        {configs.length === 0 ? (
          <EmptyState icon={smtp ? Mail : MessageCircle} title={smtp ? "No email accounts yet" : "No WhatsApp credentials yet"} description="Add one per brand. Notifications stay in-app until one is set up." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applies to</TableHead>
                <TableHead>{smtp ? "Server" : "Provider"}</TableHead>
                <TableHead className="hidden md:table-cell">{smtp ? "Sender" : "Sender / phone ID"}</TableHead>
                <TableHead>Connection</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {configs.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <span className="font-medium">{c.brand.name}</span>
                    <span className="block text-xs text-muted-foreground">{c.location ? c.location.name : "All locations"}</span>
                  </TableCell>
                  <TableCell>
                    {smtp ? (
                      <>
                        {c.host}:{c.port}
                        <span className="block text-xs text-muted-foreground">
                          {c.secure ? "SSL/TLS" : "STARTTLS"} · {c.username} · password {c.passwordEnc ? "saved" : "missing"}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="capitalize">{c.provider}</span>
                        <span className="block max-w-56 truncate text-xs text-muted-foreground">{c.apiUrl}</span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {smtp ? (
                      <>
                        {c.fromName && <span className="block">{c.fromName}</span>}
                        <span className="text-xs text-muted-foreground">{c.fromEmail}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">{[c.senderId, c.phoneNumberId].filter(Boolean).join(" · ") || "—"}</span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-64">
                    {c.lastTestedAt ? (
                      <>
                        <Badge variant={c.lastTestOk ? "success" : "danger"}>{c.lastTestOk ? "Working" : "Failed"}</Badge>
                        <span className="mt-1 block truncate text-xs text-muted-foreground" title={c.lastTestMessage || ""}>
                          {formatDateTime(c.lastTestedAt)} · {c.lastTestMessage}
                        </span>
                      </>
                    ) : (
                      <Badge variant="neutral">Not tested</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <ActiveBadge active={c.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <ConfigRowActions kind={kind} config={publicConfig(kind, c)} brands={brandOptions} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <h2 className="mb-3 text-base font-semibold">Recent {smtp ? "emails" : "messages"}</h2>
      <Card>
        {logs.length === 0 ? (
          <EmptyState icon={smtp ? Mail : MessageCircle} title="Nothing sent yet" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="hidden md:table-cell">Type</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(l.createdAt)}</TableCell>
                  <TableCell>
                    {l.recipient}
                    {l.subject && <span className="block max-w-64 truncate text-xs text-muted-foreground">{l.subject}</span>}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">
                    {l.templateKey === "test" ? "Test" : l.templateKey || "—"}
                    {l.triggeredBy && <span className="block text-xs">by {l.triggeredBy.name}</span>}
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Badge variant={l.status === "SENT" ? "success" : "danger"}>{l.status === "SENT" ? "Sent" : "Failed"}</Badge>
                    {l.error && <span className="mt-1 block truncate text-xs text-muted-foreground" title={l.error}>{l.error}</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
