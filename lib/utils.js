import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function decimalFromPaise(n) {
  const abs = n < 0n ? -n : n;
  return (n < 0n ? "-" : "") + (abs / 100n).toString() + "." + (abs % 100n).toString().padStart(2, "0");
}

export function formatCurrencyINR(value, options = {}) {
  if (value == null || value === "") return "";
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2, ...options,
  }).format(value);
}
