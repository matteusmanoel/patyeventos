// Runs real application + real migration in an isolated PostgreSQL engine.
// Only Supabase Auth/HTTP transport is simulated. No production data or sequence is touched.
import { readFile, mkdir, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import assert from "node:assert/strict";
const uid = "11111111-1111-4111-8111-111111111111";
const db = new PGlite();
await db.exec(
  `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select '${uid}'::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`,
);
const migrationDir = new URL("../../supabase/migrations/", import.meta.url);
for (const migration of (await readdir(migrationDir))
  .filter((file) => file.endsWith(".sql"))
  .sort()) {
  await db.exec(await readFile(new URL(migration, migrationDir), "utf8"));
}
await db.exec(
  `insert into auth.users values('${uid}');insert into public.authorized_operators(user_id) values('${uid}');update public.company_settings set name='Paty Eventos',tax_id='12345678000190',address='Endereço da empresa de teste';update public.invoice_counter set next_number=7;set role authenticated;`,
);
process.env.VITE_SUPABASE_URL = "https://fixture.supabase.co";
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "fixture-public-key";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5188, strictPort: true },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 360, height: 800 },
});
const page = await context.newPage();
const logs = [];
page.on("pageerror", (e) => logs.push(e.message));
const user = {
  id: uid,
  aud: "authenticated",
  role: "authenticated",
  email: "gestora@example.test",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const token =
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  ) +
  "." +
  Buffer.from(
    JSON.stringify({
      sub: uid,
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url") +
  ".fixture";
const session = {
  access_token: token,
  refresh_token: "fixture-refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
};
const uploadedPhotos = new Map();
const tables = new Set([
  "customers",
  "categories",
  "catalog_items",
  "rentals",
  "rental_lines",
  "installments",
  "invoices",
  "payment_entries",
  "refunds",
  "audit_events",
  "company_settings",
  "invoice_counter",
  "site_requests",
  "site_request_lines",
]);
const json = (value) =>
  JSON.stringify(value, (key, v) =>
    ["event_date", "due_date", "paid_on", "refunded_on"].includes(key) &&
    typeof v === "string"
      ? v.slice(0, 10)
      : typeof v === "bigint"
        ? Number(v)
        : v,
  );
await page.route("https://fixture.supabase.co/**", async (route) => {
  const request = route.request();
  const url = new URL(request.url());
  const respond = async (data, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "content-range": "0-999/*",
      },
      body: json(data),
    });
  try {
    if (url.pathname.startsWith("/auth/v1/")) {
      if (url.pathname.includes("user")) await respond(user);
      else await respond(session);
      return;
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/product-photos/")) {
      const path = url.pathname.split("/product-photos/")[1];
      assert(uploadedPhotos.has(path), "Only uploaded photos may be signed");
      if (request.method() === "GET") {
        await route.fulfill({
          contentType: "image/png",
          body: uploadedPhotos.get(path),
        });
        return;
      }
      await respond({
        signedURL: `/object/sign/product-photos/${path}?token=fixture`,
      });
      return;
    }
    if (url.pathname.startsWith("/storage/v1/object/product-photos/")) {
      const path = url.pathname.split("/product-photos/")[1];
      assert(/^products\/[0-9a-f-]+\.png$/.test(path));
      uploadedPhotos.set(path, request.postDataBuffer());
      await respond({ Key: `product-photos/${path}` });
      return;
    }
    const path = url.pathname.replace("/rest/v1/", "");
    if (path.startsWith("rpc/")) {
      const name = path.slice(4);
      const args = request.postDataJSON() || {};
      const { rows } = await db.query(
        `select p.proargnames, p.proargtypes::oid[] as argtypes from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1`,
        [name],
      );
      if (!rows[0]) throw Error(`Unknown RPC ${name}`);
      const columns = rows[0].proargnames;
      const types = rows[0].argtypes;
      const params = [];
      const expressions = [];
      for (const [key, value] of Object.entries(args)) {
        const index = columns.indexOf(key);
        assert(index >= 0, `Unexpected argument ${key}`);
        const { rows: typeRows } = await db.query(
          "select format_type($1::oid,null) as type",
          [types[index]],
        );
        params.push(
          typeof value === "object" && value !== null ? json(value) : value,
        );
        expressions.push(`"${key}" => $${params.length}::${typeRows[0].type}`);
      }
      const result = await db.query(
        `select public."${name}"(${expressions.join(",")}) as result`,
        params,
      );
      await respond(result.rows[0].result || null);
      return;
    }
    assert(tables.has(path), `Unexpected table ${path}`);
    const params = [];
    const conditions = [];
    for (const [key, value] of url.searchParams) {
      if (["select", "order", "limit", "offset", "on_conflict"].includes(key))
        continue;
      assert(/^[a-z_]+$/.test(key));
      const dot = value.indexOf(".");
      const operation = value.slice(0, dot);
      const val = value.slice(dot + 1);
      params.push(val);
      if (operation === "eq") conditions.push(`"${key}"=$${params.length}`);
      else if (operation === "ilike")
        conditions.push(`"${key}" ilike $${params.length}`);
      else throw Error(`Unsupported filter ${operation}`);
    }
    if (request.method() === "GET") {
      let sql = `select * from public."${path}"${conditions.length ? " where " + conditions.join(" and ") : ""}`;
      const order = url.searchParams.get("order");
      if (order) {
        const [col, dir] = order.split(".");
        assert(/^[a-z_]+$/.test(col));
        sql += ` order by "${col}" ${dir === "desc" ? "desc" : "asc"}`;
      }
      const limit = url.searchParams.get("limit");
      if (limit) sql += ` limit ${Number(limit)}`;
      const result = await db.query(sql, params);
      let rows = result.rows;
      if (path === "rentals") {
        rows = await Promise.all(
          rows.map(
            async (r) =>
              (await db.query("select private.rental_data($1) as data", [r.id]))
                .rows[0].data,
          ),
        );
      }
      const range = request.headers().range;
      if (range) {
        const [from, to] = range.split("-").map(Number);
        rows = rows.slice(from, to + 1);
      }
      await respond(
        request.headers().accept?.includes("application/vnd.pgrst.object")
          ? rows[0] || null
          : rows,
      );
      return;
    }
    if (request.method() === "POST") {
      const payload = request.postDataJSON();
      const keys = Object.keys(payload);
      assert(keys.every((k) => /^[a-z_]+$/.test(k)));
      const values = Object.values(payload).map((v) =>
        typeof v === "object" && v !== null ? json(v) : v,
      );
      const conflict = keys.includes("id")
        ? " on conflict(id) do update set " +
          keys
            .filter((k) => k !== "id")
            .map((k) => `"${k}"=excluded."${k}"`)
            .join(",")
        : "";
      const sql = `insert into public."${path}"(${keys.map((k) => `"${k}"`).join(",")}) values(${keys.map((_, i) => "$" + (i + 1)).join(",")})${conflict} returning *`;
      const result = await db.query(sql, values);
      await respond(
        request.headers().accept?.includes("application/vnd.pgrst.object")
          ? result.rows[0]
          : result.rows,
      );
      return;
    }
    throw Error("Unsupported method");
  } catch (error) {
    await respond({ message: error.message, code: error.code || "QA" }, 400);
  }
});
async function mobileLayout() {
  const overflow = await page.evaluate(() => {
    const width = window.innerWidth;
    if (document.documentElement.scrollWidth <= width) return "";
    const wide = [...document.body.querySelectorAll("*")]
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          right: Math.ceil(rect.right),
          node: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`,
        };
      })
      .filter((item) => item.right > width + 1)
      .sort((a, b) => b.right - a.right)
      .slice(0, 6);
    return `scroll ${document.documentElement.scrollWidth} > ${width}: ${JSON.stringify(wide)}`;
  });
  assert.equal(overflow, "", `No horizontal overflow at 360px. ${overflow}`);
  const fonts = await page
    .locator("input:visible, select:visible, textarea:visible")
    .evaluateAll((inputs) =>
      inputs.map((input) =>
        Number.parseFloat(getComputedStyle(input).fontSize),
      ),
    );
  assert(
    fonts.every((size) => size >= 16),
    `Mobile inputs need 16px to avoid iOS zoom: ${fonts}`,
  );
}
async function navigate(name) {
  await page
    .getByRole("button", { name, exact: true })
    .locator("visible=true")
    .click();
}
try {
  await page.goto("http://127.0.0.1:5188/admin");
  await mobileLayout();
  await page.getByLabel("E-mail", { exact: true }).fill("gestora@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("heading", { name: "Visão geral" }).waitFor();
  await mobileLayout();
  await mkdir("/private/tmp/paty-ui-qa", { recursive: true });
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/mobile-dashboard.png",
    fullPage: true,
  });
  await navigate("Locações");
  await page.getByRole("button", { name: "Nova locação", exact: true }).click();
  await page
    .getByRole("button", { name: "Cadastrar novo cliente", exact: false })
    .first()
    .click();
  await page.getByLabel("Nome", { exact: true }).fill("Cliente Teste Isolado");
  const documentInput = page.getByLabel("CPF / CNPJ", { exact: true });
  await documentInput.pressSequentially("1234");
  assert.equal(await documentInput.inputValue(), "123.4");
  await documentInput.fill("12345678901");
  await page.getByLabel("Telefone", { exact: true }).fill("11999999999");
  await mobileLayout();
  await page.getByLabel("Endereço completo").fill("Rua de teste, 100");
  await page.getByRole("button", { name: "Salvar e selecionar" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await page
      .getByRole("link", { name: "Abrir WhatsApp" })
      .getAttribute("href"),
    "https://wa.me/5511999999999",
  );
  await page.getByLabel("Nome do evento").fill("Evento QA isolado");
  await page.getByLabel("Data do evento").fill("2026-12-01");
  await page
    .getByRole("button", { name: "Cadastrar novo item", exact: false })
    .first()
    .click();
  await page.getByLabel("Nome", { exact: true }).fill("Cadeira QA");
  const price = page.getByLabel("Preço padrão (R$)");
  await price.fill("");
  await price.pressSequentially("1234");
  assert.equal(await price.inputValue(), "12,34");
  await price.click();
  assert.deepEqual(
    await price.evaluate((input) => [input.selectionStart, input.selectionEnd]),
    [0, 5],
  );
  await price.fill("1000");
  await page
    .getByLabel("Foto do produto", { exact: true })
    .setInputFiles(
      new URL("../../public/brand/favicon-32.png", import.meta.url).pathname,
    );
  await mobileLayout();
  await page.getByRole("button", { name: "Salvar e selecionar" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const quantity = page.getByLabel("Quantidade (un)");
  await quantity.fill("2");
  await quantity.click();
  await quantity.pressSequentially("3");
  assert.equal(
    await quantity.inputValue(),
    "3",
    "Numeric focus/click replaces all existing digits",
  );
  assert.equal(
    await page.getByLabel("Descrição do item 1").inputValue(),
    "CADEIRA QA",
  );
  await mobileLayout();
  const summary = page.locator(".rental-summary");
  assert(
    await summary.evaluate(
      (element) => element === element.parentElement.lastElementChild,
    ),
    "Rental summary is the final editor section",
  );
  assert.equal(
    await page.getByRole("button", { name: "Emitir", exact: true }).count(),
    0,
  );
  await mkdir("/private/tmp/paty-ui-qa", { recursive: true });
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/mobile-editor.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.getByText("Locação salva.", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Confirmar locação", exact: true })
    .click();
  await page
    .getByText("Locação confirmada. Emita as cobranças em Faturas.")
    .waitFor();
  await page
    .getByRole("button", { name: "Ordem de serviço", exact: true })
    .click();
  assert(!(await page.locator(".paty-document").innerText()).includes("R$"));
  await page.getByRole("button", { name: "Fechar prévia" }).click();
  await navigate("Faturas");
  await page.getByRole("button", { name: "Emitir", exact: true }).click();
  await page.getByText("Fatura emitida.", { exact: true }).waitFor();
  await page.getByText("Fatura 00007", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Registrar recebimento", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Valor (R$)", { exact: true })
    .fill("1000");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Parcial", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Visualizar fatura" }).click();
  await page
    .getByRole("heading", { name: "Fatura de locação", exact: true })
    .waitFor();
  assert(
    (await page.locator(".paty-document").innerText())
      .replace(/\s/g, " ")
      .includes("Valor desta fatura: R$ 30,00"),
  );
  await page.getByRole("button", { name: "Fechar prévia" }).click();
  await mkdir("/private/tmp/paty-ui-qa", { recursive: true });
  await mobileLayout();
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/mobile-invoices.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/desktop-invoices.png",
    fullPage: true,
  });
  assert.equal(logs.length, 0, logs.join("\n"));
  const financial = await db.query(
    `select (select count(*)::int from public.invoices) as invoices,(select sum(amount)::numeric from public.payment_entries) as received,(select next_number::int from public.invoice_counter) as next_number`,
  );
  assert.equal(financial.rows[0].invoices, 1);
  assert.equal(Number(financial.rows[0].received), 10);
  assert.equal(financial.rows[0].next_number, 8);
  const item = (
    await db.query("select name,photo_path from public.catalog_items limit 1")
  ).rows[0];
  assert.equal(item.name, "CADEIRA QA");
  assert(
    uploadedPhotos.has(item.photo_path),
    "Catalog must persist uploaded Storage path",
  );
  await navigate("Dashboard");
  await page.getByRole("heading", { name: "Visão geral" }).waitFor();
  assert(
    (await page.locator("canvas, .dashboard-page svg").count()) > 0,
    "Dashboard renders ECharts",
  );
  await page.setViewportSize({ width: 360, height: 800 });
  await mobileLayout();
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/mobile-dashboard.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/desktop-dashboard.png",
    fullPage: true,
  });
  console.log(
    "E2E passed: 360px inline customer/item → rental → confirmation → invoice issued from the table → payment → historical invoice and OS. Mobile masks, select-all, fonts, WhatsApp and photo persistence verified; production untouched.",
  );
} catch (error) {
  await mkdir("/private/tmp/paty-ui-qa", { recursive: true });
  await page.screenshot({
    path: "/private/tmp/paty-ui-qa/failure.png",
    fullPage: true,
  });
  console.error(
    "UI text:",
    (await page.locator("body").innerText()).slice(-7000),
  );
  throw error;
} finally {
  await browser.close();
  await server.close();
  await db.close();
}
