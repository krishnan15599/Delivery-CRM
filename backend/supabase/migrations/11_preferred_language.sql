-- ====================================================================
-- Delivery CRM - Store user preferred language in profiles
-- (11_preferred_language.sql)
-- ====================================================================

BEGIN;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT NULL;

COMMIT;

-- Refresh Supabase PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
