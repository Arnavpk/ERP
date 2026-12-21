import { z } from "zod";
import { ASSET_CONDITIONS, ASSET_STATUSES, UNITS } from "@oms/shared/constants.js";
import { hhmmToMinutes, isValidISODate } from "@oms/shared/dates.js";

const trimmed = (max, label) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .optional()
    .transform((v) => (v ? v : null));

const id = (label) => z.coerce.number({ error: `Select a ${label}` }).int().positive(`Select a ${label}`);

/** Quantity typed into a form: positive (or zero when allowZero), at most 2 decimals. */
const quantity = (label, { allowZero = false } = {}) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), `${label} must be a number with up to 2 decimals`)
    .transform(Number)
    .refine((v) => (allowZero ? v >= 0 : v > 0), allowZero ? `${label} cannot be negative` : `${label} must be greater than 0`)
    .refine((v) => v <= 9_999_999, `${label} is too large`);

const isoDate = (label) =>
  z
    .string({ error: `${label} is required` })
    .refine((v) => isValidISODate(v), `Enter a valid ${label.toLowerCase()}`);

const optionalIsoDate = (label) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || isValidISODate(v), `Enter a valid ${label.toLowerCase()}`);

export const passwordSchema = z
  .string({ error: "Password is required" })
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must contain letters and numbers");

const email = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address"))
  .refine((v) => v.length <= 191, "Email is too long");

// ─────────────── Auth ───────────────

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Email is required"),
  password: z.string().min(1, "Password is required"),
});

export const setupSchema = z
  .object({
    name: trimmed(100, "Name"),
    setupToken: z.string().min(1, "Setup token is required"),
    email,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ["newPassword"], message: "Choose a different password" });

// ─────────────── Custom roles ───────────────

const idList = z.array(z.coerce.number().int().positive()).transform((a) => [...new Set(a)]);

export const roleSchema = z.object({
  name: trimmed(100, "Role name"),
  description: optionalText(255),
  permissions: z.array(z.string().max(100)).transform((a) => [...new Set(a)]),
  inventoryCategoryIds: idList,
  assetCategoryIds: idList,
});

/** roleSchema input from a form (checkbox groups arrive as repeated fields). */
export function roleInput(formData) {
  return {
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
    permissions: formData.getAll("permissions"),
    inventoryCategoryIds: formData.getAll("inventoryCategoryIds"),
    assetCategoryIds: formData.getAll("assetCategoryIds"),
  };
}

// ─────────────── Employees ───────────────

const phone = z
  .string()
  .trim()
  .max(20, "Phone number is too long")
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\+?[\d\s-]{8,20}$/.test(v), "Enter a valid phone number, e.g. +91 98765 43210");

export const employeeSchema = z.object({
  name: trimmed(100, "Name"),
  email,
  department: optionalText(100),
  phone,
});

/** Extra details kept on UserProfile (contact info stays on User so notifications can use it). */
export const profileSchema = z.object({
  employeeCode: optionalText(50),
  designation: optionalText(100),
  alternatePhone: phone,
  emergencyContactName: optionalText(100),
  emergencyContactPhone: phone,
  address: optionalText(255),
  dateOfJoining: optionalIsoDate("Joining date"),
});

export const newEmployeeSchema = employeeSchema.extend({ password: passwordSchema });

export const resetPasswordSchema = z.object({ password: passwordSchema });

// ─────────────── Inventory ───────────────

const unit = z.enum(
  UNITS.map((u) => u.value),
  { error: "Select a unit" }
);

export const itemCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(50, "Item code must be at most 50 characters")
  .refine((v) => v === "" || /^[A-Z0-9][A-Z0-9_\-/.]*$/.test(v), "Item code: letters, numbers, - _ / . only")
  .optional()
  .transform((v) => v || null);

export const inventoryItemSchema = z.object({
  itemCode: itemCodeSchema,
  name: trimmed(150, "Item name"),
  categoryId: id("category"),
  description: optionalText(500),
  unit,
  minStockLevel: quantity("Minimum stock level", { allowZero: true }),
  location: optionalText(150),
});

export const newInventoryItemSchema = inventoryItemSchema.extend({
  quantity: quantity("Available quantity", { allowZero: true }),
});

export const stockMovementSchema = z.object({
  itemId: id("item"),
  quantity: quantity("Quantity"),
  note: optionalText(255),
});

export const usageSchema = z.object({
  itemId: id("item"),
  quantity: quantity("Quantity"),
  note: optionalText(255),
});

export const inventoryCategorySchema = z.object({
  name: trimmed(100, "Category name"),
  code: z.string({ error: "Code is required" }).trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, "Code: 2–10 letters or numbers"),
  description: optionalText(255),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

export const inventoryRequestSchema = z.object({
  purpose: optionalText(255),
  lines: z
    .array(z.object({ itemId: z.coerce.number().int().positive(), quantity: z.coerce.number().positive("Quantity must be greater than 0").max(9_999_999).refine((v) => Math.round(v * 100) === v * 100, "Up to 2 decimals") }))
    .min(1, "Add at least one item")
    .max(50, "At most 50 items per request")
    .refine((l) => new Set(l.map((x) => x.itemId)).size === l.length, "Each item can appear only once"),
});

// ─────────────── Assets ───────────────

export const assetSchema = z.object({
  name: trimmed(150, "Asset name"),
  categoryId: id("category"),
  assetTag: trimmed(50, "Asset ID").transform((v) => v.toUpperCase()),
  brandModel: optionalText(150),
  serialNumber: optionalText(100),
  purchaseDate: optionalIsoDate("Purchase date"),
  location: optionalText(150),
  condition: z.enum(ASSET_CONDITIONS, { error: "Select a condition" }),
  status: z.enum(ASSET_STATUSES, { error: "Select a status" }),
  remarks: optionalText(2000),
});

export const assignAssetSchema = z
  .object({
    assetId: id("asset"),
    userId: id("employee"),
    assignedAt: isoDate("Assignment date"),
    expectedReturnDate: optionalIsoDate("Expected return date"),
    conditionAtAssignment: z.enum(ASSET_CONDITIONS, { error: "Select a condition" }),
    notes: optionalText(500),
  })
  .refine((d) => !d.expectedReturnDate || d.expectedReturnDate >= d.assignedAt, {
    path: ["expectedReturnDate"],
    message: "Expected return date must be after the assignment date",
  });

export const returnAssetSchema = z.object({
  assignmentId: id("assignment"),
  returnedAt: isoDate("Return date"),
  conditionAtReturn: z.enum(ASSET_CONDITIONS, { error: "Select a condition" }),
  returnNotes: optionalText(500),
});

export const transferAssetSchema = z.object({
  assignmentId: id("assignment"),
  toUserId: id("employee"),
  transferredAt: isoDate("Transfer date"),
  condition: z.enum(ASSET_CONDITIONS, { error: "Select a condition" }),
  notes: optionalText(500),
});

export const assetCategorySchema = z.object({
  name: trimmed(100, "Category name"),
  group: z.enum(["GENERAL", "IT"], { error: "Select a group" }),
  assignable: z.preprocess((v) => v === true || v === "on" || v === "1" || v === "true", z.boolean()),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

// ─────────────── Boardroom ───────────────

const time = (label) =>
  z
    .string({ error: `${label} is required` })
    .transform((v) => hhmmToMinutes(v))
    .refine((v) => !Number.isNaN(v), `Select a ${label.toLowerCase()}`);

const looseIdList = z.preprocess((v) => (v == null || v === "" ? [] : [v].flat().flatMap((x) => String(x).split(",")).filter(Boolean)), z.array(z.coerce.number().int().positive()).max(50));

export const bookingRequestSchema = z
  .object({
    roomId: id("room"),
    amenityIds: looseIdList.optional().default([]),
    date: isoDate("Date"),
    startTime: time("Start time"),
    endTime: time("End time"),
    title: trimmed(150, "Meeting title"),
    attendees: z.coerce
      .number({ error: "Number of attendees is required" })
      .int("Attendees must be a whole number")
      .min(1, "At least 1 attendee")
      .max(500, "Too many attendees"),
    notes: optionalText(500),
  })
  .refine((d) => d.endTime > d.startTime, { path: ["endTime"], message: "End time must be after start time" });

export const blockTimeSchema = z
  .object({
    roomId: id("room"),
    date: isoDate("Date"),
    startTime: time("Start time"),
    endTime: time("End time"),
    title: trimmed(150, "Reason"),
  })
  .refine((d) => d.endTime > d.startTime, { path: ["endTime"], message: "End time must be after start time" });

export const meetingRoomSchema = z
  .object({
    name: trimmed(100, "Room name"),
    amenityIds: looseIdList.optional().default([]),
    location: optionalText(150),
    capacity: z.coerce.number().int().min(1, "Capacity must be at least 1").max(500),
    openTime: time("Opening time"),
    closeTime: time("Closing time"),
    workingDays: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Select at least one working day"),
    isActive: z.boolean(),
    notice: optionalText(255),
  })
  .refine((d) => d.closeTime > d.openTime, { path: ["closeTime"], message: "Closing time must be after opening time" });

export const amenitySchema = z.object({
  name: trimmed(100, "Facility name"),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

export const reasonSchema = z.object({
  bookingId: id("booking"),
  reason: optionalText(255),
});

// ─────────────── Offices (owner) ───────────────

// ─────────────── Organization (Super Admin) ───────────────

export const brandSchema = z.object({
  name: trimmed(100, "Brand name"),
  code: z
    .string({ error: "Code is required" })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,19}$/, "Code: 2–20 letters, numbers, - or _"),
  description: optionalText(255),
});

export const locationSchema = z.object({
  brandId: id("brand"),
  name: trimmed(100, "Location name"),
  city: optionalText(100),
  state: optionalText(100),
  country: optionalText(100),
});

export const officeSchema = z.object({
  locationId: id("location"),
  name: trimmed(100, "Office name"),
  city: optionalText(100),
  address: optionalText(255),
});

export const adminAccountSchema = z.object({
  name: trimmed(100, "Name"),
  email,
  phone,
});

export const newAdminSchema = adminAccountSchema.extend({ password: passwordSchema });

export const assignmentSchema = z
  .object({
    officeId: id("office"),
    mode: z.enum(["existing", "new"], { error: "Choose an existing Admin or create a new one" }),
    userId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
    replace: z.literal("1").optional().or(z.literal("").transform(() => undefined)),
    note: optionalText(255),
  })
  .refine((v) => v.mode !== "existing" || v.userId, { message: "Select an Admin", path: ["userId"] });

// ─────────────── Cars ───────────────

const CAR_STATUSES = ["ACTIVE", "UNDER_MAINTENANCE", "RETIRED"];

export const carSchema = z.object({
  name: trimmed(100, "Car name / model"),
  registrationNumber: trimmed(20, "Registration number").transform((v) => v.toUpperCase().replace(/\s+/g, " ")),
  color: optionalText(30),
  seats: z.coerce.number({ error: "Seats is required" }).int("Seats must be a whole number").min(1, "At least 1 seat").max(60, "Too many seats"),
  fuelType: optionalText(20),
  defaultDriverName: optionalText(100),
  defaultDriverPhone: phone,
  status: z.enum(CAR_STATUSES, { error: "Select a status" }),
  notes: optionalText(500),
});

export const carRequestSchema = z
  .object({
    date: isoDate("Date"),
    startTime: time("Pickup time"),
    endTime: time("Return time"),
    pickupLocation: trimmed(200, "Pickup location"),
    dropLocation: trimmed(200, "Drop location"),
    passengers: z.coerce.number({ error: "Number of passengers is required" }).int().min(1, "At least 1 passenger").max(60, "Too many passengers"),
    purpose: trimmed(200, "Purpose"),
    notes: optionalText(500),
  })
  .refine((d) => d.endTime > d.startTime, { path: ["endTime"], message: "Return time must be after pickup time" });

export const assignCarSchema = z.object({
  requestId: id("request"),
  carId: id("car"),
  driverName: optionalText(100),
  driverPhone: phone,
  adminNote: optionalText(500),
});

export const carReasonSchema = z.object({
  requestId: id("request"),
  reason: optionalText(255),
});

// ─────────────── Communication settings (Super Admin) ───────────────

const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().positive().nullable());
const optionalEmail = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().toLowerCase().email("Enter a valid email").max(191).nullable().optional());
const optionalSecret = (max) => z.preprocess((v) => (typeof v === "string" && v === "" ? undefined : v), z.string().max(max).optional());

export const smtpConfigSchema = z.object({
  brandId: id("brand"),
  locationId: optionalId,
  provider: optionalText(50),
  host: z.string({ error: "SMTP host is required" }).trim().min(1, "SMTP host is required").max(255).regex(/^[A-Za-z0-9.-]+$/, "Host: letters, numbers, dots and dashes only"),
  port: z.coerce.number({ error: "Port is required" }).int().min(1, "Port 1–65535").max(65535, "Port 1–65535"),
  security: z.enum(["ssl", "starttls"], { error: "Select SSL or STARTTLS" }),
  username: trimmed(255, "Username"),
  password: optionalSecret(500),
  fromEmail: email,
  fromName: optionalText(100),
  replyToEmail: optionalEmail,
  replyToName: optionalText(100),
});

export const WHATSAPP_PROVIDERS = ["meta", "chat360", "netcore", "gupshup", "custom"];

export const whatsAppConfigSchema = z
  .object({
    brandId: id("brand"),
    locationId: optionalId,
    provider: z.enum(WHATSAPP_PROVIDERS, { error: "Select a provider" }),
    senderId: optionalText(50),
    apiUrl: z.string({ error: "API URL is required" }).trim().url("Enter the full API URL").max(500).refine((u) => /^https:\/\//i.test(u) || (process.env.COMM_ALLOW_LOCAL_HTTP === "true" && /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(u)), "The API URL must use https"),
    authType: z.enum(["BEARER", "API_KEY_HEADER", "BASIC", "QUERY_PARAM"], { error: "Select how the key is sent" }),
    authHeaderName: optionalText(100),
    authKey: optionalSecret(4000),
    phoneNumberId: optionalText(50),
    businessAccountId: optionalText(50),
    webhookVerifyToken: optionalSecret(255),
  })
  .refine((d) => !["API_KEY_HEADER", "QUERY_PARAM"].includes(d.authType) || d.authHeaderName, { path: ["authHeaderName"], message: "Name the header or parameter that carries the key" })
  .refine((d) => d.provider !== "meta" || d.phoneNumberId, { path: ["phoneNumberId"], message: "Meta needs the Phone Number ID" });
