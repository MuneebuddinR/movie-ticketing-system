const test = require('node:test');
const assert = require('node:assert/strict');
const inject = require('light-my-request');

process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_SALT_ROUNDS = '10';

const { createApp } = require('../src/app');

class InMemoryUserRepository {
  constructor() {
    this.nextId = 1;
    this.usersById = new Map();
    this.userIdsByEmail = new Map();
  }

  makeDuplicateEmailError() {
    const error = new Error('duplicate key value violates unique constraint');
    error.code = '23505';
    error.constraint = 'app_user_email_key';
    return error;
  }

  async createClientUser({
    email,
    passwordHash,
    fullName,
    address,
    interests,
    rewardProgramEnrolled
  }) {
    if (this.userIdsByEmail.has(email)) {
      throw this.makeDuplicateEmailError();
    }

    const id = this.nextId++;
    const now = new Date().toISOString();
    const user = {
      id,
      email,
      role: 'client',
      passwordHash,
      createdAt: now,
      profile: {
        fullName,
        address,
        interests: interests || null,
        rewardProgramEnrolled: Boolean(rewardProgramEnrolled)
      }
    };

    this.usersById.set(id, user);
    this.userIdsByEmail.set(email, id);
    return this.toPublicUser(user);
  }

  async createAdminUser({ email, passwordHash }) {
    if (this.userIdsByEmail.has(email)) {
      throw this.makeDuplicateEmailError();
    }

    const id = this.nextId++;
    const now = new Date().toISOString();
    const user = {
      id,
      email,
      role: 'admin',
      passwordHash,
      createdAt: now,
      profile: null
    };

    this.usersById.set(id, user);
    this.userIdsByEmail.set(email, id);
    return this.toPublicUser(user);
  }

  async findAuthUserByEmail(email) {
    const userId = this.userIdsByEmail.get(email);
    if (!userId) {
      return null;
    }

    const user = this.usersById.get(userId);
    return {
      ...this.toPublicUser(user),
      passwordHash: user.passwordHash
    };
  }

  async findPublicUserById(userId) {
    const user = this.usersById.get(Number(userId));
    return user ? this.toPublicUser(user) : null;
  }

  toPublicUser(user) {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      profile: user.profile
    };
  }
}

function buildApp() {
  const repository = new InMemoryUserRepository();
  return createApp({ userRepository: repository });
}

async function jsonRequest(app, { method, url, body, cookie, accept = 'application/json' }) {
  const headers = {
    accept
  };

  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  if (cookie) {
    headers.cookie = cookie;
  }

  const response = await inject(app, {
    method,
    url,
    headers,
    payload: body === undefined ? undefined : JSON.stringify(body)
  });

  const parsedBody = (() => {
    try {
      return JSON.parse(response.payload);
    } catch (_error) {
      return null;
    }
  })();

  return {
    status: response.statusCode,
    headers: response.headers,
    body: parsedBody,
    raw: response.payload
  };
}

function firstCookieValue(response) {
  const setCookie = response.headers['set-cookie'];
  if (!setCookie) {
    return null;
  }

  const firstCookie = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return String(firstCookie).split(';')[0];
}

test('client registration succeeds', async () => {
  const app = buildApp();

  const response = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'client1@example.com',
      password: 'ClientPass123!',
      fullName: 'Client One',
      address: '123 Main St',
      interests: 'action',
      rewardProgramEnrolled: true
    }
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.user.role, 'client');
  assert.equal(response.body.user.email, 'client1@example.com');
  assert.ok(firstCookieValue(response));
});

test('admin registration succeeds', async () => {
  const app = buildApp();

  const response = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/admin',
    body: {
      email: 'admin1@example.com',
      password: 'AdminPass123!'
    }
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.user.role, 'admin');
  assert.equal(response.body.user.email, 'admin1@example.com');
});

test('login succeeds with correct credentials', async () => {
  const app = buildApp();

  await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'client2@example.com',
      password: 'ClientPass123!',
      fullName: 'Client Two',
      address: '500 State St',
      interests: '',
      rewardProgramEnrolled: false
    }
  });

  const loginResponse = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/login',
    body: {
      email: 'client2@example.com',
      password: 'ClientPass123!'
    }
  });

  assert.equal(loginResponse.status, 200);
  assert.equal(loginResponse.body.user.role, 'client');

  const cookie = firstCookieValue(loginResponse);
  const meResponse = await jsonRequest(app, {
    method: 'GET',
    url: '/auth/me',
    cookie
  });

  assert.equal(meResponse.status, 200);
  assert.equal(meResponse.body.user.email, 'client2@example.com');
});

test('login fails with wrong password', async () => {
  const app = buildApp();

  await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/admin',
    body: {
      email: 'admin2@example.com',
      password: 'AdminPass123!'
    }
  });

  const loginResponse = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/login',
    body: {
      email: 'admin2@example.com',
      password: 'WrongPassword123!'
    }
  });

  assert.equal(loginResponse.status, 401);
  assert.equal(loginResponse.body.error, 'Invalid email or password.');
});

test('duplicate email is rejected', async () => {
  const app = buildApp();

  const first = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/admin',
    body: {
      email: 'shared@example.com',
      password: 'AdminPass123!'
    }
  });

  assert.equal(first.status, 201);

  const second = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'shared@example.com',
      password: 'ClientPass123!',
      fullName: 'Another Person',
      address: '100 Example Ave'
    }
  });

  assert.equal(second.status, 409);
  assert.equal(second.body.error, 'An account with this email already exists.');
});

test('unauthenticated user is blocked from protected routes', async () => {
  const app = buildApp();

  const response = await jsonRequest(app, {
    method: 'GET',
    url: '/auth/me'
  });

  assert.equal(response.status, 401);
  assert.equal(response.body.error, 'Authentication is required.');
});

test('client is blocked from admin-only route', async () => {
  const app = buildApp();

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'client3@example.com',
      password: 'ClientPass123!',
      fullName: 'Client Three',
      address: '42 Test Drive'
    }
  });

  const cookie = firstCookieValue(register);
  const response = await jsonRequest(app, {
    method: 'GET',
    url: '/dashboard/admin',
    cookie
  });

  assert.equal(response.status, 403);
  assert.equal(response.body.error, 'You do not have access to this resource.');
});
