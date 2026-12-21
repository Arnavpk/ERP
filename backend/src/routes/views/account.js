// Views for the app shell and the signed-in user's own pages.
import { prisma } from "../../lib/prisma.js";
import { can, categoryScope, requireOfficeAdmin, requireUser } from "../../lib/auth.js";
import { PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

const profileSelect = { id: true, name: true, email: true, phone: true, department: true, createdAt: true };

export default {
  /** Sidebar badges for the (app) layout. */
  "/layout": async () => {
    const user = await requireUser();
    const badges = {};
    if (can(user, "meeting_rooms.approve")) {
      badges["/boardroom"] = await prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING", type: "MEETING" } });
    }
    if (can(user, "inventory.issue")) {
      const scope = categoryScope(user, ["inventory.issue"]);
      badges["/inventory/requests"] = await prisma.inventoryRequest.count({ where: { officeId: user.officeId, status: { in: ["PENDING", "APPROVED", "PARTIALLY_ISSUED"] }, items: { some: { item: scope } } } });
    }
    return { badges };
  },

  "/account": async () => {
    const session = await requireUser();
    const user = await prisma.user.findUnique({ where: { id: session.id }, select: profileSelect });
    return { user };
  },

  "/notifications": async ({ sp }) => {
    const user = await requireUser();
    const page = pageFromParams(sp);
    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      prisma.notification.count({ where: { userId: user.id } }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);
    return { page, items, total, unread };
  },

  "/settings": async () => {
    const session = await requireOfficeAdmin();
    const [user, invCats, assetCats, rooms] = await Promise.all([
      prisma.user.findUnique({ where: { id: session.id }, select: profileSelect }),
      prisma.inventoryCategory.findMany({ where: { officeId: session.officeId }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { items: { where: { isActive: true, officeId: session.officeId } } } } } }),
      prisma.assetCategory.findMany({ where: { officeId: session.officeId }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { assets: { where: { isActive: true, officeId: session.officeId } } } } } }),
      prisma.meetingRoom.findMany({ where: { officeId: session.officeId }, orderBy: { capacity: "asc" } }),
    ]);
    return { user, invCats, assetCats, rooms };
  },
};
