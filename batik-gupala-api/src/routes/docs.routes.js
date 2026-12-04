import { apiReference } from "@scalar/express-api-reference";
import express from "express";
import { buildOpenApiSpec } from "../lib/docs/openapi.js";

// Router ini sengaja pakai express.Router biasa (bukan createRouter),
// supaya /docs sendiri tidak ikut tampil di dokumentasi.
export function createDocsRouter(app) {
  const router = express.Router();
  let spec; // dibangun saat request pertama, setelah semua route terdaftar

  router.get("/openapi.json", async (_req, res) => {
    if (!spec) spec = await buildOpenApiSpec(app);
    res.json(spec);
  });

  router.get("/", apiReference({ url: "/docs/openapi.json" }));

  return router;
}
