
-- ==========================================
-- EVENTHUB DATABASE SCHEMA
-- ==========================================

-- 1. STUDENTS TABLE
-- Each student is linked to a Supabase Auth account.

CREATE TABLE public.students (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'student'
        CHECK (role IN ('student', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create a student profile for every new Auth user; signup metadata cannot set the role.
CREATE OR REPLACE FUNCTION public.handle_new_student()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    student_name VARCHAR(150);
BEGIN
    student_name := NULLIF(
        pg_catalog.btrim(NEW.raw_user_meta_data ->> 'full_name'),
        ''
    );

    IF student_name IS NULL THEN
        student_name := 'Student';
    END IF;

    INSERT INTO public.students (id, full_name, email, role)
    VALUES (
        NEW.id,
        pg_catalog.left(student_name, 150),
        NEW.email,
        'student'
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_student ON auth.users;
CREATE TRIGGER on_auth_user_created_student
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_student();

-- Repair profiles for accounts created before the trigger was installed.
INSERT INTO public.students (id, full_name, email, role)
SELECT
    auth_user.id,
    pg_catalog.left(
        COALESCE(
            NULLIF(pg_catalog.btrim(auth_user.raw_user_meta_data ->> 'full_name'), ''),
            'Student'
        ),
        150
    ),
    auth_user.email,
    'student'
FROM auth.users AS auth_user
WHERE auth_user.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;

-- 2. EVENTS TABLE

CREATE TABLE public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(100) NOT NULL,
    location VARCHAR(255),
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    registration_deadline TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Published', 'Cancelled', 'Completed')),
    banner_url TEXT,
    created_by UUID REFERENCES public.students(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_event_dates CHECK (end_at > start_at),
    CONSTRAINT valid_registration_deadline
        CHECK (registration_deadline <= start_at)
);

-- 3. ENROLLMENTS TABLE

CREATE TABLE public.enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'Enrolled'
        CHECK (status IN ('Enrolled', 'Cancelled', 'Waitlisted')),
    attended BOOLEAN NOT NULL DEFAULT FALSE,
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_student_event UNIQUE (student_id, event_id)
);

-- 4. ATOMIC ENROLLMENT OPERATIONS
-- Locking the event row serializes registration and cancellation for that event.

CREATE OR REPLACE FUNCTION public.enroll_student_for_event(
    p_student_id UUID,
    p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_existing_status VARCHAR(20);
    v_existing_found BOOLEAN;
    v_enrollment public.enrollments%ROWTYPE;
    v_enrollment_count BIGINT;
BEGIN
    SELECT *
    INTO v_event
    FROM public.events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0001';
    END IF;

    IF v_event.status <> 'Published' THEN
        RAISE EXCEPTION 'event_not_published' USING ERRCODE = 'P0001';
    END IF;

    IF pg_catalog.clock_timestamp() >= v_event.start_at THEN
        RAISE EXCEPTION 'event_started' USING ERRCODE = 'P0001';
    END IF;

    IF pg_catalog.clock_timestamp() > v_event.registration_deadline THEN
        RAISE EXCEPTION 'registration_deadline_passed' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.students
        WHERE id = p_student_id
    ) THEN
        RAISE EXCEPTION 'student_profile_not_found' USING ERRCODE = 'P0001';
    END IF;

    SELECT status
    INTO v_existing_status
    FROM public.enrollments
    WHERE student_id = p_student_id
      AND event_id = p_event_id
    FOR UPDATE;
    v_existing_found := FOUND;

    IF v_existing_found AND v_existing_status <> 'Cancelled' THEN
        RAISE EXCEPTION 'already_enrolled' USING ERRCODE = 'P0001';
    END IF;

    SELECT pg_catalog.count(*)
    INTO v_enrollment_count
    FROM public.enrollments
    WHERE event_id = p_event_id
      AND status = 'Enrolled';

    IF v_enrollment_count >= v_event.capacity THEN
        RAISE EXCEPTION 'event_full' USING ERRCODE = 'P0001';
    END IF;

    IF v_existing_found THEN
        UPDATE public.enrollments
        SET status = 'Enrolled',
            attended = FALSE,
            enrolled_at = pg_catalog.clock_timestamp(),
            updated_at = pg_catalog.clock_timestamp()
        WHERE student_id = p_student_id
          AND event_id = p_event_id
        RETURNING * INTO v_enrollment;
    ELSE
        INSERT INTO public.enrollments (student_id, event_id)
        VALUES (p_student_id, p_event_id)
        RETURNING * INTO v_enrollment;
    END IF;

    RETURN pg_catalog.to_jsonb(v_enrollment);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_student_enrollment(
    p_student_id UUID,
    p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_enrollment public.enrollments%ROWTYPE;
BEGIN
    SELECT *
    INTO v_event
    FROM public.events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0001';
    END IF;

    IF pg_catalog.clock_timestamp() >= v_event.start_at THEN
        RAISE EXCEPTION 'event_started' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.enrollments
    SET status = 'Cancelled',
        updated_at = pg_catalog.clock_timestamp()
    WHERE student_id = p_student_id
      AND event_id = p_event_id
      AND status = 'Enrolled'
    RETURNING * INTO v_enrollment;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'enrollment_not_found' USING ERRCODE = 'P0001';
    END IF;

    RETURN pg_catalog.to_jsonb(v_enrollment);
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_student_for_event(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_student_for_event(UUID, UUID)
    TO service_role;

REVOKE ALL ON FUNCTION public.cancel_student_enrollment(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_student_enrollment(UUID, UUID)
    TO service_role;

-- 5. INDEXES FOR FASTER QUERIES

CREATE INDEX idx_events_status ON public.events(status);
CREATE INDEX idx_events_start_at ON public.events(start_at);
CREATE INDEX idx_events_category ON public.events(category);
CREATE INDEX idx_enrollments_student ON public.enrollments(student_id);
CREATE INDEX idx_enrollments_event ON public.enrollments(event_id);
CREATE INDEX idx_enrollments_status ON public.enrollments(status);

-- 6. ENABLE ROW LEVEL SECURITY

-- Application table access will happen through our Express backend.
-- The backend will use its server-side Supabase secret key.

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
