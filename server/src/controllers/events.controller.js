
import supabase from "../config/supabase.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const eventStatuses = ["Draft", "Published", "Cancelled", "Completed"];

const isValidDate = (value) => {
  if (typeof value !== "string" && !(value instanceof Date)) {
    return false;
  }
  return !Number.isNaN(new Date(value).getTime());
};

const validateEventDates = (startAt, endAt, registrationDeadline) => {
  if (
    !isValidDate(startAt) ||
    !isValidDate(endAt) ||
    !isValidDate(registrationDeadline)
  ) {
    return "Please provide valid event dates";
  }

  const start = new Date(startAt);
  const end = new Date(endAt);
  const deadline = new Date(registrationDeadline);

  if (end <= start) {
    return "Event end time must be after the start time";
  }
  if (deadline > start) {
    return "Registration deadline must be before or at the event start time";
  }
  return null;
};

const validateStatusTransition = (currentStatus, nextStatus) => {
  if (currentStatus === nextStatus) {
    return null;
  }
  if (currentStatus === "Draft") {
    return ["Published", "Cancelled"].includes(nextStatus)
      ? null
      : "Draft events can only move to Published or Cancelled";
  }
  if (currentStatus === "Published") {
    return ["Cancelled", "Completed"].includes(nextStatus)
      ? null
      : "Published events can only move to Cancelled or Completed";
  }
  if (currentStatus === "Cancelled") {
    return "Cancelled events cannot transition to another status";
  }
  if (currentStatus === "Completed") {
    return "Completed events cannot transition to another status";
  }
  return "Invalid event status";
};

// Get all published events
export const getPublishedEvents = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .eq("status", "Published")
      .order("start_at", { ascending: true });

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch events",
        error: error.message,
      });
    }

    res.status(200).json({
      success: true,
      count: data.length,
      events: data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};








 
// Get a single event by ID
export const getEventById = async (req, res) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from("events")
      .select("*")
      .eq("id", id)
      .eq("status", "Published")
      .maybeSingle();

    if (error) {
      console.error("Failed to fetch public event details:", error.message);
      return res.status(500).json({
        success: false,
        message: "Server error",
      });
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      event: data,
    });
  } catch (error) {
    console.error(
      "Failed to fetch public event details:",
      error instanceof Error ? error.message : "Unknown event lookup error",
    );
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};






 
// Create a new event
export const createEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      location,
      capacity,
      start_at,
      end_at,
      registration_deadline,
      status,
    } = req.body;

    if (
      typeof title !== "string" ||
      title.trim().length === 0 ||
      typeof category !== "string" ||
      category.trim().length === 0 ||
      !capacity ||
      !start_at ||
      !end_at ||
      !registration_deadline
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required event details",
      });
    }

    const dateError = validateEventDates(start_at, end_at, registration_deadline);
    if (dateError) {
      return res.status(400).json({
        success: false,
        message: dateError,
      });
    }

    if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Capacity must be a positive whole number",
      });
    }

    const nextStatus = status === undefined ? "Draft" : status;
    if (!["Draft", "Published"].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: "New events must be created as Draft or Published",
      });
    }

    const { data, error } = await supabase
      .from("events")
      .insert([{
        title: title.trim(),
        description: description ?? null,
        category: category.trim(),
        location: location ?? null,
        capacity: Number(capacity),
        start_at,
        end_at,
        registration_deadline,
        status: nextStatus,
        created_by: req.student.id,
      }])
      .select()
      .single();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to create event",
        error: error.message,
      });
    }

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      event: data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};














 
// Update an existing event
export const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    if (!uuidPattern.test(id)) {
      return res.status(400).json({
        success: false,
        message: "A valid event ID is required",
      });
    }

    const {
      title,
      description,
      category,
      location,
      capacity,
      start_at,
      end_at,
      registration_deadline,
      status,
    } = req.body;

    const { data: existingEvent, error: existingError } = await supabase
      .from("events")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event",
      });
    }
    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    const updates = {
      title,
      description,
      category,
      location,
      capacity,
      start_at,
      end_at,
      registration_deadline,
      status,
      updated_at: new Date().toISOString(),
    };

    // Ignore fields that were not supplied
    Object.keys(updates).forEach((key) => {
      if (updates[key] === undefined) {
        delete updates[key];
      }
    });

    if (updates.capacity !== undefined) {
      if (!Number.isInteger(Number(updates.capacity)) || Number(updates.capacity) <= 0) {
        return res.status(400).json({
          success: false,
          message: "Capacity must be a positive whole number",
        });
      }
      updates.capacity = Number(updates.capacity);
    }

    if (updates.title !== undefined) {
      if (typeof updates.title !== "string" || updates.title.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: "Title is required",
        });
      }
      updates.title = updates.title.trim();
    }
    if (updates.category !== undefined) {
      if (typeof updates.category !== "string" || updates.category.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: "Category is required",
        });
      }
      updates.category = updates.category.trim();
    }

    const mergedEvent = {
      title: updates.title ?? existingEvent.title,
      category: updates.category ?? existingEvent.category,
      capacity: updates.capacity ?? existingEvent.capacity,
      start_at: updates.start_at ?? existingEvent.start_at,
      end_at: updates.end_at ?? existingEvent.end_at,
      registration_deadline:
        updates.registration_deadline ?? existingEvent.registration_deadline,
    };

    const dateError = validateEventDates(
      mergedEvent.start_at,
      mergedEvent.end_at,
      mergedEvent.registration_deadline,
    );
    if (dateError) {
      return res.status(400).json({
        success: false,
        message: dateError,
      });
    }

    if (updates.capacity !== undefined) {
      const { count, error: enrollmentError } = await supabase
        .from("enrollments")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id)
        .eq("status", "Enrolled");

      if (enrollmentError || !Number.isInteger(count) || count < 0) {
        return res.status(500).json({
          success: false,
          message: "Failed to verify active enrollment count",
        });
      }
      if (mergedEvent.capacity < count) {
        return res.status(409).json({
          success: false,
          message: `Capacity cannot be below the existing active enrollment count (${count})`,
        });
      }
    }

    if (updates.status !== undefined) {
      if (!eventStatuses.includes(updates.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid event status",
        });
      }
      const transitionError = validateStatusTransition(
        existingEvent.status,
        updates.status,
      );
      if (transitionError) {
        return res.status(409).json({
          success: false,
          message: transitionError,
        });
      }
    }

    const { data, error } = await supabase.rpc("admin_update_event", {
      p_event_id: id,
      p_updates: updates,
    });

    if (error) {
      const rpcErrorResponses = {
        event_not_found: [404, "Event not found"],
        event_title_required: [400, "Title is required"],
        event_category_required: [400, "Category is required"],
        invalid_capacity: [400, "Capacity must be a positive whole number"],
        invalid_event_dates: [400, "Please provide valid event dates"],
        invalid_registration_deadline:
          [400, "Registration deadline must be before or at the event start time"],
        invalid_status_transition:
          [409, "The requested event status transition is not allowed"],
        invalid_event_status: [400, "Invalid event status"],
        capacity_below_active_enrollments:
          [409, "Capacity cannot be below the existing active enrollment count"],
      };
      const rpcResponse = rpcErrorResponses[error.message];
      if (rpcResponse) {
        return res.status(rpcResponse[0]).json({
          success: false,
          message: rpcResponse[1],
        });
      }
      console.error("Failed to update event atomically:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to update event",
        error: error.message,
      });
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      event: data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};











// List every event for administrators
export const getAdminEvents = async (req, res) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 10, 1),
      100,
    );

    if (
      req.query.status !== undefined &&
      !eventStatuses.includes(req.query.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid event status",
      });
    }

    const status =
      req.query.status === undefined ? null : String(req.query.status);
    const category =
      req.query.category === undefined
        ? null
        : String(req.query.category).trim();
    const search =
      req.query.search === undefined
        ? null
        : String(req.query.search).trim();

    const { data, error } = await supabase.rpc("admin_search_events", {
      p_status: status,
      p_category: category || null,
      p_search: search || null,
      p_page: page,
      p_limit: limit,
    });

    if (error) {
      console.error("Failed to fetch admin events:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch events",
      });
    }

    const pagedEvents = Array.isArray(data?.events) ? data.events : [];
    const total =
      typeof data?.total === "number" ? data.total : Number(data?.total ?? 0);
    const totalPages = Math.ceil(total / limit);
    return res.status(200).json({
      success: true,
      count: pagedEvents.length,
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
      events: pagedEvents,
    });
  } catch (error) {
    console.error(
      "Failed to fetch admin events:",
      error instanceof Error ? error.message : "Unknown event list error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Get one event for administrator management
export const getAdminEventById = async (req, res) => {
  const { id } = req.params;
  if (!uuidPattern.test(id)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data: event, error } = await supabase
      .from("events")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event",
      });
    }
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    const { count, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("event_id", id)
      .eq("status", "Enrolled");

    if (enrollmentError || !Number.isInteger(count) || count < 0) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event enrollment count",
      });
    }

    return res.status(200).json({
      success: true,
      event: {
        ...event,
        enrollmentCount: count,
        availableCapacity: Math.max(event.capacity - count, 0),
      },
    });
  } catch (error) {
    console.error(
      "Failed to fetch admin event:",
      error instanceof Error ? error.message : "Unknown event detail error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Publish a Draft event
export const publishEvent = async (req, res) => {
  const { id } = req.params;
  if (!uuidPattern.test(id)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data: event, error: lookupError } = await supabase
      .from("events")
      .select("id,status")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event",
      });
    }
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }
    if (event.status !== "Draft") {
      return res.status(409).json({
        success: false,
        message: "Only Draft events can be published",
      });
    }

    const { data, error } = await supabase
      .from("events")
      .update({
        status: "Published",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("status", "Draft")
      .select()
      .maybeSingle();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to publish event",
      });
    }
    if (!data) {
      return res.status(409).json({
        success: false,
        message: "Event status changed before it could be published",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Event published successfully",
      event: data,
    });
  } catch (error) {
    console.error(
      "Failed to publish event:",
      error instanceof Error ? error.message : "Unknown publish error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Cancel a Draft or Published event without deleting enrollment history
export const cancelEvent = async (req, res) => {
  const { id } = req.params;
  if (!uuidPattern.test(id)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data: event, error: lookupError } = await supabase
      .from("events")
      .select("id,status")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event",
      });
    }
    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }
    if (!["Draft", "Published"].includes(event.status)) {
      return res.status(409).json({
        success: false,
        message: "Only Draft or Published events can be cancelled",
      });
    }

    const { data, error } = await supabase
      .from("events")
      .update({
        status: "Cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .in("status", ["Draft", "Published"])
      .select()
      .maybeSingle();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to cancel event",
      });
    }
    if (!data) {
      return res.status(409).json({
        success: false,
        message: "Event status changed before it could be cancelled",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Event cancelled successfully",
      event: data,
    });
  } catch (error) {
    console.error(
      "Failed to cancel event:",
      error instanceof Error ? error.message : "Unknown cancel error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};





// Delete an event
export const deleteEvent = async (req, res) => {
  const { id } = req.params;

  if (!uuidPattern.test(id)) {
    return res.status(400).json({
      success: false,
      message: "A valid event ID is required",
    });
  }

  try {
    const { data: existingEvent, error: existingError } = await supabase
      .from("events")
      .select("id,status")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      console.error("Failed to fetch event before deletion:", existingError.message);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch event before deletion",
      });
    }
    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    // Close Draft and Published registration before checking enrollments.
    // Completed and Cancelled events must retain their terminal status.
    if (["Draft", "Published"].includes(existingEvent.status)) {
      const { data: cancelledEvent, error: cancelError } = await supabase
        .from("events")
        .update({
          status: "Cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .in("status", ["Draft", "Published"])
        .select("id,status")
        .maybeSingle();

      if (cancelError) {
        console.error("Failed to cancel event before deletion:", cancelError.message);
        return res.status(500).json({
          success: false,
          message: "Failed to cancel or delete event",
        });
      }
      if (!cancelledEvent) {
        return res.status(409).json({
          success: false,
          message: "Event status changed before deletion could proceed",
        });
      }
    }

    const { count, error: enrollmentsError } = await supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("event_id", id);

    if (enrollmentsError || !Number.isInteger(count) || count < 0) {
      console.error(
        "Failed to check event enrollments:",
        enrollmentsError?.message || "Enrollment count was invalid",
      );
      return res.status(500).json({
        success: false,
        message: "The event enrollment history could not be checked; it was not deleted.",
      });
    }

    if (count > 0) {
      if (existingEvent.status === "Completed") {
        return res.status(200).json({
          success: true,
          action: "preserved",
          message: "Completed event and its enrollment history were preserved.",
        });
      }
      return res.status(200).json({
        success: true,
        action: "cancelled",
        message: "Event was cancelled because enrollments exist; enrollment history was preserved.",
      });
    }

    const { data: deletedEvent, error: deleteError } = await supabase
      .from("events")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (deleteError) {
      console.error("Failed to delete event without enrollments:", deleteError.message);
      return res.status(500).json({
        success: false,
        message: "Event could not be deleted; it remains cancelled.",
      });
    }

    if (!deletedEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    return res.status(200).json({
      success: true,
      action: "deleted",
      message: "Event was deleted because it has no enrollment records.",
    });
  } catch (error) {
    console.error(
      "Failed to delete or cancel event:",
      error instanceof Error ? error.message : "Unknown event deletion error",
    );
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
