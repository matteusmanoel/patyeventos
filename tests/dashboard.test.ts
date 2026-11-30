import { describe, it, expect } from "vitest";
import { dashboardData, localMonth } from "../src/pages/dashboardData";
import { requestCode } from "../src/lib";
import type { DataSet, Invoice } from "../src/types";
const invoice = (
  id: string,
  amount: number,
  status: Invoice["status"] = "issued",
) => ({ id, amount, status }) as Invoice;
const empty: DataSet = {
  customers: [],
  categories: [],
  catalog: [],
  rentals: [],
  invoices: [],
  payments: [],
  refunds: [],
  audit: [],
  company: { name: "Paty" },
  siteRequests: [],
};
describe("dashboard cash and invoice aggregates", () => {
  it("uses Sao Paulo month at UTC month boundary", () => {
    expect(localMonth("2026-11-01T01:00:00Z")).toBe("2026-10");
    expect(localMonth("2026-11-01")).toBe("2026-11");
  });
  it("nets corrections, reassignments and refunds without counting transfer as revenue", () => {
    const data: DataSet = {
      ...empty,
      invoices: [
        invoice("i", 100),
        invoice("j", 100),
        invoice("cancelled", 900, "cancelled"),
      ],
      payments: [
        {
          id: "p",
          invoice_id: "i",
          amount: 80,
          paid_on: "2026-10-01",
          method: "PIX",
        },
        {
          id: "c",
          invoice_id: "i",
          amount: -80,
          paid_on: "2026-10-01",
          method: "PIX",
        },
        {
          id: "n",
          invoice_id: "i",
          amount: 60,
          paid_on: "2026-10-01",
          method: "PIX",
        },
        {
          id: "o",
          invoice_id: "i",
          amount: -60,
          paid_on: "2026-10-01",
          method: "PIX",
        },
        {
          id: "t",
          invoice_id: "j",
          amount: 60,
          paid_on: "2026-10-01",
          method: "PIX",
        },
      ],
      refunds: [
        {
          id: "r",
          invoice_id: "j",
          amount: 10,
          refunded_on: "2026-10-02",
          reason: "Devolvido",
        },
      ],
    };
    const metrics = dashboardData(data, new Date("2026-10-07T15:00:00Z"));
    expect(metrics.monthNet).toBe(50);
    expect(metrics.pendingAmount).toBe(150);
    expect(metrics.pendingCount).toBe(2);
    expect(metrics.cancelledCount).toBe(1);
    expect(metrics.months.map((m) => m.month)).toEqual([
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
    ]);
  });
});
describe("request code", () => {
  it("uses the first eight hexadecimal characters", () => {
    expect(requestCode("a1b2c3d4-1111-4111-8111-111111111111")).toBe(
      "A1B2C3D4",
    );
  });
});
