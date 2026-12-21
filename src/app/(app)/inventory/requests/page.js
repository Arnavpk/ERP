import { ClipboardList } from "lucide-react";
import { can, canAny, categoryScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param, fmtQty } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { EmptyState } from "@/components/common/empty-state";
import { InventoryRequestStatusBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { CancelRequestButton, IssueDialog, NewRequestDialog, RejectButton, ReturnButton } from "@/components/inventory/requests";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Inventory requests" };

const OPEN = ["PENDING", "APPROVED", "PARTIALLY_ISSUED"];
const n = (d) => (d == null ? null : Number(d));

function shapeLine(l) {
  return {
    id: l.id,
    itemId: l.itemId,
    categoryId: l.item.categoryId,
    itemName: l.item.name,
    unit: l.item.unit,
    requested: n(l.quantityRequested),
    approved: n(l.quantityApproved),
    issued: n(l.quantityIssued),
    returned: n(l.quantityReturned),
    stock: n(l.item.quantity),
  };
}

export default async function InventoryRequestsPage({ searchParams }) {
  const user = await requirePermission("inventory.request", "inventory.issue", "inventory.return");
  const sp = await searchParams;
  const canReview = canAny(user, ["inventory.issue", "inventory.return"]);
  const canRequest = can(user, "inventory.request");
  const tab = canReview && (param(sp, "tab") === "review" || !canRequest) ? "review" : "mine";
  const status = param(sp, "status") === "closed" ? "closed" : "open";
  const page = pageFromParams(sp);

  const reviewScope = categoryScope(user, ["inventory.issue", "inventory.return"]);
  const where =
    tab === "mine"
      ? { officeId: user.officeId, requesterId: user.id }
      : { officeId: user.officeId, items: { some: { item: reviewScope } }, ...(status === "open" ? { status: { in: OPEN } } : { status: { notIn: OPEN } }) };

  const requestScope = categoryScope(user, ["inventory.request"]);
  const [requests, total, openCount, requestable] = await Promise.all([
    prisma.inventoryRequest.findMany({
      where,
      include: { requester: { select: { name: true } }, reviewedBy: { select: { name: true } }, items: { include: { item: true }, orderBy: { id: "asc" } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.inventoryRequest.count({ where }),
    canReview ? prisma.inventoryRequest.count({ where: { officeId: user.officeId, status: { in: OPEN }, items: { some: { item: reviewScope } } } }) : 0,
    canRequest
      ? prisma.inventoryItem.findMany({ where: { officeId: user.officeId, isActive: true, category: { isActive: true }, ...requestScope }, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] })
      : [],
  ]);

  const items = requestable.map((i) => ({ id: i.id, name: i.name, unit: i.unit, quantity: Number(i.quantity), categoryName: i.category.name }));

  const tabs = [
    canRequest && { value: "mine", label: "My requests", href: "/inventory/requests" },
    canReview && { value: "review", label: "To review", href: "/inventory/requests?tab=review", count: openCount, countTone: openCount ? "warning" : undefined },
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Inventory requests"
        description={tab === "mine" ? "Ask for stationery, pantry or other items and track what has been issued." : "Issue requested items from stock, or reject requests you can't fill."}
        actions={canRequest && <NewRequestDialog items={items} />}
      />
      {tabs.length > 1 && <TabLinks active={tab} tabs={tabs} />}
      {tab === "review" && (
        <TabLinks
          className="w-fit"
          active={status}
          tabs={[
            { value: "open", label: "Open", href: "/inventory/requests?tab=review" },
            { value: "closed", label: "Closed", href: "/inventory/requests?tab=review&status=closed" },
          ]}
        />
      )}
      <Card>
        {requests.length === 0 ? (
          <EmptyState icon={ClipboardList} title={tab === "mine" ? "You haven't requested anything yet" : status === "open" ? "No open requests" : "No closed requests"} description={tab === "mine" && canRequest ? "Use New request to ask for items." : undefined} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((r) => {
                const lines = r.items.map(shapeLine);
                const isOpen = OPEN.includes(r.status);
                const canIssueAll = lines.every((l) => can(user, "inventory.issue", { categoryId: l.categoryId }));
                const shaped = { id: r.id, requesterName: r.requester.name, lines };
                return (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="whitespace-nowrap">
                      <span className="font-medium">#{r.id}</span>
                      {tab === "review" && <span className="block text-sm">{r.requester.name}</span>}
                      <span className="block text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</span>
                      {r.purpose && <span className="block max-w-56 truncate text-xs text-muted-foreground">{r.purpose}</span>}
                    </TableCell>
                    <TableCell>
                      <ul className="grid gap-1 text-sm">
                        {lines.map((l) => (
                          <li key={l.id} className="flex flex-wrap items-center gap-x-2">
                            <span className="font-medium">{l.itemName}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {fmtQty(l.requested)} {l.unit} asked
                              {l.issued > 0 && ` · ${fmtQty(l.issued)} issued`}
                              {l.returned > 0 && ` · ${fmtQty(l.returned)} returned`}
                            </span>
                            {tab === "review" && l.issued > l.returned && can(user, "inventory.return", { categoryId: l.categoryId }) && <ReturnButton line={l} />}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <InventoryRequestStatusBadge status={r.status} />
                      {r.reviewedBy && <span className="mt-1 block text-xs text-muted-foreground">by {r.reviewedBy.name}</span>}
                      {r.rejectionReason && <span className="mt-1 block max-w-48 truncate text-xs text-muted-foreground">{r.rejectionReason}</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {tab === "review" && isOpen && canIssueAll && <IssueDialog request={shaped} />}
                        {tab === "review" && isOpen && canIssueAll && <RejectButton request={shaped} close={r.status === "PARTIALLY_ISSUED"} />}
                        {tab === "mine" && ["PENDING", "APPROVED"].includes(r.status) && <CancelRequestButton id={r.id} />}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pagination page={page} total={total} basePath="/inventory/requests" params={{ tab: tab === "review" ? "review" : undefined, status: tab === "review" && status === "closed" ? "closed" : undefined }} />
      </Card>
    </>
  );
}
