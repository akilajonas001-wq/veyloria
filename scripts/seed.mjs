import { config } from "dotenv";
import pg from "pg";
import bcrypt from "bcryptjs";
import path from "node:path";
import crypto from "node:crypto";

config({ path: path.resolve(process.cwd(), ".env.local") });
config();

const connectionString = process.env.DATABASE_URL || "postgresql:///veyloria";
const ssl = process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined;
const client = new pg.Client({ connectionString, ssl });

const username = process.env.SEED_OWNER_USERNAME || "Akilajjn";
const email = process.env.SEED_OWNER_EMAIL || "akilajonas001@gmail.com";
const password = process.env.SEED_OWNER_PASSWORD;

if (!password || password.length < 10) {
  console.error("Defina SEED_OWNER_PASSWORD (mínimo 10 caracteres) no .env.local.");
  process.exit(1);
}

const randomCode = (n) => crypto.randomBytes(n).toString("base64url").slice(0, n);
const publicId = `VLR-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

try {
  await client.connect();
  await client.query("BEGIN");
  const existing = await client.query("SELECT id, global_role FROM users WHERE email = $1 OR username = $2", [email, username]);
  let userId;
  if (existing.rows.length) {
    userId = existing.rows[0].id;
    await client.query(
      "UPDATE users SET global_role = 'platform_owner', status = 'active', password_hash = $2, updated_at = now() WHERE id = $1",
      [userId, await bcrypt.hash(password, 12)]
    );
    console.log(`Conta proprietária atualizada: ${username} <${email}>`);
  } else {
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await client.query(
      "INSERT INTO users (username, email, password_hash, global_role) VALUES ($1,$2,$3,'platform_owner') RETURNING id",
      [username, email, hash]
    );
    userId = rows[0].id;
    console.log(`Conta proprietária criada: ${username} <${email}>`);
  }

  await client.query(
    "UPDATE users SET global_role = 'admin', updated_at = now() WHERE global_role = 'platform_owner' AND id <> $1",
    [userId]
  );

  await client.query(
    "UPDATE profiles SET rpg_name = COALESCE(rpg_name, 'Guardião de Veyloria'), status_text = COALESCE(status_text, 'O universo começa aqui.') WHERE user_id = $1",
    [userId]
  );

  await client.query(
    `INSERT INTO user_frames (user_id, frame_id, granted_by)
     SELECT $1, f.id, $1 FROM frames f WHERE f.access IN ('staff', 'founder', 'grant')
     ON CONFLICT DO NOTHING`,
    [userId]
  );

  const existingPlaza = await client.query(
    "SELECT id, owner_id FROM rooms WHERE name = 'Praça de Veyloria' AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1"
  );
  let roomId = existingPlaza.rows[0]?.id;
  if (roomId && existingPlaza.rows[0].owner_id !== userId) {
    await client.query(
      "UPDATE room_members SET role = 'member' WHERE room_id = $1 AND role = 'owner' AND user_id <> $2",
      [roomId, userId]
    );
    await client.query(
      "INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'owner') ON CONFLICT (room_id,user_id) DO UPDATE SET role = 'owner'",
      [roomId, userId]
    );
    await client.query("UPDATE rooms SET owner_id = $1, updated_at = now() WHERE id = $2", [userId, roomId]);
    console.log("Sala pública transferida para a conta proprietária.");
  } else if (!roomId) {
    const { rows } = await client.query(
      `INSERT INTO rooms (public_id, invite_code, name, description, is_private, join_policy, owner_id)
       VALUES ($1,$2,'Praça de Veyloria','O ponto de encontro público de Veyloria. Apresente-se, encontre companheiros e comece uma história.',false,'open',$3)
       RETURNING id`,
      [publicId, `${randomCode(24)}`, userId]
    );
    roomId = rows[0].id;
    await client.query("INSERT INTO room_members (room_id,user_id,role) VALUES ($1,$2,'owner') ON CONFLICT DO NOTHING", [roomId, userId]);
    await client.query(
      "INSERT INTO room_messages (room_id, author_id, content, kind) VALUES ($1,$2,$3,'system')",
      [roomId, userId, "Bem-vindo à Praça de Veyloria. Aqui começa toda grande história."]
    );
    console.log("Sala pública de boas-vindas criada.");
  }

  await client.query("COMMIT");
  console.log("Seed concluído.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Falha no seed:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
