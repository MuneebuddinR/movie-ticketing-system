const db = require('../db/pool');

class ClientService {
<<<<<<< HEAD
  async listPaymentMethods(clientId) {
    const result = await db.query(
=======
  constructor(database = db) {
    this.db = database;
  }

  async listPaymentMethods(clientId) {
    const result = await this.db.query(
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
      `
      SELECT
        payment_method_id,
        payment_type,
        card_number,
        billing_address,
        created_at
      FROM payment_method
      WHERE client_id = $1
      ORDER BY created_at DESC, payment_method_id DESC
      `,
      [clientId]
    );

    return result.rows;
  }

  async createPaymentMethod(clientId, { paymentType, cardNumber, billingAddress }) {
<<<<<<< HEAD
    const result = await db.query(
=======
    const result = await this.db.query(
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
      `
      INSERT INTO payment_method (client_id, payment_type, card_number, billing_address)
      VALUES ($1, $2, $3, $4)
      RETURNING payment_method_id, payment_type, card_number, billing_address, created_at
      `,
      [clientId, paymentType, cardNumber, billingAddress]
    );
    return result.rows[0];
  }

  async updatePaymentMethod(clientId, paymentMethodId, { paymentType, cardNumber, billingAddress }) {
<<<<<<< HEAD
    const result = await db.query(
=======
    const result = await this.db.query(
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
      `
      UPDATE payment_method
      SET payment_type = $3,
          card_number = $4,
          billing_address = $5
      WHERE payment_method_id = $1
        AND client_id = $2
      RETURNING payment_method_id, payment_type, card_number, billing_address, created_at
      `,
      [paymentMethodId, clientId, paymentType, cardNumber, billingAddress]
    );
    return result.rows[0] || null;
  }

  async deletePaymentMethod(clientId, paymentMethodId) {
<<<<<<< HEAD
    const result = await db.query(
=======
    const result = await this.db.query(
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
      `
      DELETE FROM payment_method
      WHERE payment_method_id = $1
        AND client_id = $2
      RETURNING payment_method_id
      `,
      [paymentMethodId, clientId]
    );
    return result.rowCount > 0;
  }

<<<<<<< HEAD
  async getRewardStatus(clientId, queryExecutor = db) {
=======
  async searchScreenings({
    title,
    metadata,
    dateFrom,
    dateTo,
    timeFrom,
    timeTo,
    includePast = false
  }) {
    const values = [];
    const conditions = [];

    if (!includePast) {
      conditions.push('sa.start_time >= CURRENT_TIMESTAMP');
    }

    if (title) {
      values.push(`%${title.toLowerCase()}%`);
      conditions.push(`lower(sa.title) LIKE $${values.length}`);
    }

    if (metadata) {
      values.push(`%${metadata.toLowerCase()}%`);
      conditions.push(`
        (
          lower(m.original_language) LIKE $${values.length}
          OR EXISTS (
            SELECT 1
            FROM movie_alt_language metadata_lang
            WHERE metadata_lang.movie_id = sa.movie_id
              AND lower(metadata_lang.language) LIKE $${values.length}
          )
          OR EXISTS (
            SELECT 1
            FROM movie_role metadata_role
            JOIN person metadata_person ON metadata_person.person_id = metadata_role.person_id
            WHERE metadata_role.movie_id = sa.movie_id
              AND (
                lower(metadata_person.full_name) LIKE $${values.length}
                OR lower(metadata_role.role_type::text) LIKE $${values.length}
                OR lower(COALESCE(metadata_role.character_name, '')) LIKE $${values.length}
              )
          )
        )
      `);
    }

    if (dateFrom) {
      values.push(dateFrom);
      conditions.push(`sa.start_time::date >= $${values.length}::date`);
    }

    if (dateTo) {
      values.push(dateTo);
      conditions.push(`sa.start_time::date <= $${values.length}::date`);
    }

    if (timeFrom) {
      values.push(timeFrom);
      conditions.push(`sa.start_time::time >= $${values.length}::time`);
    }

    if (timeTo) {
      values.push(timeTo);
      conditions.push(`sa.start_time::time <= $${values.length}::time`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join('\n        AND ')}` : '';

    const result = await this.db.query(
      `
      SELECT
        sa.screening_id,
        sa.movie_id,
        sa.title,
        m.release_date,
        m.length_minutes,
        m.original_language,
        sa.theater_id,
        sa.max_occupancy,
        sa.start_time,
        sa.end_time,
        sa.is_3d,
        sa.has_fancy_sound,
        sa.current_unit_price_cents,
        sa.sold_tickets,
        sa.remaining_seats,
        sa.occupancy_rate_pct,
        COALESCE(string_agg(DISTINCT mal.language, ', ') FILTER (WHERE mal.language IS NOT NULL), '') AS alternate_languages,
        COALESCE(string_agg(DISTINCT p.full_name, ', ') FILTER (WHERE p.full_name IS NOT NULL), '') AS contributors
      FROM screening_availability sa
      JOIN movie m ON m.movie_id = sa.movie_id
      LEFT JOIN movie_alt_language mal ON mal.movie_id = sa.movie_id
      LEFT JOIN movie_role mr ON mr.movie_id = sa.movie_id
      LEFT JOIN person p ON p.person_id = mr.person_id
      ${whereClause}
      GROUP BY
        sa.screening_id,
        sa.movie_id,
        sa.title,
        m.release_date,
        m.length_minutes,
        m.original_language,
        sa.theater_id,
        sa.max_occupancy,
        sa.start_time,
        sa.end_time,
        sa.is_3d,
        sa.has_fancy_sound,
        sa.current_unit_price_cents,
        sa.sold_tickets,
        sa.remaining_seats,
        sa.occupancy_rate_pct
      ORDER BY sa.start_time ASC, sa.title ASC
      LIMIT 100
      `,
      values
    );

    return result.rows.map((row) => this.toScreeningResult(row));
  }

  async getScreeningAvailability(screeningId) {
    const result = await this.db.query(
      `
      SELECT
        sa.screening_id,
        sa.movie_id,
        sa.title,
        m.release_date,
        m.length_minutes,
        m.original_language,
        sa.theater_id,
        sa.max_occupancy,
        sa.start_time,
        sa.end_time,
        sa.is_3d,
        sa.has_fancy_sound,
        sa.current_unit_price_cents,
        sa.sold_tickets,
        sa.remaining_seats,
        sa.occupancy_rate_pct,
        COALESCE(string_agg(DISTINCT mal.language, ', ') FILTER (WHERE mal.language IS NOT NULL), '') AS alternate_languages,
        COALESCE(string_agg(DISTINCT p.full_name, ', ') FILTER (WHERE p.full_name IS NOT NULL), '') AS contributors
      FROM screening_availability sa
      JOIN movie m ON m.movie_id = sa.movie_id
      LEFT JOIN movie_alt_language mal ON mal.movie_id = sa.movie_id
      LEFT JOIN movie_role mr ON mr.movie_id = sa.movie_id
      LEFT JOIN person p ON p.person_id = mr.person_id
      WHERE sa.screening_id = $1
      GROUP BY
        sa.screening_id,
        sa.movie_id,
        sa.title,
        m.release_date,
        m.length_minutes,
        m.original_language,
        sa.theater_id,
        sa.max_occupancy,
        sa.start_time,
        sa.end_time,
        sa.is_3d,
        sa.has_fancy_sound,
        sa.current_unit_price_cents,
        sa.sold_tickets,
        sa.remaining_seats,
        sa.occupancy_rate_pct
      `,
      [screeningId]
    );

    return result.rows[0] ? this.toScreeningResult(result.rows[0]) : null;
  }

  async getRewardStatus(clientId, queryExecutor = this.db) {
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
    const result = await queryExecutor.query(
      `
      SELECT
        c.client_id,
        c.reward_program_enrolled,
        COALESCE(SUM(ts.quantity), 0)::integer AS total_tickets_bought,
        FLOOR(COALESCE(SUM(ts.quantity), 0) / 10.0)::integer AS free_tickets_earned,
        COALESCE(SUM(ts.reward_tickets_applied), 0)::integer AS free_tickets_used
      FROM client c
      LEFT JOIN ticket_sale ts
        ON ts.client_id = c.client_id
      WHERE c.client_id = $1
      GROUP BY c.client_id, c.reward_program_enrolled
      `,
      [clientId]
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    const freeTicketsAvailable = Math.max(
      0,
      Number(row.free_tickets_earned) - Number(row.free_tickets_used)
    );

    return {
      clientId: Number(row.client_id),
      rewardProgramEnrolled: row.reward_program_enrolled,
      totalTicketsBought: Number(row.total_tickets_bought),
      freeTicketsEarned: Number(row.free_tickets_earned),
      freeTicketsUsed: Number(row.free_tickets_used),
      freeTicketsAvailable
    };
  }

  async bookTickets(clientId, { screeningId, paymentMethodId, quantity, rewardTicketsApplied }) {
<<<<<<< HEAD
    return db.withTransaction(async (trx) => {
=======
    return this.db.withTransaction(async (trx) => {
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
      await trx.query(
        `
        SELECT client_id
        FROM client
        WHERE client_id = $1
        FOR UPDATE
        `,
        [clientId]
      );

      const rewardStatus = await this.getRewardStatus(clientId, trx);
      if (!rewardStatus) {
        const error = new Error('Client account not found.');
        error.statusCode = 404;
        throw error;
      }

      if (rewardTicketsApplied > rewardStatus.freeTicketsAvailable) {
        const error = new Error('Not enough free tickets available in reward account.');
        error.statusCode = 400;
        throw error;
      }

      const result = await trx.query(
        `
        INSERT INTO ticket_sale (
          screening_id,
          client_id,
          payment_method_id,
          quantity,
          reward_tickets_applied,
          unit_price_cents
        )
        VALUES ($1, $2, $3, $4, $5, calc_screening_ticket_price($1))
        RETURNING
          sale_id,
          screening_id,
          client_id,
          payment_method_id,
          quantity,
          reward_tickets_applied,
          unit_price_cents,
          total_amount_cents,
          purchased_at
        `,
        [screeningId, clientId, paymentMethodId, quantity, rewardTicketsApplied]
      );

<<<<<<< HEAD
      return result.rows[0];
    });
  }
=======
      return this.toTicketSale(result.rows[0]);
    });
  }

  toScreeningResult(row) {
    return {
      screeningId: Number(row.screening_id),
      movieId: Number(row.movie_id),
      title: row.title,
      releaseDate: row.release_date,
      lengthMinutes: Number(row.length_minutes),
      originalLanguage: row.original_language,
      alternateLanguages: row.alternate_languages || '',
      contributors: row.contributors || '',
      theaterId: Number(row.theater_id),
      maxOccupancy: Number(row.max_occupancy),
      startTime: row.start_time,
      endTime: row.end_time,
      is3d: row.is_3d,
      hasFancySound: row.has_fancy_sound,
      unitPriceCents: Number(row.current_unit_price_cents),
      soldTickets: Number(row.sold_tickets),
      remainingSeats: Number(row.remaining_seats),
      occupancyRatePct: Number(row.occupancy_rate_pct)
    };
  }

  toTicketSale(row) {
    return {
      saleId: Number(row.sale_id),
      screeningId: Number(row.screening_id),
      clientId: Number(row.client_id),
      paymentMethodId: Number(row.payment_method_id),
      quantity: Number(row.quantity),
      rewardTicketsApplied: Number(row.reward_tickets_applied),
      unitPriceCents: Number(row.unit_price_cents),
      totalAmountCents: Number(row.total_amount_cents),
      purchasedAt: row.purchased_at
    };
  }
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
}

module.exports = {
  ClientService
};
