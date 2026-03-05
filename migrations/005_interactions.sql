-- 005_interactions.sql
-- External interactions: messages sent and received

CREATE TABLE IF NOT EXISTS daimon_interactions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    direction         TEXT CHECK (direction IN ('inbound', 'outbound')),
    content           TEXT,
    embedding         VECTOR(512),
    emotional_context JSONB,
    created_at        TIMESTAMPTZ DEFAULT now()
);
