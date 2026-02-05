import { inngest } from "../inngest/client.js";
import Ticket from "../models/ticket.js";

export const createTicket = async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title || !description) {
      return res
        .status(400)
        .json({ message: "Title and description are required" });
    }
    const newTicket = await Ticket.create({
      title,
      description,
      createdBy: req.user._id.toString(),
    });

    await inngest.send({
      name: "ticket/created",
      data: {
        ticketId: newTicket._id.toString(),
        title,
        description,
        createdBy: req.user._id.toString(),
      },
    });
    return res.status(201).json({
      message: "Ticket created and processing started",
      ticket: newTicket,
    });
  } catch (error) {
    console.error("Error creating ticket", error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getTickets = async (req, res) => {
  try {
    const user = req.user;
    let tickets = [];

    if (user.role === "PO") {
      tickets = await Ticket.find({})
        .populate("assignedTo", ["email", "_id"])
        .populate("createdBy", ["email", "_id"])
        .sort({ createdAt: -1 });
    } else if (user.role === "Lead") {
      tickets = await Ticket.find({ 
        assignedTo: user._id,
        status: { $ne: "APPROVED" } 
      })
        .populate("assignedTo", ["email", "_id"])
        .populate("createdBy", ["email", "_id"])
        .sort({ createdAt: -1 });
    } else {
      tickets = await Ticket.find({ 
        createdBy: user._id,
        status: { $ne: "APPROVED" } 
      })
        .select("title description status priority createdAt completedAt")
        .sort({ createdAt: -1 });
    }

    return res.status(200).json(tickets);
  } catch (error) {
    console.error("Error fetching tickets", error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getTicket = async (req, res) => {
  try {
    const user = req.user;
    let ticket;

    if (user.role === "PO") {
      ticket = await Ticket.findById(req.params.id)
        .populate("assignedTo", ["email", "_id"])
        .populate("createdBy", ["email", "_id"]);
    } else if (user.role === "Lead") {
      ticket = await Ticket.findOne({
        _id: req.params.id,
        assignedTo: user._id, 
      })
        .populate("assignedTo", ["email", "_id"])
        .populate("createdBy", ["email", "_id"]);
    } else {
      // Regular user can only view their own tickets
      ticket = await Ticket.findOne({
        createdBy: user._id,
        _id: req.params.id,
      }).populate("assignedTo", ["email", "_id"])
      .populate("createdBy", ["email", "_id"]);
    }

    if (!ticket) {
      return res
        .status(404)
        .json({ message: "Ticket not found or access denied" });
    }

    return res.status(200).json({ ticket });
  } catch (error) {
    console.error("Error fetching ticket", error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const markAsCompleted = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    if (user.role !== "Lead") {
      return res.status(403).json({ 
        message: "Only Leads can mark tickets as completed" 
      });
    }

    const ticket = await Ticket.findOne({
      _id: id,
      assignedTo: user._id,
    });

    if (!ticket) {
      return res.status(404).json({ 
        message: "Ticket not found or not assigned to you" 
      });
    }

    if (ticket.status === "TODO") {
      return res.status(400).json({ 
        message: "Cannot complete a ticket that hasn't been started" 
      });
    }

    if (ticket.status === "APPROVED") {
      return res.status(400).json({ 
        message: "Ticket is already approved" 
      });
    }

    ticket.status = "COMPLETED";
    ticket.completedAt = new Date();
    await ticket.save();

    console.log(`✅ Ticket ${ticket._id} marked as COMPLETED by Lead ${user.email}`);

    await inngest.send({
      name: "ticket/completed",
      data: {
        ticketId: ticket._id.toString(),
        completedBy: user.email,
      },
    });

    return res.status(200).json({
      message: "Ticket marked as completed. Awaiting PO approval.",
      ticket,
    });
  } catch (error) {
    console.error("Error marking ticket as completed:", error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const approveTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    if (user.role !== "PO") {
      return res.status(403).json({ 
        message: "Only PO can approve tickets" 
      });
    }

    const ticket = await Ticket.findById(id)
      .populate("assignedTo", ["email", "_id"])
      .populate("createdBy", ["email", "_id"]);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    if (ticket.status !== "COMPLETED") {
      return res.status(400).json({ 
        message: `Cannot approve ticket with status: ${ticket.status}. Ticket must be COMPLETED first.` 
      });
    }

    ticket.status = "APPROVED";
    ticket.approvedAt = new Date();
    await ticket.save();

    console.log(`✅ Ticket ${ticket._id} APPROVED by PO ${user.email}`);

    await inngest.send({
      name: "ticket/approved",
      data: {
        ticketId: ticket._id.toString(),
        approvedBy: user.email,
        leadEmail: ticket.assignedTo?.email,
        userEmail: ticket.createdBy?.email,
      },
    });

    return res.status(200).json({
      message: "Ticket approved successfully",
      ticket,
    });
  } catch (error) {
    console.error("Error approving ticket:", error.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};