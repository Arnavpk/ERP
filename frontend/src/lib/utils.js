import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export * from "@oms/shared/format.js";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
