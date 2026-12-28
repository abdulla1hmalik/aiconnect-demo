// Pure tool logic for NexaFlow. Each function takes plain arguments (and, for
// tickets, a D1-like `db`) so tests can inject an in-memory fake database.
// Validation lives here as well as in the MCP zod schemas, so direct callers
// get the same guarantees. Functions throw Error with a clear, user-facing
// message on invalid input or a lookup miss; the worker turns that into an
// MCP `isError` result.

import { PLANS, HELP_ARTICLES } from './data.js';

export const TICKET_PRIORITIES = ['low', 'normal', 'high'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function planView(plan) {
  return {
    id: plan.id,
    name: plan.name,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    seatLimit: plan.seatLimit,
    seatLimitLabel: plan.seatLimitLabel,
    features: [...plan.features],
    support: plan.support,
    bestFor: plan.bestFor,
  };
}

function findPlan(plan) {
  if (typeof plan !== 'string' || plan.trim() === '') {
    throw new Error('A plan name is required. Available plans: Launch, Growth, Scale.');
  }
  const wanted = plan.trim().toLowerCase();
  const found = PLANS.find((p) => p.id === wanted || p.name.toLowerCase() === wanted);
  if (!found) {
    throw new Error(
      `Plan not found: "${plan}". Available plans: Launch, Growth, Scale. ` +
        'Use search_plans to compare them first.',
    );
  }
  return found;
}

function validateOptionalPositiveNumber(value, field) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${field} must be a positive number.`);
  }
  return value;
}

function validateOptionalPositiveInteger(value, field) {
  if (value === undefined || value === null) return undefined;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${field} must be a whole number of at least 1.`);
  }
  return value;
}

export function searchPlans(args = {}) {
  const { maxMonthlyBudget, teamSize, needs } = args ?? {};
  const budget = validateOptionalPositiveNumber(maxMonthlyBudget, 'maxMonthlyBudget');
  const size = validateOptionalPositiveInteger(teamSize, 'teamSize');

  let wantedNeeds = [];
  if (needs !== undefined && needs !== null) {
    if (!Array.isArray(needs) || needs.some((n) => typeof n !== 'string')) {
      throw new Error('needs must be an array of strings, e.g. ["SSO", "integrations"].');
    }
    wantedNeeds = needs.map((n) => n.trim().toLowerCase()).filter(Boolean);
  }

  const matches = PLANS.filter((plan) => {
    if (budget !== undefined && plan.monthlyPriceUsd > budget) return false;
    if (size !== undefined && plan.seatLimit !== null && plan.seatLimit < size) return false;
    if (wantedNeeds.length > 0) {
      const haystack = [plan.name, plan.seatLimitLabel, plan.support, ...plan.features]
        .join(' ')
        .toLowerCase();
      if (!wantedNeeds.every((need) => haystack.includes(need))) return false;
    }
    return true;
  });

  const result = {
    demoData: true,
    count: matches.length,
    plans: matches.map(planView),
    note: 'Illustrative demo pricing in USD per month, flat per plan (not per seat).',
  };
  if (matches.length === 0) {
    result.nextStep =
      'No plan matches all of those filters. Try raising maxMonthlyBudget, lowering teamSize, ' +
      'or removing a need — or call search_plans with no filters to see every plan.';
  }
  return result;
}

export function getPlanDetails(args = {}) {
  const plan = findPlan(args?.plan);
  return {
    demoData: true,
    plan: planView(plan),
    note: 'Illustrative demo pricing in USD per month, flat per plan (not per seat).',
  };
}

export function estimateAnnualCost(args = {}) {
  const plan = findPlan(args?.plan);

  const years = args?.years;
  if (!Number.isInteger(years) || years < 1 || years > 30) {
    throw new Error('years must be a whole number between 1 and 30.');
  }
  const seats = validateOptionalPositiveInteger(args?.seats, 'seats');

  const annualCostUsd = plan.monthlyPriceUsd * 12;
  const totalCostUsd = annualCostUsd * years;

  let seatEligibility = null;
  if (seats !== undefined) {
    const eligible = plan.seatLimit === null || seats <= plan.seatLimit;
    seatEligibility = {
      seats,
      seatLimit: plan.seatLimit,
      seatLimitLabel: plan.seatLimitLabel,
      eligible,
      note: eligible
        ? `${seats} seat(s) fit within the ${plan.name} plan (${plan.seatLimitLabel.toLowerCase()}). ` +
          'Pricing is flat per plan, so seats do not change the estimate.'
        : `${seats} seats exceed the ${plan.name} plan limit (${plan.seatLimitLabel.toLowerCase()}). ` +
          'Consider a higher plan; pricing is flat per plan, so seats do not change this estimate itself.',
    };
  }

  return {
    demoData: true,
    plan: plan.name,
    monthlyPriceUsd: plan.monthlyPriceUsd,
    years,
    annualCostUsd,
    totalCostUsd,
    currency: 'USD',
    seatEligibility,
    note: 'Illustrative demo pricing: monthly price x 12 x years. No per-seat pricing, taxes, or discounts included.',
  };
}

export function searchHelpCenter(args = {}) {
  const query = args?.query;
  if (typeof query !== 'string' || query.trim() === '') {
    throw new Error('A non-empty search query is required, e.g. "reset password".');
  }
  if (query.length > 200) {
    throw new Error('query must be 200 characters or fewer.');
  }
  let limit = args?.limit ?? 5;
  if (!Number.isInteger(limit) || limit < 1 || limit > 8) {
    throw new Error('limit must be a whole number between 1 and 8.');
  }

  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

  const scored = HELP_ARTICLES.map((article) => {
    const title = article.title.toLowerCase();
    const tags = article.tags.join(' ').toLowerCase();
    const body = article.body.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 3;
      if (tags.includes(term)) score += 2;
      if (body.includes(term)) score += 1;
    }
    // Whole-phrase matches are the strongest signal.
    const phrase = query.trim().toLowerCase();
    if (title.includes(phrase) || tags.includes(phrase)) score += 5;
    return { article, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const result = {
    demoData: true,
    query: query.trim(),
    count: scored.length,
    articles: scored.map(({ article }) => ({
      id: article.id,
      title: article.title,
      body: article.body,
      tags: [...article.tags],
    })),
  };
  if (scored.length === 0) {
    result.nextStep =
      'No help article matched. Try different keywords (e.g. "billing", "invite", "export"), ' +
      'or use create_support_ticket so a human can help.';
  }
  return result;
}

function requireString(value, field, maxLength) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${field} is required and must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

function generateTicketId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    cryptoObj.getRandomValues(bytes);
    for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `NF-${suffix}`;
}

export async function createSupportTicket(args = {}, db) {
  const name = requireString(args?.name, 'name', 100);
  const email = requireString(args?.email, 'email', 254);
  if (!EMAIL_RE.test(email)) {
    throw new Error('email must be a valid email address, e.g. "you@example.com".');
  }
  const subject = requireString(args?.subject, 'subject', 200);
  const message = requireString(args?.message, 'message', 5000);

  const priority = args?.priority ?? 'normal';
  if (!TICKET_PRIORITIES.includes(priority)) {
    throw new Error(`priority must be one of: ${TICKET_PRIORITIES.join(', ')}.`);
  }

  if (!db || typeof db.prepare !== 'function') {
    throw new Error('Ticket storage is not configured on this deployment yet.');
  }

  const now = new Date();
  const createdAt = now.toISOString();

  // Duplicate guard: same email + subject within the last 60 seconds returns
  // the existing ticket instead of inserting a second one.
  const cutoff = new Date(now.getTime() - 60_000).toISOString();
  const existing = await db
    .prepare(
      'SELECT id, status, priority, created_at FROM support_tickets ' +
        'WHERE email = ? AND subject = ? AND created_at >= ? ' +
        'ORDER BY created_at DESC LIMIT 1',
    )
    .bind(email, subject, cutoff)
    .first();

  if (existing) {
    return {
      id: existing.id,
      ticketId: existing.id,
      status: existing.status,
      priority: existing.priority,
      created_at: existing.created_at,
      createdAt: existing.created_at,
      duplicate: true,
      note: 'An identical ticket (same email and subject) was already created within the last minute, so no new ticket was inserted.',
    };
  }

  // Insert, retrying with a fresh id on the (very unlikely) primary-key clash.
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = generateTicketId();
    try {
      await db
        .prepare(
          'INSERT INTO support_tickets (id, name, email, subject, message, priority, status, created_at) ' +
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(id, name, email, subject, message, priority, 'open', createdAt)
        .run();
      return {
        id,
        ticketId: id,
        status: 'open',
        priority,
        created_at: createdAt,
        createdAt,
        duplicate: false,
      };
    } catch (error) {
      lastError = error;
      const text = String(error?.message ?? error);
      if (!/unique|constraint|already exists/i.test(text)) throw error;
    }
  }
  throw lastError ?? new Error('Could not create the support ticket. Please try again.');
}
