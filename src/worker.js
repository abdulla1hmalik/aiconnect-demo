// NexaFlow — AI Business Assistant backend (TensorPass AI Connect demo).
// Cloudflare Worker: serves the static frontend from public/ via the ASSETS
// binding and handles /api/* itself, including a stateless MCP server at
// POST /api/mcp. Support tickets are stored in D1 (binding DB).

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';

import {
  searchPlans,
  getPlanDetails,
  estimateAnnualCost,
  searchHelpCenter,
  createSupportTicket,
} from './tools.js';

export const TOOL_NAMES = [
  'search_plans',
  'get_plan_details',
  'estimate_annual_cost',
  'search_help_center',
  'create_support_ticket',
];

const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap on /api/mcp request bodies
const RATE_LIMIT_PER_MINUTE = 60;
const RATE_WINDOW_MS = 60_000;

// ip -> array of request timestamps (ms) inside the current window.
// In-memory only: resets when the isolate restarts, which is fine for a demo.
const rateLimitHits = new Map();

function isRateLimited(ip, now = Date.now()) {
  const cutoff = now - RATE_WINDOW_MS;

  // Opportunistic cleanup so the map cannot grow without bound.
  if (rateLimitHits.size > 1000) {
    for (const [key, stamps] of rateLimitHits) {
      const fresh = stamps.filter((t) => t > cutoff);
      if (fresh.length === 0) rateLimitHits.delete(key);
      else rateLimitHits.set(key, fresh);
    }
  }

  const stamps = (rateLimitHits.get(ip) ?? []).filter((t) => t > cutoff);
  if (stamps.length >= RATE_LIMIT_PER_MINUTE) {
    rateLimitHits.set(ip, stamps);
    return true;
  }
  stamps.push(now);
  rateLimitHits.set(ip, stamps);
  return false;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function toolResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

function toolError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return { isError: true, content: [{ type: 'text', text: message }] };
}

async function runTool(fn) {
  try {
    return toolResult(await fn());
  } catch (error) {
    return toolError(error);
  }
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

function createMcpServer(env) {
  const server = new McpServer({ name: 'nexaflow-mcp', version: '1.0.0' });

  server.registerTool(
    'search_plans',
    {
      title: 'Search plans',
      description:
        'Search NexaFlow subscription plans (Launch $19/mo, Growth $49/mo, Scale $99/mo — ' +
        'illustrative demo pricing, flat per plan, not per seat). All filters are optional: ' +
        'leave a filter out entirely if the user did not mention it, and call with no ' +
        'arguments to list every plan. maxMonthlyBudget is the most the user wants to pay ' +
        'per month in USD. teamSize is how many seats they need. needs is a list of required ' +
        'features as short phrases, e.g. ["SSO"], ["integrations", "priority support"], or ' +
        '["audit log"]; a plan must offer every listed need. If the result is empty, the ' +
        'output includes a nextStep — relax a filter or show all plans instead of guessing.',
      inputSchema: {
        maxMonthlyBudget: z
          .number()
          .positive()
          .optional()
          .describe('Maximum monthly budget in USD, e.g. 50. Omit if the user gave no budget.'),
        teamSize: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('Number of seats the team needs, e.g. 10. Omit if unknown.'),
        needs: z
          .array(z.string().min(1).max(60))
          .max(10)
          .optional()
          .describe(
            'Required features as short phrases, e.g. ["SSO", "integrations"]. Omit if the user named no specific features.',
          ),
      },
      annotations: READ_ONLY,
    },
    async (args) => runTool(() => searchPlans(args)),
  );

  server.registerTool(
    'get_plan_details',
    {
      title: 'Get plan details',
      description:
        'Get full details (monthly price in USD, seat limit, features, support level) for one ' +
        'NexaFlow plan by name: "Launch", "Growth", or "Scale" (case-insensitive; illustrative ' +
        'demo pricing). Use search_plans first if you do not know which plan the user means. ' +
        'An unknown plan name returns an error listing the valid plans.',
      inputSchema: {
        plan: z
          .string()
          .min(1)
          .max(40)
          .describe('Plan name: "Launch", "Growth", or "Scale".'),
      },
      annotations: READ_ONLY,
    },
    async (args) => runTool(() => getPlanDetails(args)),
  );

  server.registerTool(
    'estimate_annual_cost',
    {
      title: 'Estimate annual cost',
      description:
        'Estimate the total cost of a NexaFlow plan over a number of years: monthly price x 12 x ' +
        'years, in USD (illustrative demo pricing, flat per plan — there is no per-seat pricing). ' +
        'plan is "Launch", "Growth", or "Scale"; years is a whole number from 1 to 30. seats is ' +
        'optional and only checks whether that many seats fit the plan\'s seat limit; it never ' +
        'changes the price. Leave seats out if the user did not mention a team size.',
      inputSchema: {
        plan: z
          .string()
          .min(1)
          .max(40)
          .describe('Plan name: "Launch", "Growth", or "Scale".'),
        years: z
          .number()
          .int()
          .min(1)
          .max(30)
          .describe('How many years to estimate for, e.g. 3.'),
        seats: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe('Optional seat count, used only for a seat-limit eligibility note.'),
      },
      annotations: READ_ONLY,
    },
    async (args) => runTool(() => estimateAnnualCost(args)),
  );

  server.registerTool(
    'search_help_center',
    {
      title: 'Search help center',
      description:
        'Search NexaFlow help-center articles (password reset, billing/invoices, inviting your ' +
        'team, integrations, data export, cancelling, API keys, sync troubleshooting). query is ' +
        'free text in the user\'s own words, e.g. "how do I invite my team" or "download invoice". ' +
        'limit caps how many articles come back (default 5, max 8); leave it out unless the user ' +
        'wants fewer. If nothing matches, the output includes a nextStep — try different keywords, ' +
        'or offer create_support_ticket.',
      inputSchema: {
        query: z
          .string()
          .min(1)
          .max(200)
          .describe('Search words, e.g. "reset password" or "export my data".'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(8)
          .optional()
          .describe('Maximum articles to return (1-8, default 5).'),
      },
      annotations: READ_ONLY,
    },
    async (args) => runTool(() => searchHelpCenter(args)),
  );

  server.registerTool(
    'create_support_ticket',
    {
      title: 'Create support ticket',
      description:
        'Create a real NexaFlow support ticket and return its ticket id (like "NF-ABC123"), ' +
        'status "open", and creation time. Only call this when the user actually wants help from ' +
        'the support team and has given their name, a valid email address for replies, a short ' +
        'subject, and a message describing the problem — ask for any missing piece first, and ' +
        'search the help center before filing for common questions. priority is "low", "normal" ' +
        '(default), or "high" for urgent, work-blocking problems; leave it out for ordinary ' +
        'requests. Submitting the same email and subject twice within a minute returns the ' +
        'existing ticket with duplicate: true instead of creating a second one.',
      inputSchema: {
        name: z.string().min(1).max(100).describe('The user\'s name.'),
        email: z
          .string()
          .min(3)
          .max(254)
          .describe('Email address support should reply to.'),
        subject: z
          .string()
          .min(1)
          .max(200)
          .describe('Short summary of the issue, e.g. "Cannot connect integration".'),
        message: z
          .string()
          .min(1)
          .max(5000)
          .describe('Full description of the problem, including any error text.'),
        priority: z
          .enum(['low', 'normal', 'high'])
          .optional()
          .describe('"low", "normal" (default), or "high" for urgent, work-blocking issues.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => createSupportTicket(args, env?.DB)),
  );

  return server;
}

async function handleMcp(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (isRateLimited(ip)) {
    return jsonResponse(
      { error: 'Too many requests. Please wait a minute and try again.' },
      429,
      { 'Retry-After': '60' },
    );
  }

  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request body too large (64 KB limit).' }, 413);
  }

  // Read the body ourselves so the size cap holds even without (or with a
  // lying) Content-Length, then hand the transport a fresh request.
  const bodyBytes = await request.arrayBuffer();
  if (bodyBytes.byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request body too large (64 KB limit).' }, 413);
  }
  const forwarded = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: bodyBytes.byteLength > 0 ? bodyBytes : undefined,
  });

  // Stateless mode: a fresh server + transport per POST, no session ids,
  // plain JSON responses instead of SSE streams.
  const server = createMcpServer(env);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(forwarded);
    return withSecurityHeaders(response);
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/mcp') {
      if (request.method !== 'POST') {
        return jsonResponse(
          {
            error:
              'Method not allowed. This MCP endpoint is stateless: send JSON-RPC via POST only.',
          },
          405,
          { Allow: 'POST' },
        );
      }
      return handleMcp(request, env);
    }

    if (pathname === '/api/health') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
      }
      return jsonResponse({ ok: true, service: 'nexaflow-mcp', tools: [...TOOL_NAMES] });
    }

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not found.' }, 404);
    }

    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }
    return jsonResponse({ error: 'Not found.' }, 404);
  },
};
