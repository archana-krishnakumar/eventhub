
import express from "express";

import {
  getPublishedEvents,
  getEventById,
  getAdminEvents,
  createEvent,
  updateEvent,
  publishEvent,
  cancelEvent,
  deleteEvent,
} from "../controllers/events.controller.js";

import {
  authenticateUser,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Public routes
router.get("/", getPublishedEvents);

// Admin event-management aliases (kept under /api/events for compatibility)
router.get("/admin", authenticateUser, requireAdmin, getAdminEvents);
router.post("/admin", authenticateUser, requireAdmin, createEvent);
router.put("/admin/:id", authenticateUser, requireAdmin, updateEvent);
router.patch("/admin/:id/publish", authenticateUser, requireAdmin, publishEvent);
router.patch("/admin/:id/cancel", authenticateUser, requireAdmin, cancelEvent);
router.delete("/admin/:id", authenticateUser, requireAdmin, deleteEvent);

router.get("/:id", getEventById);

// Admin-only routes
router.post("/", authenticateUser, requireAdmin, createEvent);
router.put("/:id", authenticateUser, requireAdmin, updateEvent);
router.patch("/:id/publish", authenticateUser, requireAdmin, publishEvent);
router.patch("/:id/cancel", authenticateUser, requireAdmin, cancelEvent);
router.put("/:id/publish", authenticateUser, requireAdmin, publishEvent);
router.put("/:id/cancel", authenticateUser, requireAdmin, cancelEvent);
router.delete("/:id", authenticateUser, requireAdmin, deleteEvent);

export default router;
    