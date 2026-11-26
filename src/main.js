// Laris UI wiring: dashboard, ledger CRUD, AI buttons, chat.
// All Firebase work is delegated to ai.js; all numbers are local (store.js).

import {
  loadTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  resetToSeed,
  summarize,
  ledgerSummaryText,
  dailyTradingNets,
  formatIDR,
  INCOME_CATEGORIES,
  EXPENSE_CATEGORIES,
  STARTING_CAPITAL,
} from "./store.js";
import { barChart, donutChart } from "./charts.js";
import { isFirebaseConfigured } from "./firebase-config.js";
import {
  probeOnDevice,
  categorizeTransaction,
  getWeeklyInsights,
  askLaris,
  badgeForInferenceSource,
  NOT_CONFIGURED_MSG,
} from "./ai.js";

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Minimal Markdown rendering for AI answers: the model returns Markdown
// (**bold**, "* " bullets), and the app used to show it as plain text, so
// raw "**" markers were visible in answers (B-7). Escape HTML first, then
// render bold + bullets + line breaks. Deliberately not a full parser.
function mdLite(text) {
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^(\s*)\* /gm, "$1• ")
    .replace(/\n/g, "<br>");
}

let transactions = loadTransactions();
let editingId = null;

const CONFIGURED = isFirebaseConfigured();

// --- AI badge ---------------------------------------------------------------
function badgeHtml(source) {
  const b = badgeForInferenceSource(source);
  return `<span class="ai-badge ${b.kind}" data-testid="ai-badge">${esc(b.label)}</span>`;
}

// --- Hybrid status line ------------------------------------------------------
async function initHybridStatus() {
  const el = $("hybrid-status");
  try {
    const status = await probeOnDevice();
    const messages = {
      available:
        "On-device AI: available — free-text entries will run on-device (Gemini Nano) when possible.",
      downloading:
        "On-device AI: downloading — the on-device model is still downloading; cloud fallback will be used meanwhile.",
      downloadable:
        "On-device AI: downloadable — the on-device model can be downloaded; cloud fallback will be used until then.",
      unavailable:
        "On-device AI: not available on this device — cloud fallback will be used.",
      "not-present":
        "On-device AI: not available on this device — cloud fallback will be used.",
      unknown:
        "On-device AI: status unknown on this device — cloud fallback will be used if needed.",
    };
    el.textContent = messages[status] || messages.unknown;
  } catch {
    el.textContent =
      "On-device AI: status unknown on this device — cloud fallback will be used if needed.";
  }
}

// --- Config state ------------------------------------------------------------
function initConfigState() {
  if (CONFIGURED) return;
  $("config-notice").hidden = false;
  for (const id of ["categorize-btn", "insights-btn", "ask-btn"]) {
    const btn = $(id);
    btn.disabled = true;
    btn.title = NOT_CONFIGURED_MSG;
  }
  $("add-text-input").disabled = true;
  $("add-text-input").title = NOT_CONFIGURED_MSG;
  $("ask-input").disabled = true;
  $("ask-input").title = NOT_CONFIGURED_MSG;
  $("ai-status").textContent =
    "AI entry is disabled: " + NOT_CONFIGURED_MSG + ". Use the manual form below.";
}

// --- Dashboard ---------------------------------------------------------------
function renderDashboard() {
  const s = summarize(transactions);
  $("stat-today-income").textContent = formatIDR(s.today.income);
  $("stat-today-expense").textContent = formatIDR(s.today.expense);
  $("stat-today-profit").textContent = formatIDR(s.today.profit);
  $("stat-week-profit").textContent = formatIDR(s.week.profit);
  $("stat-week-detail").textContent = `in ${formatIDR(s.week.income)} · out ${formatIDR(s.week.expense)}`;
  $("stat-month-profit").textContent = formatIDR(s.month.profit);
  $("stat-month-detail").textContent = `in ${formatIDR(s.month.income)} · out ${formatIDR(s.month.expense)}`;
  // Monthly household bills (computed from the ledger): the household
  // total includes the contingency reserve; daily trading fuel and
  // monthly household fuel are shown as two separate totals.
  $("month-note").textContent =
    `This month so far: household expenses ${formatIDR(s.monthHousehold.expense)} (incl. ${formatIDR(s.monthHousehold.reserve)} contingency reserve) · trading fuel ${formatIDR(s.monthFuel.trading)} vs household fuel ${formatIDR(s.monthFuel.household)}.`;
  $("stat-capital").textContent = formatIDR(s.startingCapital);
  // Daily trading net (computed from the ledger) is 1.6–2.6x the revolving
  // capital; the 5-trading-day net is 11.0x. Keep both framings explicit
  // so the weekly multiple is never mistaken for the daily one.
  const nets = dailyTradingNets(transactions);
  $("capital-note").textContent =
    nets.days > 0
      ? `A day's trading net (${formatIDR(nets.min)}–${formatIDR(nets.max)}) is ${(nets.min / s.startingCapital).toFixed(1)}–${(nets.max / s.startingCapital).toFixed(1)}× your revolving capital of ${formatIDR(s.startingCapital)}. This week's net so far: ${formatIDR(s.week.profit)} (${(s.week.profit / s.startingCapital).toFixed(1)}× capital).`
      : `Revolving capital: ${formatIDR(s.startingCapital)}.`;
  $("chart-top-items").innerHTML = barChart(
    s.topItems.map((i) => ({ label: i.item, value: i.amount })),
    (v) => formatIDR(v)
  );
  $("chart-top-expenses").innerHTML = donutChart(
    s.topExpenseCats.map((c) => ({ label: c.category, value: c.amount })),
    (v) => formatIDR(v),
    // The donut shows the top 5 categories; pass the true month expense
    // total so its centre number and percentages are of all expenses (B-2).
    s.month.expense
  );
}

// --- Ledger list ---------------------------------------------------------------
function renderLedger() {
  const list = $("ledger-list");
  const sorted = [...transactions].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  if (!sorted.length) {
    list.innerHTML = `<li class="empty">No transactions yet. Add your first sale above.</li>`;
    return;
  }
  list.innerHTML = sorted
    .map((t) => {
      const d = new Date(t.createdAt);
      const when = d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });
      const time = d.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      });
      return `<li class="ledger-row ${t.kind}">
        <div class="ledger-main">
          <strong>${esc(t.item)}</strong>
          <span class="ledger-meta">${esc(t.category)} · ${t.qty} × ${formatIDR(t.unitPrice)}</span>
          <span class="ledger-meta">${when} ${time}</span>
        </div>
        <div class="ledger-side">
          <strong class="ledger-amount ${t.kind}">${t.kind === "income" ? "+" : "−"}${formatIDR(t.amount)}</strong>
          <span class="ledger-actions">
            <button type="button" data-edit="${t.id}">Edit</button>
            <button type="button" data-delete="${t.id}">Delete</button>
          </span>
        </div>
      </li>`;
    })
    .join("");
  list.querySelectorAll("[data-edit]").forEach((b) =>
    b.addEventListener("click", () => startEdit(b.dataset.edit))
  );
  list.querySelectorAll("[data-delete]").forEach((b) =>
    b.addEventListener("click", () => {
      if (confirm("Delete this transaction?")) {
        deleteTransaction(b.dataset.delete);
        transactions = loadTransactions();
        renderAll();
      }
    })
  );
}

function renderAll() {
  renderDashboard();
  renderLedger();
}

// --- Quick form ---------------------------------------------------------------
function fillCategoryOptions(kind) {
  const cats = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  $("qf-category").innerHTML = cats.map((c) => `<option>${esc(c)}</option>`).join("");
}

function startEdit(id) {
  const t = transactions.find((x) => x.id === id);
  if (!t) return;
  editingId = id;
  $("qf-kind").value = t.kind;
  fillCategoryOptions(t.kind);
  $("qf-item").value = t.item;
  $("qf-category").value = t.category;
  $("qf-qty").value = t.qty;
  $("qf-price").value = t.unitPrice;
  $("qf-submit").textContent = "Save changes";
  $("qf-cancel-edit").hidden = false;
  $("qf-status").textContent = `Editing: ${t.item}. Save to apply, or cancel.`;
  $("quick-form").scrollIntoView({ behavior: "smooth", block: "center" });
  $("qf-item").focus();
}

function cancelEdit() {
  editingId = null;
  $("quick-form").reset();
  fillCategoryOptions($("qf-kind").value);
  $("qf-submit").textContent = "Save transaction";
  $("qf-cancel-edit").hidden = true;
  $("qf-status").textContent = "";
}

function initQuickForm() {
  fillCategoryOptions("income");
  $("qf-kind").addEventListener("change", (e) => fillCategoryOptions(e.target.value));
  $("qf-cancel-edit").addEventListener("click", cancelEdit);
  $("quick-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const kind = $("qf-kind").value;
    const item = $("qf-item").value.trim();
    const category = $("qf-category").value;
    const qty = Math.max(1, Math.round(Number($("qf-qty").value) || 1));
    const unitPrice = Math.max(0, Number($("qf-price").value) || 0);
    if (!item) {
      $("qf-status").textContent = "Please enter an item name.";
      return;
    }
    const wasEditing = Boolean(editingId);
    if (editingId) {
      updateTransaction(editingId, { kind, item, category, qty, unitPrice });
    } else {
      addTransaction({ kind, item, category, qty, unitPrice });
    }
    transactions = loadTransactions();
    cancelEdit();
    renderAll();
    // Set the confirmation AFTER cancelEdit(): cancelEdit clears qf-status,
    // so setting it before (the old code) left the user with no feedback
    // after a successful save (B-5, found while verifying B-4).
    $("qf-status").textContent = wasEditing
      ? "Transaction updated."
      : `Saved: ${item} — ${formatIDR(qty * unitPrice)}.`;
  });
}

// --- Free-text AI entry ---------------------------------------------------------
let pendingAiEntry = null;

function initAiEntry() {
  const btn = $("categorize-btn");
  const input = $("add-text-input");
  const status = $("ai-status");
  const preview = $("ai-preview");

  btn.addEventListener("click", async () => {
    const text = input.value.trim();
    if (!text) {
      status.textContent = "Type a transaction first, e.g. “sold 10 packs coffee at 5000 each”.";
      return;
    }
    btn.disabled = true;
    preview.hidden = true;
    pendingAiEntry = null;
    status.textContent = "Preparing the on-device model… (first use may download it)";
    try {
      const { entry, inferenceSource } = await categorizeTransaction(text, (p) => {
        status.textContent = `Preparing the on-device model… ${Math.round(p * 100)}%`;
      });
      pendingAiEntry = entry;
      status.textContent = "AI understood it as below — check it, then confirm.";
      preview.innerHTML = `
        <div class="preview-line">
          ${badgeHtml(inferenceSource)}
          <span class="preview-kind ${entry.kind}">${entry.kind === "income" ? "Income" : "Expense"}</span>
        </div>
        <p class="preview-text"><strong>${esc(entry.item)}</strong> — ${esc(entry.category)}<br>
        ${entry.qty} × ${formatIDR(entry.unitPrice)} = <strong>${formatIDR(entry.amount)}</strong></p>
        <div class="row">
          <button type="button" id="ai-confirm">Confirm &amp; save</button>
          <button type="button" id="ai-discard">Discard</button>
        </div>`;
      preview.hidden = false;
      $("ai-confirm").addEventListener("click", () => {
        addTransaction(pendingAiEntry);
        transactions = loadTransactions();
        pendingAiEntry = null;
        input.value = "";
        preview.hidden = true;
        status.textContent = "Saved to your ledger.";
        renderAll();
      });
      $("ai-discard").addEventListener("click", () => {
        pendingAiEntry = null;
        preview.hidden = true;
        status.textContent = "Discarded. Nothing was saved.";
      });
    } catch (err) {
      console.error("[Laris] categorize failed:", err);
      status.textContent = `Could not parse that with AI: ${err.message}. Please use the manual form below.`;
    } finally {
      btn.disabled = false;
    }
  });
}

// --- Weekly insights (cloud) ------------------------------------------------------
function initInsights() {
  const btn = $("insights-btn");
  const out = $("insights-out");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    out.innerHTML = `<p class="hint">Asking Gemini Flash for weekly insights…</p>`;
    try {
      const { text, inferenceSource } = await getWeeklyInsights(
        ledgerSummaryText(transactions)
      );
      out.innerHTML = `${badgeHtml(inferenceSource)}<div class="ai-text">${mdLite(text)}</div>`;
    } catch (err) {
      console.error("[Laris] insights failed:", err);
      out.innerHTML = `<p class="error">Could not get insights: ${esc(err.message)}</p>`;
    } finally {
      btn.disabled = false;
    }
  });
}

// --- Ask Laris chat (cloud) ---------------------------------------------------------
function initChat() {
  const btn = $("ask-btn");
  const input = $("ask-input");
  const log = $("chat-log");

  async function send() {
    const q = input.value.trim();
    if (!q) return;
    btn.disabled = true;
    input.value = "";
    log.insertAdjacentHTML(
      "beforeend",
      `<div class="chat-msg user"><strong>You:</strong> ${esc(q)}</div>`
    );
    const pending = document.createElement("div");
    pending.className = "chat-msg laris";
    pending.innerHTML = `<strong>Laris:</strong> <span class="hint">Thinking…</span>`;
    log.appendChild(pending);
    log.scrollTop = log.scrollHeight;
    try {
      const { text, inferenceSource } = await askLaris(q, ledgerSummaryText(transactions));
      pending.innerHTML = `<strong>Laris:</strong> ${badgeHtml(inferenceSource)}<div>${mdLite(text)}</div>`;
    } catch (err) {
      console.error("[Laris] chat failed:", err);
      pending.innerHTML = `<strong>Laris:</strong> <span class="error">Sorry, I could not answer that: ${esc(err.message)}</span>`;
    } finally {
      btn.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  btn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") send();
  });
}

// --- Reset seed ---------------------------------------------------------------------
$("reset-seed-btn").addEventListener("click", () => {
  if (confirm("Replace your ledger with the sample month-to-date data?")) {
    transactions = resetToSeed();
    cancelEdit();
    renderAll();
  }
});

// --- Boot ---------------------------------------------------------------------------
initConfigState();
initHybridStatus();
initQuickForm();
initAiEntry();
initInsights();
initChat();
renderAll();
