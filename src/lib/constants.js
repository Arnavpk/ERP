
// Units that allow fractional quantities (e.g. 0.5 Kg sugar). Everything else must be whole numbers.
export const UNITS = [
  { value: "Pieces", decimal: false },
  { value: "Packets", decimal: false },
  { value: "Boxes", decimal: false },
  { value: "Bottles", decimal: false },
  { value: "Rolls", decimal: false },
  { value: "Reams", decimal: false },
  { value: "Cans", decimal: false },
  { value: "Jars", decimal: false },
  { value: "Kg", decimal: true },
  { value: "Litres", decimal: true },
];

export function unitAllowsDecimal(unit) {
  return UNITS.find((u) => u.value === unit)?.decimal ?? false;
}

export const TRANSACTION_TYPE_LABEL = {
  STOCK_IN: "Stock In",
  STOCK_OUT: "Stock Out",
  USAGE: "Usage",
  ISSUE: "Issued",
  RETURN: "Returned",
  ADJUSTMENT: "Adjustment",
};

export const INVENTORY_REQUEST_STATUS_LABEL = {
  PENDING: "Pending",
  APPROVED: "Approved",
  PARTIALLY_ISSUED: "Partly issued",
  ISSUED: "Issued",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const ASSET_GROUP_LABEL = {
  GENERAL: "Furniture & General",
  IT: "IT Assets",
};

export const ASSET_CONDITIONS = ["GOOD", "DAMAGED", "UNDER_MAINTENANCE"];
export const ASSET_CONDITION_LABEL = {
  GOOD: "Good",
  DAMAGED: "Damaged",
  UNDER_MAINTENANCE: "Under Maintenance",
};

export const ASSET_STATUSES = ["AVAILABLE", "ASSIGNED", "UNDER_MAINTENANCE", "RETIRED"];
export const ASSET_STATUS_LABEL = {
  AVAILABLE: "Available",
  ASSIGNED: "Assigned",
  UNDER_MAINTENANCE: "Under Maintenance",
  RETIRED: "Retired",
};

export const BOOKING_STATUS_LABEL = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const WEEKDAYS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 0, short: "Sun", label: "Sunday" },
];

export const SLOT_MINUTES = 30;

/** Stock status for an inventory item. */
export function stockStatus(quantity, minStockLevel) {
  const q = Number(quantity);
  if (q <= 0) return "OUT";
  if (q <= Number(minStockLevel)) return "LOW";
  return "OK";
}

export const CAR_STATUS_LABEL = {
  ACTIVE: "Active",
  UNDER_MAINTENANCE: "Under Maintenance",
  RETIRED: "Retired",
};

export const CAR_REQUEST_STATUS_LABEL = {
  PENDING: "Pending",
  ASSIGNED: "Car Assigned",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const FUEL_TYPES = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"];

/**
 * Modules that exist in the code but are switched off. Travel Booking (the existing car booking
 * plus future cab/driver/expense features) is Phase 2: its pages redirect to the "Coming soon"
 * page and its actions refuse to run, while all car and trip data stays in the database.
 */
export const FEATURES = { travel: false };
