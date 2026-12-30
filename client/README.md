# EventHub client

## Setup

Create a local `.env` file in this directory with the Supabase project URL, publishable key, and Express API base URL:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_API_BASE_URL=http://localhost:5000/api
```

The API base URL should include `/api`; the local Express server defaults to port `5000`. These are frontend configuration values. Never put the Supabase secret/service-role key in the client environment.

Run the client with:

```sh
npm install
npm run dev
```

Apply `database/schema.sql` to the Supabase project to create the `auth.users` trigger that provisions each student's profile with the `student` role. Supabase email confirmation settings control whether a new user must confirm their email before logging in.

The student dashboard requests events, enrollments, and the current profile from Express. The API client reads the current Supabase session and sends its access token as a Bearer token for authenticated endpoints. Event capacity is shown from the event response; remaining seats are verified by the enrollment endpoint because the current API does not return an available-seat count.
