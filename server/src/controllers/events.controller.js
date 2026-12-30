
import supabase from "../config/supabase.js";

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
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from("events")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to delete event",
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
      message: "Event deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
