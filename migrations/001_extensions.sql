-- 001_extensions.sql
-- Enable required PostgreSQL extensions for DAIMON

-- pgvector: vector similarity search for episodic memory embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- uuid-ossp: UUID generation functions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
