// Views for the Super Admin's organization pages (brands, locations, offices, admins, users, audit log).
import { prisma } from "../../lib/prisma.js";
import { requireSuperAdmin } from "../../lib/auth.js";
import { instantRange } from "../../lib/reports.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

export default {
  "/admins": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const status = param(sp, "status");
    const assigned = param(sp, "assigned");
    const page = pageFromParams(sp);
    const where = {
      systemRole: "ADMIN",
      deletedAt: null,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { isActive: status === "active" } : {}),
      ...(assigned === "yes" ? { adminAssignments: { some: { isActive: true } } } : assigned === "no" ? { adminAssignments: { none: { isActive: true } } } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          adminAssignments: { where: { isActive: true }, select: { office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } } } },
        },
      }),
      prisma.user.count({ where }),
    ]);
    return { rows, total };
  },

  "/users": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const brandId = Number(param(sp, "brand")) || undefined;
    const officeId = Number(param(sp, "office")) || undefined;
    const kind = ["ADMIN", "USER", "SUPER_ADMIN"].includes(param(sp, "kind")) ? param(sp, "kind") : "";
    const status = param(sp, "status");
    const page = pageFromParams(sp);
    const where = {
      deletedAt: null,
      ...(officeId ? { officeId } : brandId ? { office: { location: { brandId } } } : {}),
      ...(kind ? { systemRole: kind } : {}),
      ...(status ? { isActive: status === "active" } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { profile: { employeeCode: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [rows, total, brands, offices] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [{ name: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          name: true,
          email: true,
          systemRole: true,
          isActive: true,
          department: true,
          lastLoginAt: true,
          profile: { select: { designation: true, employeeCode: true } },
          office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } },
          customRoles: { where: { role: { isActive: true } }, select: { role: { select: { name: true } } } },
        },
      }),
      prisma.user.count({ where }),
      prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.office.findMany({ where: brandId ? { location: { brandId } } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { rows, total, brands, offices };
  },

  "/global/brands": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const status = param(sp, "status");
    const page = pageFromParams(sp);
    const where = {
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { isActive: status === "active" } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.brand.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { locations: { select: { isActive: true, _count: { select: { offices: true } } } } },
      }),
      prisma.brand.count({ where }),
    ]);
    return { rows, total };
  },

  "/global/locations": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const status = param(sp, "status");
    const brandId = Number(param(sp, "brand")) || undefined;
    const page = pageFromParams(sp);
    const where = {
      ...(brandId ? { brandId } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { isActive: status === "active" } : {}),
    };
    const [rows, total, brands] = await Promise.all([
      prisma.location.findMany({
        where,
        orderBy: [{ brand: { name: "asc" } }, { name: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { brand: { select: { name: true, isActive: true } }, offices: { select: { isActive: true } } },
      }),
      prisma.location.count({ where }),
      prisma.brand.findMany({ select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } }),
    ]);
    return { rows, total, brands };
  },

  "/global/offices": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const status = param(sp, "status");
    const admin = param(sp, "admin");
    const brandId = Number(param(sp, "brand")) || undefined;
    const locationId = Number(param(sp, "location")) || undefined;
    const page = pageFromParams(sp);
    const where = {
      ...(locationId ? { locationId } : brandId ? { location: { brandId } } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { isActive: status === "active" } : {}),
      ...(admin === "none" ? { adminAssignments: { none: { isActive: true } } } : admin === "assigned" ? { adminAssignments: { some: { isActive: true } } } : {}),
    };
    const [rows, total, brands, locations, unmapped] = await Promise.all([
      prisma.office.findMany({
        where,
        orderBy: [{ location: { brand: { name: "asc" } } }, { location: { name: "asc" } }, { name: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          location: { select: { id: true, name: true, isActive: true, brandId: true, brand: { select: { name: true, isActive: true } } } },
          adminAssignments: { where: { isActive: true }, select: { user: { select: { name: true, email: true } } } },
          _count: { select: { users: { where: { systemRole: "USER", isActive: true } } } },
        },
      }),
      prisma.office.count({ where }),
      prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.location.findMany({ select: { id: true, name: true, isActive: true, brandId: true, brand: { select: { name: true, isActive: true } } }, orderBy: [{ brand: { name: "asc" } }, { name: "asc" }] }),
      prisma.office.count({ where: { locationId: null } }),
    ]);
    return { rows, total, brands, locations, unmapped };
  },

  "/audit-logs": async ({ sp }) => {
    await requireSuperAdmin();
    const page = pageFromParams(sp);
    const q = param(sp, "q").trim();
    const office = param(sp, "office");
    const action = param(sp, "action");
    const entity = param(sp, "entity");
    const from = param(sp, "from");
    const to = param(sp, "to");
    const range = instantRange(from, to);

    const where = {
      ...(office === "none" ? { officeId: null } : Number(office) ? { officeId: Number(office) } : {}),
      ...(action ? { action } : {}),
      ...(entity ? { entityType: entity } : {}),
      ...(range ? { createdAt: range } : {}),
      ...(q ? { OR: [{ description: { contains: q, mode: "insensitive" } }, { user: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    };

    const [rows, total, offices, actions, entities] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, email: true } }, office: { select: { name: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.auditLog.count({ where }),
      prisma.office.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" } }),
    ]);
    return { rows, total, offices, actions, entities };
  },

  "/global/admin-assignments": async ({ sp }) => {
    await requireSuperAdmin();
    const q = param(sp, "q").trim();
    const show = param(sp, "show") === "all" ? "all" : param(sp, "show") === "ended" ? "ended" : "";
    const brandId = Number(param(sp, "brand")) || undefined;
    const page = pageFromParams(sp);

    // Only fully active brand → location → office chains can receive an assignment.
    const [brands, freeAdmins, allBrands] = await Promise.all([
      prisma.brand.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          locations: {
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              offices: { where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, adminAssignments: { where: { isActive: true }, select: { user: { select: { name: true } } } } } },
            },
          },
        },
      }),
      prisma.user.findMany({ where: { systemRole: "ADMIN", isActive: true, adminAssignments: { none: { isActive: true } } }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }),
      prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    const tree = brands
      .map((b) => ({ ...b, locations: b.locations.map((l) => ({ ...l, offices: l.offices.map((o) => ({ id: o.id, name: o.name, admin: o.adminAssignments[0]?.user.name ?? null })) })).filter((l) => l.offices.length) }))
      .filter((b) => b.locations.length);

    const where = {
      ...(show === "" ? { isActive: true } : show === "ended" ? { isActive: false } : {}),
      ...(brandId ? { office: { location: { brandId } } } : {}),
      ...(q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { user: { email: { contains: q, mode: "insensitive" } } }, { office: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.adminAssignment.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { assignedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          user: { select: { name: true, email: true } },
          assignedBy: { select: { name: true } },
          endedBy: { select: { name: true } },
          office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } },
        },
      }),
      prisma.adminAssignment.count({ where }),
    ]);
    return { tree, freeAdmins, allBrands, rows, total };
  },
};
