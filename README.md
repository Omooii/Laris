# Laris — Smart Ledger for Small Traders

Mobile-first web app for Indonesian warung (small shop) owners, built for
**#BuildHybridAI 2026** (Devpost, Google Firebase). Track sales and stock in
plain language, see today's profit at a glance, and get smart advice — with
honest labels about which AI did the work. Laris is built for a real
family-run trade — Tatang runs the trading five days a week, helped by
his wife on trading days.

## Links

- **Live app:** https://omooii.github.io/Laris/
- **Demo video:** https://youtu.be/_i4va4KVoCY
- **Devpost submission:** https://devpost.com/software/laris-smart-ledger-for-small-traders

Submitted to **#BuildHybridAI 2026** on 26 Nov 2026; judging 10–16 Dec 2026.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
```

## What it does

- **Ledger** — add a transaction by free text ("sold 10 packs coffee at 5000
  each") or a quick manual form. Entries are editable/deletable and stored in
  `localStorage`. Seeded with the owner's real numbers: trading 5 days a
  week (Wed–Sun, busy Fri/Sat/Sun, quiet Wed/Thu), 2 days off (Mon/Tue,
  no trading and no expenses) — quiet day gross Rp 300,000, busy day gross
  Rp 450,000, daily expenses Kitchen Rp 35,000 + Kids' allowance
  Rp 5,000 + Fuel Rp 20,000 (= Rp 60,000 per trading day), revolving
  trading capital Rp 150,000. Daily nets: Rp 240,000 quiet /
  Rp 390,000 busy. The seed covers the full calendar month to date
  (1–26 Nov 2026: 18 trading days, 10 busy + 8 quiet — trading income
  Rp 6,900,000, trading expenses Rp 1,080,000, trading net
  Rp 5,820,000), plus four weekly PKL cleaning wages of Rp 135,000
  (Rp 540,000) and one monthly cafe payment of Rp 700,000 (yard
  cleaning + waste disposal) — and the monthly household bills, one
  entry each: Electricity Rp 100,000, Wifi Rp 250,000, Rice (10 kg)
  Rp 175,000, School lunch Rp 300,000, Household reserve Rp 1,500,000,
  Fuel — household Rp 280,000, Vehicle upkeep Rp 200,000, Wife's needs
  Rp 500,000 — totalling exactly Rp 3,305,000/month. Daily trading
  Fuel (Rp 20,000/trading day, Rp 360,000 this month) and monthly
  household Fuel (Rp 280,000) are distinct categories and are never
  merged. Month to date: income Rp 8,140,000, expenses Rp 4,385,000,
  net Rp 3,755,000. The current week is unchanged from the v3 seed
  (today Thu 26 Nov: income Rp 300,000 / expense Rp 60,000 / profit
  Rp 240,000; this week Sun 22–Thu 26: income Rp 1,885,000 / expense
  Rp 180,000 / profit Rp 1,705,000). Seed key `laris.ledger.v4`
  (v4 re-seeds browsers that still hold the old v3 seed).
- **Dashboard** — today's income / expense / profit, this week's totals,
  **this month's totals** (income / expense / profit plus the household
  total, the contingency reserve, and trading vs household fuel, all
  computed from the ledger), top-selling items (bar chart) and top
  expense categories (donut chart), all computed locally. Inline SVG
  charts only.
- **Smart advice** — "Weekly insights" and "Ask Laris" chat, answered by
  Gemini Flash in the cloud over a compact ledger summary.
- **Hybrid transparency** — every AI answer carries a badge showing which
  backend *actually* served it ("On-device · Gemini Nano" / "Cloud · Gemini
  Flash"), read from `response.inferenceSource`. The status line on the main
  screen shows on-device availability on the current device.

## How the hybrid AI works

| Feature | Model | Why |
|---|---|---|
| Free-text categorization | Hybrid, `PREFER_ON_DEVICE` | Private daily notes stay on-device when possible; structured JSON output |
| Weekly insights | Cloud only, `gemini-3.5-flash-lite` | Heavier analysis |
| Ask Laris chat | Cloud only, `gemini-3.5-flash-lite` | Multi-turn chat is not supported on-device |

- `model.initializeDeviceModel()` is called lazily, once, inside the first AI
  button click (a user gesture), before any `generateContent()`.
- On-device availability is probed at startup via
  `window.LanguageModel?.availability()` (Chrome Prompt API); the probe never
  throws if the API is absent.
- Firebase AI Logic via the Gemini Developer API, Firebase project
  `laris-42c58` (Spark free plan, Analytics off). Text inference only.

## Firebase config

`src/firebase-config.js` is the single source of config. If any required field
is empty, Firebase is never initialized and every AI feature shows an honest
"Firebase not configured" state while the manual ledger keeps working.

## App Check (debug provider)

In dev builds (`npm run dev`), the app sets
`self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` **before** calling
`initializeAppCheck()`. The SDK then prints
`Firebase App Check debug token: "..."` to the browser console — safelist
that token in the Firebase console (App Check → Apps → Manage debug tokens).

SDK finding (firebase/app-check 13.4.0): `initializeAppCheck` requires a
`provider` (`CustomProvider | ReCaptchaV3Provider |
ReCaptchaEnterpriseProvider`); there is no built-in DebugProvider class in the
web SDK. Debug mode is triggered purely by the flag, and in debug mode the
token exchange uses the debug token instead of the provider. The app therefore
passes a `CustomProvider` (its `initialize()` is a no-op; its `getToken()` is
never reached while debug mode is on) and **invents no reCAPTCHA site key**.

TODO (production): replace the debug setup with a real
`ReCaptchaV3Provider(siteKey)` from the Firebase console and remove the debug
flag. Never commit a debug token.

## Known SDK deviations from the original brief

(Verified against the installed `firebase@13.4.0` types and runtime source —
the SDK wins over the brief.)

1. `response.inferenceSource` returns `"on_device"` / `"in_cloud"` (lowercase
   snake_case), not `"ON_DEVICE"` / `"IN_CLOUD"`. Badge code normalizes case.
2. When `mode` is set in `getGenerativeModel`, a top-level `model` key is
   **ignored** (the runtime warns). The cloud model must be named inside
   `inCloudParams: { model: "gemini-3.5-flash-lite" }`.
3. Default cloud fallback for hybrid mode is `gemini-3.5-flash-lite`
   (confirmed in SDK source); the app names `gemini-3.5-flash-lite` explicitly so
   the fallback is deterministic.

## Tech

Vite + vanilla JS + Firebase JS SDK (`firebase@13.4.0`). No frameworks, no CDN
dependencies, system font stack, inline SVG charts only. No external network
requests except Firebase.

## Honesty rules

- Never a mocked or faked AI response; never a hardcoded badge; never an
  invented config. If AI is unavailable, the UI says so plainly.
- 0 console errors on load when Firebase is unconfigured.
