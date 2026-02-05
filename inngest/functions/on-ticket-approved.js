import { inngest } from "../client.js";
import Ticket from "../../models/ticket.js";
import { sendMail } from "../../utils/mailer.js";

export const onTicketApproved = inngest.createFunction(
  { id: "on-ticket-approved", retries: 2 },
  { event: "ticket/approved" },
  async ({ event, step }) => {
    try {
      const { ticketId, leadEmail, userEmail } = event.data;

      const ticket = await step.run("fetch-ticket", async () => {
        return await Ticket.findById(ticketId);
      });

      if (!ticket) {
        console.log("Ticket not found");
        return { success: false };
      }

      // Notify Lead
      if (leadEmail) {
        await step.run("notify-lead", async () => {
          await sendMail(
            leadEmail,
            `✅ Ticket Approved: ${ticket.title}`,
            `Your completed ticket has been approved by the PO.

Ticket Details:
📋 Title: ${ticket.title}
✅ Status: APPROVED
🕐 Approved At: ${ticket.approvedAt}

Great work!

Best regards,
Ticketing System`
          );
        });
      }

      // Notify User who created the ticket
      if (userEmail) {
        await step.run("notify-user", async () => {
          await sendMail(
            userEmail,
            `✅ Your Ticket is Resolved: ${ticket.title}`,
            `Your support ticket has been completed and approved.

Ticket Details:
📋 Title: ${ticket.title}
✅ Status: RESOLVED
🕐 Completed At: ${ticket.completedAt}
🕐 Approved At: ${ticket.approvedAt}

Thank you for using our support system!

Best regards,
Ticketing System`
          );
        });
      }

      return { success: true };
    } catch (err) {
      console.error("Error in onTicketApproved:", err.message);
      return { success: false };
    }
  }
);