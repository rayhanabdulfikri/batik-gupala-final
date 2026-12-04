import { Router } from "express";
import { listOrders } from "../controller/orders.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { listOrdersQuery } from "../validations/order.validation.js";

const router = Router();

router.use(requireAuth);
router.get("/", validate({ query: listOrdersQuery }), listOrders);

export default router;
