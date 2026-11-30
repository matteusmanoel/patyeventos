import { describe, expect, it } from "vitest";
import {
  formatQuoteMessage,
  maskPhone,
  quoteWhatsappUrl,
} from "../src/lib";
import { addToCart, cartUnits, parseCart, setCartQuantity } from "../src/public/cart";
import {
  checkoutPayload,
  emptyCheckout,
  validateCheckout,
} from "../src/public/order";

const chair = {
  catalog_item_id: "item-1",
  name: "CADEIRA",
  unit: "unidade",
  unit_price: 50,
  photo_path: null,
};

describe("public order", () => {
  it("keeps a local cart without a stock ceiling", () => {
    const once = addToCart([], chair, 2);
    const twice = addToCart(once, chair, 1);
    expect(twice).toHaveLength(1);
    expect(twice[0].quantity).toBe(3);
    expect(cartUnits(twice)).toBe(3);
    expect(setCartQuantity(twice, chair.catalog_item_id, 0)).toEqual([]);
    expect(parseCart(JSON.stringify(twice))[0].quantity).toBe(3);
    expect(parseCart("not-json")).toEqual([]);
  });

  it("asks only for the fields the client can answer", () => {
    const missing = validateCheckout(
      { ...emptyCheckout, contactName: "A", fulfillment: "freight" },
      0,
    );
    expect(missing.contactName).toBeTruthy();
    expect(missing.phone).toBeTruthy();
    expect(missing.eventDate).toBeTruthy();
    expect(missing.postalCode).toBeTruthy();
    expect(missing.lines).toBeTruthy();
    const ready = validateCheckout(
      {
        ...emptyCheckout,
        contactName: "Ana Souza",
        phone: "(45) 99999-0000",
        eventDate: "2026-12-20",
        eventTime: "19:30",
      },
      1,
    );
    expect(ready).toEqual({});
    const payload = checkoutPayload(
      {
        ...emptyCheckout,
        contactName: "Ana Souza",
        phone: "(45) 99999-0000",
        eventDate: "2026-12-20",
        fulfillment: "pickup",
        street: "não deve ir",
      },
      [{ catalog_item_id: "item-1", quantity: 2 }],
    );
    expect(payload.lines).toEqual([
      { catalog_item_id: "item-1", quantity: 2 },
    ]);
    expect(payload).not.toHaveProperty("unit_price");
    expect(payload.street).toBe("");
    expect(payload.company_website).toBe("");
    expect(maskPhone("45999990000")).toBe("(45) 99999-0000");
  });

  it("builds a WhatsApp quote the gestora can send", () => {
    const message = formatQuoteMessage({
      contactName: "Ana Souza",
      eventDate: "2026-12-20",
      eventTime: "19:30",
      fulfillment: "pickup",
      lines: [{ description: "CADEIRA", quantity: 2, unit_price: 50 }],
      total: 100,
    });
    expect(message).toContain("Olá, Ana Souza!");
    expect(message).toContain("CADEIRA × 2");
    expect(message).toContain("Total: R$");
    expect(message).toContain("Retirada na loja");
    const href = quoteWhatsappUrl("(45) 99999-0000", message);
    expect(href?.startsWith("https://wa.me/5545999990000?text=")).toBe(true);
    expect(decodeURIComponent(href || "")).toContain("Ana Souza");
  });
});
