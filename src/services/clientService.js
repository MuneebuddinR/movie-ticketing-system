const db = require('../db/pool');

class ClientService {
  async listPaymentMethods(clientId) {
    const result = await db.query(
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
    const result = await db.query(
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
    const result = await db.query(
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
    const result = await db.query(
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

  async getRewardStatus(clientId, queryExecutor = db) {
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
    return db.withTransaction(async (trx) => {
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

      return result.rows[0];
    });
  }
}

module.exports = {
  ClientService
};
