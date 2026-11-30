import type { DataSet } from "../types";
import { invoiceBalance } from "../lib";

export function localMonth(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(0, 7);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(parsed);
  return `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}`;
}
export function dashboardData(data: DataSet, now = new Date()) {
  const month = localMonth(now.toISOString());
  const [year, index] = month.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, n) => {
    const date = new Date(Date.UTC(year, index - 6 + n, 15));
    return date.toISOString().slice(0, 7);
  });
  const cash = new Map(months.map((m) => [m, 0]));
  for (const payment of data.payments) {
    const m = localMonth(
      String(
        payment.paid_on ||
          payment.payment_date ||
          payment.date ||
          payment.created_at ||
          "",
      ),
    );
    if (cash.has(m))
      cash.set(m, cash.get(m)! + Math.round(Number(payment.amount) * 100));
  }
  for (const refund of data.refunds) {
    const m = localMonth(refund.refunded_on || refund.refund_date || "");
    if (cash.has(m))
      cash.set(m, cash.get(m)! - Math.round(Number(refund.amount) * 100));
  }
  const issued = data.invoices.filter((i) => i.status === "issued");
  const pending = issued.filter((i) => invoiceBalance(data, i.id) > 0);
  const pendingCents = pending.reduce(
    (sum, i) => sum + Math.round(invoiceBalance(data, i.id) * 100),
    0,
  );
  return {
    monthNet: (cash.get(month) || 0) / 100,
    pendingAmount: pendingCents / 100,
    pendingCount: pending.length,
    confirmedCount: data.rentals.filter((r) => r.status === "confirmed").length,
    draftCount: data.rentals.filter((r) => r.status === "draft").length,
    issuedCount: issued.length,
    paidCount: issued.length - pending.length,
    cancelledCount: data.invoices.length - issued.length,
    months: months.map((m) => ({ month: m, amount: (cash.get(m) || 0) / 100 })),
  };
}
