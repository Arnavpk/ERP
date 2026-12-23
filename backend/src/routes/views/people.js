// Views for employees and custom roles (inside one office).
import { prisma } from "../../lib/prisma.js";
import { can, requirePermission, resolveAccess, serializeAccess } from "../../lib/auth.js";
import { configForOffice } from "../../lib/communication.js";
import { notFound } from "../../lib/http-errors.js";
import { loadRoles } from "../../lib/role-queries.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

export default {
  "/employees": async ({ sp }) => {
    const user = await requirePermission("employees.view");
    const officeId = user.officeId;
    const tab = param(sp, "tab") === "inactive" ? "inactive" : "active";
    const q = param(sp, "q").trim();
    const roleFilter = Number(param(sp, "role")) || undefined;
    const page = pageFromParams(sp);

    const where = {
      officeId,
      deletedAt: null,
      isActive: tab === "active",
      ...(roleFilter ? { customRoles: { some: { roleId: roleFilter } } } : {}),
      ...(q
        ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }, { profile: { employeeCode: { contains: q, mode: "insensitive" } } }, { profile: { designation: { contains: q, mode: "insensitive" } } }] }
        : {}),
    };
    const [employees, total, activeCount, inactiveCount, roles, locationSmtp] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [{ systemRole: "asc" }, { name: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          profile: true,
          _count: { select: { assetAssignments: { where: { returnedAt: null } } } },
          customRoles: { where: { role: { isActive: true } }, select: { role: { select: { id: true, name: true } } } },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: { officeId, isActive: true } }),
      prisma.user.count({ where: { officeId, isActive: false, deletedAt: null } }),
      prisma.customRole.findMany({ where: { officeId, isActive: true }, select: { id: true, name: true, description: true }, orderBy: { name: "asc" } }),
      can(user, "employees.create") ? configForOffice("smtp", officeId, { locationOnly: true }) : null,
    ]);
    // Only whether login details can be emailed; the SMTP settings themselves stay with the Super Admin.
    return { page, employees, total, activeCount, inactiveCount, roles, canEmailLogin: !!locationSmtp };
  },

  "/employees/:id": async ({ params }) => {
    const viewer = await requirePermission("employees.view");
    const id = Number(params.id);
    if (!Number.isInteger(id)) notFound();
    // Office scope: another office's person is simply not found.
    const e = await prisma.user.findFirst({
      where: { id, officeId: viewer.officeId },
      include: {
        profile: true,
        office: { select: { id: true, name: true, isActive: true, location: { select: { name: true, isActive: true, brand: { select: { name: true, isActive: true } } } } } },
        adminAssignments: { where: { isActive: true }, select: { officeId: true } },
        customRoles: {
          where: { role: { isActive: true } },
          select: { role: { select: { id: true, name: true, officeId: true, permissions: { where: { permission: { isActive: true } }, select: { permission: { select: { key: true } } } }, inventoryCategories: { select: { categoryId: true } }, assetCategories: { select: { categoryId: true } } } } },
        },
      },
    });
    if (!e) notFound();
    const access = resolveAccess(e);
    const [assets, usage, bookings, roles] = await Promise.all([
      prisma.assetAssignment.findMany({ where: { userId: id }, include: { asset: { include: { category: true } } }, orderBy: { assignedAt: "desc" }, take: 20 }),
      prisma.inventoryTransaction.findMany({ where: { userId: id, officeId: viewer.officeId }, include: { item: true }, orderBy: { createdAt: "desc" }, take: 10 }),
      prisma.meetingRoomBooking.findMany({ where: { userId: id, type: "MEETING" }, orderBy: [{ date: "desc" }, { startMinute: "desc" }], take: 8 }),
      prisma.customRole.findMany({ where: { officeId: viewer.officeId, isActive: true }, select: { id: true, name: true, description: true }, orderBy: { name: "asc" } }),
    ]);
    return { e, access: serializeAccess(access), assets, usage, bookings, roles };
  },

  "/roles": async () => {
    const user = await requirePermission("roles.view", "roles.manage");
    return loadRoles(user);
  },
};
