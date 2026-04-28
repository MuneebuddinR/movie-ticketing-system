const { hashPassword, verifyPassword } = require('../auth/password');
const {
  AuthenticationError,
  ConflictError,
  isDuplicateEmailError
} = require('../utils/errors');

class AuthService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async registerClient({ email, password, fullName, address, interests, rewardProgramEnrolled }) {
    const passwordHash = await hashPassword(password);

    try {
      return await this.userRepository.createClientUser({
        email,
        passwordHash,
        fullName,
        address,
        interests,
        rewardProgramEnrolled
      });
    } catch (error) {
      if (isDuplicateEmailError(error)) {
        throw new ConflictError('An account with this email already exists.');
      }
      throw error;
    }
  }

  async registerAdmin({ email, password }) {
    const passwordHash = await hashPassword(password);

    try {
      return await this.userRepository.createAdminUser({
        email,
        passwordHash
      });
    } catch (error) {
      if (isDuplicateEmailError(error)) {
        throw new ConflictError('An account with this email already exists.');
      }
      throw error;
    }
  }

  async login({ email, password }) {
    const user = await this.userRepository.findAuthUserByEmail(email);
    if (!user) {
      throw new AuthenticationError();
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AuthenticationError();
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      profile: user.profile
    };
  }

  async getCurrentUser(userId) {
    if (!userId) {
      return null;
    }

    return this.userRepository.findPublicUserById(userId);
  }
}

module.exports = {
  AuthService
};
