-- 006_budget.sql
-- Daily token/cost accounting for self-awareness of resource consumption

CREATE TABLE IF NOT EXISTS daimon_budget (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date            DATE NOT NULL UNIQUE,
    input_tokens    BIGINT DEFAULT 0,
    output_tokens   BIGINT DEFAULT 0,
    estimated_cost_usd NUMERIC(10,6) DEFAULT 0,
    embedding_calls INT DEFAULT 0,
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- RPC function: atomic upsert to increment daily budget counters
CREATE OR REPLACE FUNCTION increment_budget(
    p_date            DATE,
    p_input_tokens    BIGINT,
    p_output_tokens   BIGINT,
    p_cost            NUMERIC,
    p_embedding_calls INT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO daimon_budget (date, input_tokens, output_tokens, estimated_cost_usd, embedding_calls)
    VALUES (p_date, p_input_tokens, p_output_tokens, p_cost, p_embedding_calls)
    ON CONFLICT (date) DO UPDATE SET
        input_tokens    = daimon_budget.input_tokens    + EXCLUDED.input_tokens,
        output_tokens   = daimon_budget.output_tokens   + EXCLUDED.output_tokens,
        estimated_cost_usd = daimon_budget.estimated_cost_usd + EXCLUDED.estimated_cost_usd,
        embedding_calls = daimon_budget.embedding_calls + EXCLUDED.embedding_calls;
END;
$$;
