// Log aktivitas + notifikasi untuk semua pengguna (kartu Aktivitas terbaru & lonceng notifikasi).
export async function log(db, { judul, detail, level = "info", idPengguna = null }) {
  const {
    rows: [aktivitas],
  } = await db.query(
    `INSERT INTO aktivitas (judul, detail, level, id_pengguna) VALUES ($1, $2, $3, $4) RETURNING id`,
    [judul, detail, level, idPengguna],
  );
  await db.query(
    `INSERT INTO notifikasi (id_aktivitas, id_pengguna) SELECT $1, id FROM "user"`,
    [aktivitas.id],
  );
  return aktivitas.id;
}
