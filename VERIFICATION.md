# Laris v1 — FINAL verification log (v4 seed)

- **Date/time:** Thu 26 Nov 2026, ~21:46–22:10 WIB (UTC 14:46–15:10)
- **App:** `~/workspace/hackathons/buildhybridai/laris/`, Vite + vanilla JS + Firebase JS SDK 13.4.0
- **Git HEAD:** `65be54d` — "Add monthly household expenses (Rp 3,305,000/mo) and This month summary, v4 seed" (confirmed via `git log --oneline -5`)
- **Server:** existing `vite --host 127.0.0.1 --port 5173` (pid 2528, started 14:37) — verified serving the current commit's source; kept, then stopped at the end of this run.
- **Browser:** headless Chromium 159 (`/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`), viewport 1280×720, via `playwright-core` 1.49.1 in `/tmp/laris-verify/` (scratch, outside the repo). Flag `--enable-features=PromptApiForGeminiNanoMultimodalInput` passed (best-effort).
- **Raw evidence:** `/tmp/laris-verify/results.json` (run 1), `/tmp/laris-verify/results2.json` (final run), `/tmp/laris-verify/forward-proxy.js` (test-harness proxy, see Environment notes). Screenshots in `screenshots/` (see below).
- **No app code was modified.** No AI response was mocked, faked, or substituted.

## Verdict: NOT SHIPPABLE YET — one console step blocks all AI features
**(Superseded — see "Follow-up verification" at the end of this file. After the
App Check safelist, the model switch, and fixes B-1…B-7, the app is shippable.)**

The ledger, seed math, dashboard, manual CRUD, and persistence are all **correct and pass**.
Every AI feature (free-text categorize, weekly insights, Ask Laris) **fails with the same
root cause: the App Check debug token is not safelisted** in the Firebase console, so the
token exchange returns **HTTP 403** and every Gemini call returns
**401 Unauthorized — "Firebase App Check token is invalid."**
That is a configuration step, not an app-code bug — but until it is done (or a real
App Check provider is configured), the app's core hybrid-AI half does nothing. The debug
token itself is reported **only in the handoff message** (never in any repo file; see §12).
After safelisting, tests 5, 7, 8, 9 must be re-run. Four minor cosmetic bugs (B-1…B-4)
are listed below; none blocks shipping.

## Per-test results

### 1. Load — PASS (with one minor app console error)
- Page loads, title "Laris — Smart Ledger for Small Traders", dashboard renders.
- Run 1 (direct, no proxy): 26 console entries; the only app-attributable console error
  was `Failed to load resource: 404` for `/favicon.ico` (see B-3). All other errors were
  the environment network failure + its consequences (see Environment notes).
- Final run (via harness proxy): 22 console entries, 13 errors — 3× Vite HMR WebSocket
  502 (harness artifact: the local forwarder does not speak WebSocket; absent in run 1),
  1× favicon 404 (app, B-3), 3× App Check exchange 403 + 3× Gemini 401 (the safelist
  blocker), 3× `[Laris] … failed` (consequences). 0 page errors in every run.

### 2. App Check debug token — CAPTURED (handoff only)
- Console prints the token twice per AI-init run (long form + short form):
  `Firebase App Check debug token: "<token>"`.
- The token for the persistent test profile (`/tmp/laris-verify/profile`) was **identical
  across two runs** (stable for that profile). A fresh ephemeral profile generates a
  **different** token (observed in run 1) — tokens are per-browser-profile, so safelisting
  unblocks only the profile whose token was registered.
- `grep -rn` for both observed token strings over `laris/` (excluding `node_modules`,
  `dist`): **NO MATCHES** — no debug token is in any repo file.
- Exchange result **before safelisting**: `POST …/exchangeDebugToken` → **HTTP 403**,
  console warning `@firebase/ai: Unable to obtain a valid App Check token: AppCheck:
  Fetch server returned an HTTP error status. HTTP status: 403. (appCheck/fetch-status-error).`

### 3. Hybrid status / on-device — PASS (honest "unavailable")
- Status line: **"On-device AI: not available on this device — cloud fallback will be used."**
- `window.LanguageModel?.availability()` in the page returned **`"unavailable"`**
  (`LanguageModel` object present, `availability` function present).
- Console warnings confirm it: `On-device AI is disabled in Chrome settings. To use
  Built-In AI APIs, enable "On-device AI" in chrome://settings/ai.` and
  `The feature flag gating model execution was disabled.` (×3–5 per run).
- The `--enable-features=PromptApiForGeminiNanoMultimodalInput` flag did **not** make
  on-device available in this headless Chrome. On-device is genuinely unavailable here;
  the app reports that honestly and falls back to cloud. No on-device claim is made.

### 4. Dashboard math — PASS (all values exact)
Seed in the browser was a fresh v4 seed: **103 entries** (`laris.ledger.v4`). Computed
from `localStorage` independently of the displayed text — every figure matches:

| Window | Income | Expense | Profit | Expected |
|---|---|---|---|---|
| Today (Thu 26 Nov, quiet) | 300,000 | 60,000 | 240,000 | 300,000 / 60,000 / 240,000 ✓ |
| This week (Sun 22–Thu 26) | 1,885,000 | 180,000 | 1,705,000 | same ✓ |
| Last 7 days (rolling) | 2,785,000 | 300,000 | 2,485,000 | same ✓ |
| This month (1–26 Nov) | 8,140,000 | 4,385,000 | 3,755,000 | same ✓ |

- Displayed: today income `Rp 300.000`, expense `Rp 60.000`, profit `Rp 240.000`;
  week profit `Rp 1.705.000`, detail `in Rp 1.885.000 · out Rp 180.000`;
  month profit `Rp 3.755.000`, detail `in Rp 8.140.000 · out Rp 4.385.000`;
  capital `Rp 150.000`.
- `month-note`: "This month so far: household expenses Rp 3.305.000 (incl. Rp 1.500.000
  contingency reserve) · trading fuel Rp 360.000 vs household fuel Rp 280.000." ✓
- `capital-note`: "A day's trading net (Rp 240.000–Rp 390.000) is 1.6–2.6× your revolving
  capital of Rp 150.000. This week's net so far: Rp 1.705.000 (11.4× capital)." ✓
- Income streams (month): Trading 6,900,000 (10 busy × 450,000 + 8 quiet × 300,000),
  Cleaning — PKL 540,000 (4 × 135,000), Cafe 700,000 (1 × 700,000). ✓
- Trading days: **18** (10 busy + 8 quiet), verified per-date from the ledger. ✓
- Off days (Mon/Tue): **zero Trading entries**. The only 3 Mon/Tue entries are household
  bills — 3 Nov Electricity 100,000 (Tue), 10 Nov School lunch 300,000 (Tue),
  16 Nov Vehicle upkeep 200,000 (Mon). ✓
- Fuel strictly separate: daily trading Fuel 360,000 vs Fuel — household 280,000; both
  shown separately in the month note and as separate categories in the expense chart. ✓
- Income categories exactly `{Trading, Cleaning — PKL, Cafe}`; **no** standalone
  "Waste disposal" category. ✓
- Family-run line present in the "How hybrid works" panel: "Tatang runs the trading five
  days a week, helped by his wife on trading days." ✓

### 5. Add transaction by free text (real Gemini call) — FAIL (blocked by App Check)
- Input `sold 10 packs coffee at 5000 each` → Categorize → after ~21.6 s the status read:
  > "Could not parse that with AI: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/laris-42c58/models/gemini-2.5-flash:generateContent: [401 Unauthorized] Firebase App Check token is invalid. (AI/fetch-error). Please use the manual form below."
- No AI preview appeared, no badge, nothing was added to the ledger (still 103 entries).
  The ~21.6 s was spent mostly in the on-device model init attempt
  ("Preparing the on-device model… (first use may download it)") before the cloud call
  surfaced the 401. This is a real attempted Gemini call (network request to
  `firebasevertexai.googleapis.com` observed, 401 response) — not a mock. Blocked by the
  unsafelisted debug token, not by app logic.

### 6. Quick manual form + edit + delete — PASS
- Add expense Fuel 10,000 ("Fuel top-up"): ledger 103 → 104, today's expense
  Rp 60.000 → Rp 70.000. ✓
- Edit it to 12,000: today's expense → Rp 72.000, entry updated in place. ✓
- Delete it (confirm dialog accepted): ledger 104 → 103, today's expense back to
  Rp 60.000. ✓
- Note (test artifact, see B-4): an earlier attempt with price 12,345 was silently
  refused by the input's `step=100` HTML validation — no error message shown.

### 7. Weekly insights (real cloud call) — FAIL (blocked by App Check)
- Click "Get weekly insights" → after ~15.5 s:
  > "Could not get insights: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/laris-42c58/models/gemini-2.5-flash:generateContent: [401 Unauthorized] Firebase App Check token is invalid. (AI/fetch-error)"
- No answer, no badge. Real attempted call (401 observed). Blocked by the same cause.

### 8. Ask Laris (real cloud call) — FAIL (blocked by App Check)
- Ask `What should I restock this week?` → after ~15.0 s the chat shows:
  > "Laris: Sorry, I could not answer that: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/laris-42c58/models/gemini-2.5-flash:generateContent: [401 Unauthorized] Firebase App Check token is invalid. (AI/fetch-error)"
- No answer, no badge. Real attempted call (401 observed). Blocked by the same cause.

### 9. Hybrid transparency — BLOCKED / UNVERIFIED (panel itself PASS)
- "How hybrid works" panel is present and its text is accurate (on-device Nano for
  free-text, cloud Flash for insights/chat, "Honest badges … read from the response
  itself — never from what was requested", plus the family-run line). ✓
- Badge logic verified by reading code (`src/ai.js` `badgeForInferenceSource` reads
  `response.inferenceSource` only; `src/main.js` `badgeHtml` renders it). ✓
- **But no badge was ever observed live**, because no AI call has ever succeeded in this
  environment — no answer was ever displayed to carry a badge. "Every AI answer
  displayed a badge" is therefore untested, not passed. Must be re-tested after
  safelisting.

### 10. Persistence — PASS
- Manual entry ("Persist check item", Kitchen, 12,000): 103 → 104 entries; after a
  full page reload still 104 with the entry intact (same id), today's expense
  Rp 72.000; after deleting it, back to the pristine 103-entry v4 seed. ✓
- Run 1 reload check also passed (103 entries after reload).

### 11. Console errors overall — FAIL on the strict "0 errors" criterion
- Attributable to the app: **favicon 404** only (B-3).
- Attributable to the unsafelisted token: App Check exchange 403 (×3 per AI run) and
  Gemini 401 (×3), plus the 3 resulting `[Laris] … failed` errors.
- Harness-only (not the app): Vite HMR WebSocket 502s in runs routed through the local
  forwarder (the forwarder does not speak WebSocket); absent in the direct run.
- Warnings (all runs): "On-device AI is disabled in Chrome settings…" (×1),
  "The feature flag gating model execution was disabled." (×3), App Check
  `fetch-status-error` 403 warnings (×3 per AI run).
- 0 page errors (uncaught exceptions) in every run.

### 12. Repo state — PASS
- `git log`: HEAD is `65be54d` (v4 seed commit); `git status` clean except untracked
  `screenshots/` (this verification's screenshots).
- `npm run build` **passes**: vite v6.4.6, 21 modules transformed, built in 1.82 s.
- No debug token or secret committed: grep for both observed tokens → no matches.
  `src/firebase-config.js` contains only the public Firebase web `apiKey` (documented in
  the file itself as a public client identifier, safe to commit) plus project IDs; no
  service-account key, no `.env`, no debug token.

## Bugs found

### Blocker (config, not code)
- **X-1 — App Check debug token not safelisted → all AI calls 401.**
  Repro: in a fresh browser profile, load the app, click any AI button.
  Observe: console `Firebase App Check debug token: "<token>"`, then
  `exchangeDebugToken` → 403, then `generateContent` → 401 "Firebase App Check token
  is invalid." Fix: register the token in Firebase console → App Check → Apps →
  Manage debug tokens (or `firebase appcheck:debugtokens:create <token> --project
  laris-42c58 --app 1:475550966525:web:894f46aa9f7a6aeae35494`), then re-run tests
  5/7/8/9. Note: the token is per-browser-profile; the demo browser will generate its
  own token and needs its own registration (or a real reCAPTCHA provider for production).

### Minor (cosmetic / UX)
- **B-1 — Top-selling bar-chart value clipped.** In `src/charts.js` `barChart`, the SVG
  `viewBox` is 320 wide, bars start at x=118 with max width 190, so the longest bar's
  value label starts at x=314 and is cut at the viewBox edge. Visible in
  `screenshots/01-dashboard.png`, `02-add-text.png`, `06-month.png`: the "Snacks" bar
  (largest) shows only "R" where its "Rp …" value should be; all shorter bars show
  their values fine.
- **B-2 — Donut centre "total" is the top-5 subtotal, not total expenses.** In
  `src/charts.js` `donutChart`, the centre number is the sum of the 5 categories shown
  (Rp 3.290.000) labelled "total", while real month expenses are Rp 4.385.000; the
  legend percentages are likewise of the top-5 subtotal (e.g. Household reserve 46%),
  not of all expenses. A reader can mistake the subtotal for the month's total.
  (Fuel — household Rp 280.000 is correctly excluded from the top 5 — it is 6th.)
- **B-3 — Missing favicon.** `GET /favicon.ico` → 404 on every load; produces the only
  app-attributable console error in every run. Add a `favicon.ico` (or a `<link
  rel="icon">`).
- **B-4 — Manual price input silently rejects non-100 prices.** The unit-price input
  has `step=100`; typing e.g. 12,345 blocks the form submit via native HTML validation
  with no message (`qf-status` stays empty). Add a hint or a validation message.

## Screenshots (all viewed by the verifier)
- `screenshots/01-dashboard.png` — dashboard: today/week/month stats, hybrid status line, month note, capital note. All figures as in §4.
- `screenshots/02-add-text.png` — charts + "Add a transaction" with the coffee text typed; shows B-1 (Snacks value clipped) and the donut (B-2).
- `screenshots/03-insights.png` — Smart advice section showing the insights 401 error text.
- `screenshots/04-ask.png` — Ask Laris chat showing the 401 error reply.
- `screenshots/05-hybrid-status.png` — "How hybrid works" panel + family-run line (from run 1; its ask error text there is the run-1 network failure, superseded by the 401 finding).
- `screenshots/06-month.png` — dashboard scrolled to the month stats + top-selling chart (B-1 visible).

## Environment notes (for the next verifier — do not repeat this debugging)
- Headless Chrome in this VM **cannot reach the internet directly**: `hatch-egress-proxy`
  resolves to IPv4 `198.19.0.1` (port 3128 is a black hole — CONNECT times out) and IPv6
  `fd8b:4f84:7d32:99::1` (works). Shell tools pick IPv6; Chrome tries IPv4 first and fails
  with `ERR_TUNNEL_CONNECTION_FAILED` for every external host (run 1).
- Workaround used: a local CONNECT forwarder (`/tmp/laris-verify/forward-proxy.js`,
  Node, listens 127.0.0.1:18080) that relays Chrome's CONNECTs to the egress proxy over
  IPv6 and serves localhost directly. It also had to rewrite absolute-form proxy request
  lines to origin-form (Vite 404s absolute-form asset URLs) and force `Connection: close`
  (Chrome reuses connections; only the first request per connection got rewritten).
  It does not speak WebSocket (Vite HMR 502s in the console are from this, not the app)
  and the egress proxy allowlists hosts (403s `redirector.gvt1.com`,
  `content-autofill.googleapis.com` — Chrome-internal traffic only).
- With the forwarder, Chrome reaches `firebasevertexai.googleapis.com` and
  `content-firebaseappcheck.googleapis.com` (verified: 400/404/403 responses are real
  server responses, not network failures). The remaining AI failure is purely the
  unsafelisted debug token (§X-1).

---

# Follow-up verification — Thu 26 Nov 2026, ~22:00–22:29 WIB (UTC 15:00–15:29)

- **App:** same repo, HEAD `65be54d` at start; fixes below applied on top (uncommitted at
  time of writing, committed after this log).
- **Browser/harness:** same as before — headless Chromium 159, 1280×720, persistent
  profile `/tmp/laris-verify/profile`, forwarder `/tmp/laris-verify/forward-proxy.js`,
  scripts `verify3.js` (full run) + `probe-insights.js` (one-shot cloud probe).
- **Raw evidence:** `/tmp/laris-verify/results3.json` (final full run),
  `/tmp/laris-verify/probe-insights.json` (first successful cloud call).
  Screenshots in `screenshots/` re-taken this run (01/02/03/04/06; 05 unchanged).
- **No AI response was mocked, faked, or substituted.** Every answer below is a real
  model response; the debug token value is never recorded in this file or the repo.

## Verdict: SHIPPABLE — all AI tests pass, all known bugs fixed

X-1 (App Check) is resolved by the safelist: no 403/401 anywhere in this run. The
model had to change twice on live server evidence (see §Model), and the four known
bugs plus three bugs found during this run (B-5…B-7) are fixed and re-verified.
Console has 0 app-attributable errors. The seed is pristine (103 entries) at the
end of every run. Remaining non-code steps: public GitHub repo, demo video,
Devpost submission text (deadline Tue 1 Dec 2026 05:00 WIB).

## Model saga (all verified live against the Vertex AI endpoint)

1. `gemini-2.5-flash` → **404** "This model models/gemini-2.5-flash is no longer
   available to new users. Please update your code to use models/gemini-3.8-flash"
   (first re-run after the safelist; App Check itself was already fixed — no 401).
2. `gemini-3.8-flash` → **500** "This model is currently experiencing high demand.
   Spikes in demand are usually temporary. Please try again later." — on **4 attempts
   over ~30 min** (2 full verify runs + 1 probe). Not a brief spike on this timescale.
3. `gemini-3.5-flash-lite` (the SDK's own default hybrid fallback) → **HTTP 200**,
   real answers with badges. `CLOUD_MODEL` in `src/ai.js` is now
   `gemini-3.5-flash-lite`; `README.md` updated to match. If 3.8-flash recovers,
   switching back is a one-line change, but nothing requires it.

## Per-test results (final full run, `verify3.js`)

### 5. Add transaction by free text (real Gemini call) — PASS
- Input `sold 10 packs coffee at 5000 each` → after 13.2 s (first passing run;
  24.1 s in the final run) the preview showed:
  > "AI understood it as below — check it, then confirm."
  > **Cloud · Gemini Flash** (badge, class `ai-badge cloud`)
  > Income — coffee — Trading — 10 × Rp 5.000 = Rp 50.000
- Parse is correct (income, Trading, 10 × 5,000 = 50,000). Confirm & save:
  ledger 103 → 104 with the exact entry (id `tx_mwxpgd81_zioznr`, kind income,
  category Trading, item coffee, qty 10, unitPrice 5000, amount 50000),
  today's income Rp 300.000 → Rp 350.000, status "Saved to your ledger."
  Entry deleted after the check; ledger restored to 103.

### 7. Weekly insights (real cloud call) — PASS
- Click "Get weekly insights" → after 9.8 s (15.6 s final run) a real answer
  with badge **Cloud · Gemini Flash**. Two runs produced two differently worded
  answers (fresh generation each time); both grounded in the ledger. Final run:
  > "Halo Tatang! … Berikut adalah 3 saran konkret … **Restok Cepat Produk Paling
  > Laris:** … modal putar … Rp150.000 … **Snacks** (terjual 11 kali, total
  > Rp2.340.000), **Drinks** (terjual 7 kali, total Rp1.440.000), dan
  > **Kebutuhan Sehari-hari / Daily goods** (terjual 7 kali, total Rp1.290.000)
  > … bersih harian **Rp240.000–Rp390.000** … **1,6 hingga 2,6 kali** lipat dari
  > modal awal … pengeluaran rumah tangga bulanan sebesar **Rp3.305.000**
  > (termasuk cadangan rumah tangga **Rp1.500.000**) … **total bersih bulan ini
  > sebesar Rp3.755.000** … bensin harian warung (Rp360.000 sebulan) dengan bensin
  > rumah tangga (Rp280.000 sebulan) … hari Senin dan Selasa sebagai hari
  > istirahat … (penjualan warung, upah bersih PKL mingguan Rp135.000, dan
  > pembayaran bulanan kafe Rp700.000)"
- Every figure checks out against the v4 seed. The first successful probe answer
  (4 suggestions, same figures) is in `probe-insights.json`.

### 8. Ask Laris (real cloud call) — PASS
- Ask `What should I restock this week?` → after 15.0 s (14.8 s final run):
  > "Laris: **Cloud · Gemini Flash** — Based on your ledger, you should focus on
  > your top-selling items: **Snacks** (which brought in 2,340,000 IDR),
  > **Drinks** (1,440,000 IDR), and **Daily goods** (1,290,000 IDR), followed by
  > **Instant noodles** and **Coffee sachets**. Keep your 150,000 IDR revolving
  > capital turning over smoothly to stock these!"
- Correct, grounded, badge present. (Answer language varies by run — Indonesian
  for insights, English for chat — the model chooses per prompt; the app does
  not force a language.)

### 9. Hybrid transparency — PASS (badges observed live)
- Badges observed live on all three AI surfaces, every one **"Cloud · Gemini
  Flash"** (`ai-badge cloud`), read from `response.inferenceSource` — never
  from the requested mode. On-device is still "not available on this device"
  (status line, honest); no on-device badge was observed because no call ran
  on-device in this environment — which is correct, not a gap.

### 1/3/4/6/10. Load, hybrid status, dashboard math, manual CRUD, persistence — PASS (unchanged)
- Re-checked in the final run: 103 entries, today Rp 300.000 / Rp 60.000 /
  Rp 240.000, hybrid status "On-device AI: not available on this device — cloud
  fallback will be used.", favicon link present (data URI).
- Manual add/edit/delete still works (test 6 from the prior log); B-4 below
  re-verifies the save path.

### 11. Console errors — PASS on the app-attributable criterion
- Final run: 9 console entries, **3 errors — all Vite HMR WebSocket 502s**
  (harness artifact: the forwarder does not speak WebSocket; absent in a
  production build). **0 app-attributable errors, 0 page errors, 0 failed
  requests, 0 bad responses, 0 favicon 404s.** Warnings: on-device disabled in
  Chrome settings (×1) + feature-flag gating (×3) — environment, not the app.

## Bugs fixed in this run

- **B-1 — bar-chart value clipped — FIXED + VERIFIED.** `src/charts.js`: viewBox
  320 → 440, max bar width 190 → 220. All 5 value labels inside the SVG
  (right edges 464 max of 498 px rendered width; `allInside: true`);
  `screenshots/02-add-text.png` shows every value (Snacks Rp 2.340.000 … Coffee
  sachets Rp 810.000).
- **B-2 — donut centre was the top-5 subtotal — FIXED + VERIFIED.**
  `src/charts.js` `donutChart(items, valueLabel, grandTotal)` + `src/main.js`
  passes `s.month.expense`. Centre now **Rp 4.385.000** (true month expenses);
  legend: Household reserve Rp 1.500.000 (34%), Kitchen Rp 630.000 (14%),
  Wife's needs Rp 500.000 (11%), Fuel Rp 360.000 (8%), School lunch Rp 300.000
  (7%), **Other categories Rp 1.095.000 (25%)** — values sum to Rp 4.385.000,
  percentages to 99% (rounding). The donut's unfilled arc is the "Other" 25%
  by design (top-5 arcs of the true total).
- **B-3 — missing favicon — FIXED + VERIFIED.** Inline SVG data-URI
  `<link rel="icon">` in `index.html`; `favicon404: []` in every run this session.
- **B-4 — manual price silently rejected non-100 prices — FIXED + VERIFIED.**
  `index.html`: `step="100"` → `step="1"`. Price **12,345 saves**
  (unitPrice 12345, amount 12345, ledger 104); entry deleted after, 103 restored.
- **B-5 — "Saved" confirmation was erased on every save (NEW, found verifying
  B-4).** The submit handler set `qf-status` to "Saved: …", then called
  `cancelEdit()`, which clears `qf-status` — so the user saw no feedback at all.
  Fixed in `src/main.js`: the status is now set **after** `cancelEdit()` +
  `renderAll()`. Verified: "Saved: B4 check item — Rp 12.345."
- **B-6 — on-device init could hang the categorize call for 2+ min (NEW, found
  re-verifying test 5).** One run sat on "Preparing the on-device model…"
  for the full 120 s wait while `initializeDeviceModel` stalled (model
  download); the cloud fallback never got a chance. Fixed in `src/ai.js`:
  `ensureDeviceModelReady` now races init against a **30 s timeout** (dropping
  the cached promise on timeout so a later call retries), and
  `categorizeTransaction` treats init failure/timeout as non-fatal — it always
  proceeds to `generateContent`, where PREFER_ON_DEVICE falls back to cloud.
  Verified: categorize completes in 13–24 s.
- **B-7 — AI answers showed raw Markdown (NEW, seen in screenshots).** Insights
  and chat rendered answers as plain text, so `**bold**` markers and `*` bullets
  were visible literally. Fixed in `src/main.js`: new `mdLite()` helper
  (escape HTML first, then render `**bold**`, `* ` → `•`, line breaks), used
  for both insights and chat. Verified in `screenshots/03-insights.png`:
  bold renders, bullets render, no raw `**` visible.

## Remaining known limitations (honest, none blocks shipping)

- On-device Gemini Nano never ran in this environment (headless Chrome:
  `LanguageModel.availability()` = `"unavailable"`, feature flag disabled).
  The app reports this honestly and every badge says Cloud. On a real device
  with on-device AI enabled, the hybrid path should serve categorize on-device
  — that path is untested here, not broken here.
- The demo/Devpost browser will generate its own App Check debug token and
  needs its own safelisting in the Firebase console (or a real reCAPTCHA
  provider for production). The safelisted token in this run belongs to the
  persistent test profile only.
- `gemini-3.8-flash` was capacity-blocked (500 "high demand") at the time of
  this run; the app uses `gemini-3.5-flash-lite`, which answers. If 3.8-flash
  recovers, switching back is a one-line `CLOUD_MODEL` change.
- AI answer language varies (Indonesian insights, English chat in these runs);
  the app does not force a language. Minor.
- Insights answers can contain single-asterisk emphasis (`*Selamat pagi*`,
  `*warung*`) that renders literally — `mdLite()` handles `**bold**` and
  `* ` bullets only. Cosmetic; visible in the demo video's insights frame.

---

# Demo video — Thu 26 Nov 2026, ~22:40–22:55 WIB (UTC 15:40–15:55)

- **File:** `demo/laris-demo.mp4` — 1280×720, 10 fps, H.264 + AAC, **1 min
  53 s (113.0 s, 3.2 MB)**, within the 3:00 Devpost limit.
- **How recorded:** real app in a real headless Chrome 159 (same persistent
  profile `/tmp/laris-verify/profile` + forwarder as the verification runs),
  captured via CDP screencast (`Page.startScreencast`, JPEG) piped to system
  ffmpeg at 10 fps — no slideshow, no mocked answers. Two segments recorded
  separately and concatenated (A: dashboard + add-by-free-text, 44.1 s;
  B: insights + ask + hybrid panel, 63.8 s). English narration (TTS, one
  voice) mixed in at the matching timestamps; fade in/out at both ends.
- **Why not Playwright `recordVideo`:** it hangs `launchPersistentContext`
  in this VM — the recorder spawns an ffmpeg binary that `playwright-core`
  does not bundle (verified: launch stuck, two runs killed at ~180 s with
  `TargetClosedError`, no video file written). The CDP screencast path uses
  the proven launch path and worked first try.
- **What it shows (all real, verified from the timeline logs):**
  - Dashboard, real seed totals (today Rp 300.000 / Rp 60.000 / Rp 240.000;
    month Rp 8.140.000 in / Rp 4.385.000 out / Rp 3.755.000 net).
  - Free text "sold 10 packs coffee at 5000 each" → real Gemini answer in
    12.6 s, badge **Cloud · Gemini Flash**, preview "coffee — Trading,
    10 × Rp 5.000 = Rp 50.000", confirmed and saved (ledger 103 → 104,
    today's income Rp 300.000 → Rp 350.000).
  - Weekly insights, real answer in 14.2 s with badge, grounded in the
    ledger (Snacks 2,340,000 IDR, Drinks 1,440,000, Daily goods 1,290,000;
    household reserve Rp 1,500,000; month net Rp 3,755,000).
  - Ask Laris "What should I restock this week?", real answer in 9.6 s with
    badge (top 5 sellers with figures, 150,000 IDR capital reminder).
  - "How hybrid works" panel and the status line "On-device AI: not
    available on this device — cloud fallback will be used."
- **Frame checks (8 frames extracted and viewed):** 5 s dashboard,
  12 s donut + add form, 32 s AI preview + badge, 41 s updated dashboard
  (Rp 350.000), 65 s insights answer + badge, 85 s ask answer + badge,
  97 s hybrid panel, 105 s status line. All correct.
- **Audio checks:** narration clips synthesized from the scripted English
  text (TTS, production voice); mixed at 0.5 / 8 / 20 / 40 / 50 / 76 /
  94.5 / 109.5 s. Level check on the final mix: speech windows −26.8 /
  −29.3 / −27.7 dB mean, gaps −91 dB (silence) — placement confirmed. No
  local speech-to-text model exists on this VM, so the audio was not
  machine-re-transcribed; intelligibility rests on the known TTS source
  text plus the placement/level checks.
- **Seed restored after recording:** ledger back to pristine 103 entries
  (today Rp 300.000) — the video's coffee entry was removed.
- **Recording scripts (scratch, not in repo):**
  `/tmp/laris-verify/record-screencast.js` (segments a/b),
  `/tmp/laris-verify/video-a.mp4`, `/tmp/laris-verify/video-b.mp4`,
  `/tmp/laris-verify/demo-video-only.mp4`, narration in
  `/tmp/laris-verify/narration/` (n1–n8.mp3).
