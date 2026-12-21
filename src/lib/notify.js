import "server-only";

/** Create in-app notifications for one or more users. `db` can be prisma or a transaction client. */
export async function notify(db, userIds, { title, message, type = "INFO", link = null }) {
  const ids = [...new Set([].concat(userIds).filter(Boolean))];
  if (!ids.length) return;
  await db.notification.createMany({
    data: ids.map((userId) => ({ userId, title, message, type, link })),
  });
}

/**
 * Notify the Admin of ONE office, plus (when `permission` is given) every active user there whose
 * custom roles grant that permission — e.g. "meeting_rooms.approve" for new booking requests.
 */
export async function notifyAdmins(db, officeId, payload, { exceptUserId, permission } = {}) {
  if (!officeId) throw new Error("notifyAdmins requires an officeId");
  const recipients = await db.user.findMany({
    where: {
      officeId,
      isActive: true,
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
      OR: [
        { systemRole: "ADMIN", adminAssignments: { some: { isActive: true, officeId } } },
        ...(permission
          ? [{ systemRole: "USER", customRoles: { some: { role: { officeId, isActive: true, permissions: { some: { permission: { key: permission, isActive: true } } } } } } }]
          : []),
      ],
    },
    select: { id: true },
  });
  await notify(db, recipients.map((a) => a.id), payload);
}

export async function logActivity(db, { officeId = null, userId, action, entityType, entityId = null, description }) {
  await db.auditLog.create({
    data: { officeId, userId, action, entityType, entityId, description: description.slice(0, 500) },
  });
}
