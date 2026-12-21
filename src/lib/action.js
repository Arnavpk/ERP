import "server-only";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { can, canAny, getCurrentUser, isOfficeAdmin, isOfficeMember, isSuperAdmin } from "./auth";

/** An error whose message is safe to show to the user. */
export class UserError extends Error { }

export function fieldErrorsFromZod(error) {
  const fieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ?? "_form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/** Parse FormData or a plain object with a zod schema; throws a validation error result. */
export function parse(schema, input) {
  const data = input instanceof FormData ? Object.fromEntries(input.entries()) : input;
  const result = schema.safeParse(data);
  if (!result.success) throw result.error;
  return result.data;
}

/** Throws a user-facing error unless the user may do `key` (optionally on one category). */
export function assertCan(user, key, opts) {
  if (!can(user, key, opts)) {
    throw new UserError(opts?.categoryId != null ? "You do not have permission to do this for this category." : "You do not have permission to do this.");
  }
}

/**
 * Wraps a server action with authentication, authorization and consistent error handling.
 * Every action returns { ok: true, ... } or { ok: false, error, fieldErrors? }.
 *
 * Options (checked on the server before the action runs; hiding a button is never relied on):
 *   { permission: "assets.assign" }            office member holding the permission
 *   { permission: ["a.x", "a.y"] }              …holding any of them
 *   { access: "SUPER_ADMIN" }                   Super Admin only
 *   { access: "OFFICE_ADMIN" }                  the office's Admin only
 *   { access: "OFFICE" }                        any office member (Admin or user)
 *   (none)                                      any signed-in user
 *
 * Category limits ("IT Support may assign laptops only") are checked inside the action with
 * assertCan(user, key, { categoryId }) once the record is loaded.
 * `user.officeId` is passed to the action and every office query inside it must be scoped by it.
 */
export function protectedAction(fn, { permission, access } = {}) {
  return async (...args) => {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Your session has expired. Please sign in again." };
    const denied = { ok: false, error: "You do not have permission to do this." };
    if (access === "SUPER_ADMIN" && !isSuperAdmin(user)) return denied;
    if (access === "OFFICE_ADMIN" && !isOfficeAdmin(user)) return denied;
    if (access === "OFFICE" && !isOfficeMember(user)) return denied;
    if (permission && !canAny(user, [].concat(permission))) return denied;
    try {
      const result = await fn(user, ...args);
      return { ok: true, ...(result || {}) };
    } catch (error) {
      if (error instanceof z.ZodError) {
        const fieldErrors = fieldErrorsFromZod(error);
        return { ok: false, error: Object.values(fieldErrors)[0] || "Please check the form.", fieldErrors };
      }
      if (error instanceof UserError) return { ok: false, error: error.message };
      // Database-enforced rules (see the org_rbac_foundation migration) surface as friendly errors.
      const raw = `${error?.message || ""} ${error?.meta ? JSON.stringify(error.meta) : ""} ${error?.cause?.message || ""}`;
      if (raw.includes("MeetingRoomBooking_no_overlap")) return { ok: false, error: "That time overlaps an approved booking for this room." };
      if (raw.includes("InventoryItem_quantity_not_negative")) return { ok: false, error: "Not enough stock for this." };
      if (raw.includes("AdminAssignment_one_active")) return { ok: false, error: "That office already has an active Admin, or this person already administers an office." };
      if (/(Smtp|WhatsApp)Configuration_one_active/.test(raw)) return { ok: false, error: "There is already an active configuration for that brand and location. Edit it, or deactivate it first." };
      if (raw.includes("AssetAssignment_one_open_per_asset")) return { ok: false, error: "This asset is already assigned." };
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        if (["SmtpConfiguration", "WhatsAppConfiguration"].includes(error.meta?.modelName)) return { ok: false, error: "There is already an active configuration for that brand and location. Edit it, or deactivate it first." };
        if (error.meta?.modelName === "AdminAssignment") return { ok: false, error: "That office already has an active Admin, or this person already administers an office." };
        return { ok: false, error: "A record with the same unique value already exists." };
      }
      console.error("[action error]", error);
      return { ok: false, error: "Something went wrong. Please try again." };
    }
  };
}
