-- 004_objectives.sql
-- Self-generated objectives: what DAIMON decides to pursue

CREATE TABLE IF NOT EXISTS daimon_objectives (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    description     TEXT NOT NULL,
    priority        FLOAT DEFAULT 0.5,
    reason          TEXT,
    status          TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'abandoned')),
    spawned_agent_id TEXT,
    result          TEXT,
    created_at      TIMESTAMPTZ DEFAULT now(),
    completed_at    TIMESTAMPTZ
);
