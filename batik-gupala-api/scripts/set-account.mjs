/*
 * Mengatur email, kata sandi, nama, dan peran akun yang sudah ada (atau membuat baru).
 * Dipakai untuk mengganti akun uji menjadi akun produksi tanpa lewat UI.
 *
 * Contoh (lokal):
 *   node --env-file=.env scripts/set-account.mjs \
 *     --old-email admin@uji.local \
 *     --email superadmin@batikgupala.my.id \
 *     --password admin --name "Superadmin" --role superadmin
 *
 * Contoh (dalam container produksi):
 *   docker compose exec api node scripts/set-account.mjs \
 *     --email superadmin@batikgupala.my.id --password '...' --role superadmin
 *
 * Kata sandi disimpan memakai hash Better Auth (scrypt), sama seperti hasil sign-up.
 * Semua sesi akun tersebut dihapus agar login lama tidak berlaku.
 */
import { randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { pool } from "../src/config/db.js";

const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ID_LENGTH = 32;
const ROLES = ["superadmin", "executive"];

function newId() {
  const bytes = randomBytes(ID_LENGTH);
  let id = "";
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return id;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = value;
      i += 1;
    }
  }
  return args;
}

function fail(message) {
  console.error(`Gagal: ${message}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const email = typeof args.email === "string" ? args.email.trim().toLowerCase() : "";
const password = typeof args.password === "string" ? args.password : "";
const oldEmail = typeof args["old-email"] === "string" ? args["old-email"].trim().toLowerCase() : "";
const name = typeof args.name === "string" ? args.name.trim() : "";
const role = typeof args.role === "string" ? args.role : "";

if (!email) fail("--email wajib diisi");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`email tidak valid: ${email}`);
if (!password) fail("--password wajib diisi");
if (role && !ROLES.includes(role)) fail(`--role harus salah satu dari: ${ROLES.join(", ")}`);

const client = await pool.connect();
try {
  await client.query("BEGIN");

  // Cari akun lama berdasarkan email lama, lalu email baru (bisa dijalankan ulang).
  let target = null;
  for (const candidate of [oldEmail, email].filter(Boolean)) {
    const { rows } = await client.query(
      'SELECT id, name, email, role FROM "user" WHERE email = $1',
      [candidate],
    );
    if (rows[0]) {
      target = rows[0];
      break;
    }
  }

  const passwordHash = await hashPassword(password);
  let aksi = "diperbarui";

  if (target) {
    await client.query(
      `UPDATE "user"
          SET email = $2,
              name = COALESCE(NULLIF($3, ''), name),
              role = COALESCE(NULLIF($4, ''), role),
              "emailVerified" = true,
              status = 'Aktif',
              "updatedAt" = now()
        WHERE id = $1`,
      [target.id, email, name, role],
    );
  } else {
    target = { id: newId(), name: name || email, email, role: role || "executive" };
    aksi = "dibuat";
    await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", role, status)
       VALUES ($1, $2, $3, true, now(), now(), $4, 'Aktif')`,
      [target.id, target.name, email, target.role],
    );
  }

  const { rows: akun } = await client.query(
    `SELECT id FROM account WHERE "userId" = $1 AND "providerId" = 'credential'`,
    [target.id],
  );
  if (akun[0]) {
    await client.query(
      `UPDATE account SET password = $2, "updatedAt" = now() WHERE id = $1`,
      [akun[0].id, passwordHash],
    );
  } else {
    await client.query(
      `INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
      [newId(), target.id, passwordHash],
    );
  }

  // Sesi lama dihapus: perangkat yang masih login harus masuk ulang dengan kata sandi baru.
  const { rowCount: sesiDihapus } = await client.query(
    `DELETE FROM session WHERE "userId" = $1`,
    [target.id],
  );

  await client.query("COMMIT");

  const cocok = await verifyPassword({ hash: passwordHash, password });
  console.log(
    JSON.stringify(
      {
        status: "sukses",
        aksi,
        id: target.id,
        nama: name || target.name,
        email,
        peran: role || target.role,
        kataSandiTerverifikasi: cocok,
        sesiDihapus,
      },
      null,
      2,
    ),
  );
} catch (error) {
  await client.query("ROLLBACK");
  console.error(`Gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
