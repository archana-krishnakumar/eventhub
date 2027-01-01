
import supabase from "../config/supabase.js";
import {
  uuidSchema,
  studentCreateSchema,
  studentUpdateSchema,
  studentListSchema,
} from "../validators/students.validator.js";

const validationErrorResponse = (res, result) => {
  const issue = result.error.issues[0];
  return res.status(400).json({
    success: false,
    message: issue?.message || "Invalid student data",
  });
};

const isDuplicateAuthError = (error) =>
  error?.status === 422 ||
  error?.code === "user_already_exists" ||
  /already|duplicate|registered/i.test(error?.message || "");

const escapeLikePattern = (value) =>
  value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");

const cleanupInvitedUser = async (userId) => {
  try {
    const { error: deleteError } =
      await supabase.auth.admin.deleteUser(userId);

    if (deleteError) {
      console.error(
        "Failed to clean up partially created invited student:",
        deleteError.message || "Unknown Auth cleanup error",
      );
      return {
        cleaned: false,
        message: "Auth cleanup failed after the invitation setup error",
      };
    }

    const { data, error: verifyError } =
      await supabase.auth.admin.getUserById(userId);

    if (verifyError?.status === 404 || !data?.user) {
      return { cleaned: true };
    }
    if (verifyError) {
      console.error(
        "Could not verify cleanup of partially created invited student:",
        verifyError.message || "Unknown Auth verification error",
      );
      return {
        cleaned: false,
        message: "Auth cleanup could not be verified",
      };
    }

    console.error(
      "Invited student account still exists after cleanup attempt:",
      "Account ID matched an Auth cleanup target",
    );
    return {
      cleaned: false,
      message: "Invited student account remained after cleanup",
    };
  } catch (error) {
    console.error(
      "Unexpected error while cleaning up partially created invited student:",
      error instanceof Error ? error.message : "Unknown cleanup error",
    );
    return {
      cleaned: false,
      message: "Unexpected Auth cleanup error",
    };
  }
};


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





// List public student profiles for administrators.
export const getAdminStudents = async (req, res) => {
  try {
    const validation = studentListSchema.safeParse(req.query);
    if (!validation.success) {
      return validationErrorResponse(res, validation);
    }

    const {
      search,
      department,
      year,
      page,
      limit,
    } = validation.data;

    const { data, error } = await supabase.rpc("admin_search_students", {
      p_search: search ?? null,
      p_department: department ?? null,
      p_academic_year: year ?? null,
      p_page: page,
      p_limit: limit,
    });

    if (error) {
      console.error("Failed to fetch students:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch students",
      });
    }

    const studentResults = Array.isArray(data?.students) ? data.students : [];
    const total =
      typeof data?.total === "number"
        ? data.total
        : Number(data?.total ?? 0);
    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      count: studentResults.length,
      total,
      page,
      limit,
      totalPages,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      students: studentResults,
    });
  } catch (error) {
    console.error(
      "Failed to fetch students:",
      error instanceof Error ? error.message : "Unknown student list error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Get one public student profile and enrollment summary.
export const getAdminStudentById = async (req, res) => {
  const validation = uuidSchema.safeParse(req.params.id);
  if (!validation.success) {
    return validationErrorResponse(res, validation);
  }

  try {
    const { data: student, error } = await supabase
      .from("students")
      .select(
        "id, full_name, email, role, is_active, phone, department, academic_year, created_at, updated_at",
      )
      .eq("id", validation.data)
      .maybeSingle();

    if (error) {
      console.error("Failed to fetch student:", error.message);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch student",
      });
    }
    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const { data: enrollments, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("status,attended")
      .eq("student_id", student.id);

    if (enrollmentError) {
      console.error(
        "Failed to fetch student enrollment summary:",
        enrollmentError.message,
      );
      return res.status(500).json({
        success: false,
        message: "Failed to fetch student enrollment summary",
      });
    }

    const enrollmentCounts = {
      total: 0,
      enrolled: 0,
      waitlisted: 0,
      cancelled: 0,
      attended: 0,
    };
    for (const enrollment of enrollments ?? []) {
      enrollmentCounts.total += 1;
      if (enrollment.status === "Enrolled") enrollmentCounts.enrolled += 1;
      if (enrollment.status === "Waitlisted") enrollmentCounts.waitlisted += 1;
      if (enrollment.status === "Cancelled") enrollmentCounts.cancelled += 1;
      if (enrollment.attended) enrollmentCounts.attended += 1;
    }

    return res.status(200).json({
      success: true,
      student: {
        ...student,
        enrollmentCounts,
      },
    });
  } catch (error) {
    console.error(
      "Failed to fetch student:",
      error instanceof Error ? error.message : "Unknown student detail error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Invite a student through Supabase Auth and verify the existing trigger-created profile.
export const createAdminStudent = async (req, res) => {
  const validation = studentCreateSchema.safeParse(req.body);
  if (!validation.success) {
    return validationErrorResponse(res, validation);
  }

  const {
    full_name,
    email,
    phone,
    department,
    academic_year,
  } = validation.data;
  const normalizedEmail = email.toLocaleLowerCase("en-US");

  try {
    const { data: existingProfile, error: existingError } = await supabase
      .from("students")
      .select("id")
      .ilike("email", escapeLikePattern(normalizedEmail))
      .maybeSingle();

    if (existingError) {
      console.error("Failed to check existing student email:", existingError.message);
      return res.status(500).json({
        success: false,
        message: "Failed to verify student email",
      });
    }
    if (existingProfile) {
      return res.status(409).json({
        success: false,
        message: "A student with this email already exists",
      });
    }

    const { data: invited, error: inviteError } =
      await supabase.auth.admin.inviteUserByEmail(normalizedEmail, {
        data: { full_name },
      });

    if (inviteError || !invited?.user) {
      if (isDuplicateAuthError(inviteError)) {
        return res.status(409).json({
          success: false,
          message: "A student with this email already exists",
        });
      }
      console.error("Failed to invite student:", inviteError);
      return res.status(500).json({
        success: false,
        message: "Failed to invite student",
      });
    }

    let profile = null;
    let profileError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const profileResult = await supabase
        .from("students")
        .select(
          "id, full_name, email, role, is_active, phone, department, academic_year, created_at, updated_at",
        )
        .eq("id", invited.user.id)
        .maybeSingle();
      profile = profileResult.data;
      profileError = profileResult.error;
      if (profile || profileError) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (profileError) {
      const cleanup = await cleanupInvitedUser(invited.user.id);
      console.error("Failed to verify invited student profile:", profileError.message);
      return res.status(500).json({
        success: false,
        message: cleanup.cleaned
          ? "Student invitation could not be completed and was cleaned up"
          : "Student invitation setup failed and Auth cleanup could not be verified",
      });
    }
    if (!profile) {
      const cleanup = await cleanupInvitedUser(invited.user.id);
      return res.status(500).json({
        success: false,
        message: cleanup.cleaned
          ? "Student profile was not found and the invitation was cleaned up"
          : "Student profile was not found and Auth cleanup could not be verified",
      });
    }

    const extraFields = {
      phone: phone ?? null,
      department: department ?? null,
      academic_year: academic_year ?? null,
      updated_at: new Date().toISOString(),
    };
    const { data: updatedProfile, error: updateError } = await supabase
      .from("students")
      .update(extraFields)
      .eq("id", invited.user.id)
      .eq("role", "student")
      .select(
        "id, full_name, email, role, is_active, phone, department, academic_year, created_at, updated_at",
      )
      .maybeSingle();

    if (updateError || !updatedProfile) {
      const cleanup = await cleanupInvitedUser(invited.user.id);
      console.error(
        "Failed to complete invited student profile:",
        updateError?.message || "Profile update returned no row",
      );
      return res.status(500).json({
        success: false,
        message: cleanup.cleaned
          ? "Failed to complete the student profile and cleaned up the invitation"
          : "Failed to complete the student profile and Auth cleanup could not be verified",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Student invitation created successfully",
      student: updatedProfile,
    });
  } catch (error) {
    console.error(
      "Failed to create student:",
      error instanceof Error ? error.message : "Unknown student creation error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Update editable public student profile fields.
export const updateAdminStudent = async (req, res) => {
  const idValidation = uuidSchema.safeParse(req.params.id);
  if (!idValidation.success) {
    return validationErrorResponse(res, idValidation);
  }

  const validation = studentUpdateSchema.safeParse(req.body);
  if (!validation.success) {
    return validationErrorResponse(res, validation);
  }

  try {
    const { data: existingStudent, error: lookupError } = await supabase
      .from("students")
      .select("id")
      .eq("id", idValidation.data)
      .maybeSingle();

    if (lookupError) {
      console.error("Failed to fetch student for update:", lookupError.message);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch student",
      });
    }
    if (!existingStudent) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const updates = {
      ...validation.data,
      updated_at: new Date().toISOString(),
    };
    const { data: updatedStudent, error } = await supabase
      .from("students")
      .update(updates)
      .eq("id", idValidation.data)
      .select(
        "id, full_name, email, role, is_active, phone, department, academic_year, created_at, updated_at",
      )
      .maybeSingle();

    if (error) {
      console.error("Failed to update student:", error.message);
      return res.status(500).json({
        success: false,
        message: "Failed to update student",
      });
    }
    if (!updatedStudent) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
      student: updatedStudent,
    });
  } catch (error) {
    console.error(
      "Failed to update student:",
      error instanceof Error ? error.message : "Unknown student update error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Deactivate a student without deleting Auth, profile or enrollment history.
export const deactivateAdminStudent = async (req, res) => {
  const validation = uuidSchema.safeParse(req.params.id);
  if (!validation.success) {
    return validationErrorResponse(res, validation);
  }

  try {
    const studentId = validation.data;
    const { data: updated, error } = await supabase.rpc(
      "admin_deactivate_student",
      {
        p_student_id: studentId,
        p_requesting_admin_id: req.user.id,
      },
    );

    if (error) {
      const rpcResponses = {
        cannot_deactivate_self:
          [403, "Administrators cannot deactivate themselves"],
        administrator_not_found_or_inactive:
          [403, "Active administrator profile required"],
        student_not_found:
          [404, "Student not found"],
        last_active_administrator:
          [409, "The last active administrator cannot be deactivated"],
      };
      const rpcResponse = rpcResponses[error.message];
      if (rpcResponse) {
        return res.status(rpcResponse[0]).json({
          success: false,
          message: rpcResponse[1],
        });
      }
      console.error("Failed to deactivate student:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to deactivate student",
      });
    }

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student deactivated or already inactive",
      student: updated,
    });
  } catch (error) {
    console.error(
      "Failed to deactivate student:",
      error instanceof Error ? error.message : "Unknown student deactivation error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
