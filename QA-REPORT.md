# NexaFlow — QA report (2026-12-28, local verification)

Environment: Node 24, `wrangler dev` (workerd/miniflare) with local D1,
headless Chrome for layout/console checks. Nothing below is claimed without
having been run.

## Passed

- **Unit + MCP-over-HTTP tests: 30/30** (`npm test`)
  - search_plans filters (budget, team size, features), get_plan_details
    hit/miss, estimate_annual_cost math (Growth 3 years = $1,764), seats
    eligibility note, search_help_center hit/miss/limit, ticket creation with
    genuine `NF-XXXXXX` ID, duplicate guard (same email+subject <60s returns
    existing), validation failures (bad email, oversized fields, bad
    priority), honest failure when DB binding missing
  - MCP initialize, tools/list (5 tools, read-only vs write annotations),
    tools/call, GET /api/mcp → 405, GET /api/health
- **Live local worker (real HTTP + real local D1)**
  - `/api/health` OK with all 5 tool names; home/app.js/styles.css 200;
    unknown path → polished 404 page with 404 status; favicon 200
  - Real MCP calls: search_plans (team 12, $60 → Growth), estimate_annual_cost
    ($588/yr, $1,764/3yr), search_help_center, create_support_ticket →
    `NF-JRZBRM`, row verified in D1 via `wrangler d1 execute --local`;
    get_plan_details miss → helpful MCP error result
- **Browser checks (headless Chrome)**
  - Widths 390 / 768 / 1024 / 1440: no horizontal overflow at any width
  - Console + page errors: none
  - Assistant panel honest states render: "No AI wallet found", site-key
    notice, Sign in with OpenRouter button, welcome message, suggested chips,
    New chat reset
  - Showcase carousel next-arrow click works; FAQ accordion present;
    screenshots captured desktop + phone (hero, assistant, pricing, showcase)
- **Secrets scan**: no keys/passwords/tokens in source (only help-article
  text mentioning passwords). Site key is a clearly marked placeholder.

## Failed / fixed during QA

- Empty error bar visible in assistant panel (`hidden` overridden by CSS) —
  fixed with `[hidden]{display:none!important}`, re-screenshot verified.
- `node --test test/` did not discover tests — script fixed to glob pattern.

## Not yet tested (needs Abdullah's accounts — honest limitation)

- **Live AI answers end-to-end**: requires his TensorPass site key and a
  connected AI account (AI Wallet / TensorPass / OpenRouter). SDK wiring
  follows the official docs and type definitions; the final proof is
  OWNER-STEPS.md Step 6 on the deployed URL.
- Deployed workers.dev site, remote D1, and public GitHub repo — all wait on
  his Cloudflare/GitHub accounts (OWNER-STEPS.md). Nothing has been deployed
  or pushed.
- Approval-card flow with a real model call (code wired per SDK approval
  policy; exercised only when a model actually calls create_support_ticket).

## Known limitations

- Illustrative demo pricing/data, labelled everywhere.
- In-memory per-isolate rate limiting (best effort); production would use
  Cloudflare rate-limiting rules.
- No admin inbox UI for tickets; rows are in D1.
- workers.dev cannot be listed in TensorPass Explore (shared host).
- Frontend bundle ~488 KB minified (AI Connect SDK); acceptable for demo.
