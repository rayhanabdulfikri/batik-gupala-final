import { createRouter } from "../lib/docs/tracker.js";
import activityRoutes from "./activity.routes.js";
import aiRoutes from "./ai.routes.js";
import dataQualityRoutes from "./data-quality.routes.js";
import dataRoutes from "./data.routes.js";
import fundsRoutes from "./funds.routes.js";
import healthRoutes from "./health.routes.js";
import importsRoutes from "./imports.routes.js";
import ordersRoutes from "./orders.routes.js";
import productCategoriesRoutes from "./product-categories.routes.js";
import productsRoutes from "./products.routes.js";
import reportsRoutes from "./reports.routes.js";
import storeRoutes from "./store.routes.js";

const router = createRouter();

// Router yang di-mount di sini otomatis masuk ke dokumentasi /docs.
router.use("/health", healthRoutes);
router.use("/orders", ordersRoutes);
router.use("/products", productsRoutes);
router.use("/product-categories", productCategoriesRoutes);
router.use("/funds", fundsRoutes);
router.use("/reports", reportsRoutes);
router.use("/store", storeRoutes);

// Data Management (lihat: semua peran, ubah: superadmin)
router.use("/imports", importsRoutes);
router.use("/data-quality", dataQualityRoutes);
router.use("/data", dataRoutes);
router.use("/activity", activityRoutes);
router.use("/ai", aiRoutes);

export default router;
