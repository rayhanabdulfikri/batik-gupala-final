import { HttpError, formatZodIssues } from "../lib/http-error.js";

// Pemakaian: validate({ params, query, body }) dengan skema zod.
// Hasil parse ada di req.validated.{params,query,body}.
// Express 5: req.query read-only, jadi hasil tidak ditimpa ke req.query.
export const validate = (schemas) => (req, _res, next) => {
  const validated = {};

  for (const part of ["params", "query", "body"]) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part]);
    if (!result.success) {
      return next(
        new HttpError(
          400,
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
};
