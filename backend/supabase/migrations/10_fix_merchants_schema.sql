-- ====================================================================
-- Delivery CRM - Ensure merchants.default_team_id & reload schema cache
-- (10_fix_merchants_schema.sql)
--
-- Run this in Supabase SQL Editor if `09_hubs_merchants_and_statuses.sql`
-- was originally run before `default_hub_id` was simplified to `default_team_id`.
-- ====================================================================

BEGIN;

ALTER TABLE merchants
  DROP COLUMN IF EXISTS default_hub_id;

ALTER TABLE merchants
  ADD COLUMN IF NOT EXISTS default_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL;

COMMIT;

-- Refresh Supabase PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
