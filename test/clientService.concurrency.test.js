const test = require('node:test');
const assert = require('node:assert/strict');

const { ClientService } = require('../src/services/clientService');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class Mutex {
  constructor() {
    this.locked = false;
    this.waiters = [];
  }

  async acquire() {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }

    return new Promise((resolve) => {
      this.waiters.push(resolve);
    }).then(() => () => this.release());
  }

  release() {
    const next = this.waiters.shift();
    if (next) {
      next();
      return;
    }
    this.locked = false;
  }
}

class FakeConcurrencyDb {
  constructor() {
    this.screenings = new Map([[1, { capacity: 1, sold: 0 }]]);
    this.screeningMutexes = new Map();
    this.nextSaleId = 1;
  }

  getMutex(screeningId) {
    if (!this.screeningMutexes.has(screeningId)) {
      this.screeningMutexes.set(screeningId, new Mutex());
    }
    return this.screeningMutexes.get(screeningId);
  }

  async withTransaction(work) {
    const releases = [];
    const lockedScreenings = new Set();

    const trx = {
      query: async (text, params = []) => {
        const normalized = String(text).replace(/\s+/g, ' ').toLowerCase();

        if (normalized.includes('from screening') && normalized.includes('for update')) {
          const screeningId = Number(params[0]);
          const screening = this.screenings.get(screeningId);
          if (!screening) {
            return { rowCount: 0, rows: [] };
          }

          const release = await this.getMutex(screeningId).acquire();
          releases.push(release);
          lockedScreenings.add(screeningId);
          return { rowCount: 1, rows: [{ screening_id: screeningId }] };
        }

        if (normalized.includes('insert into ticket_sale')) {
          const screeningId = Number(params[0]);
          const quantity = Number(params[1]);

          if (!lockedScreenings.has(screeningId)) {
            const lockError = new Error('Missing screening row lock before ticket insert.');
            lockError.code = 'LOCK_REQUIRED';
            throw lockError;
          }

          await sleep(20);

          const screening = this.screenings.get(screeningId);
          if (!screening) {
            const missingError = new Error(`Unknown screening_id ${screeningId}`);
            missingError.code = 'P0001';
            throw missingError;
          }

          if (screening.sold + quantity > screening.capacity) {
            const capacityError = new Error(
              `Sale would exceed capacity for screening ${screeningId} (capacity ${screening.capacity}, already sold ${screening.sold}, requested ${quantity})`
            );
            capacityError.code = 'P0001';
            throw capacityError;
          }

          screening.sold += quantity;

          const row = {
            sale_id: this.nextSaleId++,
            screening_id: screeningId,
            client_id: null,
            payment_method_id: null,
            quantity,
            reward_tickets_applied: 0,
            unit_price_cents: 1500,
            total_amount_cents: quantity * 1500,
            purchased_at: new Date().toISOString()
          };

          return { rowCount: 1, rows: [row] };
        }

        throw new Error(`Unexpected query in test fake DB: ${normalized.slice(0, 80)}`);
      }
    };

    try {
      return await work(trx);
    } finally {
      while (releases.length) {
        const release = releases.pop();
        release();
      }
    }
  }
}

test('concurrent anonymous bookings serialize and do not oversell', async () => {
  const fakeDb = new FakeConcurrencyDb();
  const service = new ClientService(fakeDb);

  const [first, second] = await Promise.allSettled([
    service.bookAnonymousTickets({ screeningId: 1, quantity: 1 }),
    service.bookAnonymousTickets({ screeningId: 1, quantity: 1 })
  ]);

  const fulfilled = [first, second].filter((result) => result.status === 'fulfilled');
  const rejected = [first, second].filter((result) => result.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(fakeDb.screenings.get(1).sold, 1);
  assert.match(String(rejected[0].reason?.message || ''), /exceed capacity/i);
});
