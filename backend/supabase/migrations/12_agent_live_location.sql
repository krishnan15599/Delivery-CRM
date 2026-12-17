-- ====================================================================
-- Delivery CRM - Agent live location tracking
-- (12_agent_live_location.sql)
--
-- Design (same model as Onfleet / Tookan):
--   * The agent's phone sends GPS fixes only while the agent is ON DUTY
--     (agents.status = 'Active' or 'On Delivery'). Off duty = no tracking.
--   * `agent_live_locations`   : ONE row per agent, overwritten = "where is
--                                the agent now" (fleet map).
--   * `agent_location_history` : breadcrumbs for route replay. The backend
--                                deletes rows older than LOCATION_HISTORY_DAYS
--                                (default 30).
--   * Both tables belong to a business (organization_id) and use composite
--     foreign keys, so a row can never point at another business's agent.
--   * RLS is ON with no policies (like every other table since 06): only the
--     backend's service-role key can read or write them.
--
-- Safe to run more than once.
-- ====================================================================

BEGIN;

-- 1. LATEST POSITION (one row per agent) ---------------------------------
CREATE TABLE IF NOT EXISTS agent_live_locations (
  agent_id        TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  delivery_id     TEXT,
  lat             DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng             DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m      REAL,
  heading         REAL,
  speed_mps       REAL,
  battery_pct     SMALLINT CHECK (battery_pct IS NULL OR battery_pct BETWEEN 0 AND 100),
  recorded_at     TIMESTAMPTZ NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_live_locations_agent_fk
    FOREIGN KEY (organization_id, agent_id)
    REFERENCES agents (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT agent_live_locations_delivery_fk
    FOREIGN KEY (organization_id, delivery_id)
    REFERENCES deliveries (organization_id, id) ON DELETE SET NULL (delivery_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_live_locations_org
  ON agent_live_locations (organization_id);

-- 2. ROUTE HISTORY (breadcrumbs) -----------------------------------------
CREATE TABLE IF NOT EXISTS agent_location_history (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id        TEXT NOT NULL,
  delivery_id     TEXT,
  lat             DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng             DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m      REAL,
  heading         REAL,
  speed_mps       REAL,
  recorded_at     TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT agent_location_history_agent_fk
    FOREIGN KEY (organization_id, agent_id)
    REFERENCES agents (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT agent_location_history_delivery_fk
    FOREIGN KEY (organization_id, delivery_id)
    REFERENCES deliveries (organization_id, id) ON DELETE SET NULL (delivery_id)
);

-- "Route of agent X between two times" (Agent details, Live Map trail)
CREATE INDEX IF NOT EXISTS idx_agent_location_history_agent_time
  ON agent_location_history (organization_id, agent_id, recorded_at DESC);

-- Retention clean-up: DELETE ... WHERE recorded_at < cutoff
CREATE INDEX IF NOT EXISTS idx_agent_location_history_recorded_at
  ON agent_location_history (recorded_at);

-- 3. LOCK DOWN (backend service-role key only) ----------------------------
ALTER TABLE agent_live_locations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_location_history ENABLE ROW LEVEL SECURITY;

COMMIT;

-- Refresh Supabase PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
