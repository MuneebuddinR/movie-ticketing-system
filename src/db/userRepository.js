const { withTransaction, query } = require('./pool');

function toPublicUser(row) {
  if (!row) {
    return null;
  }

  const user = {
    id: Number(row.user_id),
    email: row.email,
    role: row.user_kind,
    createdAt: row.created_at
  };

  if (row.user_kind === 'client') {
    user.profile = {
      fullName: row.full_name,
      address: row.address,
      interests: row.interests,
      rewardProgramEnrolled: row.reward_program_enrolled
    };
  }

  return user;
}

function toAuthUser(row) {
  if (!row) {
    return null;
  }

  return {
    ...toPublicUser(row),
    passwordHash: row.password_hash
  };
}

class PostgresUserRepository {
  async createClientUser({
    email,
    passwordHash,
    fullName,
    address,
    interests,
    rewardProgramEnrolled
  }) {
    return withTransaction(async (client) => {
      const appUserResult = await client.query(
        `
          INSERT INTO app_user (email, password_hash, user_kind)
          VALUES ($1, $2, 'client')
          RETURNING user_id, email, user_kind, created_at
        `,
        [email, passwordHash]
      );

      const userId = appUserResult.rows[0].user_id;

      const clientResult = await client.query(
        `
          INSERT INTO client (client_id, full_name, address, interests, reward_program_enrolled)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING full_name, address, interests, reward_program_enrolled
        `,
        [userId, fullName, address, interests || null, Boolean(rewardProgramEnrolled)]
      );

      return {
        ...toPublicUser({
          ...appUserResult.rows[0],
          ...clientResult.rows[0]
        })
      };
    });
  }

  async createAdminUser({ email, passwordHash }) {
    return withTransaction(async (client) => {
      const appUserResult = await client.query(
        `
          INSERT INTO app_user (email, password_hash, user_kind)
          VALUES ($1, $2, 'admin')
          RETURNING user_id, email, user_kind, created_at
        `,
        [email, passwordHash]
      );

      const userId = appUserResult.rows[0].user_id;

      await client.query('INSERT INTO admin (admin_id) VALUES ($1)', [userId]);

      return toPublicUser(appUserResult.rows[0]);
    });
  }

  async findAuthUserByEmail(email) {
    const result = await query(
      `
        SELECT
          u.user_id,
          u.email,
          u.password_hash,
          u.user_kind,
          u.created_at,
          c.full_name,
          c.address,
          c.interests,
          c.reward_program_enrolled
        FROM app_user u
        LEFT JOIN client c
          ON c.client_id = u.user_id
        WHERE u.email = $1
        LIMIT 1
      `,
      [email]
    );

    return toAuthUser(result.rows[0]);
  }

  async findPublicUserById(userId) {
    const result = await query(
      `
        SELECT
          u.user_id,
          u.email,
          u.user_kind,
          u.created_at,
          c.full_name,
          c.address,
          c.interests,
          c.reward_program_enrolled
        FROM app_user u
        LEFT JOIN client c
          ON c.client_id = u.user_id
        WHERE u.user_id = $1
        LIMIT 1
      `,
      [userId]
    );

    return toPublicUser(result.rows[0]);
  }
}

module.exports = {
  PostgresUserRepository
};
