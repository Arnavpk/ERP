import { ScrollText } from "lucide-react";
import { getView } from "@/lib/api";
import { param } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination, pageFromParams } from "@/components/common/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Audit logs" };

const label = (s) => s.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

export default async function AuditLogsPage({ searchParams }) {
  const sp = await searchParams;
  const page = pageFromParams(sp);
  const q = param(sp, "q").trim();
  const office = param(sp, "office");
  const action = param(sp, "action");
  const entity = param(sp, "entity");
  const from = param(sp, "from");
  const to = param(sp, "to");

  const { rows, total, offices, actions, entities } = await getView("/audit-logs", sp);

  return (
    <>
      <PageHeader title="Audit logs" description="Important changes across every brand, location and office." />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search description or user…"
            dateRange
            filters={[
              { name: "office", label: "All offices", options: [{ value: "none", label: "Organization-wide" }, ...offices.map((o) => ({ value: String(o.id), label: o.name }))] },
              { name: "action", label: "All actions", options: actions.map((a) => ({ value: a.action, label: label(a.action) })) },
              { name: "entity", label: "All record types", options: entities.map((e) => ({ value: e.entityType, label: e.entityType })) },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={ScrollText} title="No log entries" description="Nothing matches these filters." />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="hidden lg:table-cell">Office</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-sm">{formatDateTime(r.createdAt)}</TableCell>
                    <TableCell className="text-sm">{r.user?.name || <span className="text-muted-foreground">System</span>}</TableCell>
                    <TableCell>
                      <Badge variant="neutral">{label(r.action)}</Badge>
                    </TableCell>
                    <TableCell className="max-w-md text-sm">{r.description}</TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{r.office?.name || "Organization"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/audit-logs" params={{ q, office, action, entity, from, to }} />
          </>
        )}
      </Card>
    </>
  );
}
