import { readFile } from "node:fs/promises";
import pg from "pg";
const url = process.env.DATABASE_URL;
if (!url)
  throw new Error("Defina DATABASE_URL apenas no ambiente administrativo.");
const client = new pg.Client({
  connectionString: url,
  ssl: {
    rejectUnauthorized: true,
    ...(process.env.DATABASE_CA_CERT
      ? { ca: await readFile(process.env.DATABASE_CA_CERT, "utf8") }
      : {}),
  },
});
await client.connect();
try {
  await client.query(
    await readFile(new URL("./invariants.sql", import.meta.url), "utf8"),
  );
  console.log("Backend invariants passed; fixtures rolled back.");
} finally {
  await client.end();
}
