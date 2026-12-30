import express from "express";
import { getDashboardStats } from "../controllers/stats.controller.js";
import {
  authenticateUser,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, requireAdmin, getDashboardStats);

export default router;
