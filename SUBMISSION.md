# Laris — Smart Ledger for Small Traders

**Tagline:** Plain-language bookkeeping for small traders, with hybrid AI that
always says which backend answered.

**Video:** https://youtu.be/_i4va4KVoCY
**Live demo:** https://omooii.github.io/Laris/
**Public repo:** https://github.com/Omooii/Laris
**Track:** #BuildHybridAI 2026 (Google Firebase)

---

## Inspiration

Small traders in Indonesia run their shops on notebooks and memory. My
inspiration is a real family-run trade in Bandung: Tatang sells goods five
days a week, helped by his wife on trading days, and also works daily cleaning
jobs — at a street-vendor area (PKL) and a cafe. His numbers are the seed data
in this app: a quiet day grosses Rp 300,000, a busy day Rp 450,000; daily costs
are Rp 60,000 (kitchen, kids' allowance, fuel); monthly household bills total
Rp 3,305,000. He needed one place to see "did I make money today?" without
learning accounting — and to trust what the AI tells him.

## What it does

Laris is a mobile-first web app for small traders:

- **Ledger in plain language** — type "sold 10 packs coffee at 5000 each" and
  the AI turns it into a structured entry (income, Trading, 10 × Rp 5,000 =
  Rp 50,000), or use the quick manual form. Entries are editable and
  deletable, and stored only in the browser (`localStorage`).
- **Dashboard** — today's, this week's, and this month's income / expense /
  profit, top-selling items (bar chart) and top expense categories (donut
  chart), all computed locally. Seeded with the real numbers above: this
  month to date, income Rp 8,140,000, expenses Rp 4,385,000, net
  Rp 3,755,000.
- **Smart advice** — "Weekly insights" gives grounded suggestions from the
  ledger (restock the best sellers, watch the household reserve), and "Ask
  Laris" answers questions about the shop ("What should I restock this
  week?") from the trader's own numbers.
- **Honest badges** — every AI answer carries a badge showing which backend
  *actually* served it: "On-device · Gemini Nano" or "Cloud · Gemini Flash",
  read from `response.inferenceSource` — never from what was requested.

## How I built it — the hybrid part

Laris is built with **Firebase AI Logic**, combining on-device and cloud
inference in one app:

| Feature | Model | Why |
|---|---|---|
| Free-text categorization | Hybrid, `InferenceMode.PREFER_ON_DEVICE` | Daily sales notes stay private on-device when possible; structured JSON output |
| Weekly insights | Cloud only, `gemini-3.5-flash-lite` | Heavier analysis over a ledger summary |
| Ask Laris chat | Cloud only, `gemini-3.5-flash-lite` | Multi-turn chat is not supported on-device |

How it works in practice:

- On-device availability is probed at startup via
  `window.LanguageModel?.availability()` (Chrome Prompt API) and shown on the
  main screen. On-device model initialization is lazy — it runs once, inside
  the first AI button click (a user gesture), with a 30-second timeout so a
  stalled model download can never block the cloud fallback.
- `categorizeTransaction` uses `PREFER_ON_DEVICE`: when Gemini Nano is
  available the note is categorized on-device; otherwise the SDK falls back
  to the cloud model automatically. Insights and chat are cloud-only by
  design.
- The badge on every answer is rendered from the response's own
  `inferenceSource` field, so the app can never claim on-device work that
  actually ran in the cloud.

**The honest on-device note:** in our test environment (headless Chrome),
Gemini Nano is genuinely unavailable — `LanguageModel.availability()` returns
`"unavailable"` — so the app reports "On-device AI: not available on this
device — cloud fallback will be used" and every badge in the demo says
"Cloud · Gemini Flash". That is the designed behavior, not a failure: the
hybrid path is real, and on a device with on-device AI enabled the same code
serves categorization on-device and the badge will say so. No AI response in
this project was ever mocked, faked, or substituted.

**Model note (verified live):** the cloud model is `gemini-3.5-flash-lite`
(the Firebase AI Logic SDK's own default hybrid fallback). We first tried
`gemini-2.5-flash` — the endpoint returns 404, "no longer available to new
users" — then `gemini-3.8-flash`, which returned HTTP 500 "high demand" on
four attempts over ~30 minutes. `gemini-3.5-flash-lite` answers reliably.

## How to run it (for judges)

```bash
git clone https://github.com/Omooii/Laris
cd laris
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
```

The app works without any Firebase config: the manual ledger and dashboard
keep working, and every AI feature shows an honest "Firebase not configured"
state.

### Enabling the AI features — App Check debug token

The Firebase project (`laris-42c58`, Spark free plan) uses App Check with a
debug provider in dev builds. Each browser generates its own debug token, so
a judge needs to safelist the token from *their* browser:

1. Run the app (`npm run dev`) and open it in Chrome.
2. Open the browser console and copy the token from the line
   `Firebase App Check debug token: "..."`.
3. In the Firebase console, open project `laris-42c58` → **App Check** →
   **Apps** → **Laris Web** → **Manage debug tokens** → **Add debug token**,
   and paste the token.
4. Reload the app. AI features now work. (The token is per-browser-profile;
   never commit it — the repo contains no debug token.)

For production, replace the debug setup with a real
`ReCaptchaV3Provider(siteKey)` and remove the debug flag — see
`README.md` ("App Check (debug provider)").

## Built With

- **Firebase AI Logic** (`firebase@13.4.0`) — hybrid on-device (Gemini Nano)
  + cloud (`gemini-3.5-flash-lite`) inference, Gemini Developer API
- **Firebase App Check** — debug provider in dev (see above)
- **Vite** + vanilla JavaScript — no frameworks, no CDN dependencies
- Inline SVG charts, system font stack; data stays in the browser
  (`localStorage`) unless Firebase AI is connected

## Challenges I ran into

- **App Check blocked every AI call at first** (401 "token is invalid"):
  the debug token has to be safelisted in the Firebase console before any
  Gemini call works. Fixed by registering it; the README documents the exact
  steps for judges.
- **The cloud model kept disappearing:** `gemini-2.5-flash` 404s for new
  users and `gemini-3.8-flash` was capacity-blocked (HTTP 500) for half an
  hour. Switching to the SDK's own default fallback, `gemini-3.5-flash-lite`,
  made the calls reliable.
- **On-device init could hang for 2+ minutes** while the Nano model
  downloaded, starving the cloud fallback. A 30-second init timeout (with
  retry on the next call) fixed it.
- **AI answers rendered as raw Markdown** (`**bold**` visible literally).
  A small `mdLite()` renderer now formats bold and bullets safely.

## What's next

- A real reCAPTCHA provider for App Check in production (replacing the
  debug token), and a Bahasa Indonesia UI option — the traders this is for
  speak Indonesian first.
- Shared household view, so Tatang and his wife can see the same ledger from
  two phones.
- Voice input for hands-free sales notes at the stall.
