// WhatsApp click-to-chat helpers (https://wa.me). No API keys needed: the link opens WhatsApp
// (app or web) with the message pre-typed, and the admin presses Send.
// Shared by server and client — no secrets here.

export const DEFAULT_COUNTRY_CODE = (process.env.NEXT_PUBLIC_DEFAULT_COUNTRY_CODE || process.env.DEFAULT_COUNTRY_CODE || "91").replace(/\D/g, "");

/**
 * "+91 98765 43210" / "098765 43210" / "9876543210" → "919876543210".
 * Returns null when the number can't be a valid international number.
 */
export function normalizePhone(raw, countryCode = DEFAULT_COUNTRY_CODE) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = countryCode + digits.slice(1);
  } else if (digits.length === 10) {
    digits = countryCode + digits;
  }
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsappLink(phone, text) {
  const number = normalizePhone(phone);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** Message to the employee with the assigned car and driver. */
export function employeeTripMessage(t) {
  const lines = [
    `Hello ${t.employeeName.split(" ")[0]},`,
    "",
    "Your car booking is confirmed ✅",
    "",
    `📅 *${t.dateLabel}*`,
    `🕒 ${t.timeLabel}`,
    `📍 Pickup: ${t.pickupLocation}`,
    `🏁 Drop: ${t.dropLocation}`,
    `👥 Passengers: ${t.passengers}`,
    "",
    `🚗 *${t.carName}*${t.carColor ? ` (${t.carColor})` : ""}`,
    `🔢 ${t.registrationNumber}`,
  ];
  if (t.driverName) lines.push(`👤 Driver: ${t.driverName}${t.driverPhone ? ` — ${t.driverPhone}` : ""}`);
  if (t.adminNote) lines.push("", `📝 ${t.adminNote}`);
  lines.push("", `— ${t.officeName} Admin`);
  return lines.join("\n");
}

/** Message to the driver with the trip and the passenger's contact. */
export function driverTripMessage(t) {
  const lines = [
    `Hello ${t.driverName ? t.driverName.split(" ")[0] : ""},`.replace(" ,", ","),
    "",
    "New trip assigned 🚗",
    "",
    `📅 *${t.dateLabel}*`,
    `🕒 ${t.timeLabel}`,
    `📍 Pickup: ${t.pickupLocation}`,
    `🏁 Drop: ${t.dropLocation}`,
    `👥 Passengers: ${t.passengers}`,
    `🙋 ${t.employeeName}${t.employeePhone ? ` — ${t.employeePhone}` : ""}`,
    `🚘 ${t.carName} (${t.registrationNumber})`,
  ];
  if (t.adminNote) lines.push("", `📝 ${t.adminNote}`);
  lines.push("", `— ${t.officeName} Admin`);
  return lines.join("\n");
}
