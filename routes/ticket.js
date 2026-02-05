import express from "express";
import { authenticate } from "../middlewares/auth.js";
import {
  createTicket,
  getTickets,
  getTicket,
  markAsCompleted,
  approveTicket,
} from "../controllers/ticket.js";

const router = express.Router();

router.get("/", authenticate, getTickets);
router.get("/:id", authenticate, getTicket);
router.post("/", authenticate, createTicket);

router.patch("/:id/complete", authenticate, markAsCompleted);
router.patch("/:id/approve", authenticate, approveTicket);

export default router;
