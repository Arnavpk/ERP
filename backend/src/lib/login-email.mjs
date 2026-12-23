// The email a new employee gets with their login details. Pure, so it can be tested without a server.

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The sign-in page's address from APP_URL, or null when it isn't set or isn't a web address. */
export function loginUrl(appUrl) {
  if (!appUrl || !/^https?:\/\//i.test(appUrl.trim())) return null;
  return `${appUrl.trim().replace(/\/+$/, "")}/login`;
}

export function buildLoginEmail({ name, email, password, officeName, appUrl }) {
  const url = loginUrl(appUrl);
  const text = [
    `Hello ${name},`,
    `An account has been created for you in the Office Management System for ${officeName}.`,
    `Login email: ${email}\nPassword: ${password}`,
    url && `Sign in here: ${url}`,
    "Please change your password from the Account page after you sign in, and don't share this email with anyone.",
  ].filter(Boolean).join("\n\n");
  const row = (label, value) => `<tr><td style="padding:4px 16px 4px 0;color:#71717a">${label}</td><td style="padding:4px 0;font-family:monospace;font-size:15px">${escapeHtml(value)}</td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#18181b;max-width:520px">
<p>Hello ${escapeHtml(name)},</p>
<p>An account has been created for you in the Office Management System for ${escapeHtml(officeName)}.</p>
<table style="border-collapse:collapse">${row("Login email", email)}${row("Password", password)}</table>
${url ? `<p><a href="${escapeHtml(url)}">Sign in here</a></p>\n` : ""}<p>Please change your password from the Account page after you sign in, and don't share this email with anyone.</p>
</div>`;
  return { subject: `Your login details for ${officeName}`.replace(/\s+/g, " "), text, html };
}
