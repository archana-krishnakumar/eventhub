import express from "express";
import {
  getMyProfile,
  updateMyProfile,
  getAdminStudents,
  getAdminStudentById,
  createAdminStudent,
  updateAdminStudent,
  deactivateAdminStudent,
} from "../controllers/students.controller.js";
import {
  authenticateUser,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/me", authenticateUser, getMyProfile);
router.put("/me", authenticateUser, updateMyProfile);

router.get("/", authenticateUser, requireAdmin, getAdminStudents);
router.post("/", authenticateUser, requireAdmin, createAdminStudent);
router.get("/:id", authenticateUser, requireAdmin, getAdminStudentById);
router.put("/:id", authenticateUser, requireAdmin, updateAdminStudent);
router.delete("/:id", authenticateUser, requireAdmin, deactivateAdminStudent);

export default router;