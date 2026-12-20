import { buildPaginationMeta, sendSuccess } from "../lib/response.js";
import * as ordersRepository from "../repositories/orders.repository.js";

const toPesanan = (r) => ({
  idPesanan: r.id_pesanan,
  status: r.status,
  substatus: r.substatus,
  kelompokStatus: r.kelompok_status ?? [],
  jenisPesanan: r.jenis_pesanan,
  kanalPesanan: r.kanal_pesanan,
  creatorHandle: r.creator_handle,
  metodePembayaran: r.metode_pembayaran,
  nilaiPesanan: r.nilai_pesanan,
  subtotalSetelahDiskon: r.subtotal_setelah_diskon ?? 0,
  ongkirSetelahDiskon: r.ongkir_setelah_diskon,
  jumlahSku: r.jumlah_sku,
  jumlahBarang: r.jumlah_barang ?? 0,
  jumlahRetur: r.jumlah_retur ?? 0,
  jasaKirim: r.jasa_kirim,
  provinsi: r.provinsi,
  kota: r.kota,
  waktuDibuat: r.waktu_dibuat,
  waktuDibayar: r.waktu_dibayar,
  waktuDibatalkan: r.waktu_dibatalkan,
});

export async function listOrders(req, res) {
  const { page, limit, status, dateFrom, dateTo, q } = req.validated.query;

  const { rows, total } = await ordersRepository.findAll({
    status,
    dateFrom,
    dateTo,
    q,
    limit,
    offset: (page - 1) * limit,
  });

  sendSuccess(res, rows.map(toPesanan), { meta: buildPaginationMeta({ page, limit, total }) });
}
