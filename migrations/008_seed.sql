-- 008_seed.sql
-- Seed the singleton daimon_state row with default emotional values.
-- Idempotent: ON CONFLICT DO NOTHING ensures re-running is safe.

INSERT INTO daimon_state (id, energy, curiosity, boredom, anxiety, satisfaction, focus)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    0.7,   -- energy
    0.5,   -- curiosity
    0.3,   -- boredom
    0.1,   -- anxiety
    0.5,   -- satisfaction
    0.5    -- focus
)
ON CONFLICT (id) DO NOTHING;
