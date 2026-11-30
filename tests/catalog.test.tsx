import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { PrintDocument } from "../src/documents/PrintDocument";
import type { Company, Customer, Invoice, Rental } from "../src/types";

const catalog = JSON.parse(
  readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"),
) as Array<{
  source_id: string;
  name: string;
  kind: string;
  unit_price: number;
  physical_quantity: null;
  review_flags: string[];
  source: { page: number };
}>;
const review = JSON.parse(
  readFileSync(new URL("../data/catalog-review.json", import.meta.url), "utf8"),
) as { excluded: Array<{ source: { description: string; price: string } }> };
const company: Company = {
  name: "Empresa original",
  bank_details: "Banco original",
  pix: "PIX histórico",
};
const customer: Customer = {
  id: "client",
  name: "Cliente original",
  tax_id: "11122233344",
  address: "Rua original",
  phone: "45999999999",
  notes: null,
  active: true,
};
const rental: Rental = {
  id: "rental",
  customer_id: "client",
  event_name: "Casamento original",
  event_date: "2026-11-10",
  event_location: "Local original",
  setup_at: null,
  teardown_at: null,
  notes: "Cuidado no transporte",
  terms: "Condição original",
  status: "confirmed",
  discount_type: "fixed",
  discount_value: 0,
  subtotal: 3000,
  total: 3000,
  rental_lines: [
    {
      description: "Cadeira dourada",
      kind: "rental",
      unit: "unidade",
      quantity: 100,
      unit_price: 30,
      line_total: 3000,
    },
  ],
  installments: [],
};
const invoice: Invoice = {
  id: "inv",
  rental_id: "rental",
  installment_id: "p1",
  number: 17,
  amount: 1000,
  due_date: "2026-11-01",
  status: "issued",
  issued_at: "2026-10-07T18:00:00Z",
  snapshot: {
    company,
    customer,
    rental,
    lines: rental.rental_lines,
    installment: { position: 1, count: 3 },
  },
};

describe("Catálogo preserva a origem sem assumir estoque", () => {
  it("confere contagem total, exclusões e IDs únicos", () => {
    expect(catalog).toHaveLength(431);
    expect(review.excluded).toHaveLength(6);
    expect(new Set(catalog.map((item) => item.source_id)).size).toBe(
      catalog.length,
    );
    expect(
      catalog.every(
        (item) =>
          item.unit_price >= 0 &&
          item.physical_quantity === null &&
          item.source.page >= 1 &&
          item.source.page <= 10,
      ),
    ).toBe(true);
    expect(
      review.excluded.some((row) => row.source.description === "pago hoje"),
    ).toBe(true);
    expect(
      catalog.some((item) => item.name.toLowerCase().includes("pago hoje")),
    ).toBe(false);
  });
  it("mantém preços divergentes sinalizados e preço fracionado correto", () => {
    const imperial = catalog.filter(
      (item) => item.name === "APARADOR IMPERIAL",
    );
    expect(imperial.map((item) => item.unit_price).sort()).toEqual([180, 200]);
    expect(
      imperial.every((item) =>
        item.review_flags.includes("Nome repetido com preços divergentes"),
      ),
    ).toBe(true);
    expect(
      catalog.find((item) => item.name === "CADEIRA DIOR DOURADA")?.unit_price,
    ).toBe(9.5);
    expect(catalog.find((item) => item.name === "FRETE")?.kind).toBe("service");
  });
});

describe("Documentos históricos e operacionais", () => {
  it("reimprime snapshot e distingue valor contratado da parcela", () => {
    const html = renderToStaticMarkup(
      <PrintDocument
        kind="invoice"
        rental={{ ...rental, event_name: "Evento modificado" }}
        customer={{ ...customer, name: "Cliente modificado" }}
        company={{ ...company, name: "Empresa modificada" }}
        invoice={invoice}
      />,
    );
    expect(html).toContain("Empresa original");
    expect(html).toContain("Cliente original");
    expect(html).toContain("Casamento original");
    expect(html).not.toContain("modificad");
    expect(html).toContain("00017");
    expect(html).toContain("Valor desta fatura: R$");
    expect(html).toContain("1.000,00");
    for (const internal of [
      "Subtotal dos itens e serviços",
      "Desconto",
      "Total da locação",
      "Parcela 1 de 3",
      "Vencimento",
    ])
      expect(html).not.toContain(internal);
  });
  it("orçamento mantém o resumo comercial da locação", () => {
    const html = renderToStaticMarkup(
      <PrintDocument
        kind="quote"
        rental={rental}
        customer={customer}
        company={company}
      />,
    );
    expect(html).toContain("Subtotal dos itens e serviços");
    expect(html).toContain("Desconto");
    expect(html).toContain("Total da locação");
    expect(html).not.toContain("Valor desta fatura");
    expect(html).not.toContain("Vencimento");
  });
  it("OS não inclui sequer HTML oculto dos valores e condições financeiras", () => {
    const html = renderToStaticMarkup(
      <PrintDocument
        kind="order"
        rental={rental}
        customer={customer}
        company={company}
      />,
    );
    for (const forbidden of [
      "R$",
      "3.000",
      "Valor unitário",
      "Total da locação",
      "Parcela",
      "Banco original",
      "PIX histórico",
      "Condição original",
    ])
      expect(html).not.toContain(forbidden);
    expect(html).toContain("CADEIRA DOURADA");
    expect(html).toContain("Cuidado no transporte");
  });
  it("fatura cancelada mantém valores e mostra marcação explícita", () => {
    const html = renderToStaticMarkup(
      <PrintDocument
        kind="invoice"
        rental={rental}
        customer={customer}
        company={company}
        invoice={{
          ...invoice,
          status: "cancelled",
          cancellation_reason: "Valor incorreto",
        }}
      />,
    );
    expect(html).toContain("FATURA CANCELADA");
    expect(html).toContain("1.000,00");
  });
});
