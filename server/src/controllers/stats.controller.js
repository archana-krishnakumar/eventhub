import supabase from "../config/supabase.js";

export const getDashboardStats = async (req, res) => {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 0, 0, 0);
  weekStart.setUTCDate(
    weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7),
  );
  const nextWeekStart = new Date(weekStart);
  nextWeekStart.setUTCDate(nextWeekStart.getUTCDate() + 7);

  const nowIso = now.toISOString();

  try {
    const [
      studentsResult,
      eventsResult,
      upcomingEventsCountResult,
      enrollmentsThisWeekResult,
      upcomingEventsListResult,
    ] = await Promise.all([
      supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("role", "student"),
      supabase
        .from("events")
        .select("id", { count: "exact", head: true }),
      supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("status", "Published")
        .gt("start_at", nowIso),
      supabase
        .from("enrollments")
        .select("id", { count: "exact", head: true })
        .gte("enrolled_at", weekStart.toISOString())
        .lt("enrolled_at", nextWeekStart.toISOString()),
      supabase
        .from("events")
        .select("id, title, category, location, start_at, capacity")
        .eq("status", "Published")
        .gt("start_at", nowIso)
        .order("start_at", { ascending: true }),
    ]);

    const failedResult = [
      studentsResult,
      eventsResult,
      upcomingEventsCountResult,
      enrollmentsThisWeekResult,
      upcomingEventsListResult,
    ].find(({ error }) => error);

    if (failedResult) {
      console.error(
        "Failed to fetch admin dashboard statistics:",
        failedResult.error.message,
      );
      return res.status(500).json({
        success: false,
        message: "Failed to fetch dashboard statistics",
      });
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalStudents: studentsResult.count ?? 0,
        totalEvents: eventsResult.count ?? 0,
        upcomingEvents: upcomingEventsCountResult.count ?? 0,
        enrollmentsThisWeek: enrollmentsThisWeekResult.count ?? 0,
      },
      upcomingEventsList: upcomingEventsListResult.data ?? [],
    });
  } catch (error) {
    console.error(
      "Failed to fetch admin dashboard statistics:",
      error instanceof Error ? error.message : "Unknown statistics error",
    );
    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
};
