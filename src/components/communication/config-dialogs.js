"use client";

import { useState } from "react";
import { Loader2, MailCheck, MoreHorizontal, Pencil, Plug, Plus, Power, Send } from "lucide-react";
import { saveSmtpConfigAction, saveWhatsAppConfigAction, sendTestEmailAction, sendTestWhatsAppAction, setSmtpConfigActiveAction, setWhatsAppConfigActiveAction, testSmtpConfigAction, testWhatsAppConfigAction } from "@/actions/communication";
import { FormDialog } from "@/components/common/form-dialog";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

/** brands: [{ id, name, isActive, locations: [{ id, name }] }] */
function ScopeFields({ brands, config, errors }) {
  const [brandId, setBrandId] = useState(String(config?.brandId || brands[0]?.id || ""));
  const brand = brands.find((b) => String(b.id) === brandId);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Brand" htmlFor="cfg-brand" error={errors.brandId} required>
        <NativeSelect id="cfg-brand" name="brandId" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.isActive ? "" : " (inactive)"}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Location" htmlFor="cfg-location" error={errors.locationId} hint="Leave as All locations unless one location uses different credentials.">
        <NativeSelect key={brandId} id="cfg-location" name="locationId" defaultValue={config?.locationId || ""}>
          <option value="">All locations</option>
          {(brand?.locations || []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </div>
  );
}

const secretHint = (isSet) => (isSet ? "Saved and encrypted. Leave empty to keep it." : undefined);

function SmtpFields({ brands, config, errors }) {
  return (
    <>
      <ScopeFields brands={brands} config={config} errors={errors} />
      <div className="grid gap-4 sm:grid-cols-[1fr_110px_150px]">
        <Field label="SMTP host" htmlFor="smtp-host" error={errors.host} required>
          <Input id="smtp-host" name="host" defaultValue={config?.host} placeholder="smtp.example.com" autoComplete="off" />
        </Field>
        <Field label="Port" htmlFor="smtp-port" error={errors.port} required>
          <Input id="smtp-port" name="port" type="number" min="1" max="65535" defaultValue={config?.port ?? 587} />
        </Field>
        <Field label="Security" htmlFor="smtp-sec" error={errors.security} required>
          <NativeSelect id="smtp-sec" name="security" defaultValue={config ? (config.secure ? "ssl" : "starttls") : "starttls"}>
            <option value="starttls">STARTTLS (587)</option>
            <option value="ssl">SSL/TLS (465)</option>
          </NativeSelect>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Username" htmlFor="smtp-user" error={errors.username} required>
          <Input id="smtp-user" name="username" defaultValue={config?.username} autoComplete="off" />
        </Field>
        <Field label="Password" htmlFor="smtp-pass" error={errors.password} hint={secretHint(config?.hasPassword)} required={!config}>
          <Input id="smtp-pass" name="password" type="password" autoComplete="new-password" placeholder={config?.hasPassword ? "••••••••" : ""} />
        </Field>
        <Field label="Sender email" htmlFor="smtp-from" error={errors.fromEmail} required>
          <Input id="smtp-from" name="fromEmail" type="email" defaultValue={config?.fromEmail} placeholder="noreply@example.com" />
        </Field>
        <Field label="Sender name" htmlFor="smtp-fromname" error={errors.fromName}>
          <Input id="smtp-fromname" name="fromName" defaultValue={config?.fromName || ""} placeholder="e.g. Imagicaa Admin" />
        </Field>
        <Field label="Reply-to email" htmlFor="smtp-reply" error={errors.replyToEmail}>
          <Input id="smtp-reply" name="replyToEmail" type="email" defaultValue={config?.replyToEmail || ""} />
        </Field>
        <Field label="Provider label" htmlFor="smtp-provider" error={errors.provider} hint="Optional, e.g. Gmail, SES, SendGrid">
          <Input id="smtp-provider" name="provider" defaultValue={config?.provider || ""} />
        </Field>
      </div>
      <input type="hidden" name="replyToName" value={config?.replyToName || ""} />
    </>
  );
}

const PROVIDERS = [
  { value: "meta", label: "Meta Cloud API" },
  { value: "chat360", label: "Chat360" },
  { value: "netcore", label: "Netcore" },
  { value: "gupshup", label: "Gupshup" },
  { value: "custom", label: "Other / custom" },
];

function WhatsAppFields({ brands, config, errors }) {
  const [provider, setProvider] = useState(config?.provider || "meta");
  const [authType, setAuthType] = useState(config?.authType || "BEARER");
  return (
    <>
      <ScopeFields brands={brands} config={config} errors={errors} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Provider" htmlFor="wa-provider" error={errors.provider} required>
          <NativeSelect id="wa-provider" name="provider" value={provider} onChange={(e) => setProvider(e.target.value)}>
            {PROVIDERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Sender ID / number" htmlFor="wa-sender" error={errors.senderId} hint="WhatsApp business number or approved sender name">
          <Input id="wa-sender" name="senderId" defaultValue={config?.senderId || ""} />
        </Field>
      </div>
      <Field label="API endpoint" htmlFor="wa-url" error={errors.apiUrl} hint={provider === "meta" ? "{phoneNumberId} is filled in for you." : "The provider's send-message URL."} required>
        <Input id="wa-url" name="apiUrl" defaultValue={config?.apiUrl || (provider === "meta" ? "https://graph.facebook.com/v26.0/{phoneNumberId}/messages" : "")} placeholder="https://…" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="How the key is sent" htmlFor="wa-auth" error={errors.authType} required>
          <NativeSelect id="wa-auth" name="authType" value={authType} onChange={(e) => setAuthType(e.target.value)}>
            <option value="BEARER">Bearer token</option>
            <option value="API_KEY_HEADER">API key header</option>
            <option value="BASIC">Basic auth</option>
            <option value="QUERY_PARAM">Query parameter</option>
          </NativeSelect>
        </Field>
        {["API_KEY_HEADER", "QUERY_PARAM"].includes(authType) && (
          <Field label={authType === "QUERY_PARAM" ? "Parameter name" : "Header name"} htmlFor="wa-header" error={errors.authHeaderName} required>
            <Input id="wa-header" name="authHeaderName" defaultValue={config?.authHeaderName || "apikey"} />
          </Field>
        )}
      </div>
      <Field label="API access token / key" htmlFor="wa-key" error={errors.authKey} hint={secretHint(config?.hasKey)} required={!config}>
        <Input id="wa-key" name="authKey" type="password" autoComplete="new-password" placeholder={config?.hasKey ? "••••••••" : ""} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone Number ID" htmlFor="wa-pnid" error={errors.phoneNumberId} required={provider === "meta"}>
          <Input id="wa-pnid" name="phoneNumberId" defaultValue={config?.phoneNumberId || ""} />
        </Field>
        <Field label="WhatsApp Business Account ID" htmlFor="wa-waba" error={errors.businessAccountId}>
          <Input id="wa-waba" name="businessAccountId" defaultValue={config?.businessAccountId || ""} />
        </Field>
      </div>
      <Field label="Webhook verify token" htmlFor="wa-webhook" error={errors.webhookVerifyToken} hint={config?.hasWebhookToken ? "Saved and encrypted. Leave empty to keep it." : "Optional, only if you receive delivery webhooks."}>
        <Input id="wa-webhook" name="webhookVerifyToken" type="password" autoComplete="new-password" />
      </Field>
    </>
  );
}

export function NewConfigDialog({ kind, brands }) {
  const [open, setOpen] = useState(false);
  const smtp = kind === "smtp";
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      wide
      title={smtp ? "Add email (SMTP) account" : "Add WhatsApp credentials"}
      description="Credentials are encrypted before they are saved and are never shown again."
      action={(smtp ? saveSmtpConfigAction : saveWhatsAppConfigAction).bind(null, null)}
      submitLabel="Save"
      trigger={
        <Button disabled={!brands.length}>
          <Plus /> {smtp ? "Add SMTP account" : "Add WhatsApp credentials"}
        </Button>
      }
    >
      {(errors) => (smtp ? <SmtpFields brands={brands} errors={errors} /> : <WhatsAppFields brands={brands} errors={errors} />)}
    </FormDialog>
  );
}

export function ConfigRowActions({ kind, config, brands }) {
  const smtp = kind === "smtp";
  const [dialog, setDialog] = useState(null);
  const [to, setTo] = useState("");
  const [text, setText] = useState("Test message from the Office Management System.");
  const test = useServerAction(smtp ? testSmtpConfigAction : testWhatsAppConfigAction);
  const toggle = useServerAction(smtp ? setSmtpConfigActiveAction : setWhatsAppConfigActiveAction);
  const send = useServerAction(smtp ? sendTestEmailAction : sendTestWhatsAppAction, { onSuccess: () => setDialog(null) });

  return (
    <div className="flex items-center justify-end gap-1">
      <Button variant="outline" size="sm" disabled={test.pending} onClick={() => test.run(config.id)}>
        {test.pending ? <Loader2 className="animate-spin" /> : <Plug />} Test connection
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="More actions">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("send")}>
            {smtp ? <MailCheck /> : <Send />} {smtp ? "Send test email" : "Send test message"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("edit")}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant={config.isActive ? "destructive" : undefined} onSelect={() => toggle.run(config.id, !config.isActive)}>
            <Power /> {config.isActive ? "Deactivate" : "Activate"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FormDialog open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)} wide title="Edit configuration" description="Leave secret fields empty to keep the saved values." action={(smtp ? saveSmtpConfigAction : saveWhatsAppConfigAction).bind(null, config.id)}>
        {(errors) => (smtp ? <SmtpFields brands={brands} config={config} errors={errors} /> : <WhatsAppFields brands={brands} config={config} errors={errors} />)}
      </FormDialog>

      <Dialog open={dialog === "send"} onOpenChange={(o) => setDialog(o ? "send" : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{smtp ? "Send a test email" : "Send a test WhatsApp message"}</DialogTitle>
            <DialogDescription>{smtp ? `From ${config.fromEmail}.` : "Meta only delivers free text to numbers that messaged the business in the last 24 hours."}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Input value={to} onChange={(e) => setTo(e.target.value)} type={smtp ? "email" : "tel"} placeholder={smtp ? "you@example.com" : "+91 98765 43210"} aria-label="Recipient" />
            {!smtp && <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000} aria-label="Message" />}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button disabled={!to || send.pending} onClick={() => (smtp ? send.run(config.id, to) : send.run(config.id, to, text))}>
              {send.pending ? <Loader2 className="animate-spin" /> : <Send />} Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
