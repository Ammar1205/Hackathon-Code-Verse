/**
 * Reliable integer minor-unit monetary helpers (e.g. 1 PKR = 100 paisa).
 * All backend totals, discounts, and shift reconciliations are computed in
 * integer minor units to avoid IEEE-754 floating-point drift.
 */

export function toMinor(major: number): number {
  if (!Number.isFinite(major)) return 0;
  return Math.round(major * 100);
}

export function fromMinor(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function formatMoney(
  minor: number,
  currency = "PKR",
  showDecimals = false
): string {
  const major = fromMinor(minor);
  const hasFraction = Math.abs(minor % 100) !== 0;
  const decimals = showDecimals || hasFraction ? 2 : 0;
  try {
    return new Intl.NumberFormat("en-PK", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(major);
  } catch {
    return `${currency} ${major.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }
}

export function calculateDiscountMinor(
  subtotalMinor: number,
  type: "PERCENTAGE" | "FIXED",
  value: number
): number {
  if (subtotalMinor <= 0 || value <= 0) return 0;
  let discount = 0;
  if (type === "PERCENTAGE") {
    const pct = Math.min(100, Math.max(0, value));
    discount = Math.round((subtotalMinor * pct) / 100);
  } else {
    discount = toMinor(value);
  }
  return Math.min(subtotalMinor, Math.max(0, discount));
}
