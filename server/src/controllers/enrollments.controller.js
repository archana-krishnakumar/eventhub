import supabase from "../config/supabase.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const rpcErrorResponses = {
  event_not_found: [404, "Event not found"],
  event_not_published: [409, "This event is not open for registration"],
  event_started: [409, "The event has already started"],
  registration_deadline_passed: [409, "The registration deadline has passed"],
  event_full: [409, "This event has reached capacity"],
  already_enrolled: [409, "You already have an enrollment for this event"],
  student_profile_not_found: [404, "Student profile not found"],
  enrollment_not_found: [404, "No active enrollment found for this event"],
};

function respondToRpcError(res, error, operation) {
  if (error.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "You already have an enrollment for this event",
    });
  }

  const knownError = rpcErrorResponses[error.message];

  if (knownError) {
    return res.status(knownError[0]).json({
      success: false,
      message: knownError[1],
    });
  }

  console.error(`Failed to ${operation}:`, error);
  return res.status(500).json({
    success: false,
    message: `Failed to ${operation}`,
  });
}

function isValidEventId(eventId) {
  return uuidPattern.test(eventId);
}

// Get the authenticated student's enrollment history with event details.
export const getMyEnrollments = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("enrollments")
      .select(
        "id, event_id, status, attended, enrolled_at, updated_at, events(id, title, description, category, location, start_at, end_at, registration_deadline, status, banner_url)",
      )
      .eq("student_id", req.user.id)
      .order("enrolled_at", { ascending: false });

    if (error) {
      console.error("Failed to fetch student enrollments:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch enrollments",
      });
    }

    return res.status(200).json({
      success: true,
      count: data.length,
      enrollments: data,
    });
  } catch (error) {
    console.error("Failed to fetch student enrollments:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Enroll the authenticated student in an event.
export const enrollInEvent = async (req, res) => {
  const { eventId } = req.params;

  if (!isValidEventId(eventId)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data, error } = await supabase.rpc("enroll_student_for_event", {
      p_student_id: req.user.id,
      p_event_id: eventId,
    });

    if (error) {
      return respondToRpcError(res, error, "enroll in event");
    }

    return res.status(201).json({
      success: true,
      message: "Successfully enrolled in the event",
      enrollment: data,
    });
  } catch (error) {
    console.error("Failed to enroll in event:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Cancel only the authenticated student's enrollment.
export const cancelEnrollment = async (req, res) => {
  const { eventId } = req.params;

  if (!isValidEventId(eventId)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data, error } = await supabase.rpc("cancel_student_enrollment", {
      p_student_id: req.user.id,
      p_event_id: eventId,
    });

    if (error) {
      return respondToRpcError(res, error, "cancel enrollment");
    }

    return res.status(200).json({
      success: true,
      message: "Enrollment cancelled successfully",
      enrollment: data,
    });
  } catch (error) {
    console.error("Failed to cancel enrollment:", error);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};