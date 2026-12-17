import { listOrders } from "../controller/orders.controller.js";
import { docs } from "../lib/docs/meta.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { listOrdersQuery, orderListResponse } from "../validations/order.validation.js";

const router = createRouter();

router.use(requireAuth);

router.get(
  "/",
  docs({
    summary: "Daftar pesanan",
    description:
      "Pesanan hasil impor file Semua pesanan, terbaru lebih dulu, beserta ringkasan item (jumlah barang, retur, " +
      "kelompok status hasil cleaning data). Filter tanggal memakai zona waktu WIB.",
    tags: ["Orders"],
    responses: { 200: { description: "Daftar pesanan terpaginasi", schema: orderListResponse } },
  }),
  validate({ query: listOrdersQuery }),
  listOrders,
);

export default router;
