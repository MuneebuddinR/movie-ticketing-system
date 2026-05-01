const dotenv = require('dotenv');

dotenv.config({ quiet: true });

function parseInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

<<<<<<< HEAD
=======
function parseOptionalDatabasePassword() {
  if (Object.prototype.hasOwnProperty.call(process.env, 'DB_PASSWORD')) {
    return process.env.DB_PASSWORD;
  }

  return 'postgres';
}

>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInteger(process.env.PORT, 3000),
  db: {
    connectionString: process.env.DATABASE_URL || null,
    host: process.env.DB_HOST || 'localhost',
    port: parseInteger(process.env.DB_PORT, 5432),
    user: process.env.DB_USER || 'postgres',
<<<<<<< HEAD
    password: process.env.DB_PASSWORD || '',
=======
    password: parseOptionalDatabasePassword(),
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
    database: process.env.DB_NAME || 'movie_ticketing'
  },
  auth: {
    cookieName: process.env.AUTH_COOKIE_NAME || 'auth_token',
    jwtSecret: process.env.JWT_SECRET || 'change-me-for-development',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
    bcryptSaltRounds: parseInteger(process.env.BCRYPT_SALT_ROUNDS, 12)
  }
};

if (env.nodeEnv === 'production' && env.auth.jwtSecret === 'change-me-for-development') {
  throw new Error('JWT_SECRET must be set in production.');
}

if (env.auth.bcryptSaltRounds < 10 || env.auth.bcryptSaltRounds > 15) {
  throw new Error('BCRYPT_SALT_ROUNDS must be between 10 and 15.');
}

module.exports = {
  env
};
