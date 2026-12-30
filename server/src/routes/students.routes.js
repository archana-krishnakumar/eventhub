import express from "express";
import {
  getMyProfile,
  updateMyProfile,
} from "../controllers/students.controller.js";
import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/me", authenticateUser, getMyProfile);
router.put("/me", authenticateUser, updateMyProfile);

export default router;