# Laris — Build Plan (v1)

Smart Ledger for Small Traders — #BuildHybridAI 2026 (Devpost, Google Firebase).
Mobile-first web app, English UI, for Indonesian warung owners.

## Architecture
- **Vite + vanilla JS**, Firebase JS SDK via npm (`firebase` package, `firebase/ai` module).
- No frameworks, no CDN deps, system font stack, inline SVG charts only.
- No external network requests except Firebase (when configured).
- Files:
  - `index.html` — shell + UI skeleton
  - `src/main.js` — UI + wiring, dashboard rendering, ledger CRUD
  - `src/ai.js` — all Firebase AI Logic (lazy init guard, categorize, insights, chat, `inferenceSource` handling)
  - `src/store.js` — localStorage ledger + seed data (full calendar month to date, dates relative to today)
  - `src/charts.js` — inline SVG bar/donut charts
  - `src/styles.css`
  - `src/firebase-config.js` — placeholder config ONLY (empty strings)
  - `vite.config.js`, `package.json`, `README.md`

## API decisions (Firebase AI Logic — hybrid)
- Imports: `getAI, getGenerativeModel, GoogleAIBackend, InferenceMode` from `firebase/ai`.
- `getAI(app, { backend: new GoogleAIBackend() })`.
- Free-text categorization: `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE })`
  with `generationConfig: { responseMimeType: "application/json", responseSchema }`.
  Default cloud fallback model is `gemini-3.5-flash-lite` (SDK v13+); the app
  names `gemini-3.5-flash-lite` explicitly in `inCloudParams`. (An earlier
  draft suggested `gemini-2.5-flash` — verified 26 Nov 2026 that the endpoint
  404s for new users; `gemini-3.8-flash` was capacity-blocked with HTTP 500.)
- Insights + chat: dedicated cloud model `gemini-3.5-flash-lite`, `InferenceMode.ONLY_IN_CLOUD`.
  Chat is cloud-only because multi-turn chat is NOT supported on-device.
- `model.initializeDeviceModel(progressCallback)` called lazily, once, inside the first
  AI button click handler, BEFORE any `generateContent()`.
- Backend badge uses `result.response.inferenceSource` ONLY (`'on_device'` → "On-device ·
  Gemini Nano", `'in_cloud'` → "Cloud · Gemini Flash"; lowercase snake_case in
  SDK 13.x). Never inferred from requested mode.
- Startup probe: `window.LanguageModel?.availability()` guarded with try/catch;
  status line on the main screen reports available / downloading / downloadable /
  unavailable / not present on this device. Never throws.
- App Check: `initializeAppCheck` with debug-token flag (`self.FIREBASE_APPCHECK_DEBUG_TOKEN = true`
  BEFORE init) for localhost dev only; no real reCAPTCHA key exists yet — documented as a
  TODO in README. Never commit a real token/key.

## Config / honesty rules
- `src/firebase-config.js` exports the REAL config for Firebase project
  `laris-42c58` (Spark free plan, Analytics off, Firebase AI Logic enabled via
  the Gemini Developer API) — the only place config lives. The
  "Firebase not configured" state stays only as a safety net if a field is
  ever emptied: the app then does NOT initialize Firebase at all, AI features
  show an honest disabled state, and the quick manual form stays usable.
- App Check (dev builds): `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` is set
  BEFORE `initializeAppCheck()`; the SDK prints the debug token to the
  console for safelisting. `initializeAppCheck` requires a provider (SDK
  13.4.0 types: `CustomProvider | ReCaptchaV3Provider |
  ReCaptchaEnterpriseProvider` — no built-in DebugProvider class), so the app
  passes a `CustomProvider` whose `getToken()` is never reached in debug mode.
  No reCAPTCHA site key is invented. Production TODO: real
  `ReCaptchaV3Provider(siteKey)`, remove the debug flag.
- 0 console errors on load with missing config.

## Data
- Ledger in localStorage (`laris.ledger.v4`). Seed = the owner's REAL daily
  numbers (IDR), the full calendar month to date (1 Nov – today),
  trading 5 days a week (Wed–Sun) with his wife helping on trading days
  and Mon/Tue as days off: quiet day gross 300,000 / busy day gross
  450,000; daily expenses Kitchen 35,000 + Kids' allowance 5,000 +
  Fuel 20,000 = 60,000 / trading day (off days have no entries); daily
  net 240,000 quiet / 390,000 busy; revolving trading capital
  150,000 (`STARTING_CAPITAL` in `store.js`, shown on the dashboard and
  in the AI summary). Month to date (1–26 Nov 2026): 18 trading days
  (10 busy + 8 quiet), trading income 6,900,000, trading expenses
  1,080,000, trading net 5,820,000. Plus two labour income streams
  (no capital): four weekly PKL cleaning wages of 135,000 (540,000)
  and one monthly cafe payment of 700,000 (yard cleaning + waste
  disposal) dated inside the current week. Plus the monthly household
  bills, one entry each, spread 1–19 Nov (none in the current week):
  Electricity 100,000, Wifi 250,000, Rice 10 kg 175,000, School lunch
  300,000, Household reserve 1,500,000, Fuel — household 280,000,
  Vehicle upkeep 200,000, Wife's needs 500,000 = exactly 3,305,000.
  Daily trading Fuel and monthly household Fuel are distinct categories,
  never merged. Month to date: income 8,140,000, expenses 4,385,000,
  net 3,755,000. The current week is unchanged from v3 (today Thu 26
  Nov: 300,000 / 60,000 / 240,000; this week Sun 22–Thu 26: 1,885,000 /
  180,000 / 1,705,000) — every new v4 entry is dated 19 Nov or earlier.
  Trading income is split into plausible daily sales entries
  (two per day, morning/afternoon; dates relative to today so "today"
  always has data). No other business numbers are invented.
- Dashboard (today / this week / **this month**, top items, top expense categories)
  computed locally. The "This month" summary sums the full calendar
  month so the monthly household bills are weighed against a full month
  of income. A day's trading net is 1.6–2.6x the revolving capital;
  the 5-trading-day net is 11.0x — the dashboard note states both, computed
  from the ledger, so the weekly multiple is never mistaken for the daily one.

## Intentionally deferred (post-v1)
- Firebase Auth / Firestore sync (local-only v1; multi-device sync is a later step).
- Real reCAPTCHA App Check key (needs the real Firebase project).
- PWA / offline install, export CSV, multi-currency.
- Voice input for the free-text entry.
