import { describe, it, expect } from "vitest";
import { emptyRental, totals, eventTimestamp, localDateTime } from "../src/lib";
describe("prévia financeira consistente com arredondamento do banco", () => {
  it("reproduz a fatura original de R$ 2.460", () => {
    const rental = emptyRental();
    rental.rental_lines = [
      {
        description: "Arco",
        kind: "rental",
        unit: "unidade",
        quantity: 1,
        unit_price: 650,
      },
      {
        description: "Tablado",
        kind: "rental",
        unit: "m",
        quantity: 10,
        unit_price: 60,
      },
      {
        description: "Aparador",
        kind: "rental",
        unit: "unidade",
        quantity: 1,
        unit_price: 170,
      },
      {
        description: "Bancos",
        kind: "rental",
        unit: "unidade",
        quantity: 26,
        unit_price: 40,
      },
    ];
    expect(totals(rental)).toEqual({
      subtotal: 2460,
      discount: 0,
      total: 2460,
    });
  });
  it("arredonda cada linha de medida em meio centavo antes de somar", () => {
    const rental = emptyRental();
    rental.rental_lines = [
      {
        description: "Tecido",
        kind: "rental",
        unit: "m",
        quantity: "1.005",
        unit_price: "1.00",
      },
      {
        description: "Tecido",
        kind: "rental",
        unit: "m",
        quantity: "1.005",
        unit_price: "1.00",
      },
    ];
    expect(totals(rental).subtotal).toBe(2.02);
  });
  it("arredonda precisão de quantidade sem arredondamento duplo no preço", () => {
    const rental = emptyRental();
    rental.rental_lines = [
      {
        description: "Medida",
        kind: "rental",
        unit: "m",
        quantity: "1.0005",
        unit_price: "1.2345",
      },
    ];
    expect(totals(rental).subtotal).toBe(1.23);
  });
  it("arredonda desconto percentual a centavos com regra half-up", () => {
    const rental = emptyRental();
    rental.rental_lines = [
      {
        description: "Item",
        kind: "rental",
        unit: "unidade",
        quantity: 1,
        unit_price: "0.05",
      },
    ];
    rental.discount_type = "percent";
    rental.discount_value = 10;
    expect(totals(rental)).toEqual({
      subtotal: 0.05,
      discount: 0.01,
      total: 0.04,
    });
  });
  it("preserva horário operacional de São Paulo no banco e no editor", () => {
    expect(eventTimestamp("2026-10-07T09:30")).toBe("2026-10-07T12:30:00.000Z");
    expect(localDateTime("2026-10-07T12:30:00.000Z")).toBe("2026-10-07T09:30");
  });
});
