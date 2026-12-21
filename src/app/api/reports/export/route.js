import { NextResponse } from "next/server";
import { can, getCurrentUser, isSuperAdmin } from "@/lib/auth";
import { REPORTS, reportFilters, toCSV } from "@/lib/reports";
import { todayISO } from "@/lib/dates";

export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSuperAdmin(user) && !can(user, "reports.export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const report = REPORTS[sp.type];
  if (!report) return NextResponse.json({ error: "Unknown report" }, { status: 400 });

  const rows = await report.fetch({ ...reportFilters(sp, user.officeId, { acrossOffices: isSuperAdmin(user) }), limit: 50000 });
  const filename = `${sp.type}-${todayISO()}.csv`;
  return new NextResponse(toCSV(report.columns, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
