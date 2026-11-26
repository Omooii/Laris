// Ledger store: localStorage persistence + seed data + local summaries.
// All dashboard numbers are computed locally from the ledger — no AI needed.

const STORAGE_KEY = "laris.ledger.v4";

// Tatang's real business categories (English UI).
export const INCOME_CATEGORIES = ["Trading", "Cleaning — PKL", "Cafe"];

// Daily trading costs (Kitchen / Kids' allowance / Fuel) are charged ONLY
// on trading days. The 8 household categories below are MONTHLY bills —
// one entry each per month, dated across the month, never on a trading
// day's cost list. "Fuel" (daily trading fuel, 20,000/trading day) and
// "Fuel — household" (monthly household fuel, 280,000/month) are DISTINCT
// categories and must never be merged.
export const EXPENSE_CATEGORIES = [
  "Kitchen",
  "Kids' allowance",
  "Fuel",
  "Electricity",
  "Wifi",
  "Rice",
  "School lunch",
  "Household reserve",
  "Fuel — household",
  "Vehicle upkeep",
  "Wife's needs",
];

export const HOUSEHOLD_EXPENSE_CATEGORIES = [
  "Electricity",
  "Wifi",
  "Rice",
  "School lunch",
  "Household reserve",
  "Fuel — household",
  "Vehicle upkeep",
  "Wife's needs",
];

// Revolving trading capital (modal awal) for Tatang's side business, in
// IDR. It is reused every trading day — not a weekly budget.
export const STARTING_CAPITAL = 150000;

export const ALL_CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];

function uid() {
  return `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function atDayOffset(daysAgo, hour, minute) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// Seed data — Tatang's REAL business numbers (DAILY trading, IDR).
// Trading runs 5 days a week — Wed–Sun — with Mon/Tue as days off, run
// by Tatang helped by his wife on trading days. Verified arithmetic —
// no other business numbers are invented:
//   Trading income (gross) per day: quiet day 300,000, busy day 450,000.
//   Daily expenses: Kitchen 35,000 + Kids' allowance 5,000 + Fuel 20,000
//     = 60,000/day, ONLY on trading days (off days have no entries).
//   Daily trading net: 240,000 (quiet) / 390,000 (busy).
//   Revolving trading capital (modal awal): 150,000 (STARTING_CAPITAL),
//     reused each trading day. A day's trading net is 1.6x–2.6x that
//     capital.
// The seed covers the FULL CALENDAR MONTH TO DATE (1 Nov – today),
// not just one week — because the monthly household bills below
// (3,305,000/month) must be weighed against a full month of income.
// Dating a full month of bills inside a single week of income would
// make the monthly balance deeply negative and unrealistic, so the
// seed is extended backwards in time with the SAME weekday rule.
// The day pattern is derived from each date's weekday, so ANY window
// seeds trading days Wed–Sun (getDay() 3,4,5,6,0) and days off Mon/Tue
// (1,2); busy days Fri/Sat/Sun (5,6,0) at 450,000, quiet Wed/Thu (3,4)
// at 300,000.
// Month to date (1–26 Nov 2026, today Thu 26 Nov): 18 trading days —
//   10 busy + 8 quiet. Trading income: 10 x 450,000 + 8 x 300,000 =
//   6,900,000. Trading expenses: 18 x 60,000 = 1,080,000 (Kitchen
//   630,000 + Kids' allowance 90,000 + Fuel 360,000).
//   Trading net for the month to date: 6,900,000 - 1,080,000 = 5,820,000.
// Two more income streams (labour, no capital needed):
//   Cleaning — PKL (buruh kebersihan, street-vendor area): ONE weekly
//     wage of exactly 135,000, paid weekly on Wednesdays — FOUR entries
//     in the month to date (1, 8, 15 and 22 days ago), totalling 540,000.
//     The most recent one is dated 1 day ago, inside the current week.
//   Cafe (yard cleaning + waste disposal at the cafe): ONE monthly
//     payment of exactly 700,000, dated 1 day ago so it falls inside
//     the current week and inside this calendar week, so it appears in
//     this week's totals. The waste income belongs to this cafe job —
//     there is NO standalone "Waste disposal" category or gig.
// Monthly HOUSEHOLD expenses (separate from daily trading costs), ONE
// entry each for the month, spread across 1–19 Nov so none lands in
// the current week (22–26 Nov) or the last 7 days:
//   Electricity 100,000 (3 Nov) + Wifi 250,000 (5 Nov) + Rice 10 kg
//   175,000 (7 Nov) + School lunch 300,000 (10 Nov) + Household reserve
//   1,500,000 (1 Nov) + Fuel — household 280,000 (13 Nov) + Vehicle
//   upkeep 200,000 (16 Nov) + Wife's needs 500,000 (19 Nov)
//   = exactly 3,305,000/month. "Fuel — household" is a DISTINCT
//   category from the daily trading "Fuel" (20,000/trading day);
//   the two are never merged in totals or charts.
// Grand totals for the month to date (1–26 Nov 2026): income
//   6,900,000 + 540,000 + 700,000 = 8,140,000; expenses 1,080,000 +
//   3,305,000 = 4,385,000; net 3,755,000.
// The CURRENT WEEK is UNCHANGED from the v3 seed: the 7-day window
// ending today (20–26 Nov) holds exactly the v3 entries — Fri 20 Nov
// busy, Sat 21 busy, Sun 22 busy, Mon 23 OFF, Tue 24 OFF, Wed 25 quiet,
// Thu 26 quiet — plus the PKL (135,000) and Cafe (700,000) entries
// dated 1 day ago. Every new entry in v4 is dated 7+ days ago
// (19 Nov or earlier), so today, this calendar week (Sun 22–Thu 26)
// and the last 7 days keep their v3 numbers exactly:
//   Today (Thu 26): income 300,000 / expense 60,000 / profit 240,000.
//   This week (Sun 22–Thu 26): income 1,885,000 / expense 180,000 /
//     profit 1,705,000.
// Each trading day's sales are split into two entries (morning 60% /
// afternoon 40%): busy 270,000 + 180,000; quiet 180,000 + 120,000.
// Total seeded entries: 18 trading days x 5 = 90 + 4 PKL + 1 cafe +
//   8 household = 103.
function tradingDayFor(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const dow = d.getDay(); // 0 = Sunday
  if (dow === 1 || dow === 2) return null; // Mon/Tue: days off, no trading
  // Busy: Fri/Sat/Sun; quiet: Wed/Thu.
  return { daysAgo, total: dow === 5 || dow === 6 || dow === 0 ? 450000 : 300000 };
}

// Full month to date: daysAgo 25 (= 1 Nov) through 0 (= today).
const ALL_TRADING_DAYS = Array.from({ length: 26 }, (_, i) => 25 - i)
  .map(tradingDayFor)
  .filter((d) => d !== null);

// The current 7-day window (daysAgo 6..0) keeps the v3 seed exactly —
// same days, same amounts, same item names. Earlier days are seeded
// separately so extending backwards never renumbers the current week.
const CURRENT_WEEK_DAYS = ALL_TRADING_DAYS.filter((d) => d.daysAgo <= 6);
const EARLIER_TRADING_DAYS = ALL_TRADING_DAYS.filter((d) => d.daysAgo > 6);

// Monthly household expenses: [category, amount, daysAgo, hour, minute, item].
// Dates are spread across 1–19 Nov (daysAgo 25..7 on 26 Nov) — none in
// the current week or the last 7 days. One entry each, exact amounts.
const MONTHLY_HOUSEHOLD = [
  ["Household reserve", 1500000, 25, 9, 0, "Household contingency reserve (monthly)"],
  ["Electricity", 100000, 23, 10, 0, "Electricity bill (monthly)"],
  ["Wifi", 250000, 21, 10, 0, "Wifi bill (monthly)"],
  ["Rice", 175000, 19, 11, 0, "Rice 10 kg (monthly)"],
  ["School lunch", 300000, 16, 7, 30, "Children's school lunch money (monthly)"],
  ["Fuel — household", 280000, 13, 8, 0, "Fuel — household (monthly)"],
  ["Vehicle upkeep", 200000, 10, 9, 0, "Vehicle oil & spares reserve (monthly)"],
  ["Wife's needs", 500000, 7, 12, 0, "Wife's needs (monthly)"],
];

// PKL weekly wages in the month to date: Wednesdays, 22/15/8/1 days ago
// on 26 Nov (the 1-day-ago one is the v3 entry, kept as-is below).
const PKL_DAYS_AGO = [22, 15, 8];

// Five plausible item-name pairs, one per trading day (oldest first).
const DAY_ITEMS = [
  ["Snacks", "Drinks"],
  ["Daily goods", "Instant noodles"],
  ["Coffee sachets", "Snacks"],
  ["Drinks", "Daily goods"],
  ["Snacks", "Instant noodles"],
];

function seedTransactions() {
  const out = [];
  const pushTradingDay = (day, items) => {
    // One day's trading, split morning 60% / afternoon 40%.
    const first = Math.round((day.total * 0.6) / 1000) * 1000;
    const second = day.total - first;
    const [itemA, itemB] = items;
    out.push({
      id: uid(),
      createdAt: atDayOffset(day.daysAgo, 8, 15),
      kind: "income",
      category: "Trading",
      item: itemA,
      qty: 1,
      unitPrice: first,
      amount: first,
    });
    out.push({
      id: uid(),
      createdAt: atDayOffset(day.daysAgo, 16, 40),
      kind: "income",
      category: "Trading",
      item: itemB,
      qty: 1,
      unitPrice: second,
      amount: second,
    });
    // That day's three expenses: Kitchen 35,000, Kids' allowance
    // 5,000, Fuel 20,000 — total exactly 60,000 per day.
    const expenses = [
      ["Fuel", 20000, 7, 0, "Fuel for the day"],
      ["Kitchen", 35000, 12, 30, "Kitchen / food"],
      ["Kids' allowance", 5000, 15, 0, "Kids' pocket money"],
    ];
    for (const [category, amount, h, m, item] of expenses) {
      out.push({
        id: uid(),
        createdAt: atDayOffset(day.daysAgo, h, m),
        kind: "expense",
        category,
        item,
        qty: 1,
        unitPrice: amount,
        amount,
      });
    }
  };
  // Earlier month-to-date trading days first (oldest first), then the
  // current week exactly as in v3.
  EARLIER_TRADING_DAYS.forEach((day, i) =>
    pushTradingDay(day, DAY_ITEMS[i % DAY_ITEMS.length])
  );
  CURRENT_WEEK_DAYS.forEach((day, i) =>
    pushTradingDay(day, DAY_ITEMS[i % DAY_ITEMS.length])
  );
  // Cleaning — PKL: ONE weekly wage of exactly 135,000, paid weekly on
  // Wednesdays. The 1-day-ago entry is the v3 one (inside the current
  // week); the other three are the earlier weeks of this month.
  for (const daysAgo of [...PKL_DAYS_AGO, 1]) {
    out.push({
      id: uid(),
      createdAt: atDayOffset(daysAgo, 17, 0),
      kind: "income",
      category: "Cleaning — PKL",
      item: "Cleaning wages — PKL (weekly)",
      qty: 1,
      unitPrice: 135000,
      amount: 135000,
    });
  }
  // Cafe: ONE monthly payment of exactly 700,000 for yard cleaning +
  // waste disposal at the cafe, dated 1 day ago — inside the seeded
  // week and inside this calendar week.
  out.push({
    id: uid(),
    createdAt: atDayOffset(1, 10, 0),
    kind: "income",
    category: "Cafe",
    item: "Cafe — yard cleaning + waste disposal (monthly)",
    qty: 1,
    unitPrice: 700000,
    amount: 700000,
  });
  // Monthly household expenses: one entry each, exact amounts, spread
  // across 1–19 Nov. "Fuel — household" stays a separate category
  // from the daily trading "Fuel".
  for (const [category, amount, daysAgo, h, m, item] of MONTHLY_HOUSEHOLD) {
    out.push({
      id: uid(),
      createdAt: atDayOffset(daysAgo, h, m),
      kind: "expense",
      category,
      item,
      qty: 1,
      unitPrice: amount,
      amount,
    });
  }
  return out;
}

export function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Corrupt storage: fall through to seed.
  }
  const seeded = seedTransactions();
  saveTransactions(seeded);
  return seeded;
}

export function saveTransactions(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

export function addTransaction(tx) {
  const list = loadTransactions();
  const entry = {
    id: uid(),
    createdAt: new Date().toISOString(),
    ...tx,
    amount: tx.qty * tx.unitPrice,
  };
  list.push(entry);
  saveTransactions(list);
  return entry;
}

export function updateTransaction(id, patch) {
  const list = loadTransactions();
  const i = list.findIndex((t) => t.id === id);
  if (i === -1) return null;
  list[i] = { ...list[i], ...patch, amount: (patch.qty ?? list[i].qty) * (patch.unitPrice ?? list[i].unitPrice) };
  saveTransactions(list);
  return list[i];
}

export function deleteTransaction(id) {
  saveTransactions(loadTransactions().filter((t) => t.id !== id));
}

export function resetToSeed() {
  const seeded = seedTransactions();
  saveTransactions(seeded);
  return seeded;
}

// --- Local summaries -------------------------------------------------------

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function startOfWeek(d) {
  const c = new Date(d);
  const day = c.getDay(); // 0 = Sunday
  c.setDate(c.getDate() - day);
  c.setHours(0, 0, 0, 0);
  return c;
}

export function summarize(list, now = new Date()) {
  const todayList = list.filter((t) => sameDay(new Date(t.createdAt), now));
  const weekStart = startOfWeek(now);
  const weekList = list.filter((t) => new Date(t.createdAt) >= weekStart);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthList = list.filter((t) => new Date(t.createdAt) >= monthStart);
  const lastWeekStart = new Date(weekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  const lastWeekList = list.filter(
    (t) => new Date(t.createdAt) >= lastWeekStart && new Date(t.createdAt) < weekStart
  );

  const totals = (arr) => ({
    income: arr.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0),
    expense: arr.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0),
  });
  const t = totals(todayList);
  const w = totals(weekList);
  const m = totals(monthList);
  const lw = totals(lastWeekList);
  // Monthly household bills (computed from the ledger, never hardcoded):
  // the 8 HOUSEHOLD_EXPENSE_CATEGORIES, one entry each per month.
  const householdList = monthList.filter(
    (tx) => tx.kind === "expense" && HOUSEHOLD_EXPENSE_CATEGORIES.includes(tx.category)
  );
  const householdExpense = householdList.reduce((s, tx) => s + tx.amount, 0);
  const householdReserve = householdList
    .filter((tx) => tx.category === "Household reserve")
    .reduce((s, tx) => s + tx.amount, 0);
  // Fuel kept strictly separate: daily trading "Fuel" vs monthly
  // "Fuel — household" — two categories, two totals, never merged.
  const fuelTrading = monthList
    .filter((tx) => tx.kind === "expense" && tx.category === "Fuel")
    .reduce((s, tx) => s + tx.amount, 0);
  const fuelHousehold = monthList
    .filter((tx) => tx.kind === "expense" && tx.category === "Fuel — household")
    .reduce((s, tx) => s + tx.amount, 0);

  // Top-selling items by revenue (income only).
  const byItem = new Map();
  for (const tx of list) {
    if (tx.kind !== "income") continue;
    const cur = byItem.get(tx.item) || { item: tx.item, qty: 0, amount: 0 };
    cur.qty += tx.qty;
    cur.amount += tx.amount;
    byItem.set(tx.item, cur);
  }
  const topItems = [...byItem.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);

  // Top expense categories.
  const byCat = new Map();
  for (const tx of list) {
    if (tx.kind !== "expense") continue;
    const cur = byCat.get(tx.category) || { category: tx.category, amount: 0 };
    cur.amount += tx.amount;
    byCat.set(tx.category, cur);
  }
  const topExpenseCats = [...byCat.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);

  // Daily totals for the last 7 days (for the AI summary + trend).
  const daily = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dayList = list.filter((tx) => sameDay(new Date(tx.createdAt), d));
    const dt = totals(dayList);
    daily.push({
      date: d.toISOString().slice(0, 10),
      income: dt.income,
      expense: dt.expense,
      profit: dt.income - dt.expense,
    });
  }

  return {
    today: { ...t, profit: t.income - t.expense, count: todayList.length },
    week: { ...w, profit: w.income - w.expense, count: weekList.length },
    month: { ...m, profit: m.income - m.expense, count: monthList.length },
    monthHousehold: {
      expense: householdExpense,
      reserve: householdReserve,
      count: householdList.length,
    },
    monthFuel: { trading: fuelTrading, household: fuelHousehold },
    lastWeek: { ...lw, profit: lw.income - lw.expense, count: lastWeekList.length },
    startingCapital: STARTING_CAPITAL,
    topItems,
    topExpenseCats,
    daily,
    totalCount: list.length,
  };
}

// Daily trading net per day (Trading income minus that day's TRADING
// expenses only — Kitchen, Kids' allowance, daily Fuel). Monthly
// household bills are NOT trading costs and must never drag a day's
// trading net down, even when one lands on a trading day.
// Computed from the ledger. Busy days are Trading days totalling
// 450,000; quiet days total 300,000. Used by the dashboard note and the
// AI summary so the 240,000–390,000 daily-net range is never hardcoded.
export function dailyTradingNets(list) {
  const TRADING_EXPENSES = ["Kitchen", "Kids' allowance", "Fuel"];
  const byDate = new Map();
  for (const tx of list) {
    const date = new Date(tx.createdAt).toISOString().slice(0, 10);
    const cur = byDate.get(date) || { trading: 0, expense: 0 };
    if (tx.kind === "income" && tx.category === "Trading") cur.trading += tx.amount;
    if (tx.kind === "expense" && TRADING_EXPENSES.includes(tx.category))
      cur.expense += tx.amount;
    byDate.set(date, cur);
  }
  const tradingDays = [...byDate.values()].filter((d) => d.trading > 0);
  const nets = tradingDays.map((d) => d.trading - d.expense);
  return {
    days: tradingDays.length,
    busyDays: tradingDays.filter((d) => d.trading === 450000).length,
    quietDays: tradingDays.filter((d) => d.trading === 300000).length,
    min: nets.length ? Math.min(...nets) : 0,
    max: nets.length ? Math.max(...nets) : 0,
  };
}

// Compact text summary for the cloud AI (insights / chat context).
// All figures are computed from the ledger — nothing is hardcoded here.
// Includes the real business picture: revolving capital, daily trading
// (5 trading days + 2 days off, quiet vs busy days), the three income
// streams (daily Trading, weekly Cleaning — PKL wages, monthly Cafe
// income), the monthly household bills (one entry each per month,
// 3,305,000/month in total, computed — never hardcoded), and net profit
// as a multiple of the revolving capital. The seed covers the full
// calendar month to date, so the monthly balance is meaningful: a full
// month of household bills is weighed against a full month of income,
// not against a single week.
export function ledgerSummaryText(list) {
  const s = summarize(list);
  const nets = dailyTradingNets(list);
  const multiple = (profit) =>
    s.startingCapital > 0 ? (profit / s.startingCapital).toFixed(1) : "n/a";
  // Income by stream over the last 7 days (the seeded week).
  const weekDates = new Set(s.daily.map((d) => d.date));
  const byStream = { Trading: 0, "Cleaning — PKL": 0, Cafe: 0 };
  for (const tx of list) {
    if (tx.kind !== "income") continue;
    if (!weekDates.has(new Date(tx.createdAt).toISOString().slice(0, 10))) continue;
    if (tx.category in byStream) byStream[tx.category] += tx.amount;
  }
  // Income by stream over the calendar month to date (computed).
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthByStream = { Trading: 0, "Cleaning — PKL": 0, Cafe: 0 };
  let monthTradingExpense = 0;
  for (const tx of list) {
    if (new Date(tx.createdAt) < monthStart) continue;
    if (tx.kind === "income" && tx.category in monthByStream)
      monthByStream[tx.category] += tx.amount;
    if (
      tx.kind === "expense" &&
      ["Kitchen", "Kids' allowance", "Fuel"].includes(tx.category)
    )
      monthTradingExpense += tx.amount;
  }
  // Monthly household bills, itemised from the ledger (computed).
  const householdLines = HOUSEHOLD_EXPENSE_CATEGORIES.map((cat) => {
    const total = list
      .filter(
        (tx) =>
          tx.kind === "expense" &&
          tx.category === cat &&
          new Date(tx.createdAt) >= monthStart
      )
      .reduce((sum, tx) => sum + tx.amount, 0);
    return `${cat} ${total} IDR`;
  }).join("; ");
  const sevenDay = s.daily.reduce(
    (acc, d) => ({
      income: acc.income + d.income,
      expense: acc.expense + d.expense,
      profit: acc.profit + d.profit,
    }),
    { income: 0, expense: 0, profit: 0 }
  );
  const tradingNet7 = byStream.Trading - sevenDay.expense;
  const lines = [
    `Warung ledger summary (IDR). ${s.totalCount} transactions on record.`,
    `Built for a real family-run trade: Tatang runs the trading 5 days a week (Wed–Sun), helped by his wife on trading days, with Mon/Tue as days off.`,
    `Revolving trading capital: ${s.startingCapital} IDR (modal awal, reused every trading day — not a weekly budget).`,
    `Seeded scope: the full calendar month to date (1st of this month through today) — ${nets.days} trading days (${nets.busyDays} busy days, ${nets.quietDays} quiet days) and days off with no trading entries at all.`,
    `Today: income ${s.today.income}, expense ${s.today.expense}, profit ${s.today.profit}.`,
    `This calendar week so far: income ${s.week.income}, expense ${s.week.expense}, profit (net) ${s.week.profit}.`,
    `Last 7 days (the most recent seeded week): income ${sevenDay.income}, expense ${sevenDay.expense}, profit (net) ${sevenDay.profit}.`,
    `This calendar month so far: income ${s.month.income}, expense ${s.month.expense}, profit (net) ${s.month.profit} across ${s.month.count} transactions.`,
    `Income by stream this month: Trading ${monthByStream.Trading} IDR (daily sales); Cleaning — PKL ${monthByStream["Cleaning — PKL"]} IDR (weekly cleaning wages, no capital); Cafe ${monthByStream.Cafe} IDR (ONE monthly payment for yard cleaning + waste disposal at the cafe, not weekly).`,
    `Monthly household expenses (separate from daily trading costs, one entry each per month): ${householdLines}. Total household expenses this month: ${s.monthHousehold.expense} IDR, including a household contingency reserve of ${s.monthHousehold.reserve} IDR — the reserve is money set aside for the household, not trading stock.`,
    `Trading costs this month: ${monthTradingExpense} IDR (Kitchen + Kids' allowance + daily Fuel on trading days only). Fuel is two separate categories and must never be merged: daily trading Fuel ${s.monthFuel.trading} IDR vs monthly household Fuel — household ${s.monthFuel.household} IDR.`,
    `Monthly balance: month income ${s.month.income} IDR minus month expenses ${s.month.expense} IDR (trading costs ${monthTradingExpense} IDR + household ${s.monthHousehold.expense} IDR) = net ${s.month.profit} IDR. The monthly household total is a monthly cost — do not treat it as a weekly cost, and do not judge the month by a single week of income.`,
    `Income by stream over the last 7 days: Trading ${byStream.Trading} IDR (daily sales, 5 trading days); Cleaning — PKL ${byStream["Cleaning — PKL"]} IDR (ONE weekly cleaning wage, no capital); Cafe ${byStream.Cafe} IDR (ONE monthly payment for yard cleaning + waste disposal at the cafe, not weekly).`,
    `Daily expenses are Kitchen 35,000 + Kids' allowance 5,000 + Fuel 20,000 = 60,000 IDR per trading day, and only on trading days — off days have no expenses.`,
    `Daily trading net ranges ${nets.min}–${nets.max} IDR across the ${nets.days} trading days.`,
    `Net profit vs revolving capital: one day's trading net is ${(nets.min / s.startingCapital).toFixed(1)}–${(nets.max / s.startingCapital).toFixed(1)}x the ${s.startingCapital} IDR capital; the 7-day trading net ${tradingNet7} IDR is ${multiple(tradingNet7)}x; the 7-day total net ${sevenDay.profit} IDR is ${multiple(sevenDay.profit)}x; the month-to-date net ${s.month.profit} IDR is ${multiple(s.month.profit)}x.`,
    `The seeded month straddles calendar weeks and the monthly household bills land in different weeks, so a single calendar week is not a comparable month — compare busy days with quiet days inside the seeded month instead, and judge cash flow by the full month above.`,
    `Top-selling items: ${s.topItems.map((i) => `${i.item} (${i.qty} sold, ${i.amount} IDR)`).join("; ") || "none"}.`,
    `Top expense categories: ${s.topExpenseCats.map((c) => `${c.category} (${c.amount} IDR)`).join("; ") || "none"}.`,
    `Daily last 7 days (income/expense/profit): ${s.daily.map((d) => `${d.date} ${d.income}/${d.expense}/${d.profit}`).join(", ")}.`,
  ];
  return lines.join("\n");
}

export function formatIDR(n) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}
