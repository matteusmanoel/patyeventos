import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";

export async function importCatalog(client) {
  const catalog = JSON.parse(
    await readFile(new URL("../data/catalog.json", import.meta.url), "utf8"),
  );
  await client.query("begin");
  try {
    await client.query(
      `insert into public.categories(name)
      select distinct x.category from jsonb_to_recordset($1::jsonb) as x(category text)
      on conflict(name) do nothing`,
      [JSON.stringify(catalog)],
    );
    const result = await client.query(
      `insert into public.catalog_items(code,name,original_name,kind,category_id,unit,unit_price,physical_quantity,dimensions,notes,active,review_flags,source)
      select x.code,x.name,x.original_name,x.kind,c.id,x.unit,x.unit_price,x.physical_quantity,x.dimensions,x.notes,x.active,x.review_flags,x.source || jsonb_build_object('source_id',x.source_id)
      from jsonb_to_recordset($1::jsonb) as x(code text,name text,original_name text,kind text,category text,unit text,unit_price numeric,physical_quantity numeric,dimensions text,notes text,active boolean,review_flags jsonb,source jsonb,source_id text)
      join public.categories c on c.name=x.category
      on conflict(code) do nothing`,
      [JSON.stringify(catalog)],
    );
    const inserted = result.rowCount;
    await client.query("commit");
    return { source: catalog.length, inserted };
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.DATABASE_URL)
    throw new Error("Defina DATABASE_URL no ambiente administrativo.");
  const ca = process.env.DATABASE_CA_CERT
    ? await readFile(process.env.DATABASE_CA_CERT, "utf8")
    : undefined;
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true, ca },
  });
  await client.connect();
  try {
    console.log(await importCatalog(client));
  } finally {
    await client.end();
  }
}
