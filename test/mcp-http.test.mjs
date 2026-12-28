import { test } from 'node:test';
import assert from 'node:assert/strict';

import worker from '../src/worker.js';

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

function makeEnv(db = makeFakeDb()) {
  return {
    ASSETS: { fetch: async () => new Response('static') },
    DB: db,
  };
}

const MCP_HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
};

// Parse a JSON-RPC response whether the transport answered with plain JSON
// (enableJsonResponse) or an SSE stream of `data:` lines.
async function parseRpc(response) {
  const text = await response.text();
  if (!text.trim()) return null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('text/event-stream') || text.startsWith('event:') || text.startsWith('data:')) {
    const dataLines = text
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trim())
      .filter(Boolean);
    assert.ok(dataLines.length > 0, `no data lines in SSE body: ${text}`);
    return JSON.parse(dataLines[dataLines.length - 1]);
  }
  return JSON.parse(text);
}

let nextId = 1;
async function rpc(env, method, params) {
  const isNotification = method.startsWith('notifications/');
  const body = { jsonrpc: '2.0', method };
  if (!isNotification) body.id = nextId++;
  if (params !== undefined) body.params = params;
  const response = await worker.fetch(
    new Request('http://localhost/api/mcp', {
      method: 'POST',
      headers: MCP_HEADERS,
      body: JSON.stringify(body),
    }),
    env,
  );
  return { response, payload: await parseRpc(response) };
}

async function initialize(env) {
  const { response, payload } = await rpc(env, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'nexaflow-test', version: '1.0.0' },
  });
  assert.equal(response.status, 200);
  assert.equal(payload.result.serverInfo.name, 'nexaflow-mcp');
  assert.ok(payload.result.protocolVersion);
  const notified = await rpc(env, 'notifications/initialized');
  assert.ok([200, 202].includes(notified.response.status));
  return payload;
}

function toolText(payload) {
  assert.ok(payload.result, `expected result, got: ${JSON.stringify(payload)}`);
  assert.equal(payload.result.content[0].type, 'text');
  return payload.result.content[0].text;
}

test('MCP initialize handshake works over stateless HTTP', async () => {
  const env = makeEnv();
  const payload = await initialize(env);
  assert.ok(payload.result.capabilities.tools !== undefined);
});

test('tools/list exposes exactly the five tools with annotations', async () => {
  const env = makeEnv();
  await initialize(env);
  const { response, payload } = await rpc(env, 'tools/list');
  assert.equal(response.status, 200);

  const tools = payload.result.tools;
  assert.equal(tools.length, 5);
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    [
      'create_support_ticket',
      'estimate_annual_cost',
      'get_plan_details',
      'search_help_center',
      'search_plans',
    ],
  );

  for (const tool of tools) {
    assert.ok(tool.title, `${tool.name} has a title`);
    assert.ok(tool.description.length > 40, `${tool.name} has a model-facing description`);
    assert.equal(tool.inputSchema.type, 'object');
    assert.ok(tool.annotations, `${tool.name} has annotations`);
    if (tool.name === 'create_support_ticket') {
      assert.equal(tool.title, 'Create support ticket');
      assert.deepEqual(tool.annotations, {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      });
    } else {
      assert.equal(tool.annotations.readOnlyHint, true, `${tool.name} is read-only`);
      assert.equal(tool.annotations.openWorldHint, false);
    }
  }
});

test('tools/call search_plans returns filtered demo plans as JSON text', async () => {
  const env = makeEnv();
  await initialize(env);
  const { payload } = await rpc(env, 'tools/call', {
    name: 'search_plans',
    arguments: { maxMonthlyBudget: 50, teamSize: 10 },
  });
  const result = JSON.parse(toolText(payload));
  assert.equal(result.demoData, true);
  assert.deepEqual(
    result.plans.map((p) => p.name),
    ['Growth'],
  );
});

test('tools/call get_plan_details miss returns isError, not a crash', async () => {
  const env = makeEnv();
  await initialize(env);
  const { payload } = await rpc(env, 'tools/call', {
    name: 'get_plan_details',
    arguments: { plan: 'Enterprise' },
  });
  assert.equal(payload.result.isError, true);
  assert.match(toolText(payload), /Plan not found/);
});

test('tools/call create_support_ticket stores a ticket and returns its id', async () => {
  const db = makeFakeDb();
  const env = makeEnv(db);
  await initialize(env);
  const { payload } = await rpc(env, 'tools/call', {
    name: 'create_support_ticket',
    arguments: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      subject: 'Sync is stale',
      message: 'Connected app data has not updated since yesterday.',
      priority: 'high',
    },
  });
  const result = JSON.parse(toolText(payload));
  assert.match(result.id, /^NF-[A-Z0-9]{6}$/);
  assert.equal(result.status, 'open');
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].id, result.id);
});

test('create_support_ticket without a DB binding errors honestly', async () => {
  const env = { ASSETS: { fetch: async () => new Response('static') } }; // no DB
  await initialize(env);
  const { payload } = await rpc(env, 'tools/call', {
    name: 'create_support_ticket',
    arguments: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      subject: 'Sync is stale',
      message: 'Connected app data has not updated since yesterday.',
    },
  });
  assert.equal(payload.result.isError, true);
  assert.match(toolText(payload), /Ticket storage is not configured/);
});

test('GET and DELETE /api/mcp return 405 JSON (stateless endpoint)', async () => {
  const env = makeEnv();
  for (const method of ['GET', 'DELETE']) {
    const response = await worker.fetch(
      new Request('http://localhost/api/mcp', { method, headers: MCP_HEADERS }),
      env,
    );
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'POST');
    const body = await response.json();
    assert.match(body.error, /stateless/i);
  }
});

test('GET /api/health reports ok and the tool names', async () => {
  const response = await worker.fetch(new Request('http://localhost/api/health'), makeEnv());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'nexaflow-mcp');
  assert.equal(body.tools.length, 5);
  assert.ok(body.tools.includes('create_support_ticket'));
});

test('unknown /api/* routes 404 as JSON; other paths hit static assets', async () => {
  const env = makeEnv();
  const apiMiss = await worker.fetch(new Request('http://localhost/api/nope'), env);
  assert.equal(apiMiss.status, 404);
  assert.match((await apiMiss.json()).error, /Not found/);

  const page = await worker.fetch(new Request('http://localhost/index.html'), env);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), 'static');
});

test('oversized /api/mcp body is rejected with 413', async () => {
  const env = makeEnv();
  const response = await worker.fetch(
    new Request('http://localhost/api/mcp', {
      method: 'POST',
      headers: MCP_HEADERS,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', padding: 'x'.repeat(70_000) }),
    }),
    env,
  );
  assert.equal(response.status, 413);
});
