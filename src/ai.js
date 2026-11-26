// All Firebase AI Logic lives here. No other file touches Firebase.
//
// Verified against firebase@13.4.0 (installed):
// - `getAI(app, { backend: new GoogleAIBackend() })`
// - Hybrid model: `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE,
//   inCloudParams: { model: "gemini-3.5-flash-lite" } })`
// - Cloud model: `getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD,
//   inCloudParams: { model: "gemini-3.5-flash-lite" } })`
//   NOTE: in SDK 13.x, when `mode` is present, a top-level `model` key is
//   IGNORED (the runtime warns and only reads `inCloudParams.model`). So the
//   cloud model MUST be named inside `inCloudParams` — this differs from the
//   brief's `{ model, mode }` shorthand. Default cloud fallback for hybrid
//   mode is `gemini-3.5-flash-lite` (confirmed in the SDK source); we name
//   it explicitly so the fallback is deterministic.
//   Model history (26 Nov 2026, all verified live against the Vertex AI
//   endpoint): the cloud model was `gemini-2.5-flash` → 404 "no longer
//   available to new users", endpoint recommended `gemini-3.8-flash` → 500
//   "currently experiencing high demand" on 4 attempts over ~30 min →
//   switched to the SDK's default fallback `gemini-3.5-flash-lite`, which
//   answers (HTTP 200, real insights + badge observed).
// - `result.response.inferenceSource` is `"on_device"` / `"in_cloud"`
//   (lowercase snake_case in SDK 13.x), NOT `"ON_DEVICE"` / `"IN_CLOUD"`.
//   Badge code normalizes case, so either spelling is handled.
// - Structured output: `generationConfig: { responseMimeType:
//   "application/json", responseSchema: Schema.object({...}) }`.
// - `model.initializeDeviceModel(progressCb)` must run after a user
//   interaction and before the first `generateContent()` — called lazily
//   inside the first AI button handler.
// - Multi-turn chat is NOT supported on-device: chat uses the cloud model only.

import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

export const NOT_CONFIGURED_MSG =
  "Firebase not configured — add your config in src/firebase-config.js";

// Switched 26 Nov 2026 from gemini-3.8-flash: that model returned HTTP 500
// "currently experiencing high demand" on 4 attempts over ~30 min, while
// gemini-3.5-flash-lite (the SDK's default hybrid fallback) answers.
// See the header comment for the full model history.
const CLOUD_MODEL = "gemini-3.5-flash-lite";

let app = null;
let ai = null;
let hybridModel = null;
let cloudModel = null;
let deviceModelInitStarted = false;
let deviceModelReady = null; // Promise<void> | null

function missingConfigError() {
  return new Error(NOT_CONFIGURED_MSG);
}

// --- Startup probe: Chrome Prompt API (on-device Gemini Nano) -------------
// Guarded: never throws, never touches Firebase.
export async function probeOnDevice() {
  try {
    const LM = window.LanguageModel;
    if (!LM || typeof LM.availability !== "function") return "not-present";
    const status = await LM.availability();
    // 'available' | 'downloading' | 'downloadable' | 'unavailable'
    return typeof status === "string" ? status : "unknown";
  } catch {
    return "unknown";
  }
}

// --- Lazy Firebase init (only when config is present) ---------------------
async function ensureAI() {
  if (!isFirebaseConfigured()) throw missingConfigError();
  if (ai) return ai;
  const { initializeApp } = await import("firebase/app");
  const { getAI, GoogleAIBackend } = await import("firebase/ai");
  app = initializeApp(firebaseConfig);
  await initAppCheck(app);
  ai = getAI(app, { backend: new GoogleAIBackend() });
  return ai;
}

// --- App Check (debug provider) -------------------------------------------
// SDK finding (firebase/app-check 13.4.0, verified against its own types and
// source): `initializeAppCheck(app, options)` REQUIRES `options.provider` of
// type `CustomProvider | ReCaptchaV3Provider | ReCaptchaEnterpriseProvider` —
// there is NO built-in DebugProvider class in the web SDK. Debug mode is
// instead triggered by setting `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true`
// BEFORE `initializeAppCheck()`; the SDK then generates a debug token,
// prints `Firebase App Check debug token: "..."` to the console, and uses
// the debug-token exchange path instead of the provider whenever a token is
// needed. `_activate()` still calls `provider.initialize(app)`, so a provider
// object must be supplied — we use `CustomProvider`, whose `initialize()`
// is a no-op (just stores the app) and whose `getToken()` is never reached
// while debug mode is on. No reCAPTCHA site key is invented here.
// TODO (production): replace this with a real `ReCaptchaV3Provider(siteKey)`
// from the Firebase console and remove the debug flag. The debug token
// printed in the console must be safelisted in the Firebase console
// (App Check > Apps > Manage debug tokens). Never commit a debug token.
async function initAppCheck(firebaseApp) {
  try {
    const { initializeAppCheck, CustomProvider } = await import(
      "firebase/app-check"
    );
    if (import.meta.env.DEV) {
      // Debug build only: enables the App Check debug flow. Must be set
      // BEFORE initializeAppCheck is called.
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(firebaseApp, {
      provider: new CustomProvider({
        getToken: async () => {
          // Only reachable if debug mode is off; there is no custom token
          // backend for this project. Debug mode (dev builds) never calls this.
          throw new Error(
            "App Check: no custom token provider configured — use the debug token flow in dev, or a reCAPTCHA provider in production."
          );
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    // App Check is best-effort; a failure here must not break AI calls.
    // Log it plainly so the verifier can see it — do not swallow silently.
    console.warn("[Laris] App Check init skipped/failed:", err);
  }
}

async function getHybridModel() {
  const service = await ensureAI();
  if (hybridModel) return hybridModel;
  const { getGenerativeModel, InferenceMode } = await import("firebase/ai");
  hybridModel = getGenerativeModel(service, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: CLOUD_MODEL },
  });
  return hybridModel;
}

async function getCloudModel() {
  const service = await ensureAI();
  if (cloudModel) return cloudModel;
  const { getGenerativeModel, InferenceMode } = await import("firebase/ai");
  cloudModel = getGenerativeModel(service, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: CLOUD_MODEL },
  });
  return cloudModel;
}

// On-device init is best-effort preparation, NEVER a gate for the cloud
// fallback. In headless Chrome here, initializeDeviceModel once hung for
// 2+ minutes (stalled model download) while the categorize call waited on
// it — the user saw "Preparing the on-device model…" and nothing else.
// Cap the wait: if init has not settled in DEVICE_INIT_TIMEOUT_MS, drop
// the cached promise (a later call retries) and let the caller proceed;
// generateContent with PREFER_ON_DEVICE falls back to the cloud on its own.
// (B-6, found while re-verifying test 5.)
const DEVICE_INIT_TIMEOUT_MS = 30000;

// Must be called from a user gesture, once, before the first hybrid call.
// Resolves "ready" when the device model is prepared, "timeout" when the
// wait was capped, and rejects only if init fails fast.
export async function ensureDeviceModelReady(onProgress) {
  if (!isFirebaseConfigured()) throw missingConfigError();
  if (deviceModelReady) return deviceModelReady;
  deviceModelInitStarted = true;
  const model = await getHybridModel();
  let timeoutId;
  const timeout = new Promise((resolve) => {
    timeoutId = setTimeout(() => {
      deviceModelReady = null;
      deviceModelInitStarted = false;
      resolve("timeout");
    }, DEVICE_INIT_TIMEOUT_MS);
  });
  deviceModelReady = model
    .initializeDeviceModel((p) => {
      if (typeof onProgress === "function") onProgress(p);
    })
    .then(() => {
      clearTimeout(timeoutId);
      return "ready";
    })
    .catch((err) => {
      // On-device download/init failure is not fatal: PREFER_ON_DEVICE
      // falls back to cloud automatically. Clear the cached promise so a
      // later attempt can retry.
      clearTimeout(timeoutId);
      deviceModelReady = null;
      deviceModelInitStarted = false;
      throw err;
    });
  return Promise.race([deviceModelReady, timeout]);
}

export function deviceInitStarted() {
  return deviceModelInitStarted;
}

// --- Badge: which backend ACTUALLY served the response ---------------------
// Reads `response.inferenceSource` only — never the requested mode.
// SDK 13.x returns "on_device" / "in_cloud" (lowercase); normalized here.
export function badgeForInferenceSource(source) {
  const s = String(source || "").toLowerCase();
  if (s === "on_device" || s === "on-device") {
    return { label: "On-device · Gemini Nano", kind: "on-device" };
  }
  if (s === "in_cloud" || s === "in-cloud") {
    return { label: "Cloud · Gemini Flash", kind: "cloud" };
  }
  return { label: "Backend unknown", kind: "unknown" };
}

// --- Free-text categorization (hybrid: prefer on-device) -------------------
export async function categorizeTransaction(text, onProgress) {
  if (!isFirebaseConfigured()) throw missingConfigError();
  const model = await getHybridModel();
  // initializeDeviceModel must run after a user interaction and before
  // generateContent; categorizeTransaction is always called from a click.
  // Init is best-effort (B-6): if it fails or times out, generateContent
  // still runs and PREFER_ON_DEVICE falls back to the cloud automatically.
  try {
    await ensureDeviceModelReady(onProgress);
  } catch (err) {
    console.warn("[Laris] On-device init unavailable, using cloud fallback:", err);
  }

  const { Schema } = await import("firebase/ai");
  const schema = Schema.object({
    properties: {
      kind: Schema.enumString({ enum: ["income", "expense"] }),
      category: Schema.string({
        description:
          "Category: for income one of 'Trading' (daily sales), 'Cleaning — PKL' (weekly cleaning wage at the street-vendor area, PKL), 'Cafe' (monthly yard cleaning + waste disposal at the cafe); for expenses one of 'Kitchen', 'Kids' allowance', 'Fuel' (daily trading fuel), or a monthly household bill: 'Electricity', 'Wifi', 'Rice', 'School lunch', 'Household reserve', 'Fuel — household' (monthly household fuel — never the daily trading 'Fuel'), 'Vehicle upkeep', 'Wife's needs'",
      }),
      item: Schema.string({ description: "The product or item name" }),
      qty: Schema.number({ description: "Quantity, default 1 if not stated" }),
      unitPrice: Schema.number({ description: "Price per unit in IDR" }),
      amount: Schema.number({ description: "Total amount in IDR (qty * unitPrice)" }),
    },
  });

  const prompt = `Parse this warung (small Indonesian shop) transaction into JSON.
Rules: "sold", "sell", "sales", "customer bought" means income (category "Trading"); cleaning work at the street-vendor area (PKL) means income (category "Cleaning — PKL"); yard cleaning or waste disposal at the cafe means income (category "Cafe"); spending on kitchen/food, children's pocket money, or fuel means expense (category "Kitchen", "Kids' allowance", or "Fuel"). A monthly household bill means expense in its own category: electricity ("Electricity"), wifi ("Wifi"), rice ("Rice"), children's school lunch money ("School lunch"), household contingency reserve ("Household reserve"), household fuel ("Fuel — household" — never the daily trading "Fuel"), vehicle oil/spares ("Vehicle upkeep"), wife's needs ("Wife's needs").
Use IDR (Indonesian rupiah) as the currency; numbers only, no "Rp" or commas.
If quantity is not stated, use 1. If unit price is not stated but a total is, set unitPrice = total and qty = 1.
amount must equal qty * unitPrice.
Reply with ONLY a JSON object, no other text, no markdown fences.
Transaction: "${text}"`;

  const result = await model.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: schema,
    },
  });
  const rawText = result.response.text();
  // Robust parse: on-device responses may not always honor the JSON schema
  // constraint, so fall back to extracting the first {...} block.
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI returned text that is not JSON: " + rawText.slice(0, 120));
    parsed = JSON.parse(match[0]);
  }
  const qty = Number(parsed.qty) || 1;
  const unitPrice = Number(parsed.unitPrice) || 0;
  const entry = {
    kind: parsed.kind === "expense" ? "expense" : "income",
    category: String(parsed.category || (parsed.kind === "expense" ? "Kitchen" : "Trading")),
    item: String(parsed.item || text.slice(0, 40)),
    qty,
    unitPrice,
    amount: Number(parsed.amount) || qty * unitPrice,
  };
  return { entry, inferenceSource: result.response.inferenceSource };
}

// --- Weekly insights (cloud only) ------------------------------------------
export async function getWeeklyInsights(summaryText) {
  if (!isFirebaseConfigured()) throw missingConfigError();
  const model = await getCloudModel();
  const prompt = `You are Laris, a friendly business advisor for an Indonesian warung (small shop) owner who trades 5 days a week (Wed–Sun), helped by his wife on trading days, with Mon/Tue as days off.
Here is the shop's ledger summary (amounts in IDR):
${summaryText}
Give 3 to 5 concrete, short suggestions the owner can act on this week: what to restock, what to price differently, and any cash-flow warning.
Compare busy days with quiet days inside this month (the seed covers the full calendar month to date) and relate a single day's trading net to the revolving capital stated in the summary — say plainly how many times the capital one day's net covers. Mention the 2 days off each week: they are rest days with no trading and no expenses, not lost sales days.
Remember the three income streams: daily trading (5 days a week), a weekly PKL cleaning wage, and a monthly cafe payment (yard cleaning + waste disposal) — do not treat the monthly cafe payment as if it arrives every week, and do not treat the revolving capital as a weekly budget.
Consider the monthly household expenses in the summary (total plus the contingency reserve): judge cash flow by the full month's balance, not by a single week — the household total is a monthly cost, so do not present it as a weekly cost and do not warn about it as if it repeats every week. Daily trading fuel and monthly household fuel are two separate categories — never merge them. The household reserve is money set aside, not trading stock.
Use plain language, short bullet points, and real numbers from the summary. Do not invent items or amounts that are not in the summary.`;
  const result = await model.generateContent(prompt);
  return { text: result.response.text(), inferenceSource: result.response.inferenceSource };
}

// --- Ask Laris chat (cloud only — multi-turn chat is not supported on-device)
const chatHistory = []; // [{ role: "user"|"model", text }]

export function resetChat() {
  chatHistory.length = 0;
}

export async function askLaris(question, summaryText) {
  if (!isFirebaseConfigured()) throw missingConfigError();
  const model = await getCloudModel();
  const chat = model.startChat({
    history: [
      {
        role: "user",
        parts: [
          {
            text: `You are Laris, a friendly advisor for an Indonesian warung owner. Answer using only the ledger summary below and general shopkeeping sense. Amounts are in IDR. Keep answers short and practical.\n\nLEDGER SUMMARY:\n${summaryText}`,
          },
        ],
      },
      {
        role: "model",
        parts: [{ text: "Understood. I will answer based on your ledger summary." }],
      },
      ...chatHistory.flatMap((turn) => [
        {
          role: turn.role,
          parts: [{ text: turn.text }],
        },
      ]),
    ],
  });
  const result = await chat.sendMessage(question);
  const text = result.response.text();
  chatHistory.push({ role: "user", text: question });
  chatHistory.push({ role: "model", text });
  // Keep only the last few turns as context.
  while (chatHistory.length > 6) chatHistory.splice(0, 2);
  return { text, inferenceSource: result.response.inferenceSource };
}
