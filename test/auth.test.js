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

function buildAppWithMocks({ clientService }) {
  const repository = new InMemoryUserRepository();
  return createApp({
    userRepository: repository,
    clientService
  });
}

<<<<<<< HEAD
=======
function buildAppWithRepository(userRepository) {
  return createApp({
    userRepository
  });
}

>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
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

<<<<<<< HEAD
=======
test('database setup errors return an actionable message', async () => {
  const databaseError = new Error('password authentication failed for user "postgres"');
  databaseError.code = '28P01';

  const app = buildAppWithRepository({
    async createClientUser() {
      throw databaseError;
    },
    async findPublicUserById() {
      return null;
    }
  });

  const response = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'db.error@example.com',
      password: 'ClientPass123!',
      fullName: 'DB Error',
      address: '1 Config Way'
    }
  });

  assert.equal(response.status, 503);
  assert.equal(
    response.body.error,
    'Database login failed. Set DB_USER and DB_PASSWORD in .env to match your local PostgreSQL account.'
  );
});

>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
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

test('client can access payment and reward endpoints', async () => {
  const mockClientService = {
    async listPaymentMethods() {
      return [
        {
          payment_method_id: 11,
          payment_type: 'credit_card',
          card_number: '4111111111111111',
          billing_address: '123 Main St'
        }
      ];
    },
    async getRewardStatus(clientId) {
      return {
        clientId,
        rewardProgramEnrolled: true,
        totalTicketsBought: 12,
        freeTicketsEarned: 1,
        freeTicketsUsed: 0,
        freeTicketsAvailable: 1
      };
    },
    async createPaymentMethod(_clientId, payload) {
      return {
        payment_method_id: 12,
        payment_type: payload.paymentType,
        card_number: payload.cardNumber,
        billing_address: payload.billingAddress
      };
    },
    async updatePaymentMethod(_clientId, paymentMethodId, payload) {
      return {
        payment_method_id: paymentMethodId,
        payment_type: payload.paymentType,
        card_number: payload.cardNumber,
        billing_address: payload.billingAddress
      };
    },
    async deletePaymentMethod() {
      return true;
    },
    async bookTickets() {
      return {
        sale_id: 90,
        total_amount_cents: 2000,
        quantity: 1
      };
    }
  };

  const app = buildAppWithMocks({
    clientService: mockClientService
  });

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'client.features@example.com',
      password: 'ClientPass123!',
      fullName: 'Feature Client',
      address: '1 Demo Way'
    }
  });
  const cookie = firstCookieValue(register);

  const paymentList = await jsonRequest(app, {
    method: 'GET',
    url: '/client/payments',
    cookie
  });
  assert.equal(paymentList.status, 200);
  assert.equal(paymentList.body.paymentMethods.length, 1);

  const rewardStatus = await jsonRequest(app, {
    method: 'GET',
    url: '/client/rewards/status',
    cookie
  });
  assert.equal(rewardStatus.status, 200);
  assert.equal(rewardStatus.body.rewardStatus.freeTicketsAvailable, 1);

  const addPayment = await jsonRequest(app, {
    method: 'POST',
    url: '/client/payments',
    cookie,
    body: {
      paymentType: 'credit_card',
      cardNumber: '4000000000000002',
      billingAddress: '123 Main St'
    }
  });
  assert.equal(addPayment.status, 201);

  const updatePayment = await jsonRequest(app, {
    method: 'PUT',
    url: '/client/payments/12',
    cookie,
    body: {
      paymentType: 'debit_card',
      cardNumber: '4000000000000003',
      billingAddress: ''
    }
  });
  assert.equal(updatePayment.status, 200);

  const deletePayment = await jsonRequest(app, {
    method: 'DELETE',
    url: '/client/payments/12',
    cookie
  });
  assert.equal(deletePayment.status, 200);
});
<<<<<<< HEAD
=======

test('client can search screenings and view availability', async () => {
  const serviceCalls = [];
  const mockClientService = {
    async searchScreenings(filters) {
      serviceCalls.push(filters);
      return [
        {
          screeningId: 7,
          movieId: 3,
          title: 'Database Nights',
          theaterId: 2,
          startTime: '2026-05-05T19:00:00.000Z',
          endTime: '2026-05-05T21:00:00.000Z',
          unitPriceCents: 1800,
          remainingSeats: 42,
          maxOccupancy: 80
        }
      ];
    },
    async getScreeningAvailability(screeningId) {
      return {
        screeningId,
        movieId: 3,
        title: 'Database Nights',
        theaterId: 2,
        unitPriceCents: 1800,
        remainingSeats: 42,
        maxOccupancy: 80
      };
    }
  };

  const app = buildAppWithMocks({
    clientService: mockClientService
  });

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'screening.client@example.com',
      password: 'ClientPass123!',
      fullName: 'Screening Client',
      address: '25 Movie Rd'
    }
  });
  const cookie = firstCookieValue(register);

  const search = await jsonRequest(app, {
    method: 'GET',
    url: '/client/screenings/search?title=database&metadata=director&dateFrom=2026-05-01&timeFrom=18:00',
    cookie
  });

  assert.equal(search.status, 200);
  assert.equal(search.body.screenings[0].screeningId, 7);
  assert.equal(search.body.screenings[0].remainingSeats, 42);
  assert.equal(serviceCalls[0].title, 'database');
  assert.equal(serviceCalls[0].metadata, 'director');
  assert.equal(serviceCalls[0].dateFrom, '2026-05-01');
  assert.equal(serviceCalls[0].timeFrom, '18:00');

  const availability = await jsonRequest(app, {
    method: 'GET',
    url: '/client/screenings/7',
    cookie
  });

  assert.equal(availability.status, 200);
  assert.equal(availability.body.screening.unitPriceCents, 1800);
});

test('movies search JSON route uses the same screening search service', async () => {
  const mockClientService = {
    async searchScreenings(filters) {
      return [
        {
          screeningId: 8,
          title: filters.title,
          unitPriceCents: 1500,
          remainingSeats: 12
        }
      ];
    }
  };

  const app = buildAppWithMocks({
    clientService: mockClientService
  });

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'movies.search@example.com',
      password: 'ClientPass123!',
      fullName: 'Movie Search',
      address: '9 Query Ln'
    }
  });

  const response = await jsonRequest(app, {
    method: 'GET',
    url: '/movies/search?title=arrival',
    cookie: firstCookieValue(register)
  });

  assert.equal(response.status, 200);
  assert.equal(response.body.screenings[0].title, 'arrival');
});

test('ticket booking validates payload before creating a sale', async () => {
  let bookingWasCalled = false;
  const mockClientService = {
    async bookTickets() {
      bookingWasCalled = true;
      return {};
    }
  };

  const app = buildAppWithMocks({
    clientService: mockClientService
  });

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'invalid.booking@example.com',
      password: 'ClientPass123!',
      fullName: 'Invalid Booking',
      address: '404 Capacity Ct'
    }
  });

  const response = await jsonRequest(app, {
    method: 'POST',
    url: '/client/tickets/book',
    cookie: firstCookieValue(register),
    body: {
      screeningId: 1,
      paymentMethodId: 2,
      quantity: 2,
      rewardTicketsApplied: 3
    }
  });

  assert.equal(response.status, 400);
  assert.equal(response.body.error, 'rewardTicketsApplied cannot exceed quantity.');
  assert.equal(bookingWasCalled, false);
});

test('ticket booking returns confirmed sale details', async () => {
  const mockClientService = {
    async bookTickets(clientId, payload) {
      return {
        saleId: 90,
        clientId,
        screeningId: payload.screeningId,
        paymentMethodId: payload.paymentMethodId,
        quantity: payload.quantity,
        rewardTicketsApplied: payload.rewardTicketsApplied,
        unitPriceCents: 1800,
        totalAmountCents: 3600,
        purchasedAt: '2026-05-05T20:00:00.000Z'
      };
    }
  };

  const app = buildAppWithMocks({
    clientService: mockClientService
  });

  const register = await jsonRequest(app, {
    method: 'POST',
    url: '/auth/register/client',
    body: {
      email: 'valid.booking@example.com',
      password: 'ClientPass123!',
      fullName: 'Valid Booking',
      address: '123 Ticket St'
    }
  });

  const response = await jsonRequest(app, {
    method: 'POST',
    url: '/client/tickets/book',
    cookie: firstCookieValue(register),
    body: {
      screeningId: 7,
      paymentMethodId: 12,
      quantity: 2,
      rewardTicketsApplied: 0
    }
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.sale.saleId, 90);
  assert.equal(response.body.sale.totalAmountCents, 3600);
});
>>>>>>> b920fa9a6d759b8c4103feff9f149fd3236731b8
