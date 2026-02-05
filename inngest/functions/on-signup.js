import { NonRetriableError } from "inngest";
import { inngest } from "../client.js";
import User from "../../models/user.js";
import Ticket from "../../models/ticket.js";
import { sendMail } from "../../utils/mailer.js";

export const onUserSignup = inngest.createFunction(
  { id: "on-user-signup", retries: 2 },
  { event: "user/signup" },
  async ({ event, step }) => {
    try {
      const { email } = event.data;
      const user = await step.run("get-user-email", async () => {
        const userObject = await User.findOne({ email });
        if (!userObject) {
          throw new NonRetriableError("User no longer exist in Database");
        }
        return userObject.toObject();
      });
      await step.run("send-welcome-email", async () => {
        const subject = `Welcome to the app`;
        const message = `Hi 
        \n \n
        Thanks for signing up.Enjoy!`;
        await sendMail(user.email, subject, message);
      });

      if (user.role === "Lead" && user.skills && user.skills.length > 0) {
        const assignedTickets = await step.run(
          "assign-pending-tickets",
          async () => {
            console.log(
              `🔎 New Lead ${user.email} joined. Checking for pending tickets...`,
            );

            // Normalize skills for matching
            const leadSkills = user.skills.map((s) => s.toLowerCase());

            // 1. Find tickets that are TODO, Unassigned, and match the Lead's skills
            const pendingTickets = await Ticket.find({
              status: "TODO",
              assignedTo: null,
              relatedSkills: { $in: leadSkills }, // Matches if ANY skill overlaps
            });

            if (pendingTickets.length === 0) {
              console.log("✅ No pending tickets found for this Lead.");
              return [];
            }

            console.log(
              `⚡ Found ${pendingTickets.length} pending tickets matching skills: ${leadSkills}`,
            );

            // 2. Assign them to this new Lead
            const assignedIds = [];
            for (const ticket of pendingTickets) {
              ticket.assignedTo = user._id;
              ticket.status = "IN_PROGRESS";
              await ticket.save();
              assignedIds.push(ticket.title);
            }

            return assignedIds;
          },
        );

        if (assignedTickets.length > 0) {
          await step.run("notify-lead-of-assignments", async () => {
            const subject = `🚀 You have been assigned ${assignedTickets.length} pending tickets`;
            const message = `
Hello ${user.email},

Since your skills match our pending backlog, the following tickets have been immediately assigned to you:

${assignedTickets.map((t) => `- ${t}`).join("\n")}

Please check your dashboard to start working on them.
            `;
            await sendMail(user.email, subject, message);
          });
        }
      }
      return { success: true };
    } catch (err) {
      console.error("Error running step", err.message);
      return { success: false };
    }
  },
);
