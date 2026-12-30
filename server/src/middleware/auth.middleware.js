
import supabase from "../config/supabase.js";

// Verify the user's Supabase access token
export const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    req.user = data.user;
    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Authentication error",
    });
  }
};

// Check whether the authenticated user is an admin
export const requireAdmin = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("students")
      .select("role, is_active")
      .eq("id", req.user.id)
      .single();

    if (error || !data || !data.is_active) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    if (data.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Administrator access required",
      });
    }

    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Authorization error",
    });
  }
};
