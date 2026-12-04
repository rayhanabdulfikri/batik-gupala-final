import { readFileSync } from "node:fs";
import { z } from "zod";
import { env } from "../../config/env.js";
import { auth } from "../auth.js";
import { getNode, isTracked } from "./tracker.js";

const pkg = JSON.parse(
  readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
);

const AUTH_BASE_PATH = "/api/auth";
const BODY_METHODS = ["post", "put", "patch"];

// ---------- zod / JSON Schema ----------
const isZod = (s) => typeof s?.safeParse === "function";

// zod menambahkan pattern regex panjang untuk date/uuid dan batas ±MAX_SAFE_INTEGER
// untuk integer. Keduanya hanya bikin dokumentasi berisik, jadi dibuang.
const FORMATS_WITH_PATTERN = ["date", "date-time", "uuid", "email"];

function clean(node) {
  if (Array.isArray(node)) return node.map(clean);
  if (!node || typeof node !== "object") return node;
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "pattern" && FORMATS_WITH_PATTERN.includes(node.format)) continue;
    if ((key === "minimum" || key === "maximum") && Math.abs(value) === Number.MAX_SAFE_INTEGER) continue;
    out[key] = clean(value);
  }
  return out;
}

function toJsonSchema(schema, io) {
  if (!isZod(schema)) return schema; // sudah JSON Schema mentah
  const { $schema, ...json } = z.toJSONSchema(schema, { io, unrepresentable: "any" });
  return clean(json);
}

function toParameters(schema, location) {
  const json = toJsonSchema(schema, "input");
  const required = new Set(json.required ?? []);
  return Object.entries(json.properties ?? {}).map(([name, s]) => ({
    name,
    in: location,
    required: location === "path" || required.has(name),
    schema: s,
  }));
}

// ---------- telusuri route yang terdaftar ----------
const join = (...parts) => {
  const p = `/${parts.join("/")}`.replace(/\/{2,}/g, "/");
  return p.length > 1 ? p.replace(/\/$/, "") : p;
};

const covers = (scopePath, fullPath) =>
  scopePath === "/" || fullPath === scopePath || fullPath.startsWith(`${scopePath}/`);

function walk(node, prefix, inheritedScope, out) {
  const scope = [...inheritedScope]; // middleware yang berlaku untuk route berikutnya
  for (const entry of node.entries) {
    if (entry.type === "use") {
      const mountPath = join(prefix, entry.path);
      const middleware = entry.handlers.filter((h) => !isTracked(h));
      if (middleware.length) scope.push({ path: mountPath, handlers: middleware });
      for (const h of entry.handlers) {
        if (isTracked(h)) walk(getNode(h), mountPath, scope, out);
      }
    } else {
      const fullPath = join(prefix, entry.path);
      const inherited = scope.filter((s) => covers(s.path, fullPath)).flatMap((s) => s.handlers);
      out.push({ method: entry.method, path: fullPath, handlers: [...inherited, ...entry.handlers] });
    }
  }
}

function collectMeta(handlers) {
  const meta = { security: false, roles: [], params: null, query: null, body: null, docs: {} };
  for (const h of handlers) {
    const m = h?.__openapi;
    if (!m) continue;
    if (m.security) meta.security = true;
    if (m.roles) meta.roles.push(...m.roles);
    if (m.schemas?.params) meta.params = m.schemas.params;
    if (m.schemas?.query) meta.query = m.schemas.query;
    if (m.schemas?.body) meta.body = m.schemas.body;
    if (m.docs) Object.assign(meta.docs, m.docs);
  }
  meta.roles = [...new Set(meta.roles)];
  return meta;
}

// ---------- bangun operasi ----------
const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function defaultTag(path) {
  const seg = path.split("/").find((s) => s && s !== "api" && !s.startsWith(":"));
  return seg ? titleCase(seg) : "General";
}

const errorResponse = (description) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
});

function buildOperation(route) {
  const meta = collectMeta(route.handlers);
  const d = meta.docs;

  const pathParams = [...route.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((m) => m[1]);
  const paramJson = meta.params ? toJsonSchema(meta.params, "input") : { properties: {} };
  const parameters = [
    ...pathParams.map((name) => ({
      name,
      in: "path",
      required: true,
      schema: paramJson.properties?.[name] ?? { type: "string" },
    })),
    ...(meta.query ? toParameters(meta.query, "query") : []),
  ];

  const responses = {};
  for (const [status, r] of Object.entries(d.responses ?? { 200: {} })) {
    responses[status] = {
      description: r.description ?? "Berhasil",
      ...(r.schema && {
        content: { "application/json": { schema: toJsonSchema(r.schema, "output") } },
      }),
    };
  }
  if (meta.params || meta.query || meta.body) {
    responses[400] ??= errorResponse("Data yang dikirim tidak valid");
  }
  if (meta.security) responses[401] ??= errorResponse("Belum login");
  if (meta.roles.length) responses[403] ??= errorResponse("Role tidak punya akses");

  const notes = [];
  if (meta.security) notes.push("Membutuhkan login.");
  if (meta.roles.length) notes.push(`Hanya untuk role: ${meta.roles.join(", ")}.`);
  const description = [d.description, ...notes].filter(Boolean).join("\n\n");

  const bodyOverride = d.requestBody;
  const bodySchema = bodyOverride?.schema ?? meta.body;
  const hasBody = bodySchema && (bodyOverride || BODY_METHODS.includes(route.method));

  return {
    tags: d.tags ?? [defaultTag(route.path)],
    summary: d.summary ?? `${route.method.toUpperCase()} ${route.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}")}`,
    ...(description && { description }),
    ...(parameters.length && { parameters }),
    ...(hasBody && {
      requestBody: {
        required: true,
        ...(bodyOverride?.description && { description: bodyOverride.description }),
        content: {
          [bodyOverride?.contentType ?? "application/json"]: {
            schema: toJsonSchema(bodySchema, "input"),
          },
        },
      },
    }),
    responses,
    ...(meta.security && { security: [{ cookieAuth: [] }] }),
  };
}

// ---------- endpoint Better Auth (plugin openAPI) ----------
async function mergeAuthSchema(spec) {
  try {
    const authSpec = await auth.api.generateOpenAPISchema();
    const paths = authSpec.paths ?? {};
    const needsPrefix = !Object.keys(paths).some((p) => p.startsWith(AUTH_BASE_PATH));

    for (const [path, item] of Object.entries(paths)) {
      const full = needsPrefix ? join(AUTH_BASE_PATH, path) : path;
      for (const op of Object.values(item)) {
        if (op && typeof op === "object") op.tags = ["Auth"];
      }
      spec.paths[full] = item;
    }
    spec.components.schemas = { ...authSpec.components?.schemas, ...spec.components.schemas };
    spec.components.securitySchemes = {
      ...authSpec.components?.securitySchemes,
      ...spec.components.securitySchemes,
    };
  } catch (err) {
    console.warn("Endpoint Better Auth tidak dimuat ke dokumentasi:", err.message);
  }
}

// ---------- entry point ----------
export async function buildOpenApiSpec(app) {
  const routes = [];
  walk(getNode(app), "", [], routes);

  const paths = {};
  for (const route of routes) {
    const openApiPath = route.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
    (paths[openApiPath] ??= {})[route.method] = buildOperation(route);
  }

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Batik Gupala API",
      version: pkg.version,
      description:
        "API dashboard UMKM Batik Gupala. Login lewat endpoint Auth; cookie sesi dipakai otomatis oleh browser.",
    },
    servers: [{ url: env.BETTER_AUTH_URL }],
    paths,
    components: {
      securitySchemes: {
        cookieAuth: { type: "apiKey", in: "cookie", name: "better-auth.session_token" },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string", examples: ["VALIDATION_ERROR"] },
                message: { type: "string" },
                details: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: { field: { type: "string" }, message: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
    },
  };

  await mergeAuthSchema(spec);
  return spec;
}
