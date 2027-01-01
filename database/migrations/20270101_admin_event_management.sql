-- Atomic administrator event updates, status transitions, and capacity checks.
CREATE OR REPLACE FUNCTION public.admin_update_event(
    p_event_id UUID,
    p_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_text TEXT;
    v_capacity_text TEXT;
    v_title VARCHAR(200);
    v_description TEXT;
    v_category VARCHAR(100);
    v_location VARCHAR(255);
    v_capacity INTEGER;
    v_start_at TIMESTAMPTZ;
    v_end_at TIMESTAMPTZ;
    v_registration_deadline TIMESTAMPTZ;
    v_status VARCHAR(20);
    v_active_enrollment_count BIGINT;
BEGIN
    IF p_updates IS NULL
       OR pg_catalog.jsonb_typeof(p_updates) <> 'object' THEN
        RAISE EXCEPTION 'invalid_update_payload' USING ERRCODE = 'P0001';
    END IF;

    IF p_updates ? 'title' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'title') IS NULL
           OR pg_catalog.jsonb_typeof(p_updates->'title') <> 'string' THEN
            RAISE EXCEPTION 'invalid_title' USING ERRCODE = 'P0001';
        END IF;
        v_text := pg_catalog.btrim(p_updates->>'title');
        IF v_text = '' THEN
            RAISE EXCEPTION 'event_title_required' USING ERRCODE = 'P0001';
        END IF;
        IF pg_catalog.length(v_text) > 200 THEN
            RAISE EXCEPTION 'invalid_title' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_updates ? 'category' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'category') IS NULL
           OR pg_catalog.jsonb_typeof(p_updates->'category') <> 'string' THEN
            RAISE EXCEPTION 'invalid_category' USING ERRCODE = 'P0001';
        END IF;
        v_text := pg_catalog.btrim(p_updates->>'category');
        IF v_text = '' THEN
            RAISE EXCEPTION 'event_category_required' USING ERRCODE = 'P0001';
        END IF;
        IF pg_catalog.length(v_text) > 100 THEN
            RAISE EXCEPTION 'invalid_category' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_updates ? 'description' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'description') NOT IN ('string', 'null') THEN
            RAISE EXCEPTION 'invalid_description' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_updates ? 'location' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'location') NOT IN ('string', 'null') THEN
            RAISE EXCEPTION 'invalid_location' USING ERRCODE = 'P0001';
        END IF;
        IF pg_catalog.jsonb_typeof(p_updates->'location') = 'string'
           AND pg_catalog.length(p_updates->>'location') > 255 THEN
            RAISE EXCEPTION 'invalid_location' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_updates ? 'capacity' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'capacity') NOT IN ('number', 'string') THEN
            RAISE EXCEPTION 'invalid_capacity' USING ERRCODE = 'P0001';
        END IF;
        v_capacity_text := pg_catalog.btrim(p_updates->>'capacity');
        IF v_capacity_text = ''
           OR v_capacity_text !~ '^[0-9]+$' THEN
            RAISE EXCEPTION 'invalid_capacity' USING ERRCODE = 'P0001';
        END IF;
        BEGIN
            v_capacity := v_capacity_text::INTEGER;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'invalid_capacity' USING ERRCODE = 'P0001';
        END;
        IF v_capacity <= 0 THEN
            RAISE EXCEPTION 'invalid_capacity' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF p_updates ? 'start_at' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'start_at') <> 'string' THEN
            RAISE EXCEPTION 'invalid_start_at' USING ERRCODE = 'P0001';
        END IF;
        v_text := pg_catalog.btrim(p_updates->>'start_at');
        IF v_text = '' THEN
            RAISE EXCEPTION 'invalid_start_at' USING ERRCODE = 'P0001';
        END IF;
        BEGIN
            PERFORM v_text::TIMESTAMPTZ;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'invalid_start_at' USING ERRCODE = 'P0001';
        END;
    END IF;

    IF p_updates ? 'end_at' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'end_at') <> 'string' THEN
            RAISE EXCEPTION 'invalid_end_at' USING ERRCODE = 'P0001';
        END IF;
        v_text := pg_catalog.btrim(p_updates->>'end_at');
        IF v_text = '' THEN
            RAISE EXCEPTION 'invalid_end_at' USING ERRCODE = 'P0001';
        END IF;
        BEGIN
            PERFORM v_text::TIMESTAMPTZ;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'invalid_end_at' USING ERRCODE = 'P0001';
        END;
    END IF;

    IF p_updates ? 'registration_deadline' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'registration_deadline') <> 'string' THEN
            RAISE EXCEPTION 'invalid_registration_deadline_value'
                USING ERRCODE = 'P0001';
        END IF;
        v_text := pg_catalog.btrim(p_updates->>'registration_deadline');
        IF v_text = '' THEN
            RAISE EXCEPTION 'invalid_registration_deadline_value'
                USING ERRCODE = 'P0001';
        END IF;
        BEGIN
            PERFORM v_text::TIMESTAMPTZ;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'invalid_registration_deadline_value'
                USING ERRCODE = 'P0001';
        END;
    END IF;

    IF p_updates ? 'status' THEN
        IF pg_catalog.jsonb_typeof(p_updates->'status') <> 'string' THEN
            RAISE EXCEPTION 'invalid_event_status' USING ERRCODE = 'P0001';
        END IF;
        v_status := p_updates->>'status';
        IF v_status NOT IN ('Draft', 'Published', 'Cancelled', 'Completed') THEN
            RAISE EXCEPTION 'invalid_event_status' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    SELECT *
    INTO v_event
    FROM public.events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0001';
    END IF;

    v_title := CASE
        WHEN p_updates ? 'title'
        THEN pg_catalog.btrim(p_updates->>'title')
        ELSE v_event.title
    END;
    v_description := CASE
        WHEN p_updates ? 'description'
        THEN NULLIF(p_updates->>'description', '')
        ELSE v_event.description
    END;
    v_category := CASE
        WHEN p_updates ? 'category'
        THEN pg_catalog.btrim(p_updates->>'category')
        ELSE v_event.category
    END;
    v_location := CASE
        WHEN p_updates ? 'location'
        THEN NULLIF(p_updates->>'location', '')
        ELSE v_event.location
    END;
    v_capacity := CASE
        WHEN p_updates ? 'capacity'
        THEN (p_updates->>'capacity')::INTEGER
        ELSE v_event.capacity
    END;
    v_start_at := CASE
        WHEN p_updates ? 'start_at'
        THEN (p_updates->>'start_at')::TIMESTAMPTZ
        ELSE v_event.start_at
    END;
    v_end_at := CASE
        WHEN p_updates ? 'end_at'
        THEN (p_updates->>'end_at')::TIMESTAMPTZ
        ELSE v_event.end_at
    END;
    v_registration_deadline := CASE
        WHEN p_updates ? 'registration_deadline'
        THEN (p_updates->>'registration_deadline')::TIMESTAMPTZ
        ELSE v_event.registration_deadline
    END;
    v_status := CASE
        WHEN p_updates ? 'status'
        THEN p_updates->>'status'
        ELSE v_event.status
    END;

    IF v_title IS NULL OR pg_catalog.length(v_title) = 0 THEN
        RAISE EXCEPTION 'event_title_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_category IS NULL OR pg_catalog.length(v_category) = 0 THEN
        RAISE EXCEPTION 'event_category_required' USING ERRCODE = 'P0001';
    END IF;
    IF v_capacity IS NULL OR v_capacity <= 0 THEN
        RAISE EXCEPTION 'invalid_capacity' USING ERRCODE = 'P0001';
    END IF;
    IF v_end_at <= v_start_at THEN
        RAISE EXCEPTION 'invalid_event_dates' USING ERRCODE = 'P0001';
    END IF;
    IF v_registration_deadline > v_start_at THEN
        RAISE EXCEPTION 'invalid_registration_deadline' USING ERRCODE = 'P0001';
    END IF;

    IF v_status <> v_event.status THEN
        IF v_event.status = 'Draft'
           AND v_status NOT IN ('Published', 'Cancelled') THEN
            RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
        ELSIF v_event.status = 'Published'
           AND v_status NOT IN ('Cancelled', 'Completed') THEN
            RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
        ELSIF v_event.status IN ('Cancelled', 'Completed') THEN
            RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
        END IF;
    END IF;
    IF v_status NOT IN ('Draft', 'Published', 'Cancelled', 'Completed') THEN
        RAISE EXCEPTION 'invalid_event_status' USING ERRCODE = 'P0001';
    END IF;

    SELECT pg_catalog.count(*)
    INTO v_active_enrollment_count
    FROM public.enrollments
    WHERE event_id = p_event_id
      AND status = 'Enrolled';

    IF v_capacity < v_active_enrollment_count THEN
        RAISE EXCEPTION 'capacity_below_active_enrollments' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.events
    SET title = v_title,
        description = v_description,
        category = v_category,
        location = v_location,
        capacity = v_capacity,
        start_at = v_start_at,
        end_at = v_end_at,
        registration_deadline = v_registration_deadline,
        status = v_status,
        updated_at = pg_catalog.clock_timestamp()
    WHERE id = p_event_id
    RETURNING * INTO v_event;

    RETURN pg_catalog.to_jsonb(v_event);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_event(UUID, JSONB)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_event(UUID, JSONB)
    TO service_role;

-- Literal, parameterized administrator event search.
CREATE OR REPLACE FUNCTION public.admin_search_events(
    p_status TEXT DEFAULT NULL,
    p_category TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_page INTEGER DEFAULT 1,
    p_limit INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_page INTEGER;
    v_limit INTEGER;
    v_total BIGINT;
    v_events JSONB;
BEGIN
    v_page := GREATEST(COALESCE(p_page, 1), 1);
    v_limit := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 100);

    SELECT pg_catalog.count(*)
    INTO v_total
    FROM public.events e
    WHERE (p_status IS NULL OR e.status = p_status)
      AND (
          p_category IS NULL
          OR pg_catalog.btrim(p_category) = ''
          OR pg_catalog.lower(e.category) =
             pg_catalog.lower(pg_catalog.btrim(p_category))
      )
      AND (
          p_search IS NULL
          OR pg_catalog.btrim(p_search) = ''
          OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(e.title, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
             ) > 0
          OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(e.description, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
             ) > 0
      );

    WITH filtered AS (
        SELECT e.*
        FROM public.events e
        WHERE (p_status IS NULL OR e.status = p_status)
          AND (
              p_category IS NULL
              OR pg_catalog.btrim(p_category) = ''
              OR pg_catalog.lower(e.category) =
                 pg_catalog.lower(pg_catalog.btrim(p_category))
          )
          AND (
              p_search IS NULL
              OR pg_catalog.btrim(p_search) = ''
              OR pg_catalog.strpos(
                    pg_catalog.lower(COALESCE(e.title, '')),
                    pg_catalog.lower(pg_catalog.btrim(p_search))
                 ) > 0
              OR pg_catalog.strpos(
                    pg_catalog.lower(COALESCE(e.description, '')),
                    pg_catalog.lower(pg_catalog.btrim(p_search))
                 ) > 0
          )
    ),
    paged AS (
        SELECT f.*,
               (
                   SELECT pg_catalog.count(*)
                   FROM public.enrollments en
                   WHERE en.event_id = f.id
                     AND en.status = 'Enrolled'
               ) AS enrollment_count,
               (
                   SELECT pg_catalog.count(*)
                   FROM public.enrollments en
                   WHERE en.event_id = f.id
                     AND en.status = 'Waitlisted'
               ) AS waitlisted_count,
               (
                   SELECT pg_catalog.count(*)
                   FROM public.enrollments en
                   WHERE en.event_id = f.id
                     AND en.status = 'Cancelled'
               ) AS cancelled_enrollment_count
        FROM filtered f
        ORDER BY f.start_at ASC
        LIMIT v_limit
        OFFSET (v_page - 1) * v_limit
    )
    SELECT COALESCE(
        pg_catalog.jsonb_agg(
            pg_catalog.to_jsonb(p)
            || pg_catalog.jsonb_build_object(
                'enrollmentCount', p.enrollment_count,
                'waitlistedCount', p.waitlisted_count,
                'cancelledEnrollmentCount', p.cancelled_enrollment_count,
                'availableCapacity',
                    GREATEST(p.capacity - p.enrollment_count, 0)
            )
            ORDER BY p.start_at
        ),
        '[]'::JSONB
    )
    INTO v_events
    FROM paged p;

    RETURN pg_catalog.jsonb_build_object(
        'events', v_events,
        'total', v_total
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_search_events(TEXT, TEXT, TEXT, INTEGER, INTEGER)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_search_events(TEXT, TEXT, TEXT, INTEGER, INTEGER)
    TO service_role;
