import Ticket from "../models/ticket.js";
import User from "../models/user.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const chatWithAdminAI = async (req, res) => {
  try {
    const { message } = req.body;

    // 1. GATHER LIVE CONTEXT
    
    // A. Basic Stats
    const totalTickets = await Ticket.countDocuments();
    const todoCount = await Ticket.countDocuments({ status: "TODO" });
    const progressCount = await Ticket.countDocuments({ status: "IN_PROGRESS" });
    const completedCount = await Ticket.countDocuments({ status: "COMPLETED" });
    const approvedCount = await Ticket.countDocuments({ status: "APPROVED" });

    // ✅ B. FETCH DETAILED LISTS (Titles & Status)
    // We fetch the last 10 tickets for each important status so AI can read titles
    const completedList = await Ticket.find({ status: "COMPLETED" })
      .select("title assignedTo")
      .populate("assignedTo", "email")
      .limit(10);

    const approvedList = await Ticket.find({ status: "APPROVED" })
      .select("title")
      .limit(10);

    const highPriorityList = await Ticket.find({ priority: "high", status: { $ne: "APPROVED" } })
      .select("title status")
      .limit(10);

    // C. Daily Breakdown (Last 7 Days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const dailyStats = await Ticket.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: -1 } }
    ]);
    const dailyBreakdown = dailyStats.map(s => `- ${s._id}: ${s.count} tickets`).join("\n");

    // D. User Activity
    const userTicketCounts = await Ticket.aggregate([
      { $group: { _id: "$createdBy", count: { $sum: 1 } } }
    ]);
    const allUsers = await User.find({}).select("email _id role");
    const activitySummary = allUsers.map(user => {
      const found = userTicketCounts.find(u => u._id.toString() === user._id.toString());
      return found ? `- ${user.email} (${user.role}): ${found.count} tickets` : null;
    }).filter(Boolean).join("\n");

    // 2. CONSTRUCT CONTEXT
    const contextData = `
      CURRENT DATE: ${new Date().toDateString()}

      TICKET LISTS (Use these to answer questions about Titles):
      
      [COMPLETED TICKETS - Waiting Approval]:
      ${completedList.length > 0 ? completedList.map(t => `- "${t.title}" (Assigned to: ${t.assignedTo?.email})`).join("\n") : "None"}

      [APPROVED TICKETS - Closed]:
      ${approvedList.length > 0 ? approvedList.map(t => `- "${t.title}"`).join("\n") : "None"}

      [HIGH PRIORITY]:
      ${highPriorityList.length > 0 ? highPriorityList.map(t => `- "${t.title}" (${t.status})`).join("\n") : "None"}

      STATS SUMMARY:
      - Total: ${totalTickets}
      - Todo: ${todoCount}
      - In Progress: ${progressCount}
      - Completed: ${completedCount}
      - Approved: ${approvedCount}

      HISTORY (Last 7 Days):
      ${dailyBreakdown}

      USER ACTIVITY:
      ${activitySummary}
    `;

    // 3. CALL AI
    const modelsToTry = ["gemini-3-flash-preview"];
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    
    let answer = null;

    for (const modelName of modelsToTry) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent(`
          You are the Admin AI.
          DATA:
          ${contextData}

          QUESTION: "${message}"
          
          INSTRUCTIONS:
          - If asked about specific titles (e.g. "Which tickets are approved?"), list them from the TICKET LISTS section.
          - Be concise.
        `);
        answer = result.response.text();
        break;
      } catch (e) { console.log(`Model ${modelName} failed`); }
    }

    if (!answer) return res.status(500).json({ reply: "I'm having trouble accessing the data." });
    return res.status(200).json({ reply: answer });

  } catch (error) {
    console.error("Chat Error:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};