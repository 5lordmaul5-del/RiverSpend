-- RiverSSAI source provenance and local knowledge chunk storage.
CREATE TABLE IF NOT EXISTS river_ssai_sources (
 id BIGSERIAL PRIMARY KEY,
 canonical_uri TEXT,
 title TEXT NOT NULL,
 publisher TEXT,
 author TEXT,
 published_at DATE,
 accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 license TEXT NOT NULL DEFAULT 'unknown',
 content_sha256 TEXT NOT NULL,
 trust_notes TEXT,
 verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','reviewed','verified','rejected')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(content_sha256)
);
CREATE INDEX IF NOT EXISTS river_ssai_sources_uri_idx ON river_ssai_sources(canonical_uri);

CREATE TABLE IF NOT EXISTS river_ssai_knowledge_chunks (
 id BIGSERIAL PRIMARY KEY,
 source_id BIGINT NOT NULL REFERENCES river_ssai_sources(id) ON DELETE CASCADE,
 ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
 chunk_text TEXT NOT NULL,
 chunk_sha256 TEXT NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(source_id, ordinal),
 UNIQUE(chunk_sha256)
);
CREATE INDEX IF NOT EXISTS river_ssai_chunks_source_idx ON river_ssai_knowledge_chunks(source_id, ordinal);
CREATE INDEX IF NOT EXISTS river_ssai_chunks_metadata_idx ON river_ssai_knowledge_chunks USING GIN(metadata);
