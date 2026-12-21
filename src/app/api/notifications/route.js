import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);

  return NextResponse.json(
    {
      unread,
      items: items.map((n) => ({ id: n.id, title: n.title, message: n.message, type: n.type, link: n.link, isRead: n.isRead, time: formatDateTime(n.createdAt) })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
