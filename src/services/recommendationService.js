const crypto = require('crypto');
const db = require('../db/pool');
const { env } = require('../config/env');

function createHttpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeWhitespace(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function formatVectorLiteral(embedding) {
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw createHttpError('Embedding provider returned an empty vector.', 502);
  }

  const values = embedding.map((value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      throw createHttpError('Embedding provider returned an invalid vector.', 502);
    }
    return number.toFixed(8);
  });

  return `[${values.join(',')}]`;
}

function createDemoEmbedding(text, dimensions) {
  const tokens = String(text || '').toLowerCase().match(/[a-z0-9]+/g) || ['movie'];
  const vector = Array.from({ length: dimensions }, () => 0);

  for (const token of tokens) {
    const hash = crypto.createHash('sha256').update(token).digest();
    const index = hash.readUInt32BE(0) % dimensions;
    const sign = hash[4] % 2 === 0 ? 1 : -1;
    const weight = 1 + (hash[5] % 7) / 10;
    vector[index] += sign * weight;
  }

  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / magnitude);
}

class RecommendationService {
  constructor(database = db) {
    this.db = database;
    this.provider = String(env.recommendations.provider || 'demo').toLowerCase();
    this.dimensions = env.recommendations.dimensions;
    this.openaiApiKey = env.recommendations.openaiApiKey;
    this.openaiModel = env.recommendations.openaiModel;
  }

  get providerName() {
    if (this.provider === 'openai' && this.openaiApiKey) {
      return `openai:${this.openaiModel}`;
    }

    return 'demo-local-v1';
  }

  async ensurePgvectorSchema() {
    try {
      await this.db.query('CREATE EXTENSION IF NOT EXISTS vector');
      await this.db.query(
        `
        CREATE TABLE IF NOT EXISTS movie_embedding (
          movie_id BIGINT PRIMARY KEY REFERENCES movie(movie_id) ON DELETE CASCADE,
          embedding vector(${this.dimensions}) NOT NULL,
          embedding_text TEXT NOT NULL,
          provider TEXT NOT NULL,
          dimensions INTEGER NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        `
      );
      await this.db.query(
        `
        CREATE TABLE IF NOT EXISTS client_interest_embedding (
          client_id BIGINT PRIMARY KEY REFERENCES client(client_id) ON DELETE CASCADE,
          embedding vector(${this.dimensions}) NOT NULL,
          interest_text TEXT NOT NULL,
          provider TEXT NOT NULL,
          dimensions INTEGER NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        `
      );
      await this.db.query(
        `
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_am WHERE amname = 'hnsw') THEN
            EXECUTE 'CREATE INDEX IF NOT EXISTS ix_movie_embedding_hnsw_cosine ON movie_embedding USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL';
          END IF;
        END
        $$;
        `
      );
    } catch (error) {
      const message = String(error.message || '').toLowerCase();
      if (message.includes('extension "vector" is not available')) {
        throw createHttpError(
          'pgvector is not installed in this PostgreSQL instance. Install pgvector or run the app against a database that supports it.',
          503
        );
      }

      if (message.includes('permission denied to create extension') || message.includes('must be superuser')) {
        throw createHttpError(
          'Database user cannot create pgvector. Apply extra_credit_pgvector.sql with a privileged PostgreSQL role, then retry.',
          503
        );
      }

      throw error;
    }
  }

  async generateEmbedding(text) {
    if (this.provider === 'openai' && this.openaiApiKey) {
      return this.generateOpenAiEmbedding(text);
    }

    return createDemoEmbedding(text, this.dimensions);
  }

  async generateOpenAiEmbedding(text) {
    const response = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: this.openaiModel,
        input: text,
        dimensions: this.dimensions
      })
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw createHttpError(
        body.error?.message ? 'Embedding provider rejected the request.' : 'Embedding provider request failed.',
        502
      );
    }

    const embedding = body.data?.[0]?.embedding;
    if (!Array.isArray(embedding)) {
      throw createHttpError('Embedding provider response did not include an embedding.', 502);
    }

    return embedding;
  }

  async listMoviesForEmbedding() {
    const result = await this.db.query(
      `
      SELECT
        m.movie_id,
        m.title,
        m.major_studio,
        m.release_date,
        m.length_minutes,
        m.original_language,
        COALESCE((
          SELECT string_agg(mal.language, ', ' ORDER BY mal.language)
          FROM movie_alt_language mal
          WHERE mal.movie_id = m.movie_id
        ), '') AS alternate_languages,
        COALESCE((
          SELECT string_agg(p.full_name || ' as ' || mr.character_name, ', ' ORDER BY p.full_name)
          FROM movie_role mr
          JOIN person p ON p.person_id = mr.person_id
          WHERE mr.movie_id = m.movie_id
            AND mr.role_type = 'actor'
        ), '') AS actors,
        COALESCE((
          SELECT string_agg(p.full_name, ', ' ORDER BY p.full_name)
          FROM movie_role mr
          JOIN person p ON p.person_id = mr.person_id
          WHERE mr.movie_id = m.movie_id
            AND mr.role_type = 'director'
        ), '') AS directors,
        COALESCE((
          SELECT string_agg(p.full_name, ', ' ORDER BY p.full_name)
          FROM movie_role mr
          JOIN person p ON p.person_id = mr.person_id
          WHERE mr.movie_id = m.movie_id
            AND mr.role_type = 'writer'
        ), '') AS writers,
        COALESCE((
          SELECT string_agg(p.full_name, ', ' ORDER BY p.full_name)
          FROM movie_role mr
          JOIN person p ON p.person_id = mr.person_id
          WHERE mr.movie_id = m.movie_id
            AND mr.role_type = 'producer'
        ), '') AS producers,
        COALESCE((
          SELECT string_agg(a.award_title || ' (' || a.award_year || ')', ', ' ORDER BY a.award_year DESC, a.award_title)
          FROM award a
          WHERE a.movie_id = m.movie_id
        ), '') AS awards
      FROM movie m
      ORDER BY m.movie_id
      `
    );

    return result.rows;
  }

  buildMovieEmbeddingText(movie) {
    return normalizeWhitespace(
      [
        `Title: ${movie.title}.`,
        `Original language: ${movie.original_language}.`,
        movie.alternate_languages ? `Alternate languages: ${movie.alternate_languages}.` : '',
        movie.major_studio ? 'Major studio release.' : 'Independent or non-major studio release.',
        `Release date: ${movie.release_date}.`,
        `Length: ${movie.length_minutes} minutes.`,
        movie.directors ? `Directors: ${movie.directors}.` : '',
        movie.actors ? `Actors and characters: ${movie.actors}.` : '',
        movie.writers ? `Writers: ${movie.writers}.` : '',
        movie.producers ? `Producers: ${movie.producers}.` : '',
        movie.awards ? `Awards: ${movie.awards}.` : ''
      ].join(' ')
    );
  }

  async rebuildMovieEmbeddings() {
    await this.ensurePgvectorSchema();
    const movies = await this.listMoviesForEmbedding();
    let moviesProcessed = 0;

    for (const movie of movies) {
      const embeddingText = this.buildMovieEmbeddingText(movie);
      const embedding = await this.generateEmbedding(embeddingText);
      const vectorLiteral = formatVectorLiteral(embedding);

      await this.db.query(
        `
        INSERT INTO movie_embedding (movie_id, embedding, embedding_text, provider, dimensions, updated_at)
        VALUES ($1, $2::vector, $3, $4, $5, CURRENT_TIMESTAMP)
        ON CONFLICT (movie_id)
        DO UPDATE SET
          embedding = EXCLUDED.embedding,
          embedding_text = EXCLUDED.embedding_text,
          provider = EXCLUDED.provider,
          dimensions = EXCLUDED.dimensions,
          updated_at = CURRENT_TIMESTAMP
        `,
        [movie.movie_id, vectorLiteral, embeddingText, this.providerName, this.dimensions]
      );
      moviesProcessed += 1;
    }

    return {
      moviesProcessed,
      provider: this.providerName,
      dimensions: this.dimensions
    };
  }

  async getRecommendationsForClient(clientId, limit = 3) {
    await this.ensurePgvectorSchema();

    const clientResult = await this.db.query(
      `
      SELECT client_id, interests
      FROM client
      WHERE client_id = $1
      `,
      [clientId]
    );

    const client = clientResult.rows[0];
    if (!client) {
      throw createHttpError('Client profile not found.', 404);
    }

    const interests = normalizeWhitespace(client.interests);
    if (!interests) {
      throw createHttpError('Add movie interests to your client profile before requesting recommendations.', 400);
    }

    const interestText = `Client movie interests: ${interests}`;
    const embedding = await this.generateEmbedding(interestText);
    const vectorLiteral = formatVectorLiteral(embedding);

    await this.db.query(
      `
      INSERT INTO client_interest_embedding (client_id, embedding, interest_text, provider, dimensions, updated_at)
      VALUES ($1, $2::vector, $3, $4, $5, CURRENT_TIMESTAMP)
      ON CONFLICT (client_id)
      DO UPDATE SET
        embedding = EXCLUDED.embedding,
        interest_text = EXCLUDED.interest_text,
        provider = EXCLUDED.provider,
        dimensions = EXCLUDED.dimensions,
        updated_at = CURRENT_TIMESTAMP
      `,
      [clientId, vectorLiteral, interestText, this.providerName, this.dimensions]
    );

    const result = await this.db.query(
      `
      SELECT
        m.movie_id,
        m.title,
        m.major_studio,
        m.release_date,
        m.length_minutes,
        m.original_language,
        me.embedding_text,
        (me.embedding <=> $1::vector) AS distance
      FROM movie_embedding me
      JOIN movie m ON m.movie_id = me.movie_id
      WHERE me.provider = $2
        AND me.dimensions = $3
      ORDER BY me.embedding <=> $1::vector ASC, m.title ASC
      LIMIT $4
      `,
      [vectorLiteral, this.providerName, this.dimensions, limit]
    );

    return result.rows.map((row) => {
      const distance = Number(row.distance);
      return {
        movieId: Number(row.movie_id),
        title: row.title,
        releaseDate: row.release_date,
        lengthMinutes: Number(row.length_minutes),
        originalLanguage: row.original_language,
        majorStudio: row.major_studio,
        metadataSummary: row.embedding_text,
        distance,
        similarityScore: Number(Math.max(0, 1 - distance).toFixed(4))
      };
    });
  }
}

module.exports = {
  RecommendationService,
  createDemoEmbedding
};
