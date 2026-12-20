import {
  chat,
  chatSessionHistory,
  deleteChatSessionHistory,
  insights,
} from "../controller/ai.controller.js";
import { createRouter } from "../lib/docs/tracker.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = createRouter();

// Semua endpoint AI hanya untuk pengguna dashboard yang sudah login.
// Back-End meneruskan permintaan ke layanan AI dengan header X-Internal-Key.
router.use(requireAuth);

router.post("/chat", chat);
router.post("/insights", insights);
router.get("/history/chat/:sessionId", chatSessionHistory);
router.delete("/history/chat/:sessionId", deleteChatSessionHistory);

export default router;
