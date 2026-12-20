import { env } from "../config/env.js";
import { HttpError } from "../lib/http-error.js";

// Proxy layanan AI (batik-gupala-ai) lewat Back-End.
// Kunci internal AI_SERVICE_KEY hanya ada di server; browser tidak pernah menerimanya.
// Semua endpoint di sini wajib login (lihat ai.routes.js).

const AI_TIMEOUT_MS = 170_000;
const SESSION_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

async function callAi(path, { method = "GET", body } = {}) {
  const headers = { Accept: "application/json" };
  if (env.AI_SERVICE_KEY) {
    headers["X-Internal-Key"] = env.AI_SERVICE_KEY;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${env.AI_SERVICE_URL.replace(/\/$/, "")}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new HttpError(504, "AI_TIMEOUT", "Layanan AI tidak merespons tepat waktu");
    }
    throw new HttpError(502, "AI_UNAVAILABLE", "Layanan AI tidak dapat dihubungi");
  }

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload) {
    throw new HttpError(
      response.ok ? 502 : response.status,
      payload?.code || "AI_ERROR",
      payload?.message || `Layanan AI mengembalikan HTTP ${response.status}`,
      payload?.errors,
    );
  }
  return payload;
}

const sessionPath = (sessionId) => {
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    throw new HttpError(400, "INVALID_SESSION_ID", "ID sesi chat tidak valid");
  }
  return `/history/chat/${encodeURIComponent(sessionId)}`;
};

export async function chat(req, res) {
  const payload = await callAi("/chat", { method: "POST", body: req.body ?? {} });
  res.json(payload);
}

export async function insights(req, res) {
  const payload = await callAi("/insights", { method: "POST", body: req.body ?? {} });
  res.json(payload);
}

export async function chatSessionHistory(req, res) {
  const payload = await callAi(sessionPath(req.params.sessionId));
  res.json(payload);
}

export async function deleteChatSessionHistory(req, res) {
  const payload = await callAi(sessionPath(req.params.sessionId), { method: "DELETE" });
  res.json(payload);
}
