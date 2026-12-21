"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { protectedAction } from "@/lib/action";

export const markNotificationReadAction = protectedAction(async (user, id) => {
  const notificationId = z.coerce.number().int().positive().parse(id);
  // Scoped to the current user: nobody can touch another user's notifications.
  await prisma.notification.updateMany({ where: { id: notificationId, userId: user.id }, data: { isRead: true } });
});

export const markAllNotificationsReadAction = protectedAction(async (user) => {
  await prisma.notification.updateMany({ where: { userId: user.id, isRead: false }, data: { isRead: true } });
});
