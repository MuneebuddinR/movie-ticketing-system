const db = require('../db/pool');

class AdminService {
  async assertNoTheaterOverlap({ theaterId, startTime, endTime, excludeScreeningId = null }) {
    const result = await db.query(
      `
      SELECT screening_id, start_time, end_time
      FROM screening
      WHERE theater_id = $1
        AND ($4::bigint IS NULL OR screening_id <> $4)
        AND tsrange(start_time, end_time, '[)') && tsrange($2::timestamp, $3::timestamp, '[)')
      LIMIT 1
      `,
      [theaterId, startTime, endTime, excludeScreeningId]
    );

    if (result.rowCount > 0) {
      const conflict = result.rows[0];
      const error = new Error(
        `Warning: Theater #${theaterId} already has a screening from ${new Date(conflict.start_time).toLocaleString()} to ${new Date(conflict.end_time).toLocaleString()}.`
      );
      error.statusCode = 409;
      throw error;
    }
  }

  async assertSlotFitsMovie({ movieId, startTime, endTime }) {
    const result = await db.query(
      `
      SELECT length_minutes
      FROM movie
      WHERE movie_id = $1
        AND $3::timestamp - $2::timestamp < make_interval(mins => length_minutes)
      `,
      [movieId, startTime, endTime]
    );

    if (result.rowCount > 0) {
      const error = new Error(
        `Screening is shorter than the movie (${result.rows[0].length_minutes} minutes).`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  async listMovies() {
    const result = await db.query(
      `
      SELECT
        movie_id,
        title,
        major_studio,
        release_date,
        length_minutes,
        original_language
      FROM movie
      ORDER BY movie_id DESC
      `
    );
    return result.rows;
  }

  async createMovie({ title, majorStudio, releaseDate, lengthMinutes, originalLanguage }) {
    const result = await db.query(
      `
      INSERT INTO movie (title, major_studio, release_date, length_minutes, original_language)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING
        movie_id,
        title,
        major_studio,
        release_date,
        length_minutes,
        original_language
      `,
      [title, majorStudio, releaseDate, lengthMinutes, originalLanguage]
    );
    return result.rows[0];
  }

  async updateMovie(movieId, { title, majorStudio, releaseDate, lengthMinutes, originalLanguage }) {
    const result = await db.query(
      `
      UPDATE movie
      SET title = $2,
          major_studio = $3,
          release_date = $4,
          length_minutes = $5,
          original_language = $6
      WHERE movie_id = $1
      RETURNING
        movie_id,
        title,
        major_studio,
        release_date,
        length_minutes,
        original_language
      `,
      [movieId, title, majorStudio, releaseDate, lengthMinutes, originalLanguage]
    );
    return result.rows[0] || null;
  }

  async deleteMovie(movieId) {
    const result = await db.query(
      `
      DELETE FROM movie
      WHERE movie_id = $1
      RETURNING movie_id
      `,
      [movieId]
    );
    return result.rowCount > 0;
  }

  async listTheaters() {
    const result = await db.query(
      `
      SELECT
        theater_id,
        max_occupancy,
        is_3d,
        has_fancy_sound
      FROM theater
      ORDER BY theater_id DESC
      `
    );
    return result.rows;
  }

  async createTheater({ maxOccupancy, is3d, hasFancySound }) {
    const result = await db.query(
      `
      INSERT INTO theater (max_occupancy, is_3d, has_fancy_sound)
      VALUES ($1, $2, $3)
      RETURNING theater_id, max_occupancy, is_3d, has_fancy_sound
      `,
      [maxOccupancy, is3d, hasFancySound]
    );
    return result.rows[0];
  }

  async updateTheater(theaterId, { maxOccupancy, is3d, hasFancySound }) {
    const capacityResult = await db.query(
      `
      SELECT screening_id, sold_tickets
      FROM screening_availability
      WHERE theater_id = $1
        AND sold_tickets > $2
      ORDER BY sold_tickets DESC
      LIMIT 1
      `,
      [theaterId, maxOccupancy]
    );

    if (capacityResult.rowCount > 0) {
      const error = new Error(
        'Cannot set theater capacity below tickets already sold for an existing screening.'
      );
      error.statusCode = 409;
      throw error;
    }

    const result = await db.query(
      `
      UPDATE theater
      SET max_occupancy = $2,
          is_3d = $3,
          has_fancy_sound = $4
      WHERE theater_id = $1
      RETURNING theater_id, max_occupancy, is_3d, has_fancy_sound
      `,
      [theaterId, maxOccupancy, is3d, hasFancySound]
    );
    return result.rows[0] || null;
  }

  async deleteTheater(theaterId) {
    return db.withTransaction(async (client) => {
      const existingTheater = await client.query(
        `
        SELECT theater_id
        FROM theater
        WHERE theater_id = $1
        `,
        [theaterId]
      );

      if (existingTheater.rowCount === 0) {
        return false;
      }

      const soldTicketsCheck = await client.query(
        `
        SELECT s.screening_id
        FROM screening s
        JOIN ticket_sale ts
          ON ts.screening_id = s.screening_id
        WHERE s.theater_id = $1
        LIMIT 1
        `,
        [theaterId]
      );

      if (soldTicketsCheck.rowCount > 0) {
        const error = new Error(
          'Cannot delete a theater that has sold tickets. Delete related screenings and sales first.'
        );
        error.statusCode = 409;
        throw error;
      }

      await client.query(
        `
        DELETE FROM screening
        WHERE theater_id = $1
        `,
        [theaterId]
      );

      const result = await client.query(
        `
        DELETE FROM theater
        WHERE theater_id = $1
        RETURNING theater_id
        `,
        [theaterId]
      );

      return result.rowCount > 0;
    });
  }

  async listScreenings() {
    const result = await db.query(
      `
      SELECT
        sa.screening_id,
        sa.movie_id,
        sa.title AS movie_title,
        sa.theater_id,
        sa.start_time,
        sa.end_time,
        sa.max_occupancy,
        sa.sold_tickets,
        sa.remaining_seats,
        sa.occupancy_rate_pct,
        sa.current_unit_price_cents
      FROM screening_availability sa
      ORDER BY sa.start_time DESC, sa.screening_id DESC
      `
    );
    return result.rows;
  }

  async createScreening({ movieId, theaterId, startTime, endTime }) {
    await this.assertSlotFitsMovie({ movieId, startTime, endTime });
    await this.assertNoTheaterOverlap({ theaterId, startTime, endTime });

    const result = await db.query(
      `
      INSERT INTO screening (movie_id, theater_id, start_time, end_time)
      VALUES ($1, $2, $3, $4)
      RETURNING screening_id, movie_id, theater_id, start_time, end_time
      `,
      [movieId, theaterId, startTime, endTime]
    );
    return result.rows[0];
  }

  async updateScreening(screeningId, { movieId, theaterId, startTime, endTime }) {
    await this.assertSlotFitsMovie({ movieId, startTime, endTime });
    await this.assertNoTheaterOverlap({
      theaterId,
      startTime,
      endTime,
      excludeScreeningId: screeningId
    });

    return db.withTransaction(async (client) => {
      // Lock the screening so no booking can land between the seat check and the move.
      await client.query('SELECT 1 FROM screening WHERE screening_id = $1 FOR UPDATE', [screeningId]);

      const tooSmall = await client.query(
        `
        SELECT 1
        FROM theater t
        WHERE t.theater_id = $2
          AND t.max_occupancy < (
            SELECT COALESCE(SUM(quantity), 0)
            FROM ticket_sale
            WHERE screening_id = $1
          )
        `,
        [screeningId, theaterId]
      );

      if (tooSmall.rowCount > 0) {
        const error = new Error(
          'Cannot move this screening to a theater with fewer seats than tickets already sold.'
        );
        error.statusCode = 409;
        throw error;
      }

      const result = await client.query(
        `
        UPDATE screening
        SET movie_id = $2,
            theater_id = $3,
            start_time = $4,
            end_time = $5
        WHERE screening_id = $1
        RETURNING screening_id, movie_id, theater_id, start_time, end_time
        `,
        [screeningId, movieId, theaterId, startTime, endTime]
      );
      return result.rows[0] || null;
    });
  }

  async deleteScreening(screeningId) {
    const result = await db.query(
      `
      DELETE FROM screening
      WHERE screening_id = $1
      RETURNING screening_id
      `,
      [screeningId]
    );
    return result.rowCount > 0;
  }

  async getMovieAnalytics() {
    const result = await db.query(
      `
      WITH screening_stats AS (
        SELECT
          sa.movie_id,
          COUNT(*)::integer AS screenings_count,
          COALESCE(SUM(sa.sold_tickets), 0)::integer AS tickets_sold,
          AVG(sa.occupancy_rate_pct)::numeric(10, 2) AS avg_occupancy_rate_pct
        FROM screening_availability sa
        GROUP BY sa.movie_id
      ),
      revenue_stats AS (
        SELECT
          s.movie_id,
          COALESCE(SUM(rbs.revenue_cents), 0)::bigint AS revenue_cents
        FROM screening s
        LEFT JOIN revenue_by_screening rbs
          ON rbs.screening_id = s.screening_id
        GROUP BY s.movie_id
      )
      SELECT
        m.movie_id,
        m.title,
        m.release_date,
        m.length_minutes,
        COALESCE(ss.screenings_count, 0) AS screenings_count,
        COALESCE(ss.tickets_sold, 0) AS tickets_sold,
        COALESCE(rs.revenue_cents, 0) AS revenue_cents,
        COALESCE(ss.avg_occupancy_rate_pct, 0)::numeric(10, 2) AS avg_occupancy_rate_pct
      FROM movie m
      LEFT JOIN screening_stats ss ON ss.movie_id = m.movie_id
      LEFT JOIN revenue_stats rs ON rs.movie_id = m.movie_id
      ORDER BY revenue_cents DESC, tickets_sold DESC, m.movie_id DESC
      `
    );

    return result.rows;
  }
}

module.exports = {
  AdminService
};
