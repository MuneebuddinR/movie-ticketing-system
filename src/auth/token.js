const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      email: user.email
    },
    env.auth.jwtSecret,
    {
      expiresIn: env.auth.jwtExpiresIn
    }
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, env.auth.jwtSecret);
}

module.exports = {
  signAuthToken,
  verifyAuthToken
};
