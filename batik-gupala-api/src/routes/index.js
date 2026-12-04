import { createRouter } from "../lib/docs/tracker.js";
import healthRoutes from "./health.routes.js";
import ordersRoutes from "./orders.routes.js";

const router = createRouter();

// Router yang di-mount di sini otomatis masuk ke dokumentasi /docs.
router.use("/health", healthRoutes);
router.use("/orders", ordersRoutes);

export default router;
