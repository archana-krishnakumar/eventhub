-- Store phone numbers as text to preserve international prefixes and formatting.
-- Department and academic_year are text because no fixed catalogue is defined.
-- All columns are nullable so existing student rows and signup flows remain valid.
ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS department TEXT,
    ADD COLUMN IF NOT EXISTS academic_year TEXT;
