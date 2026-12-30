
import express from "express";

import {
  getPublishedEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
} from "../controllers/events.controller.js";

import {
  authenticateUser,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Public routes
router.get("/", getPublishedEvents);
router.get("/:id", getEventById);

// Admin-only routes
router.post("/", authenticateUser, requireAdmin, createEvent);
router.put("/:id", authenticateUser, requireAdmin, updateEvent);
router.delete("/:id", authenticateUser, requireAdmin, deleteEvent);

export default router;
    