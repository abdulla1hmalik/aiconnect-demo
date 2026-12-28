import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  searchPlans,
  getPlanDetails,
  estimateAnnualCost,
  searchHelpCenter,
  createSupportTicket,
} from '../src/tools.js';

// In-memory fake D1 implementing the prepare/bind/run/first semantics the
// tools use: the duplicate-check SELECT and the ticket INSERT.
function makeFakeDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      const statement = {
        params: [],
        bind(...params) {
          statement.params = params;
          return statement;
        },
        async first() {
          if (/^SELECT/i.test(sql.trim())) {
            const [email, subject, cutoff] = statement.params;
            const matches = rows
              .filter((r) => r.email === email && r.subject === subject && r.created_at >= cutoff)
              .sort((a, b) => b.created_at.localeCompare(a.created_at));
            return matches[0] ?? null;
          }
          throw new Error(`Fake DB: unexpected first() SQL: ${sql}`);
        },
        async run() {
          if (/^INSERT INTO support_tickets/i.test(sql.trim())) {
            const [id, name, email, subject, message, priority, status, created_at] =
              statement.params;
            if (rows.some((r) => r.id === id)) {
              throw new Error('UNIQUE constraint failed: support_tickets.id');
            }
            rows.push({ id, name, email, subject, message, priority, status, created_at });
            return { success: true, meta: { changes: 1 } };
          }
          throw new Error(`Fake DB: unexpected run() SQL: ${sql}`);
        },
      };
      return statement;
    },
  };
}

// --- search_plans -----------------------------------------------------------

test('searchPlans with no filters returns all three demo plans', () => {
  const result = searchPlans({});
  assert.equal(result.demoData, true);
  assert.equal(result.count, 3);
  assert.deepEqual(
    result.plans.map((p) => p.name),
    ['Launch', 'Growth', 'Scale'],
  );
  assert.deepEqual(
    result.plans.map((p) => p.monthlyPriceUsd),
    [19, 49, 99],
  );
});

test('searchPlans filters by monthly budget', () => {
  const result = searchPlans({ maxMonthlyBudget: 50 });
  assert.deepEqual(
    result.plans.map((p) => p.name),
    ['Launch', 'Growth'],
  );
});

test('searchPlans filters by team size against seat limits', () => {
  assert.deepEqual(
    searchPlans({ teamSize: 10 }).plans.map((p) => p.name),
    ['Growth', 'Scale'],
  );
  // Unlimited seats on Scale fits any team.
  assert.deepEqual(
    searchPlans({ teamSize: 500 }).plans.map((p) => p.name),
    ['Scale'],
  );
});

test('searchPlans filters by required needs', () => {
  assert.deepEqual(
    searchPlans({ needs: ['SSO'] }).plans.map((p) => p.name),
    ['Scale'],
  );
  assert.deepEqual(
    searchPlans({ needs: ['integrations', 'priority support'] }).plans.map((p) => p.name),
    ['Growth'],
  );
});

test('searchPlans combines filters and explains an empty result', () => {
  const result = searchPlans({ maxMonthlyBudget: 20, needs: ['SSO'] });
  assert.equal(result.count, 0);
  assert.deepEqual(result.plans, []);
  assert.match(result.nextStep, /search_plans/);
});

test('searchPlans rejects invalid filters', () => {
  assert.throws(() => searchPlans({ maxMonthlyBudget: -5 }), /maxMonthlyBudget/);
  assert.throws(() => searchPlans({ teamSize: 0 }), /teamSize/);
  assert.throws(() => searchPlans({ teamSize: 2.5 }), /teamSize/);
  assert.throws(() => searchPlans({ needs: 'SSO' }), /needs/);
});

// --- get_plan_details -------------------------------------------------------

test('getPlanDetails returns a plan by name, case-insensitively', () => {
  const result = getPlanDetails({ plan: 'growth' });
  assert.equal(result.demoData, true);
  assert.equal(result.plan.name, 'Growth');
  assert.equal(result.plan.monthlyPriceUsd, 49);
  assert.equal(result.plan.seatLimit, 25);
  assert.ok(result.plan.features.includes('Integrations'));
});

test('getPlanDetails reports unlimited seats for Scale', () => {
  const result = getPlanDetails({ plan: 'Scale' });
  assert.equal(result.plan.seatLimit, null);
  assert.equal(result.plan.seatLimitLabel, 'Unlimited seats');
});

test('getPlanDetails throws a helpful error on a miss', () => {
  assert.throws(() => getPlanDetails({ plan: 'Enterprise' }), /Plan not found.*Launch, Growth, Scale/);
  assert.throws(() => getPlanDetails({}), /plan name is required/i);
});

// --- estimate_annual_cost ---------------------------------------------------

test('estimateAnnualCost does monthly x 12 x years (Growth, 3 years = 1764)', () => {
  const result = estimateAnnualCost({ plan: 'Growth', years: 3 });
  assert.equal(result.demoData, true);
  assert.equal(result.monthlyPriceUsd, 49);
  assert.equal(result.annualCostUsd, 588);
  assert.equal(result.totalCostUsd, 1764);
  assert.equal(result.seatEligibility, null);
});

test('estimateAnnualCost seats only affect the eligibility note, not price', () => {
  const fits = estimateAnnualCost({ plan: 'Launch', years: 1, seats: 5 });
  assert.equal(fits.totalCostUsd, 228);
  assert.equal(fits.seatEligibility.eligible, true);

  const tooMany = estimateAnnualCost({ plan: 'Launch', years: 1, seats: 6 });
  assert.equal(tooMany.totalCostUsd, 228);
  assert.equal(tooMany.seatEligibility.eligible, false);
  assert.match(tooMany.seatEligibility.note, /exceed/);
});

test('estimateAnnualCost validates years and plan', () => {
  assert.throws(() => estimateAnnualCost({ plan: 'Growth', years: 0 }), /years/);
  assert.throws(() => estimateAnnualCost({ plan: 'Growth', years: 2.5 }), /years/);
  assert.throws(() => estimateAnnualCost({ plan: 'Nope', years: 1 }), /Plan not found/);
});

// --- search_help_center -----------------------------------------------------

test('searchHelpCenter finds the password article', () => {
  const result = searchHelpCenter({ query: 'reset password' });
  assert.ok(result.count >= 1);
  assert.equal(result.articles[0].id, 'reset-password');
  assert.ok(result.articles[0].body.length > 0);
});

test('searchHelpCenter finds billing and invite articles and honours limit', () => {
  const billing = searchHelpCenter({ query: 'download invoice' });
  assert.equal(billing.articles[0].id, 'billing-and-invoices');

  const limited = searchHelpCenter({ query: 'account', limit: 2 });
  assert.ok(limited.articles.length <= 2);
});

test('searchHelpCenter explains a miss and validates input', () => {
  const miss = searchHelpCenter({ query: 'quantum teleportation' });
  assert.equal(miss.count, 0);
  assert.match(miss.nextStep, /create_support_ticket/);

  assert.throws(() => searchHelpCenter({ query: '  ' }), /query/);
  assert.throws(() => searchHelpCenter({ query: 'billing', limit: 99 }), /limit/);
});

// --- create_support_ticket --------------------------------------------------

const VALID_TICKET = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Cannot connect integration',
  message: 'The connection fails with a permissions error every time.',
};

test('createSupportTicket inserts a row and returns a genuine NF- id', async () => {
  const db = makeFakeDb();
  const result = await createSupportTicket(VALID_TICKET, db);

  assert.match(result.id, /^NF-[A-Z0-9]{6}$/);
  assert.equal(result.ticketId, result.id);
  assert.equal(result.status, 'open');
  assert.equal(result.priority, 'normal');
  assert.equal(result.duplicate, false);
  assert.ok(!Number.isNaN(Date.parse(result.created_at)));

  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].id, result.id);
  assert.equal(db.rows[0].email, VALID_TICKET.email);
  assert.equal(db.rows[0].status, 'open');
});

test('createSupportTicket duplicate guard returns the existing ticket within 60s', async () => {
  const db = makeFakeDb();
  const first = await createSupportTicket(VALID_TICKET, db);
  const second = await createSupportTicket(VALID_TICKET, db);

  assert.equal(second.id, first.id);
  assert.equal(second.duplicate, true);
  assert.equal(db.rows.length, 1, 'no second row inserted');

  // A different subject from the same email is a new ticket.
  const third = await createSupportTicket(
    { ...VALID_TICKET, subject: 'A different problem' },
    db,
  );
  assert.notEqual(third.id, first.id);
  assert.equal(third.duplicate, false);
  assert.equal(db.rows.length, 2);
});

test('createSupportTicket respects an explicit priority', async () => {
  const db = makeFakeDb();
  const result = await createSupportTicket({ ...VALID_TICKET, priority: 'high' }, db);
  assert.equal(result.priority, 'high');
  assert.equal(db.rows[0].priority, 'high');
});

test('createSupportTicket validates email, lengths, and priority', async () => {
  const db = makeFakeDb();
  await assert.rejects(
    createSupportTicket({ ...VALID_TICKET, email: 'not-an-email' }, db),
    /valid email/,
  );
  await assert.rejects(
    createSupportTicket({ ...VALID_TICKET, message: 'x'.repeat(5001) }, db),
    /message must be 5000/,
  );
  await assert.rejects(
    createSupportTicket({ ...VALID_TICKET, subject: 'x'.repeat(201) }, db),
    /subject must be 200/,
  );
  await assert.rejects(
    createSupportTicket({ ...VALID_TICKET, name: '' }, db),
    /name is required/,
  );
  await assert.rejects(
    createSupportTicket({ ...VALID_TICKET, priority: 'urgent' }, db),
    /priority must be one of/,
  );
  assert.equal(db.rows.length, 0, 'invalid tickets never reach the database');
});

test('createSupportTicket without a DB fails honestly instead of faking an id', async () => {
  await assert.rejects(
    createSupportTicket(VALID_TICKET, undefined),
    /Ticket storage is not configured on this deployment yet\./,
  );
});
