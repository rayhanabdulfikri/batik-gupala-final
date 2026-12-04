import { check } from "../controller/health.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";

const router = createRouter();

router.get(
  "/",
  docs({
    summary: "Cek kesehatan server",
    description: "Menjalankan SELECT 1 ke PostgreSQL untuk memastikan koneksi database hidup.",
    tags: ["Health"],
  }),
  check,
);

export default router;
