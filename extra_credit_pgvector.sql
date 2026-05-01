-- Extra Credit: RAG movie recommendations with pgvector
-- Apply after movie_ticketing_schema.sql if you want to prepare the database
-- explicitly. The application also creates these objects when embeddings are
-- rebuilt.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS movie_embedding (
    movie_id          BIGINT PRIMARY KEY
                      REFERENCES movie(movie_id)
                      ON DELETE CASCADE,
    embedding         vector(384) NOT NULL,
    embedding_text    TEXT NOT NULL,
    provider          TEXT NOT NULL,
    dimensions        INTEGER NOT NULL,
    updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS client_interest_embedding (
    client_id         BIGINT PRIMARY KEY
                      REFERENCES client(client_id)
                      ON DELETE CASCADE,
    embedding         vector(384) NOT NULL,
    interest_text     TEXT NOT NULL,
    provider          TEXT NOT NULL,
    dimensions        INTEGER NOT NULL,
    updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_am WHERE amname = 'hnsw') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS ix_movie_embedding_hnsw_cosine ON movie_embedding USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL';
    END IF;
END
$$;
