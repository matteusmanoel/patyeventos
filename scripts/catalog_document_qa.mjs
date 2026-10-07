// Local synthetic document QA. npm dependencies only; writes evidence to /tmp.
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const destination = "/tmp/paty-doc-qa";
await mkdir(destination, { recursive: true });
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
const { PrintDocument } = await server.ssrLoadModule(
  "/src/documents/PrintDocument.tsx",
);
const styles = await readFile("src/documents/print.css", "utf8");
const logo = await readFile("public/brand/paty-eventos-logo-original.png");
const company = {
  name: "PATY EVENTOS LTDA",
  tax_id: "17.324.714/0001-58",
  address: "Rua Paranapanema, 1679, Jardim Acaray, Foz do Iguaçu/PR",
  phone: "(45) 99856-1163",
  logo_url: `data:image/png;base64,${logo.toString("base64")}`,
  pix: "PIX de demonstração",
  bank_details: "Banco de demonstração",
};
const customer = {
  id: "sample",
  name: "Cliente de demonstração",
  tax_id: "Documento demonstrativo",
  address: "Endereço demonstrativo",
  phone: "Telefone demonstrativo",
  active: true,
};
const rental = {
  id: "demo-0001",
  event_name: "Casamento · demonstração",
  event_date: "2026-11-15",
  event_location: "Salão de demonstração",
  setup_at: "2026-11-15T12:00:00-03:00",
  teardown_at: "2026-11-16T08:00:00-03:00",
  notes: "Conferir peças com cuidado e proteger o mobiliário no transporte.",
  terms:
    "Pagamento conforme valores e vencimentos combinados. Alterações devem ser confirmadas com a empresa.",
  discount_type: "fixed",
  discount_value: 0,
  total: 1500,
  subtotal: 1500,
  rental_lines: Array.from({ length: 50 }, (_, i) => ({
    description: `Item ${i + 1} · Aparador dourado com tampo espelhado e detalhes ornamentais`,
    unit: "unidade",
    quantity: 1,
    unit_price: 30,
    line_total: 30,
  })),
  installments: [],
};
const invoice = {
  number: 17,
  amount: 500,
  due_date: "2026-11-01",
  issued_at: "2026-10-07T18:00:00Z",
  status: "issued",
  snapshot: {
    company,
    customer,
    rental,
    lines: rental.rental_lines,
    installment: { position: 1, count: 3 },
  },
};
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1000, height: 1400 },
  });
  for (const kind of ["invoice", "order", "quote"]) {
    const html = renderToStaticMarkup(
      React.createElement(PrintDocument, {
        kind,
        rental,
        customer,
        company,
        invoice,
      }),
    );
    if (
      kind === "order" &&
      /R\$|1\.500|500,00|PIX|Banco de demonstração/.test(
        html.replace(/data:image[^\"]*/g, ""),
      )
    )
      throw new Error("Financeiro vazou para OS");
    await page.setContent(
      `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${styles}</style></head><body>${html}</body></html>`,
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `${destination}/${kind}-desktop.png`,
      fullPage: true,
    });
    await page.pdf({
      path: `${destination}/${kind}-50-lines.pdf`,
      preferCSSPageSize: true,
      printBackground: true,
    });
    await page.setViewportSize({ width: 360, height: 900 });
    await page.screenshot({
      path: `${destination}/${kind}-mobile.png`,
      fullPage: true,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > 360,
    );
    if (overflow) throw new Error(`${kind}: overflow horizontal mobile`);
    await page.setViewportSize({ width: 1000, height: 1400 });
  }
  await writeFile(
    `${destination}/result.json`,
    JSON.stringify(
      {
        documents: ["invoice", "order", "quote"],
        lines: 50,
        mobileWidth: 360,
        osFinancialLeak: false,
        horizontalOverflow: false,
      },
      null,
      2,
    ),
  );
  console.log(`QA documental passou. Evidências: ${destination}`);
} finally {
  await browser?.close();
  await server.close();
}
