import { inngest } from "../client.js";
import Ticket from "../../models/ticket.js";
import User from "../../models/user.js";
import { sendMail } from "../../utils/mailer.js";

export const onTicketCompleted = inngest.createFunction(
  { id: "on-ticket-completed", retries: 2 },
  { event: "ticket/completed" },
  async ({ event, step }) => {
    try {
      const { ticketId, completedBy } = event.data;

      const ticket = await step.run("fetch-ticket", async () => {
        return await Ticket.findById(ticketId)
          .populate("createdBy", ["email"])
          .populate("assignedTo", ["email"]);
      });

      if (!ticket) {
        console.log("Ticket not found");
        return { success: false };
      }

      // Notify all POs
      await step.run("notify-pos", async () => {
        const pos = await User.find({ role: "PO" });
        
        for (const po of pos) {
          await sendMail(
            po.email,
            `🎫 Ticket Awaiting Approval: ${ticket.title}`,
            `A ticket has been marked as COMPLETED by ${completedBy} and is awaiting your approval.

Ticket Details:
📋 Title: ${ticket.title}
📝 Description: ${ticket.description}
⚡ Priority: ${ticket.priority}
✅ Completed By: ${completedBy}
🕐 Completed At: ${ticket.completedAt}

Please review and approve this ticket in the system.

Best regards,
Ticketing System`
          );
        }
      });

      return { success: true };
    } catch (err) {
      console.error("Error in onTicketCompleted:", err.message);
      return { success: false };
    }
  }
);