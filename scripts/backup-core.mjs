// Shared restore implementation for administrative CLI and isolated restore verification.
export const backupTables = [
  "company_settings",
  "categories",
  "catalog_items",
  "customers",
  "rentals",
  "rental_lines",
  "installments",
  "invoice_counter",
  "invoices",
  "payment_entries",
  "refunds",
  "audit_events",
];
export async function restoreBackup(client, backup) {
  if (backup.format !== "paty-eventos-v1")
    throw new Error("Formato de backup desconhecido.");
  const tables = backupTables;
  try {
    await client.query("begin");
    // Defaults are the only allowed existing records. Any business data stops the restore.
    for (const table of tables.filter(
      (t) => !["company_settings", "invoice_counter"].includes(t),
    )) {
      const { rows } = await client.query(
        `select count(*)::integer n from public.${table}`,
      );
      if (rows[0].n)
        throw new Error(`Destino não vazio: ${table}. Restauração recusada.`);
    }
    await client.query("delete from public.company_settings");
    await client.query("delete from public.invoice_counter");
    await client.query(
      "alter table public.customers disable trigger audit_customers",
    );
    await client.query(
      "alter table public.catalog_items disable trigger audit_catalog",
    );
    await client.query(
      "alter table public.company_settings disable trigger audit_settings",
    );
    // Self references for substituted invoices and ledger are handled with deferred checks.
    await client.query(
      "alter table public.invoices alter constraint invoices_replaces_invoice_id_fkey deferrable initially deferred",
    );
    await client.query(
      "alter table public.payment_entries alter constraint payment_entries_parent_id_fkey deferrable initially deferred",
    );
    for (const table of tables) {
      const values = backup[table];
      if (!Array.isArray(values))
        throw new Error(`Tabela ausente no backup: ${table}`);
      if (!values.length) continue;
      const { rows } = await client.query(
        "select column_name from information_schema.columns where table_schema='public' and table_name=$1 and is_generated='NEVER' order by ordinal_position",
        [table],
      );
      const cols = rows.map((r) => '"' + r.column_name + '"').join(",");
      await client.query(
        `insert into public.${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${table},$1::jsonb)`,
        [JSON.stringify(values)],
      );
      const result = await client.query(
        `select count(*)::integer n from public.${table}`,
      );
      if (result.rows[0].n !== values.length)
        throw new Error(`Contagem divergente: ${table}`);
    }
    await client.query(
      "alter table public.customers enable trigger audit_customers",
    );
    await client.query(
      "alter table public.catalog_items enable trigger audit_catalog",
    );
    await client.query(
      "alter table public.company_settings enable trigger audit_settings",
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}
