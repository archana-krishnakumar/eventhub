
import supabase from "../config/supabase.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      !title ||
      !category ||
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

    const start = new Date(start_at);
    const end = new Date(end_at);
    const deadline = new Date(registration_deadline);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      Number.isNaN(deadline.getTime()) ||
      end <= start ||
      deadline > start
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid event dates",
      });
    }

    if (!Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Capacity must be a positive whole number",
      });
    }

    const { data, error } = await supabase
      .from("events")
      .insert([{
        title,
        description,
        category,
        location,
        capacity: Number(capacity),
        start_at,
        end_at,
        registration_deadline,
        status: status || "Draft",
        created_by: req.user.id,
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

    const { data, error } = await supabase
      .from("events")
      .update(updates)
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error) {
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
    // Close registration before checking enrollments to prevent RPC enrollments racing the count.
    const { data: cancelledEvent, error: cancelError } = await supabase
      .from("events")
      .update({
        status: "Cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (cancelError) {
      console.error("Failed to cancel event before deletion:", cancelError.message);
      return res.status(500).json({
        success: false,
        message: "Failed to cancel or delete event",
      });
    }

    if (!cancelledEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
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
        message: "Event was cancelled, but its enrollments could not be checked; it was not deleted.",
      });
    }

    if (count > 0) {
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
