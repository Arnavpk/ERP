import { AlertTriangle, CheckCircle2, Clock, PackageCheck, CircleDashed, XCircle, Ban, PackageX, Car, Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { INVENTORY_REQUEST_STATUS_LABEL, ASSET_CONDITION_LABEL, ASSET_STATUS_LABEL, BOOKING_STATUS_LABEL, CAR_REQUEST_STATUS_LABEL, CAR_STATUS_LABEL, TRANSACTION_TYPE_LABEL, stockStatus } from "@/lib/constants";

export function StockBadge({ quantity, minStockLevel }) {
  const status = stockStatus(quantity, minStockLevel);
  if (status === "OUT")
    return (
      <Badge variant="danger">
        <PackageX /> Out of Stock
      </Badge>
    );
  if (status === "LOW")
    return (
      <Badge variant="warning">
        <AlertTriangle /> Low Stock
      </Badge>
    );
  return <Badge variant="success">In Stock</Badge>;
}

const ASSET_STATUS_VARIANT = { AVAILABLE: "success", ASSIGNED: "info", UNDER_MAINTENANCE: "warning", RETIRED: "neutral" };
export function AssetStatusBadge({ status }) {
  return <Badge variant={ASSET_STATUS_VARIANT[status]}>{ASSET_STATUS_LABEL[status]}</Badge>;
}

const CONDITION_VARIANT = { GOOD: "success", DAMAGED: "danger", UNDER_MAINTENANCE: "warning" };
export function ConditionBadge({ condition }) {
  if (!condition) return <span className="text-muted-foreground">—</span>;
  return <Badge variant={CONDITION_VARIANT[condition]}>{ASSET_CONDITION_LABEL[condition]}</Badge>;
}

const BOOKING_ICON = { PENDING: Clock, APPROVED: CheckCircle2, REJECTED: XCircle, CANCELLED: Ban };
const BOOKING_VARIANT = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "neutral" };
export function BookingStatusBadge({ status }) {
  const Icon = BOOKING_ICON[status];
  return (
    <Badge variant={BOOKING_VARIANT[status]}>
      <Icon /> {BOOKING_STATUS_LABEL[status]}
    </Badge>
  );
}

const TXN_VARIANT = { STOCK_IN: "success", STOCK_OUT: "danger", USAGE: "info", ISSUE: "info", RETURN: "success", ADJUSTMENT: "warning" };

const INV_REQ_ICON = { PENDING: Clock, APPROVED: CheckCircle2, PARTIALLY_ISSUED: CircleDashed, ISSUED: PackageCheck, REJECTED: XCircle, CANCELLED: Ban };
const INV_REQ_VARIANT = { PENDING: "warning", APPROVED: "info", PARTIALLY_ISSUED: "info", ISSUED: "success", REJECTED: "danger", CANCELLED: "neutral" };
export function InventoryRequestStatusBadge({ status }) {
  const Icon = INV_REQ_ICON[status];
  return (
    <Badge variant={INV_REQ_VARIANT[status]}>
      <Icon /> {INVENTORY_REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}
export function TransactionBadge({ type }) {
  return <Badge variant={TXN_VARIANT[type]}>{TRANSACTION_TYPE_LABEL[type]}</Badge>;
}

export function ActiveBadge({ active, activeLabel = "Active", inactiveLabel = "Inactive" }) {
  return <Badge variant={active ? "success" : "neutral"}>{active ? activeLabel : inactiveLabel}</Badge>;
}

const CAR_REQ_ICON = { PENDING: Clock, ASSIGNED: Car, COMPLETED: Flag, REJECTED: XCircle, CANCELLED: Ban };
const CAR_REQ_VARIANT = { PENDING: "warning", ASSIGNED: "success", COMPLETED: "neutral", REJECTED: "danger", CANCELLED: "neutral" };
export function CarRequestStatusBadge({ status }) {
  const Icon = CAR_REQ_ICON[status];
  return (
    <Badge variant={CAR_REQ_VARIANT[status]}>
      <Icon /> {CAR_REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

const CAR_VARIANT = { ACTIVE: "success", UNDER_MAINTENANCE: "warning", RETIRED: "neutral" };
export function CarStatusBadge({ status, isActive = true }) {
  if (!isActive) return <Badge variant="neutral">Archived</Badge>;
  return <Badge variant={CAR_VARIANT[status]}>{CAR_STATUS_LABEL[status]}</Badge>;
}
