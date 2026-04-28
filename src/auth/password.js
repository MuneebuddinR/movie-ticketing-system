const bcrypt = require('bcrypt');
const { env } = require('../config/env');

async function hashPassword(plainTextPassword) {
  return bcrypt.hash(plainTextPassword, env.auth.bcryptSaltRounds);
}

async function verifyPassword(plainTextPassword, passwordHash) {
  return bcrypt.compare(plainTextPassword, passwordHash);
}

module.exports = {
  hashPassword,
  verifyPassword
};
