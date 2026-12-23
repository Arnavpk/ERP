import { UserError } from "./action.js";

/**
 * Permanently deletes a person's account inside transaction `tx`. The login, contact details,
 * profile, roles and notifications are erased and the email becomes free for a new account. The
 * row itself stays, with only the name and department, because usage, asset, booking and approval
 * history points at it. There is no undo.
 * The caller checks who may delete whom and writes the audit entry.
 */
export async function deleteAccount(tx, id) {
  // Lock the row so two people can't delete at once and no asset is assigned meanwhile.
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
  const user = await tx.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) throw new UserError("This account has already been deleted.");
  const openAssets = await tx.assetAssignment.count({ where: { userId: id, returnedAt: null } });
  if (openAssets > 0) throw new UserError(`${user.name} still has ${openAssets} asset(s) assigned. Mark them as returned first.`);

  // Requests nobody has acted on yet, or that were never handed out, are withdrawn.
  const cancellationReason = "Account deleted";
  await tx.meetingRoomBooking.updateMany({ where: { userId: id, status: "PENDING" }, data: { status: "CANCELLED", cancellationReason } });
  await tx.carRequest.updateMany({ where: { userId: id, status: "PENDING" }, data: { status: "CANCELLED", cancellationReason } });
  await tx.inventoryRequest.updateMany({ where: { requesterId: id, status: { in: ["PENDING", "APPROVED"] } }, data: { status: "CANCELLED", cancelledAt: new Date() } });

  await tx.userCustomRole.deleteMany({ where: { userId: id } });
  await tx.userProfile.deleteMany({ where: { userId: id } });
  await tx.notification.deleteMany({ where: { userId: id } });
  await tx.user.update({
    where: { id },
    data: { deletedAt: new Date(), isActive: false, email: null, phone: null, passwordHash: "", sessionVersion: { increment: 1 } },
  });
}
