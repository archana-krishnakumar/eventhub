-- Limit administrator student search to student profiles only.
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
    WHERE s.role = 'student'
      AND (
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
        WHERE s.role = 'student'
          AND (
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
