# NexaFlow — Audit & Quality Upgrade Report (2026-12-28)

Scope: live site https://nexaflow.malikabdullah8405.workers.dev + local source.
Method: headless Chrome at 390/768/1024/1440 (live + local), scripted interactions,
curl checks, full code review. Backup of pre-audit `public/` + `src/` in
`backup-pre-audit/`. TensorPass SDK/MCP logic untouched except verification.
Site-key placeholder state is expected (key pending), not counted as a bug.

## Problems found

### Critical
1. **Content invisible if `app.js` failed.** `.reveal {opacity:0}` was only undone by
   JS, and the reveal code shares one bundle with the AI SDK imports — one SDK
   failure would blank most sections. `<noscript>` covered no-JS only.

### Major
2. **No mobile navigation (≤900px).** All six nav links `display:none`, no menu
   button; section nav only via footer on a ~13.5k px page.
3. **FAQ answers exposed to screen readers while closed** (grid-rows collapse,
   no `inert`/`hidden`, contradicting `aria-expanded="false"`).
4. **Chat over-announcement:** streaming deltas + activity + status pill all in
   live regions; partial answers announced repeatedly.
5. **Focus stolen/lost:** approval card removal dropped focus to `<body>`;
   `send()` always refocused the textarea even from chips/pricing buttons.
6. **No-JS carousel/FAQ unreachable:** slides clipped in overflow track, FAQ
   collapsed behind dead buttons.
7. **"Most popular" invented claim** on a demo with no customers; softer claims
   "connected in one click", "Get support fast".
8. **Missing OG/canonical:** no `og:url`, `og:image`, Twitter image; shared link
   rendered bare.
9. **Hero floating cards obscured preview text** (title at 390px, input
   placeholder + caption at desktop); hero had a duplicate proof row.

### Minor
10. Slider dots 9px tap targets (WCAG 2.5.8 AA wants ≥24px).
11. `aria-label` on plain `<div>`s (ignored without role); skip-link target not
    focusable.
12. `backdrop-filter` blur on every glass card = scroll-paint cost on low-end phones.
13. No security/cache headers on static assets; `/favicon.ico` 404; `app.js`
    487 KB (146 KB gzip) gates marketing interactivity. (Noted, not changed —
    see Remaining.)

### Verified good (evidence, not assumed)
Zero console/page errors at all widths; zero failed requests; no horizontal
overflow anywhere; all anchors resolve with correct sticky offset; both
carousels (arrows/dots/keyboard/end-states), FAQ exclusivity, chips, pricing
buttons, reset all work; prices $19/$49/$99 consistent across hero, showcase,
pricing, comparison, FAQ, README and `src/data.js`; no fake
testimonials/stats/logos; contrast AAA for body text; `/api/mcp` tools/list
returns all 5 tools with schemas; GET → 405; branded 404.

## Improvements implemented
- **JS-gated reveal:** inline `js` class on `<html>`; content visible by
  default, animation only when JS runs. No-JS fallbacks: stacked slides,
  open FAQ, hidden slider controls.
- **Mobile nav:** horizontally scrollable link row under brand/CTA (≤900px),
  anchor scroll-margin adjusted for the taller header.
- **FAQ `inert`** toggled with open state; closed answers leave the a11y tree.
- **Chat live-region discipline:** message log `aria-live="off"`, activity
  visual-only, one polite announcement of the final answer via sr-only status.
- **Focus discipline:** focus returns to chat input after approval settles;
  send-completion refocus only when focus is already in the chat.
- **Honest copy:** "Most popular" → "Recommended for most teams";
  "Get support fast" → "Support, with your approval"; dropped "in one click".
- **SEO/OG:** canonical, `og:url`, `og:image` (new `public/og-image.png`,
  1200×630 from the real hero), Twitter `summary_large_image` + title/desc/image.
- **Hero restraint:** removed duplicate proof note and one floating card
  (3 → 2); remaining cards repositioned so no preview text is covered;
  preview caption right-aligned clear of the approval card.
- **Tap targets:** slider dots 24px hit area (visual dot unchanged).
- **A11y details:** `role="group"` on labelled containers; skip-link target
  `tabindex="-1"`.
- **Mobile perf:** glass `backdrop-filter` disabled ≤640px.
- Screenshots refreshed (hero/showcase/assistant/pricing × desktop/phone).

## Test results (actually run, after changes)
- `npm run build` ✔; `npm test` **30/30 pass** (includes all 5 MCP tools).
- Headless Chrome local at 390/768/1024/1440: **zero console/page errors, zero
  horizontal overflow** at every width; nav visible at all widths; dot height
  24px; FAQ inert when closed and removed on open; carousel dot-click → "3 / 5";
  0 unreplaced Lucide icons.
- No-JS (JS disabled, 390px): reveal opacity 1, slide 2 visible stacked,
  FAQ answer expanded (257px).
- Live MCP verified pre-change via curl (tools/list = 5 tools); integration
  code untouched by this upgrade.

## Remaining / not changed (honest list)
- **Site key still placeholder** — Abdullah's TensorPass email code pending;
  live AI answers + approval flow not yet end-to-end proven. Highest priority.
- `app.js` bundle split (marketing vs SDK lazy-load) not done: real perf win
  but touches integration loading; deferred deliberately, content-visibility
  risk already fixed by JS-gating.
- Static-asset security/cache headers and `/favicon.ico`: would need worker
  routing changes; noted for a later pass.
- Touch swipe, Safari/Firefox, real-device behavior: not tested.
