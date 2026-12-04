// Info dokumentasi ditempel ke fungsi middleware lewat properti __openapi.
// Generator (openapi.js) membacanya saat membangun spesifikasi.
export const withMeta = (fn, meta) => {
  fn.__openapi = meta;
  return fn;
};

// Middleware kosong yang hanya membawa info dokumentasi. OPSIONAL:
// route tanpa docs() tetap muncul di /docs dengan ringkasan otomatis.
//
// docs({
//   summary, description, tags: ["Orders"],
//   responses: { 200: { description: "...", schema: zodSchemaAtauJsonSchema } },
//   requestBody: { contentType: "multipart/form-data", schema: jsonSchema },
// })
export const docs = (meta) => withMeta((_req, _res, next) => next(), { docs: meta });
