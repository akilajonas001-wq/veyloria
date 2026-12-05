import { config } from "dotenv";
import pg from "pg";
import fs from "node:fs/promises";
import path from "node:path";

config({ path: path.resolve(process.cwd(), ".env.local") });
config();

const connectionString = process.env.DATABASE_URL || "postgresql:///veyloria";
const ssl = process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined;
const client = new pg.Client({ connectionString, ssl });

const migrationsDir = path.resolve(process.cwd(), "db/migrations");

try {
  await client.connect();
  await client.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await client.query("SELECT pg_advisory_lock(748211)");
  const applied = new Set((await client.query("SELECT filename FROM _migrations")).rows.map((r) => r.filename));
  const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`↷ ${file} (já aplicada)`);
      continue;
    }
    const sql = await fs.readFile(path.join(migrationsDir, file), "utf8");
    console.log(`→ aplicando ${file}...`);
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO _migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`✓ ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
  console.log("Migrações concluídas.");
} catch (error) {
  console.error("Falha nas migrações:", error);
  process.exitCode = 1;
} finally {
  try { await client.query("SELECT pg_advisory_unlock(748211)"); } catch {}
  await client.end();
}
