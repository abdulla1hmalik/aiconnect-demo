# NexaFlow — TensorPass submission pack (draft, bheja nahi gaya)

## Project description
NexaFlow — AI Business Assistant is a working demonstration built with
TensorPass AI Connect. A visitor connects their own AI account (AI Wallet,
Sign in with TensorPass, or OpenRouter) and asks business questions in plain
language. The assistant answers from real business tools served over MCP —
searching subscription plans, comparing them, calculating annual costs,
searching help articles, and, only after explicit on-screen confirmation,
creating a support ticket in a real database and returning its ticket ID.
The site pays nothing per answer and holds no AI API key.

## Technical architecture summary
- Frontend: static site (HTML/CSS/JS) bundled with esbuild; official
  `@tensorpass/aiconnect` JavaScript client (`AiConnect`, `McpToolSource`,
  `runConversation`) with full connection-state handling and an approval card
  for the write tool.
- Backend: one Cloudflare Worker serving the site and the MCP endpoint
  (`/api/mcp`, stateless Streamable HTTP via the official MCP SDK), with
  rate limiting and request-size caps.
- Database: Cloudflare D1 (SQLite) storing support tickets; duplicate guard
  prevents double tickets.
- Hosting: Cloudflare Workers free allowance + D1 free allowance +
  workers.dev URL. No paid services.

## AI Connect features implemented
- Visitor's own AI account via AI Wallet / TensorPass / OpenRouter sign-in
- Site-key configuration (free answers for visitors without a wallet)
- MCP tools called by the visitor's model: `search_plans`,
  `get_plan_details`, `estimate_annual_cost`, `search_help_center`
  (read-only) and `create_support_ticket` (write, approval-gated)
- Streaming answers, tool-execution indicators, honest error states
- Same MCP server reachable by the TensorPass connector for Claude/ChatGPT

## Testing results
See QA-REPORT.md. Live AI answers require the site key + a connected AI
account, so that final check is done by Abdullah on the deployed URL before
sending (OWNER-STEPS.md, Step 6).

## Email draft to Ilan (placeholders bhar kar, Abdullah ki approval ke baad bhejein)

Subject: Re: TensorPass application — NexaFlow, a working AI Connect + MCP demo

Hi Ilan,

Thank you for shortlisting me. I engaged with the project and built a working
demonstration rather than a mockup:

- GitHub username: abdulla1hmalik
- Live demo: [DEMO LINK]
- Repository: [REPO LINK]
- I also starred the aiconnect repository.

NexaFlow is an AI business assistant built on AI Connect. Visitors connect
their own AI account and ask about subscription plans; the model calls real
tools from my MCP server (plan search, plan details, annual-cost estimation,
help-center search), and it can create a support ticket in a real database —
only after the visitor approves it on an on-screen confirmation card, which
returns a genuine ticket ID. It runs on Cloudflare Workers + D1 on free
allowances, with rate limiting and input validation on every tool. The
README documents the architecture, tools, setup and tests.

I am a Website & App Developer at Fixy.pk in Lahore, Pakistan — websites and
apps for small businesses, including WordPress/PHP, plus web design, social
media, Meta Ads, AI content and graphic design. I am available to join from
31 December 2026.

Happy to walk through the code or take a next step whenever you are ready.

Best regards,
Malik Muhammad Abdullah

AI models: Muse Spark 1.3 assisted with building this demo and drafting
this email. The project direction, accounts and final submission are my own.

## Demo walkthrough (60 seconds, for Ilan or a screen recording)
1. Open [DEMO LINK] — hero explains: assistant runs on the visitor's own AI account.
2. Scroll the showcase carousel: conversation, plan comparison, annual cost,
   help search, ticket creation.
3. In the assistant, connect an AI account (wallet / TensorPass / OpenRouter).
4. Ask: "Which plan fits a team of 12 with a $60 monthly budget?"
   → tool indicator `search_plans`, answer: Growth, $49/month.
5. Ask: "What would Growth cost per year for 3 years?"
   → `estimate_annual_cost`, answer: $588/year, $1,764 total.
6. Ask: "How do I reset my password?" → `search_help_center` answer.
7. Say: "I need help — my invoices are not syncing."
   → approval card shows exact ticket details; Approve → genuine ticket ID
   (NF-XXXXXX) stored in D1. Decline → nothing is written.
8. Pricing section + feature comparison; footer disclosure: illustrative demo data.
