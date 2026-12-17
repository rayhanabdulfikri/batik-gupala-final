import { createRouter } from "../lib/docs/tracker.js";
import dataQualityRoutes from "./data-quality.routes.js";
import dataRoutes from "./data.routes.js";
import healthRoutes from "./health.routes.js";
import importsRoutes from "./imports.routes.js";
import ordersRoutes from "./orders.routes.js";

const router = createRouter();

// Router yang di-mount di sini otomatis masuk ke dokumentasi /docs.
router.use("/health", healthRoutes);
router.use("/orders", ordersRoutes);

// Data Management (hanya superadmin)
router.use("/imports", importsRoutes);
router.use("/data-quality", dataQualityRoutes);
router.use("/data", dataRoutes);

export default router;
