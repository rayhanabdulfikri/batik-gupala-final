import cors from "cors";
import express from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { createApp } from "./lib/docs/tracker.js";
import { auth } from "./lib/auth.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";
import routes from "./routes/index.js";
import { createDocsRouter } from "./routes/docs.routes.js";
import "dotenv/config";
const app = createApp(); // express() yang mencatat route untuk dokumentasi

// Dipasang sebelum helmet: Scalar memuat skrip dari CDN, yang diblokir CSP bawaan helmet.
app.use("/docs", createDocsRouter(app));

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN.split(","), credentials: true }));

// Better Auth harus dipasang SEBELUM express.json(), kalau tidak request auth akan menggantung.
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());
app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

export default app;
