
import supabase from "../config/supabase.js";

// Get the currently logged-in student's profile
export const getMyProfile = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("students")
      .select("*")
      .eq("id", req.user.id)
      .single();

    if (error) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found",
      });
    }

    res.status(200).json({
      success: true,
      student: data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};




 
// Update the currently logged-in student's profile
export const updateMyProfile = async (req, res) => {
  try {
    const { full_name } = req.body;

    if (!full_name || !full_name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Full name is required",
      });
    }

    const { data, error } = await supabase
      .from("students")
      .update({
        full_name: full_name.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", req.user.id)
      .select("*")
      .single();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to update profile",
      });
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      student: data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
