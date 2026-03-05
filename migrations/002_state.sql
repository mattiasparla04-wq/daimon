-- 002_state.sql
-- DAIMON internal state: emotional/cognitive dimensions (singleton)
-- and full state history log for introspection

-- Singleton table: current emotional/cognitive state
CREATE TABLE IF NOT EXISTS daimon_state (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    energy      FLOAT DEFAULT 0.7,
    curiosity   FLOAT DEFAULT 0.5,
    boredom     FLOAT DEFAULT 0.3,
    anxiety     FLOAT DEFAULT 0.1,
    satisfaction FLOAT DEFAULT 0.5,
    focus       FLOAT DEFAULT 0.5,
    updated_at  TIMESTAMPTZ DEFAULT now()
);

-- State transition log: every state change is recorded
CREATE TABLE IF NOT EXISTS daimon_state_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    energy          FLOAT,
    curiosity       FLOAT,
    boredom         FLOAT,
    anxiety         FLOAT,
    satisfaction    FLOAT,
    focus           FLOAT,
    trigger_type    TEXT CHECK (trigger_type IN ('idle_cycle', 'agent_result', 'external_input', 'decay')),
    trigger_detail  TEXT,
    created_at      TIMESTAMPTZ DEFAULT now()
);
