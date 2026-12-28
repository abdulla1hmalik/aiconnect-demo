# NexaFlow — AI Business Assistant

A working demonstration built with [TensorPass AI Connect](https://github.com/tensorpass/aiconnect).
Visitors connect **their own** AI account (AI Wallet, Sign in with TensorPass, or
OpenRouter) and ask business questions in plain language. The assistant answers
from real business tools served over MCP — it searches subscription plans,
compares them, calculates annual costs, searches help articles, and, only after
explicit on-screen confirmation, creates a support ticket in a real database and
returns its ticket ID.

The site pays nothing per answer and holds no AI API key. Plans and prices
(Launch $19, Growth $49, Scale $99 per month) are **illustrative demo data**,
labelled as such in the UI and in every tool result.

![NexaFlow hero](docs/screenshots/hero-desktop.png)
![AI assistant](docs/screenshots/assistant-desktop.png)
![Pricing](docs/screenshots/pricing-desktop.png)

## Features

- Premium responsive SaaS frontend (dark navy, Manrope/Inter, Lucide icons,
  showcase carousel, how-it-works slider, FAQ accordion, feature comparison)
- Official `@tensorpass/aiconnect` JavaScript client with full connection-state
  handling: checking, no wallet, disconnected, connecting, signing in,
  connected, error — honest states, never a simulated chat
- Streaming answers, suggested questions, tool-execution indicators,
  tool-result cards, copy response, conversation reset, error + retry
- Approval card before the one write tool (`create_support_ticket`) runs,
  using AI Connect's tool-approval policy
- Real MCP server (stateless Streamable HTTP, official MCP SDK) with five
  validated tools; same endpoint serves the TensorPass connector for
  Claude/ChatGPT
- Support tickets stored in Cloudflare D1 with a duplicate guard
- Rate limiting (60 req/min/IP), request-size cap, security headers,
  no secrets anywhere in the repo

## Architecture

```
Browser ── AiConnect client ──► visitor's own AI account (wallet / TensorPass / OpenRouter)
   │                                     │ tool calls
   │                                     ▼
   └── McpToolSource('/api/mcp') ──► Cloudflare Worker ──► MCP server (5 tools)
                                          │                     │
                                          ├─ static site        └─ D1 (support_tickets)
                                          └─ /api/health
```

One Cloudflare Worker serves the static frontend (Workers Static Assets) and
the `/api/mcp` endpoint, so the browser only talks to its own origin — no CORS
setup. The MCP server is stateless: a new server + transport per POST, GET
returns 405 as the MCP specification defines for a server without a stream.

## MCP tools

| Tool | Type | What it does |
| --- | --- | --- |
| `search_plans` | read-only | Search plans by monthly budget, team size, required features |
| `get_plan_details` | read-only | Full details of one plan |
| `estimate_annual_cost` | read-only | Annual + total cost from the published demo prices |
| `search_help_center` | read-only | Search help articles by keywords |
| `create_support_ticket` | **write, approval-gated** | Create a ticket in D1, return genuine `NF-XXXXXX` ID |

Example: *"Which plan fits a team of 12 with a $60 monthly budget?"* →
`search_plans({teamSize: 12, maxMonthlyBudget: 60})` → Growth, $49/month.
*"What would Growth cost per year for 3 years?"* →
`estimate_annual_cost({plan: "growth", years: 3})` → $588/year, $1,764 total.

Every tool validates its inputs (zod schemas + in-function checks), caps
string/array sizes, and returns JSON with `demoData: true`. A lookup miss
returns an MCP error result with a helpful reason; an empty search returns an
empty list with a next step for the model.

## TensorPass integration

- SDK: `@tensorpass/aiconnect` (`AiConnect`, `McpToolSource`,
  `runConversation`, `finalAnswer`), bundled with esbuild — see `src/main.js`.
- Site key: `SITE_KEY` at the top of `src/main.js`. It is a public key; get a
  free one at https://plan.tensorpass.app/sites for your domain. With the key,
  visitors without a wallet get free answers and Sign in with TensorPass.
  Without it, the page shows an honest notice and offers AI Wallet / OpenRouter.
- Tool approval: `runConversation` is given
  `approval: { policy: { rules: [{ tool: 'create_support_ticket', effect: 'ask' }] }, ask }`,
  so the visitor approves the exact ticket details before anything is written.
- Docs followed: https://tensorpass.app/docs/quickstart/javascript,
  https://tensorpass.app/docs/guides/mcp-tools,
  https://tensorpass.app/docs/quickstart/site-key

## Local development

```bash
npm install
npm run db:migrate:local   # create local D1 tables
npm run dev                # build frontend + wrangler dev (http://localhost:8787)
npm test                   # 30 unit + MCP-over-HTTP tests
```

Environment: no secrets are required. See `.env.example`. The TensorPass site
key is public and lives in `src/main.js`.

## Deployment (free)

Cloudflare Workers free allowance + D1 free allowance + `workers.dev` URL.
No paid services, no domain purchase.

```bash
npx wrangler login
npx wrangler d1 create nexaflow        # paste the printed database_id into wrangler.toml
npm run db:migrate:remote
npm run deploy
```

Then create the TensorPass site key for the deployed domain, put it in
`src/main.js`, and deploy once more.

## Testing

- `npm test` — 30 tests: tool unit tests (filters, cost math, help search,
  ticket creation + duplicate guard + validation) and MCP-over-HTTP tests
  (initialize, tools/list with annotations, tools/call, 405 on GET, health).
- Verified locally against `wrangler dev` with real D1: ticket row created
  and read back; page checked at 390/768/1024/1440 px with no horizontal
  overflow and no console errors. See `QA-REPORT.md` and `AUDIT-REPORT.md` (2026-12-28 audit + quality upgrade: mobile nav, no-JS fallbacks, chat live-region/focus discipline, OG metadata).

## Known limitations

- Live AI answers need a real site key plus a connected AI account
  (AI Wallet / TensorPass / OpenRouter); they cannot be exercised in CI.
- Plans, prices and help articles are illustrative demo data, not a real offer.
- Rate limiting is per-isolate in-memory (best effort on Workers); a
  production deployment would use Cloudflare rate-limiting rules.
- Tickets are stored but there is no admin inbox UI in this demo.
- The `workers.dev` domain cannot be listed in TensorPass Explore (shared
  host); a custom domain would be needed for that, and is out of scope here.

## Built by

Malik Muhammad Abdullah ([@abdulla1hmalik](https://github.com/abdulla1hmalik)),
Website & App Developer at Fixy.pk, Lahore, Pakistan.

AI models: Muse Spark 1.3 assisted with building this demo. Project
direction, accounts and final submission are the author's own.
