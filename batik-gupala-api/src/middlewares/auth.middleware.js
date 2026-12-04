import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { withMeta } from "../lib/docs/meta.js";
import { HttpError } from "../lib/http-error.js";

// Express 5 meneruskan error dari handler async ke error middleware otomatis.
export const requireAuth = withMeta(
  async (req, _res, next) => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session) {
      throw new HttpError(401, "UNAUTHORIZED", "Silakan login terlebih dahulu");
    }
    req.user = session.user;
    req.session = session.session;
    next();
  },
  { security: true },
);

export const requireRole = (...roles) =>
  withMeta(
    (req, _res, next) => {
      if (!roles.includes(req.user?.role)) {
        throw new HttpError(403, "FORBIDDEN", "Anda tidak memiliki akses ke fitur ini");
      }
      next();
    },
    { security: true, roles },
  );
