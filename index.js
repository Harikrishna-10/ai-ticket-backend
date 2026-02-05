import express from "express";
import cors from "cors";
import connectDb from "./config/db.js";
import dotenv from "dotenv";
import userRoutes from "./routes/user.js";
import ticketRoutes from "./routes/ticket.js";
import { serve } from "inngest/express";
import { inngest } from "./inngest/client.js";
import { onUserSignup } from "./inngest/functions/on-signup.js";
import { onTicketCreated } from "./inngest/functions/on-ticket-create.js";
import { onTicketApproved } from "./inngest/functions/on-ticket-approved.js";
import { onTicketCompleted } from "./inngest/functions/on-ticket-complete.js";
import adminChatRoutes from "./routes/adminchat.js";

const app = express();

app.use(cors());
app.use(express.json());

dotenv.config();

app.use("/api/auth", userRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/admin/chat", adminChatRoutes);

app.use(
  "/api/inngest",
  serve({
    client: inngest,
    functions: [
      onUserSignup,
      onTicketCreated,
      onTicketApproved,
      onTicketCompleted,
    ],
  }),
);

connectDb();

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server got connected to Database on port ${PORT}`);
});
