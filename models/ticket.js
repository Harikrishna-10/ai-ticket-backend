import mongoose from "mongoose";

const ticketSchema = new mongoose.Schema({
  title: String,
  description: String,
  status: { 
    type: String, 
    default: "TODO",
    enum: ["TODO", "IN_PROGRESS", "COMPLETED", "APPROVED"] 
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  priority: String,
  deadline: Date,
  helpfulNotes: String,
  relatedSkills: [String],
  completedAt: { type: Date, default: null }, 
  approvedAt: { type: Date, default: null }, 
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model("Ticket", ticketSchema);