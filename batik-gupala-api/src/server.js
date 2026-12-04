import app from "./app.js";
import { pool } from "./config/db.js";
import { env } from "./config/env.js";
import "dotenv/config";
const server = app.listen(env.PORT, () => {
  console.log(`API berjalan di http://localhost:${env.PORT}`);
});

async function shutdown(signal) {
  console.log(`${signal} diterima, menutup server...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
