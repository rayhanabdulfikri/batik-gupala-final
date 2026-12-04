import express from "express";

// Mencatat route yang didaftarkan lewat API publik Express (use, get, post, ...),
// tanpa membaca internal Express. Gunakan createApp() dan createRouter()
// sebagai pengganti express() dan express.Router().

const METHODS = ["get", "post", "put", "patch", "delete"];
const nodes = new WeakMap();

export const getNode = (target) => nodes.get(target);
export const isTracked = (target) => nodes.has(target);

function track(target) {
  const node = { entries: [] };
  nodes.set(target, node);

  const originalUse = target.use.bind(target);
  target.use = (...args) => {
    const first = args[0];
    if (typeof first === "string" || typeof first === "function") {
      const path = typeof first === "string" ? first : "/";
      const handlers = (typeof first === "string" ? args.slice(1) : args).flat();
      node.entries.push({ type: "use", path, handlers });
    }
    return originalUse(...args);
  };

  for (const method of METHODS) {
    const original = target[method].bind(target);
    target[method] = (...args) => {
      // app.get("nama-setting") dengan 1 argumen adalah pembaca setting Express, bukan route.
      if (method === "get" && args.length === 1) return original(...args);
      const [path, ...handlers] = args;
      if (typeof path === "string") {
        node.entries.push({ type: "route", method, path, handlers: handlers.flat() });
      }
      return original(...args);
    };
  }

  return target;
}

export const createRouter = (options) => track(express.Router(options));
export const createApp = () => track(express());
