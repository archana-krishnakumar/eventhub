import express from "express";

import {
  getAdminEvents,
  getAdminEventById,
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

router.use(authenticateUser, requireAdmin);

router.get("/", getAdminEvents);
router.post("/", createEvent);
router.get("/:id", getAdminEventById);
router.put("/:id", updateEvent);
router.patch("/:id/publish", publishEvent);
router.patch("/:id/cancel", cancelEvent);
router.put("/:id/publish", publishEvent);
router.put("/:id/cancel", cancelEvent);
router.delete("/:id", deleteEvent);

export default router;
