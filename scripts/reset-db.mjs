import { config } from "dotenv";
import pg from "pg";
import path from "node:path";

config({ path: path.resolve(process.cwd(), ".env.local") });
config();

if (process.env.NODE_ENV === "production") {
  console.error("db:reset não roda em produção.");
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL || "postgresql:///veyloria";
const ssl = process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined;
const client = new pg.Client({ connectionString, ssl });

try {
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE");
  await client.query("CREATE SCHEMA public");
  await client.query("GRANT ALL ON SCHEMA public TO public");
  console.log("Schema público recriado. Rode npm run db:migrate e npm run db:seed.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await client.end();
}
