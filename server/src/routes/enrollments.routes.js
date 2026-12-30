import express from "express";
import {
  cancelEnrollment,
  enrollInEvent,
  getMyEnrollments,
} from "../controllers/enrollments.controller.js";
import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/my", authenticateUser, getMyEnrollments);
router.post("/:eventId", authenticateUser, enrollInEvent);
router.delete("/:eventId", authenticateUser, cancelEnrollment);

export default router;