import { Router } from "express";
import { check } from "../controller/health.controller.js";

const router = Router();
router.get("/", check);

export default router;
