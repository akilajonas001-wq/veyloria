import { config } from "dotenv";
import pg from "pg";
import path from "node:path";

config({ path: path.resolve(process.cwd(), ".env.local") });
config();

const connectionString = process.env.DATABASE_URL || "postgresql:///veyloria";
const dbName = (() => {
  const url = new URL(connectionString);
  return decodeURIComponent(url.pathname.replace(/^\//, "")) || "veyloria";
})();

if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
  console.error("Nome de banco inválido:", dbName);
  process.exit(1);
}

const baseUrl = new URL(connectionString);
baseUrl.pathname = "/postgres";

const client = new pg.Client({ connectionString: baseUrl.toString() });

try {
  await client.connect();
  const { rows } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (rows.length === 0) {
    await client.query(`CREATE DATABASE "${dbName}"`);
    console.log(`Banco "${dbName}" criado.`);
  } else {
    console.log(`Banco "${dbName}" já existe.`);
  }
} finally {
  await client.end();
}
