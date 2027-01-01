-- Atomic administrator student deactivation and last-admin protection.
CREATE OR REPLACE FUNCTION public.admin_deactivate_student(
    p_student_id UUID,
    p_requesting_admin_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_target public.students%ROWTYPE;
    v_requesting_admin public.students%ROWTYPE;
    v_active_admin_count BIGINT;
BEGIN
    IF p_student_id = p_requesting_admin_id THEN
        RAISE EXCEPTION 'cannot_deactivate_self' USING ERRCODE = 'P0001';
    END IF;

    -- Lock the active-administrator set first for every deactivation request.
    -- This gives all concurrent deactivation RPCs one consistent lock order.
    PERFORM id
    FROM public.students
    WHERE role = 'admin'
      AND is_active = TRUE
    ORDER BY id
    FOR UPDATE;

    SELECT pg_catalog.count(*)
    INTO v_active_admin_count
    FROM public.students
    WHERE role = 'admin'
      AND is_active = TRUE;

    SELECT *
    INTO v_requesting_admin
    FROM public.students
    WHERE id = p_requesting_admin_id
      AND role = 'admin'
      AND is_active = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'administrator_not_found_or_inactive'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT *
    INTO v_target
    FROM public.students
    WHERE id = p_student_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'student_not_found' USING ERRCODE = 'P0001';
    END IF;

    IF v_target.is_active = FALSE THEN
        RETURN pg_catalog.to_jsonb(v_target);
    END IF;

    IF v_target.role = 'admin' THEN
        IF v_active_admin_count <= 1 THEN
            RAISE EXCEPTION 'last_active_administrator'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    UPDATE public.students
    SET is_active = FALSE,
        updated_at = pg_catalog.clock_timestamp()
    WHERE id = p_student_id
    RETURNING * INTO v_target;

    RETURN pg_catalog.to_jsonb(v_target);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_deactivate_student(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_deactivate_student(UUID, UUID)
    TO service_role;

-- Database-side student listing with literal search and enrollment counts.
CREATE OR REPLACE FUNCTION public.admin_search_students(
    p_search TEXT DEFAULT NULL,
    p_department TEXT DEFAULT NULL,
    p_academic_year TEXT DEFAULT NULL,
    p_page INTEGER DEFAULT 1,
    p_limit INTEGER DEFAULT 20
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
    v_students JSONB;
BEGIN
    v_page := GREATEST(COALESCE(p_page, 1), 1);
    v_limit := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);

    SELECT pg_catalog.count(*)
    INTO v_total
    FROM public.students s
    WHERE (
        p_department IS NULL
        OR pg_catalog.btrim(p_department) = ''
        OR s.department = pg_catalog.btrim(p_department)
    )
      AND (
        p_academic_year IS NULL
        OR pg_catalog.btrim(p_academic_year) = ''
        OR s.academic_year = pg_catalog.btrim(p_academic_year)
      )
      AND (
        p_search IS NULL
        OR pg_catalog.btrim(p_search) = ''
        OR pg_catalog.strpos(
            pg_catalog.lower(COALESCE(s.full_name, '')),
            pg_catalog.lower(pg_catalog.btrim(p_search))
        ) > 0
        OR pg_catalog.strpos(
            pg_catalog.lower(COALESCE(s.email, '')),
            pg_catalog.lower(pg_catalog.btrim(p_search))
        ) > 0
        OR pg_catalog.strpos(
            pg_catalog.lower(COALESCE(s.department, '')),
            pg_catalog.lower(pg_catalog.btrim(p_search))
        ) > 0
        OR pg_catalog.strpos(
            pg_catalog.lower(COALESCE(s.academic_year, '')),
            pg_catalog.lower(pg_catalog.btrim(p_search))
        ) > 0
      );

    WITH filtered AS (
        SELECT s.*
        FROM public.students s
        WHERE (
            p_department IS NULL
            OR pg_catalog.btrim(p_department) = ''
            OR s.department = pg_catalog.btrim(p_department)
        )
          AND (
            p_academic_year IS NULL
            OR pg_catalog.btrim(p_academic_year) = ''
            OR s.academic_year = pg_catalog.btrim(p_academic_year)
          )
          AND (
            p_search IS NULL
            OR pg_catalog.btrim(p_search) = ''
            OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(s.full_name, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
            ) > 0
            OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(s.email, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
            ) > 0
            OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(s.department, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
            ) > 0
            OR pg_catalog.strpos(
                pg_catalog.lower(COALESCE(s.academic_year, '')),
                pg_catalog.lower(pg_catalog.btrim(p_search))
            ) > 0
          )
    ),
    paged AS (
        SELECT f.*
        FROM filtered f
        ORDER BY f.full_name ASC, f.id ASC
        LIMIT v_limit
        OFFSET (v_page::BIGINT - 1::BIGINT) * v_limit::BIGINT
    )
    SELECT COALESCE(
        pg_catalog.jsonb_agg(
            pg_catalog.to_jsonb(p)
            || pg_catalog.jsonb_build_object(
                'enrollmentCounts',
                pg_catalog.jsonb_build_object(
                    'total',
                    (
                        SELECT pg_catalog.count(*)
                        FROM public.enrollments en
                        WHERE en.student_id = p.id
                    ),
                    'enrolled',
                    (
                        SELECT pg_catalog.count(*)
                        FROM public.enrollments en
                        WHERE en.student_id = p.id
                          AND en.status = 'Enrolled'
                    ),
                    'waitlisted',
                    (
                        SELECT pg_catalog.count(*)
                        FROM public.enrollments en
                        WHERE en.student_id = p.id
                          AND en.status = 'Waitlisted'
                    ),
                    'cancelled',
                    (
                        SELECT pg_catalog.count(*)
                        FROM public.enrollments en
                        WHERE en.student_id = p.id
                          AND en.status = 'Cancelled'
                    ),
                    'attended',
                    (
                        SELECT pg_catalog.count(*)
                        FROM public.enrollments en
                        WHERE en.student_id = p.id
                          AND en.attended = TRUE
                    )
                )
            )
            ORDER BY p.full_name, p.id
        ),
        '[]'::JSONB
    )
    INTO v_students
    FROM paged p;

    RETURN pg_catalog.jsonb_build_object(
        'students', v_students,
        'total', v_total
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_search_students(TEXT, TEXT, TEXT, INTEGER, INTEGER)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_search_students(TEXT, TEXT, TEXT, INTEGER, INTEGER)
    TO service_role;
