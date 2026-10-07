import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { restoreBackup, backupTables } from "../../scripts/backup-core.mjs";
const bootstrap = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
`;
async function database() {
  const db = new PGlite();
  await db.exec(bootstrap);
  for (const file of (
    await readdir(new URL("../../supabase/migrations/", import.meta.url))
  )
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(
      await readFile(
        new URL("../../supabase/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  }
  return db;
}
const source = await database();
try {
  await source.exec(
    await readFile(new URL("./invariants.sql", import.meta.url), "utf8"),
  );
  console.log("PGlite: all financial/RLS invariants passed.");
  const operator = "11111111-2222-4333-8444-555555555555";
  await source.exec(
    `insert into auth.users values('${operator}'); insert into public.authorized_operators values('${operator}',now()); select set_config('request.jwt.claim.sub','${operator}',false);update public.company_settings set tax_id='12345678901',address='Rua teste'; select public.configure_invoice_counter(7);`,
  );
  let customer = (
    await source.query(
      "insert into public.customers(name,tax_id,address) values ('Cliente restore','88888888888','Rua cliente') returning id",
    )
  ).rows[0];
  let payload = {
    customer_id: customer.id,
    event_name: "Evento restore",
    event_date: "2026-11-01",
    terms: "Texto histórico",
    discount_type: "fixed",
    discount_value: 0,
    lines: [
      {
        description: "Cadeiras",
        kind: "rental",
        unit: "unidade",
        quantity: 2,
        unit_price: 100,
      },
    ],
    installments: [
      { amount: 100, due_date: "2026-10-10" },
      { amount: 100, due_date: "2026-10-20" },
    ],
  };
  let rental = (
    await source.query("select public.save_rental($1::jsonb) result", [
      JSON.stringify(payload),
    ])
  ).rows[0].result;
  await source.query("select public.confirm_rental($1)", [rental.id]);
  let invoice = (
    await source.query(
      "select public.issue_invoice($1,gen_random_uuid()) result",
      [rental.installments[0].id],
    )
  ).rows[0].result;
  await source.query(
    "select public.record_payment($1,80,'2026-10-07','PIX',gen_random_uuid())",
    [invoice.id],
  );
  await source.query(
    "select public.record_refund($1,5,'2026-10-07','Teste',gen_random_uuid())",
    [invoice.id],
  );
  await source.query(
    "select public.replace_invoice($1,90,'2026-10-10','Teste',gen_random_uuid())",
    [invoice.id],
  );
  const backup = (await source.query("select public.export_backup() result"))
    .rows[0].result;
  const target = await database();
  try {
    await restoreBackup(target, backup);
    for (const table of backupTables) {
      const actual = (
        await target.query(`select to_jsonb(t) row from public.${table} t`)
      ).rows.map((x) => x.row);
      const key = (x) => String(x.id);
      assert.deepEqual(
        actual.sort((a, b) => key(a).localeCompare(key(b))),
        backup[table].sort((a, b) => key(a).localeCompare(key(b))),
        `restore exact rows: ${table}`,
      );
    }
    console.log(
      "PGlite: full backup restored; all rows, generated totals, snapshots and audit history match.",
    );
    await assert.rejects(
      () => restoreBackup(target, backup),
      /Destino não vazio/,
    );
    console.log("PGlite: restore rejects existing business data.");
  } finally {
    await target.close();
  }
  // Retire a formerly billed installment, then save twice with new draft IDs.
  await source.query(
    "select public.record_refund(id,75,'2026-10-07','Teste') from public.invoices where status='issued'",
  );
  await source.query(
    "select public.cancel_invoice(id,'Teste') from public.invoices where status='issued'",
  );
  for (let k = 0; k < 3; k++) {
    rental = (
      await source.query("select public.get_rental($1) result", [rental.id])
    ).rows[0].result;
    payload = {
      ...payload,
      id: rental.id,
      version: rental.version,
      installments: [{ amount: 200, due_date: "2026-10-10" }],
    };
    rental = (
      await source.query("select public.save_rental($1::jsonb) result", [
        JSON.stringify(payload),
      ])
    ).rows[0].result;
  }
  assert.equal(rental.installments.length, 1);
  console.log(
    "PGlite: repeated plan replacement preserves archived billed installments without position collisions.",
  );
} finally {
  await source.close();
}
