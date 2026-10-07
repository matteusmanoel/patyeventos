// Administrator-only. Restores an application JSON backup into an EMPTY migrated DB.
// Auth accounts and authorization are provisioned separately; author UUIDs remain historical.
import { readFile } from "node:fs/promises";
import pg from "pg";
import { restoreBackup } from "./backup-core.mjs";
const path = process.argv[2];
if (!path || !process.env.DATABASE_URL)
  throw new Error(
    "Uso: DATABASE_URL=... node scripts/restore-backup.mjs backup.json",
  );
const backup = JSON.parse(await readFile(path, "utf8"));
if (backup.format !== "paty-eventos-v1")
  throw new Error("Formato de backup desconhecido.");
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: true,
    ...(process.env.DATABASE_CA_CERT
      ? { ca: await readFile(process.env.DATABASE_CA_CERT, "utf8") }
      : {}),
  },
});
await client.connect();
try {
  await restoreBackup(client, backup);
  console.log(
    "Backup restaurado e contagens verificadas. Provisionar conta e authorized_operators separadamente.",
  );
} finally {
  await client.end();
}
