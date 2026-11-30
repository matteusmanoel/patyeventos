import { describe, expect, it } from "vitest";
import {
  maskDocument,
  parseCurrencyInput,
  formatCurrencyInput,
  whatsappUrl,
} from "../src/lib";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CurrencyInput,
  DocumentInput,
  NumericInput,
} from "../src/components/UI";

describe("Brazilian entry formats", () => {
  it("maps typed digits to cents and displays Brazilian separators", () => {
    expect(parseCurrencyInput("1234")).toBe("12.34");
    expect(parseCurrencyInput("0,01")).toBe("0.01");
    expect(parseCurrencyInput("")).toBe("");
    expect(formatCurrencyInput("1234.56")).toBe("1.234,56");
    const html = renderToStaticMarkup(
      <CurrencyInput name="price" defaultValue={12.34} />,
    );
    expect(html).toContain('value="12,34"');
    expect(html).toContain('type="hidden" name="price" value="12.34"');
  });
  it("formats incomplete and complete CPF/CNPJ without losing digits", () => {
    expect(maskDocument("1234")).toBe("123.4");
    expect(maskDocument("12345678901")).toBe("123.456.789-01");
    expect(maskDocument("12345678000199")).toBe("12.345.678/0001-99");
    expect(
      renderToStaticMarkup(<DocumentInput defaultValue="1234" />),
    ).toContain('value="123.4"');
  });
  it("builds valid Brazilian WhatsApp links only", () => {
    expect(whatsappUrl("(45) 99999-9999")).toBe("https://wa.me/5545999999999");
    expect(whatsappUrl("+55 45 99999-9999")).toBe(
      "https://wa.me/5545999999999",
    );
    expect(whatsappUrl("123")).toBeNull();
  });
  it("uses decimal keyboard for quantities", () => {
    expect(renderToStaticMarkup(<NumericInput />)).toContain(
      'inputMode="decimal"',
    );
  });
});
