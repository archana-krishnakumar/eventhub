
import supabase from "../config/supabase.js";

// Verify the user's Supabase access token
export const authenticateUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const tokenMatch = typeof authHeader === "string"
    ? authHeader.trim().match(/^Bearer\s+(\S+)$/i)
    : null;

  if (!tokenMatch) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const { data, error } = await supabase.auth.getUser(tokenMatch[1]);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    const { data: student, error: studentError } = await supabase
      .from("students")
      .select("id, role, is_active")
      .eq("id", data.user.id)
      .maybeSingle();

    if (studentError) {
      console.error("Failed to load authenticated student profile:", studentError.message);
      return res.status(500).json({
        success: false,
        message: "Unable to verify account profile",
      });
    }

    if (!student) {
      return res.status(403).json({
        success: false,
        message: "Student profile not found",
      });
    }

    if (student.is_active !== true) {
      return res.status(403).json({
        success: false,
        message: "Account is inactive",
      });
    }

    req.user = data.user;
    req.student = student;
    return next();
  } catch (error) {
    console.error(
      "Failed to authenticate request:",
      error instanceof Error ? error.message : "Unknown authentication error",
    );
    return res.status(500).json({
      success: false,
      message: "Authentication error",
    });
  }
};

// Check whether the authenticated user is an admin
export const requireAdmin = (req, res, next) => {
  if (!req.student) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (req.student.is_active !== true) {
    return res.status(403).json({
      success: false,
      message: "Account is inactive",
    });
  }

  if (req.student.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Administrator access required",
    });
  }

  return next();
};
