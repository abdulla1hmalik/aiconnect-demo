import { AiConnect, McpToolSource, finalAnswer, runConversation } from '@tensorpass/aiconnect';
import {
  createIcons,
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Bot, Calculator, Check, ChevronDown,
  CircleCheck, Code, Copy, Eye, Info, KeyRound, LifeBuoy, LoaderCircle, LogOut,
  MessageCircle, MessagesSquare, PenLine, PlugZap, RotateCcw, Search, SendHorizontal,
  Server, ShieldCheck, Sparkles, Wallet, Wrench, X,
} from 'lucide';

// Get a free site key from https://plan.tensorpass.app/sites and replace the
// placeholder below. It is a public key (safe to ship in frontend code);
// free answers turn on once a real key is added.
const SITE_KEY = 'tpk_qKmEsWoMOQPVJ_un9DHHVPIM';
const SITE_KEY_CONFIGURED = !SITE_KEY.includes('YOUR_KEY_HERE');

const SYSTEM_PROMPT = [
  'You are the assistant for NexaFlow, a demonstration of TensorPass AI Connect.',
  'Always use the available tools for facts about plans, pricing, annual costs, help topics and support — never invent prices, features, seat limits or policies.',
  'All NexaFlow plans and prices are illustrative demo data; say so if a visitor asks whether they can buy.',
  'Before calling create_support_ticket, make sure you have the visitor\'s name, email and a clear description of the problem; ask for anything that is missing. Summarize the ticket briefly — an approval card will ask the visitor to confirm before anything is sent.',
  'Answer briefly and helpfully in plain text (no markdown tables), in the visitor\'s language.',
].join(' ');

// ── Icons (Lucide only, consistent 2px stroke) ───────────────────────
createIcons({
  icons: {
    ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Bot, Calculator, Check, ChevronDown,
    CircleCheck, Code, Copy, Eye, Info, KeyRound, LifeBuoy, LoaderCircle, LogOut,
    MessageCircle, MessagesSquare, PenLine, PlugZap, RotateCcw, Search, SendHorizontal,
    Server, ShieldCheck, Sparkles, Wallet, Wrench, X,
  },
  attrs: { 'stroke-width': 2 },
});

// Build a Lucide SVG from its icon node (for dynamically created UI).
function iconSvg(node, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', `lucide ${className}`);
  else svg.setAttribute('class', 'lucide');
  for (const [tag, attrs] of node) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    svg.append(el);
  }
  return svg;
}

// ── DOM ──────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const statusPill = $('statusPill');
const statusText = $('statusText');
const connectionActions = $('connectionActions');
const siteKeyNotice = $('siteKeyNotice');
const chatError = $('chatError');
const messagesEl = $('messages');
const activityEl = $('activity');
const approvalSlot = $('approvalSlot');
const chatForm = $('chatForm');
const chatInput = $('chatInput');
const sendBtn = $('sendBtn');
const resetBtn = $('resetBtn');
const statusPillMirror = $('statusPillMirror');
const statusTextMirror = $('statusTextMirror');
const toastEl = $('toast');
const chipButtons = [...document.querySelectorAll('.chip-question')];

$('year').textContent = String(new Date().getFullYear());

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Reveal-on-scroll (content stays visible if JS/observer is unavailable
// only after this runs — add the visible class as a fallback below).
const revealEls = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window && !reducedMotion) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
  );
  revealEls.forEach((el) => observer.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-visible'));
}

// Animated nav state: underline follows the section in view.
if ('IntersectionObserver' in window) {
  const navLinks = new Map(
    [...document.querySelectorAll('[data-nav]')].map((a) => [a.dataset.nav, a]),
  );
  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        navLinks.forEach((link, id) =>
          link.classList.toggle('is-active', id === entry.target.id),
        );
      }
    },
    { rootMargin: '-38% 0px -56% 0px' },
  );
  for (const id of navLinks.keys()) {
    const section = $(id);
    if (section) spy.observe(section);
  }
}

// ── Toast ────────────────────────────────────────────────────────────
let toastTimer = null;
function showToast(message) {
  toastEl.replaceChildren(iconSvg(CircleCheck), document.createTextNode(message));
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('is-show'));
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-show');
    window.setTimeout(() => { toastEl.hidden = true; }, reducedMotion ? 0 : 340);
  }, 2200);
}

// ── Sliders (showcase carousel + how-it-works steps) ────────────────
function initSlider(root) {
  const viewport = root.querySelector('.slider-viewport');
  const track = root.querySelector('.slider-track');
  const prevBtn = root.querySelector('.slider-prev');
  const nextBtn = root.querySelector('.slider-next');
  const dotsEl = root.querySelector('.slider-dots');
  const countEl = root.querySelector('.slider-count');
  const barEl = root.querySelector('.slider-bar');
  if (!viewport || !track) return;

  const name = root.dataset.sliderName || 'slide';
  const slides = [...track.children];
  let index = 0;

  const dots = slides.map((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'slider-dot';
    dot.setAttribute('aria-label', `Go to ${name} ${i + 1} of ${slides.length}`);
    dot.addEventListener('click', () => goTo(i));
    dotsEl.append(dot);
    return dot;
  });

  function goTo(next) {
    index = Math.max(0, Math.min(slides.length - 1, next));
    track.style.transform = `translateX(${-100 * index}%)`;
    slides.forEach((slide, i) =>
      slide.setAttribute('aria-hidden', i === index ? 'false' : 'true'),
    );
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === index);
      if (i === index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    countEl.textContent = `${index + 1} / ${slides.length}`;
    barEl.style.width = `${((index + 1) / slides.length) * 100}%`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === slides.length - 1;
  }

  prevBtn.addEventListener('click', () => goTo(index - 1));
  nextBtn.addEventListener('click', () => goTo(index + 1));

  viewport.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(index + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
    else if (event.key === 'Home') { event.preventDefault(); goTo(0); }
    else if (event.key === 'End') { event.preventDefault(); goTo(slides.length - 1); }
  });

  // Touch / pointer swipe (vertical page scroll stays untouched).
  let startX = null;
  let startY = null;
  viewport.addEventListener('pointerdown', (event) => {
    startX = event.clientX;
    startY = event.clientY;
  });
  viewport.addEventListener('pointerup', (event) => {
    if (startX === null) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    startX = startY = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      goTo(index + (dx < 0 ? 1 : -1));
    }
  });
  viewport.addEventListener('pointercancel', () => { startX = startY = null; });

  goTo(0);
}
document.querySelectorAll('[data-slider]').forEach(initSlider);

// ── FAQ accordion ────────────────────────────────────────────────────
(function initFaq() {
  const questions = [...document.querySelectorAll('.faq-q')];
  if (!questions.length) return;

  function setOpen(btn, open) {
    btn.setAttribute('aria-expanded', String(open));
    const item = btn.closest('.faq-item');
    item?.classList.toggle('is-open', open);
    const region = item?.querySelector('.faq-a');
    if (region) {
      if (open) region.removeAttribute('inert');
      else region.setAttribute('inert', '');
    }
  }
  // Closed answers start inert so they stay out of the accessibility tree.
  questions.forEach((btn) => setOpen(btn, false));

  questions.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      const willOpen = btn.getAttribute('aria-expanded') !== 'true';
      questions.forEach((other) => setOpen(other, false));
      if (willOpen) setOpen(btn, true);
    });
    btn.addEventListener('keydown', (event) => {
      let target = null;
      if (event.key === 'ArrowDown') target = questions[(i + 1) % questions.length];
      else if (event.key === 'ArrowUp') target = questions[(i - 1 + questions.length) % questions.length];
      else if (event.key === 'Home') target = questions[0];
      else if (event.key === 'End') target = questions[questions.length - 1];
      if (target) { event.preventDefault(); target.focus(); }
    });
  });
})();

// ── Safe text rendering (DOM nodes only — never innerHTML with
//    user or model text) ────────────────────────────────────────────
function renderText(el, text) {
  el.replaceChildren();
  const lines = String(text).split('\n');
  lines.forEach((line, i) => {
    if (i > 0) el.append(document.createElement('br'));
    el.append(document.createTextNode(line));
  });
}

function scrollMessages() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

// Copy-response button on assistant messages.
function attachCopyButton(wrap, textEl) {
  if (!wrap || wrap.querySelector('.msg-copy')) return;
  wrap.classList.add('has-copy');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'msg-copy';
  btn.setAttribute('aria-label', 'Copy response');
  btn.title = 'Copy response';
  btn.append(iconSvg(Copy));
  btn.addEventListener('click', async () => {
    const text = textEl.textContent.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.append(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast('Copied');
    } catch {
      showToast('Copy failed — select the text to copy it manually');
    }
  });
  wrap.append(btn);
}

function appendMessage(role, text) {
  const wrap = document.createElement('div');
  wrap.className = `msg msg-${role}`;
  const p = document.createElement('p');
  renderText(p, text);
  wrap.append(p);
  if (role === 'assistant') attachCopyButton(wrap, p);
  messagesEl.append(wrap);
  scrollMessages();
  return p;
}

// Welcome message shipped in the HTML gets a copy button too.
{
  const welcome = messagesEl.querySelector('.msg-assistant');
  if (welcome) attachCopyButton(welcome, welcome.querySelector('p'));
}

// Tool-execution indicator: spinner + tool name while running, then a
// result card — check, tool name, and a short summary of the real result.
const runningTools = [];
function appendToolLine(name) {
  const line = document.createElement('div');
  line.className = 'msg-tool';
  const head = document.createElement('span');
  head.className = 'msg-tool-head';
  const iconSlot = document.createElement('span');
  iconSlot.className = 'msg-tool-icon';
  iconSlot.append(iconSvg(LoaderCircle, 'spinner'));
  const label = document.createElement('span');
  label.textContent = `Running ${name}…`;
  head.append(iconSlot, label);
  const summary = document.createElement('p');
  summary.className = 'msg-tool-summary';
  summary.hidden = true;
  line.append(head, summary);
  messagesEl.append(line);
  scrollMessages();
  const entry = { name, line, iconSlot, label, summary };
  runningTools.push(entry);
  return entry;
}

// Short, honest summary of a tool result (the SDK hands us the result
// as a string, usually JSON). Anything unrecognised falls back to a
// trimmed snippet — never invented detail.
function summarizeToolResult(name, result) {
  let data = null;
  try {
    data = typeof result === 'string' ? JSON.parse(result) : result;
  } catch {
    data = null;
  }
  if (data && typeof data === 'object') {
    switch (name) {
      case 'search_plans': {
        const plans = Array.isArray(data.plans) ? data.plans : [];
        if (!plans.length) return 'No plans matched those filters.';
        const list = plans
          .map((p) => `${p.name} $${p.monthlyPriceUsd}/mo`)
          .join(' · ');
        return `${plans.length} plan${plans.length === 1 ? '' : 's'} matched: ${list}`;
      }
      case 'get_plan_details': {
        const p = data.plan;
        if (p) return `${p.name} — $${p.monthlyPriceUsd}/mo, ${String(p.seatLimitLabel || '').toLowerCase()}.`;
        break;
      }
      case 'estimate_annual_cost': {
        if (data.annualCostUsd != null) {
          const years = data.years || 1;
          return `${data.plan}: $${data.annualCostUsd}/year` +
            (years > 1 ? ` · $${data.totalCostUsd} over ${years} years.` : '.');
        }
        break;
      }
      case 'search_help_center': {
        const articles = Array.isArray(data.articles) ? data.articles : [];
        if (!articles.length) return 'No help article matched that search.';
        return `${articles.length} article${articles.length === 1 ? '' : 's'} found — top match: “${articles[0].title}”.`;
      }
      case 'create_support_ticket': {
        const id = data.ticketId || data.id;
        if (id) {
          return `Ticket ${id} · ${data.status || 'open'}` +
            (data.duplicate ? ' (already created a moment ago — no duplicate sent).' : '.');
        }
        break;
      }
      default:
        break;
    }
    if (typeof data.note === 'string' && data.note) return data.note;
  }
  const text = String(result ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'Result received.';
  return text.length > 140 ? `${text.slice(0, 140)}…` : text;
}

function finishToolLine(name, outcome = 'finished', result = null) {
  const i = runningTools.map((t) => t.name).lastIndexOf(name);
  if (i === -1) return;
  const [entry] = runningTools.splice(i, 1);
  entry.line.classList.add('is-done');
  entry.iconSlot.replaceChildren(iconSvg(outcome === 'finished' ? CircleCheck : Info));
  entry.label.textContent = `${name} · ${outcome}`;
  if (outcome === 'finished' && result != null) {
    entry.summary.textContent = summarizeToolResult(name, result);
    entry.summary.hidden = false;
  }
  scrollMessages();
}

function finishAllToolLines(outcome) {
  while (runningTools.length) finishToolLine(runningTools[0].name, outcome);
}

// Typing indicator while awaiting the first token.
let typingEl = null;
function showTyping() {
  hideTyping();
  typingEl = document.createElement('div');
  typingEl.className = 'msg msg-assistant typing';
  typingEl.setAttribute('aria-hidden', 'true');
  typingEl.append(
    document.createElement('span'),
    document.createElement('span'),
    document.createElement('span'),
  );
  messagesEl.append(typingEl);
  scrollMessages();
}
function keepTypingLast() {
  if (typingEl) {
    messagesEl.append(typingEl);
    scrollMessages();
  }
}
function hideTyping() {
  typingEl?.remove();
  typingEl = null;
}

function showError(message) {
  if (!message) {
    chatError.hidden = true;
    chatError.textContent = '';
    return;
  }
  chatError.textContent = message;
  chatError.hidden = false;
}

function setActivity(text) {
  activityEl.textContent = text || '';
}

// ── Client ───────────────────────────────────────────────────────────
let client = null;
try {
  client = new AiConnect(SITE_KEY_CONFIGURED ? { siteKey: SITE_KEY } : {});
} catch (err) {
  showError(`Could not start the AI connection: ${err?.message || err}`);
}

if (!SITE_KEY_CONFIGURED) {
  siteKeyNotice.textContent =
    'Demo site key not configured yet — connect AI Wallet or sign in with OpenRouter; free answers turn on once the site key is added.';
  siteKeyNotice.hidden = false;
}

const tools = new McpToolSource('/api/mcp', 'NexaFlow');
const newConversationId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `nexaflow-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
let conversationId = newConversationId();

const WELCOME_TEXT =
  'Hi — I can compare NexaFlow plans for your team size and budget, work out true annual costs, answer help questions, and prepare a support ticket for your approval. Connect your AI account above, then ask me anything.';

let transcript = [{ role: 'system', content: SYSTEM_PROMPT }];
let busy = false;

function isConnected() {
  return client?.state?.status === 'connected';
}

// Button with optional Lucide icon and a loading state. The click
// handler receives the button so it can show progress; the returned
// restore function puts the button back (state changes re-render
// the connection actions anyway).
function makeButton(label, className, onClick, { icon = null, loadingLabel = null } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  const paint = (text, iconNode, spinning = false) => {
    btn.replaceChildren();
    if (iconNode) btn.append(iconSvg(iconNode, spinning ? 'spinner' : ''));
    btn.append(document.createTextNode(text));
  };
  paint(label, icon);
  btn.addEventListener('click', () => {
    let restore = () => {};
    if (loadingLabel) {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      paint(loadingLabel, LoaderCircle, true);
      restore = () => {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        paint(label, icon);
      };
    }
    onClick(restore);
  });
  return btn;
}

function signInButtons() {
  const accounts = client?.webAccounts ?? [];
  return accounts.map((account) =>
    makeButton(
      account === 'tensorpass' ? 'Sign in with TensorPass' : 'Sign in with OpenRouter',
      'btn btn-ghost',
      (restore) => {
        showError('');
        // Must stay inside the click handler so the sign-in window opens.
        Promise.resolve(client.signIn(account))
          .catch((err) => showError(`Sign-in failed: ${err?.message || err}`))
          .finally(restore);
      },
      { icon: KeyRound, loadingLabel: 'Signing in…' },
    ),
  );
}

function connectButton(label) {
  return makeButton(
    label,
    'btn btn-primary',
    (restore) => {
      showError('');
      Promise.resolve(client.connect())
        .catch((err) => showError(`Connection failed: ${err?.message || err}`))
        .finally(restore);
    },
    { icon: Wallet, loadingLabel: 'Connecting…' },
  );
}

function render(state) {
  if (!state) return;
  statusPill.dataset.state = state.status;
  connectionActions.replaceChildren();

  switch (state.status) {
    case 'checking':
      statusText.textContent = 'Checking for your AI account…';
      break;

    case 'noWallet': {
      statusText.textContent = 'No AI wallet found — sign in to chat';
      const buttons = signInButtons();
      if (buttons.length) {
        connectionActions.append(...buttons);
      } else {
        const note = document.createElement('span');
        note.className = 'connection-note';
        note.textContent = 'Install an AI wallet, then reload this page to connect.';
        connectionActions.append(note);
      }
      if (state.signInFailure?.message) showError(state.signInFailure.message);
      break;
    }

    case 'disconnected': {
      statusText.textContent = 'Not connected';
      connectionActions.append(connectButton('Connect AI Wallet'), ...signInButtons());
      break;
    }

    case 'connecting':
      statusText.textContent = 'Connecting to your AI wallet…';
      break;

    case 'signingIn':
      statusText.textContent =
        state.account === 'tensorpass'
          ? 'Signing in with TensorPass…'
          : 'Signing in with OpenRouter…';
      break;

    case 'connected': {
      const parts = ['Connected'];
      if (state.providerName) parts.push(state.providerName);
      if (state.model) parts.push(state.model);
      statusText.textContent = parts.join(' · ');
      if (state.account) {
        connectionActions.append(
          makeButton(
            'Sign out',
            'btn btn-ghost',
            (restore) => {
              Promise.resolve(client.signOut())
                .catch((err) => showError(`Sign-out failed: ${err?.message || err}`))
                .finally(restore);
            },
            { icon: LogOut, loadingLabel: 'Signing out…' },
          ),
        );
      } else {
        connectionActions.append(
          makeButton(
            'Disconnect',
            'btn btn-ghost',
            (restore) => {
              Promise.resolve(client.disconnect())
                .catch((err) => showError(`Disconnect failed: ${err?.message || err}`))
                .finally(restore);
            },
            { icon: LogOut, loadingLabel: 'Disconnecting…' },
          ),
        );
      }
      break;
    }

    case 'error': {
      statusText.textContent = 'Connection error';
      showError(state.message || 'Something went wrong while connecting. Please try again.');
      connectionActions.append(connectButton('Try connecting again'), ...signInButtons());
      break;
    }

    default:
      statusText.textContent = 'Not connected';
  }

  // The integration section mirrors the same live connection state.
  if (statusPillMirror && statusTextMirror) {
    statusPillMirror.dataset.state = statusPill.dataset.state;
    statusTextMirror.textContent = statusText.textContent;
  }
}

if (client) {
  render(client.state); // render once first, then subscribe
  client.subscribe(render);
} else {
  statusPill.dataset.state = 'error';
  statusText.textContent = 'Connection unavailable';
  if (statusPillMirror && statusTextMirror) {
    statusPillMirror.dataset.state = 'error';
    statusTextMirror.textContent = 'Connection unavailable';
  }
}

// ── Approval card (create_support_ticket) ────────────────────────────
function askApproval(request) {
  return new Promise((resolve) => {
    const call = request?.call ?? {};
    const args = call.arguments ?? {};

    const card = document.createElement('div');
    card.className = 'approval-card';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', 'Approve support ticket');

    const heading = document.createElement('h3');
    heading.tabIndex = -1;
    heading.append(
      iconSvg(ShieldCheck),
      document.createTextNode('Approve this support ticket?'),
    );

    const intro = document.createElement('p');
    intro.textContent =
      'The assistant wants to run create_support_ticket with the details below. Nothing is sent until you approve.';

    const details = document.createElement('dl');
    details.className = 'approval-details';
    const entries = Object.entries(args);
    if (entries.length === 0) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = 'Details';
      const dd = document.createElement('dd');
      dd.textContent = '(none provided)';
      row.append(dt, dd);
      details.append(row);
    }
    for (const [key, value] of entries) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = key.replace(/[_-]+/g, ' ');
      const dd = document.createElement('dd');
      dd.textContent =
        value !== null && typeof value === 'object'
          ? JSON.stringify(value, null, 2)
          : String(value);
      row.append(dt, dd);
      details.append(row);
    }

    const actions = document.createElement('div');
    actions.className = 'approval-actions';

    let settled = false;
    const settle = (answer) => {
      if (settled) return;
      settled = true;
      card.remove();
      chatInput.focus({ preventScroll: true });
      setActivity(
        answer === 'approve'
          ? 'Ticket approved — sending…'
          : 'Ticket declined — nothing was sent.',
      );
      resolve(answer);
    };

    const approveBtn = makeButton('Approve & send ticket', 'btn btn-approve', () =>
      settle('approve'),
    { icon: Check });
    const declineBtn = makeButton('Decline', 'btn btn-decline', () => settle('decline'),
    { icon: X });
    actions.append(approveBtn, declineBtn);

    card.append(heading, intro, details, actions);
    approvalSlot.replaceChildren(card);
    setActivity('Waiting for your approval…');
    card.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    heading.focus({ preventScroll: true });

    if (request?.signal) {
      if (request.signal.aborted) settle('decline');
      else request.signal.addEventListener('abort', () => settle('decline'), { once: true });
    }
  });
}

// ── Chat ─────────────────────────────────────────────────────────────
function setBusy(value) {
  busy = value;
  sendBtn.disabled = value;
  if (value) {
    sendBtn.setAttribute('aria-busy', 'true');
    sendBtn.replaceChildren(
      iconSvg(LoaderCircle, 'spinner'),
      document.createTextNode('Working…'),
    );
  } else {
    sendBtn.removeAttribute('aria-busy');
    const label = document.createElement('span');
    label.textContent = 'Send';
    sendBtn.replaceChildren(label, iconSvg(SendHorizontal));
  }
  chipButtons.forEach((chip) => {
    chip.disabled = value;
  });
  if (resetBtn) resetBtn.disabled = value;
}

// Conversation reset: clears the transcript and messages, starts a
// fresh conversation id, and restores the welcome message.
if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    if (busy) return;
    transcript = [{ role: 'system', content: SYSTEM_PROMPT }];
    conversationId = newConversationId();
    runningTools.length = 0;
    hideTyping();
    approvalSlot.replaceChildren();
    setActivity('');
    showError('');
    messagesEl.replaceChildren();
    appendMessage('assistant', WELCOME_TEXT);
    chatInput.focus({ preventScroll: true });
    showToast('New conversation started');
  });
}

// Error bubble with a Retry button that resends the last question.
function appendErrorWithRetry(message, retryText) {
  const wrap = document.createElement('div');
  wrap.className = 'msg msg-error';
  const p = document.createElement('p');
  renderText(p, message);
  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn-retry';
  retryBtn.append(iconSvg(RotateCcw), document.createTextNode('Retry'));
  retryBtn.addEventListener('click', () => {
    if (busy) return;
    wrap.remove();
    send(retryText, { echo: false });
  });
  wrap.append(p, retryBtn);
  messagesEl.append(wrap);
  scrollMessages();
}

async function send(rawText, { echo = true } = {}) {
  const text = String(rawText ?? '').trim();
  if (!text || busy) return;

  if (!isConnected()) {
    chatInput.value = text;
    showError(
      'Connect your AI account first — your question is saved in the box below, ready to send.',
    );
    connectionActions.querySelector('button')?.focus({ preventScroll: false });
    return;
  }

  showError('');
  if (echo) appendMessage('user', text);
  chatInput.value = '';
  setBusy(true);
  setActivity('Thinking…');
  showTyping();

  const asked = { role: 'user', content: text };
  let streamed = '';
  let streamEl = null;

  try {
    const added = await runConversation({
      session: client.state.session,
      tools,
      messages: [...transcript, asked],
      conversationId,
      onText: (delta) => {
        streamed += delta;
        hideTyping();
        if (!streamEl) streamEl = appendMessage('assistant', '');
        renderText(streamEl, streamed);
        scrollMessages();
      },
      onToolCall: (call) => {
        setActivity(`Running ${call.name}…`);
        appendToolLine(call.name);
        keepTypingLast();
      },
      onToolResult: (call, result) => {
        setActivity(`Finished ${call.name}`);
        finishToolLine(call.name, 'finished', result);
      },
      approval: {
        policy: { rules: [{ tool: 'create_support_ticket', effect: 'ask' }] },
        ask: askApproval,
      },
    });

    transcript = [...transcript, asked, ...added];
    const answer = finalAnswer(added)?.content?.trim();
    if (answer) {
      if (streamEl) renderText(streamEl, answer);
      else appendMessage('assistant', answer);
    } else if (!streamed.trim()) {
      if (streamEl) streamEl.closest('.msg')?.remove();
      appendMessage(
        'assistant',
        'The assistant finished without a text answer. Please try asking again.',
      );
    }
    finishAllToolLines('finished');
    setActivity('');
    const announcer = document.getElementById('chatAnnouncer');
    if (announcer) {
      const finalText = (answer || streamed || '').trim();
      announcer.textContent = finalText
        ? `Assistant replied: ${finalText.slice(0, 280)}`
        : 'Assistant finished replying.';
    }
  } catch (err) {
    if (streamEl && !streamed.trim()) streamEl.closest('.msg')?.remove();
    finishAllToolLines('stopped');
    appendErrorWithRetry(
      `Something went wrong: ${err?.message || err}. Your question was not answered — please try again.`,
      text,
    );
    setActivity('');
  } finally {
    hideTyping();
    setBusy(false);
    // Only pull focus back if the user is already in the chat area.
    const active = document.activeElement;
    if (!active || active === document.body || active.closest?.('.chat-shell')) {
      chatInput.focus({ preventScroll: true });
    }
  }
}

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  send(chatInput.value);
});

chatInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    send(chatInput.value);
  }
});

// Suggested questions: send immediately when connected, otherwise
// prefill so the question is ready the moment they connect.
chipButtons.forEach((chip) => {
  chip.addEventListener('click', () => {
    const question = chip.dataset.question || chip.textContent.trim();
    if (isConnected()) send(question);
    else {
      chatInput.value = question;
      showError(
        'Connect your AI account first — your question is saved in the box below, ready to send.',
      );
      connectionActions.querySelector('button')?.focus({ preventScroll: false });
    }
  });
});

// Pricing "Ask AI about …" buttons: scroll to the assistant and prefill.
document.querySelectorAll('[data-ask]').forEach((btn) => {
  btn.addEventListener('click', () => {
    chatInput.value = btn.dataset.ask;
    document.getElementById('assistant').scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
    window.setTimeout(() => chatInput.focus({ preventScroll: true }), reducedMotion ? 0 : 550);
  });
});
