// src/utils/currency.ts
import i18n from "../i18n";

/**
 * Language-aware currency formatter.
 *   en + ETB → "ETB 1,220.00"
 *   am + ETB → "1,220.00 ብር"
 *   en + USD → "USD 1,220.00"
 *   am + USD → "USD 1,220.00"
 */
export function formatCurrency(
  amount: number | string,
  options: { decimals?: number; currency?: string } = {},
): string {
  const decimals = options.decimals ?? 2;
  const currency = options.currency || "ETB";
  const num = Number(amount || 0);
  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return i18n.language?.startsWith("am") && currency === "ETB"
    ? `${formatted} ብር`
    : `${currency} ${formatted}`;
}