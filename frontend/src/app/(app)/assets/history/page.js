import Link from "next/link";
import { History } from "lucide-react";
import { getView } from "@/lib/api";
import { param } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination } from "@/components/common/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Asset history" };

const TYPES = { CREATED: "Created", UPDATED: "Updated", ASSIGNED: "Assigned", RETURNED: "Returned", TRANSFERRED: "Transferred", CONDITION_CHANGED: "Condition", STATUS_CHANGED: "Status", ARCHIVED: "Archived", RESTORED: "Restored" };
const VARIANT = { ASSIGNED: "info", RETURNED: "success", TRANSFERRED: "info", CONDITION_CHANGED: "warning", ARCHIVED: "neutral" };

export default async function AssetHistoryPage({ searchParams }) {
  const sp = await searchParams;
  const { page, events, total, visibleCats } = await getView("/assets/history", sp);
  const q = param(sp, "q").trim();
  const type = param(sp, "type");
  const categoryId = Number(param(sp, "category")) || undefined;
  return (
    <>
      <PageHeader title="Asset history" description="Every assignment, return, transfer and change across the office's assets. Nothing here is ever deleted." />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search asset or description…"
            filters={[
              { name: "type", label: "All events", options: Object.entries(TYPES).map(([value, label]) => ({ value, label })) },
              { name: "category", label: "All categories", options: visibleCats.map((c) => ({ value: String(c.id), label: c.name })) },
            ]}
          />
        </div>
        {events.length === 0 ? (
          <EmptyState icon={History} title="No history matches your filters" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Asset</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="hidden md:table-cell">By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(e.createdAt)}</TableCell>
                  <TableCell>
                    <Link href={`/assets/${e.asset.id}`} className="font-medium hover:underline">
                      {e.asset.assetTag}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{e.asset.name}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={VARIANT[e.type] || "neutral"}>{TYPES[e.type]}</Badge>
                  </TableCell>
                  <TableCell className="max-w-md">{e.description}</TableCell>
                  <TableCell className="hidden md:table-cell">{e.user.name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={page} total={total} basePath="/assets/history" params={{ q, type, category: categoryId }} />
      </Card>
    </>
  );
}
