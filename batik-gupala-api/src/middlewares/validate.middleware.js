import { HttpError, formatZodIssues } from "../lib/http-error.js";
import { withMeta } from "../lib/docs/meta.js";

// Pemakaian: validate({ params, query, body }) dengan skema zod.
// Hasil parse ada di req.validated.{params,query,body}.
// Express 5: req.query read-only, jadi hasil tidak ditimpa ke req.query.
// Skema yang sama dipakai generator /docs untuk parameter dan request body.
export const validate = (schemas) =>
  withMeta(
    (req, _res, next) => {
      const validated = {};

      for (const part of ["params", "query", "body"]) {
        if (!schemas[part]) continue;
        const result = schemas[part].safeParse(req[part]);
        if (!result.success) {
          return next(
            // 422 sesuai API_CONTRACT.md (kode untuk galat validasi)
            new HttpError(
              422,
              "VALIDATION_ERROR",
              "Data yang dikirim tidak valid",
              formatZodIssues(result.error.issues),
            ),
          );
        }
        validated[part] = result.data;
      }

      req.validated = validated;
      next();
    },
    { schemas },
  );
