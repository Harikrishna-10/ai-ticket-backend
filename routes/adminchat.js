import express from "express";
import { chatWithAdminAI } from "../controllers/adminChat.js";
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// Only PO (Admin) can chat with this agent
router.post("/", authenticate, (req, res, next) => {
    if (req.user.role !== "PO") return res.status(403).json({ message: "Access Denied" });
    next();
}, chatWithAdminAI);

export default router;