-- 003_memory.sql
-- Episodic memory with vector embeddings (Voyage AI voyage-3-lite, 512 dims)

CREATE TABLE IF NOT EXISTS daimon_episodes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content         TEXT NOT NULL,
    embedding       VECTOR(512),
    thought_type    TEXT DEFAULT 'idle' CHECK (thought_type IN ('idle', 'agent_result', 'interaction', 'dream', 'perception')),
    emotional_state JSONB,
    importance      FLOAT DEFAULT 0.5,
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- IVFFlat index for approximate nearest-neighbor search (cosine similarity)
CREATE INDEX IF NOT EXISTS idx_daimon_episodes_embedding
    ON daimon_episodes
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

-- RPC function: retrieve semantically similar episodes
CREATE OR REPLACE FUNCTION match_episodes(
    query_embedding VECTOR(512),
    match_threshold FLOAT,
    match_count     INT
)
RETURNS TABLE (
    id              UUID,
    content         TEXT,
    thought_type    TEXT,
    emotional_state JSONB,
    importance      FLOAT,
    created_at      TIMESTAMPTZ,
    similarity      FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        e.id,
        e.content,
        e.thought_type,
        e.emotional_state,
        e.importance,
        e.created_at,
        (1 - (e.embedding <=> query_embedding))::FLOAT AS similarity
    FROM daimon_episodes e
    WHERE (1 - (e.embedding <=> query_embedding)) >= match_threshold
    ORDER BY similarity DESC
    LIMIT match_count;
END;
$$;
