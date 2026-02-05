import { inngest } from "../client.js";
import Ticket from "../../models/ticket.js";
import User from "../../models/user.js";
import { NonRetriableError } from "inngest";
import { sendMail } from "../../utils/mailer.js";
import analyzeTicket from "../../utils/ai.js";

export const onTicketCreated = inngest.createFunction(
  { id: "on-ticket-created", retries: 2 },
  { event: "ticket/created" },
  async ({ event, step }) => {
    try {
      const { ticketId } = event.data;

      // Step 1: Fetch ticket from DB
      const ticket = await step.run("fetch-ticket", async () => {
        const ticketObject = await Ticket.findById(ticketId);
        if (!ticketObject) {
          throw new NonRetriableError("Ticket not found");
        }
        return ticketObject.toObject();
      });

      // Step 2: Set initial status to TODO
      await step.run("set-todo-status", async () => {
        await Ticket.findByIdAndUpdate(ticket._id, { status: "TODO" });
      });

      // Step 3: AI Analysis (NOT wrapped in step.run)
      console.log("🤖 Starting AI analysis for ticket:", ticket.title);
      const aiResponse = await analyzeTicket(ticket);

      // CRITICAL: If AI fails, don't proceed with assignment
      if (!aiResponse) {
        console.log(
          "❌ AI analysis failed - ticket will remain in TODO status",
        );
        await step.run("mark-ai-failure", async () => {
          await Ticket.findByIdAndUpdate(ticket._id, {
            status: "TODO",
            helpfulNotes: "AI analysis failed. Manual review required.",
          });
        });
        return {
          success: false,
          error: "AI analysis failed",
          ticketId: ticket._id,
        };
      }

      console.log("✅ AI analysis successful:", aiResponse);

      // Step 4: Process AI response and update ticket
      const relatedSkills = await step.run("process-ai-response", async () => {
        let skills = [];

        if (
          aiResponse.relatedSkills &&
          Array.isArray(aiResponse.relatedSkills)
        ) {
          // Normalize skills to lowercase for better matching
          skills = aiResponse.relatedSkills
            .filter((skill) => skill && skill.trim()) // Remove empty skills
            .map((skill) => skill.toLowerCase().trim());

          if (skills.length === 0) {
            console.log("⚠️ AI returned empty skills array");
          }

          // Update ticket with AI analysis (status still TODO)
          await Ticket.findByIdAndUpdate(ticket._id, {
            priority: aiResponse.priority || "medium",
            helpfulNotes: aiResponse.helpfulNotes || "",
            relatedSkills: skills,
          });

          console.log(
            `📝 Updated ticket - Skills: [${skills.join(", ")}], Priority: ${aiResponse.priority}`,
          );
        } else {
          console.log("⚠️ No valid skills in AI response");
        }

        return skills;
      });

      // CRITICAL: If no skills were extracted, stop here
      if (!relatedSkills || relatedSkills.length === 0) {
        console.log(
          "❌ No skills extracted - cannot assign to Lead. Ticket remains in TODO.",
        );
        await step.run("mark-no-skills", async () => {
          await Ticket.findByIdAndUpdate(ticket._id, {
            status: "TODO",
            helpfulNotes:
              (aiResponse?.helpfulNotes || "") +
              "\n\n⚠️ No matching skills found. Manual assignment required.",
          });
        });
        return {
          success: false,
          error: "No skills extracted from ticket",
          ticketId: ticket._id,
        };
      }

      // Step 5: Find and assign matching Lead (ONLY Leads, not PO)
      const assignedLead = await step.run("find-and-assign-lead", async () => {
        console.log("🔍 Searching for Lead with skills:", relatedSkills);

        // Find ALL Leads (NOT PO)
        const leads = await User.find({ role: "Lead" });
        console.log(`📋 Found ${leads.length} Leads in database`);

        if (leads.length === 0) {
          console.log("⚠️ No Leads exist in the system!");
          return null;
        }

        // Log all leads and their skills for debugging
        leads.forEach((lead) => {
          console.log(
            `  👤 ${lead.email} - Skills: [${lead.skills.join(", ")}]`,
          );
        });

        // Find the Lead with the most matching skills
        let bestMatch = null;
        let maxMatches = 0;

        for (const lead of leads) {
          // Normalize lead's skills to lowercase
          const leadSkills = lead.skills.map((s) => s.toLowerCase().trim());

          // Count how many required skills this Lead has
          const matchCount = relatedSkills.filter((requiredSkill) =>
            leadSkills.some(
              (leadSkill) =>
                leadSkill.includes(requiredSkill) ||
                requiredSkill.includes(leadSkill),
            ),
          ).length;

          console.log(
            `  🎯 ${lead.email} matches ${matchCount}/${relatedSkills.length} skills`,
          );

          // Keep track of the best match
          if (matchCount > maxMatches) {
            maxMatches = matchCount;
            bestMatch = lead;
          }
        }

        // Only assign if we found a Lead with at least 1 matching skill
        if (bestMatch && maxMatches > 0) {
          console.log(
            `✅ Best match: ${bestMatch.email} (${maxMatches} matching skills)`,
          );

          // Update ticket with assignment and change status to IN_PROGRESS
          await Ticket.findByIdAndUpdate(ticket._id, {
            assignedTo: bestMatch._id,
            status: "IN_PROGRESS",
          });

          console.log(`✅ Ticket assigned and status → IN_PROGRESS`);
          return bestMatch;
        } else {
          console.log(
            `❌ No Lead found with matching skills. Ticket remains unassigned in TODO.`,
          );

          // Keep ticket in TODO status for manual assignment
          await Ticket.findByIdAndUpdate(ticket._id, {
            status: "TODO",
            helpfulNotes:
              (aiResponse?.helpfulNotes || "") +
              `\n\n⚠️ No Lead found with required skills: ${relatedSkills.join(", ")}. Manual assignment needed.`,
          });

          return null;
        }
      });

      // Step 6: Send email ONLY if assigned to a Lead
      if (assignedLead) {
        await step.run("send-email-notification", async () => {
          const finalTicket = await Ticket.findById(ticket._id);

          const emailBody = `
Hello ${assignedLead.email},

A new ticket has been assigned to you!

📋 Title: ${finalTicket.title}
📝 Description: ${finalTicket.description}
⚡ Priority: ${finalTicket.priority || "Medium"}
🎯 Required Skills: ${finalTicket.relatedSkills?.join(", ") || "None"}

💡 Helpful Notes:
${finalTicket.helpfulNotes || "No additional notes available"}

Please log in to the system to view and work on this ticket.

Best regards,
Ticketing System
          `.trim();

          await sendMail(
            assignedLead.email,
            `🎫 New Ticket Assigned: ${finalTicket.title}`,
            emailBody,
          );

          console.log(`📧 Notification email sent to ${assignedLead.email}`);
        });
      }

      console.log(`✅ Workflow completed`);
      return {
        success: true,
        assigned: !!assignedLead,
        assignedTo:
          assignedLead?.email || "Unassigned - awaiting manual assignment",
        skills: relatedSkills,
      };
    } catch (err) {
      console.error("❌ Error in onTicketCreated workflow:", err.message);
      console.error(err.stack);
      return { success: false, error: err.message };
    }
  },
);
