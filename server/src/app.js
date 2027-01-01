
import express from "express";
import cors from "cors";
import supabase from "./config/supabase.js";
import eventsRoutes from "./routes/events.routes.js";
import enrollmentsRoutes from "./routes/enrollments.routes.js";
import studentsRoutes from "./routes/students.routes.js";
import statsRoutes from "./routes/stats.routes.js";
import adminEventsRoutes from "./routes/admin.events.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

// Events API
app.use("/api/events", eventsRoutes);

// Admin event management API
app.use("/api/admin/events", adminEventsRoutes);

// Students API
app.use("/api/students", studentsRoutes);

// Enrollments API
app.use("/api/enrollments", enrollmentsRoutes);

// Admin dashboard statistics API
app.use("/api/stats", statsRoutes);

// Basic API test
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to EventHub API!",
  });
});

// Supabase database connection test
app.get("/api/health/db", async (req, res) => {
  const { error } = await supabase
    .from("events")
    .select("id")
    .limit(1);

  if (error) {
    return res.status(500).json({
      success: false,
      message: "Database connection failed",
      error: error.message,
    });
  }

  res.json({
    success: true,
    message: "EventHub is connected to Supabase!",
  });
});

export default app;
