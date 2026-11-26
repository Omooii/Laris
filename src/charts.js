// Inline SVG charts only — no chart libraries, no network.

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Horizontal bar chart. items: [{ label, value }], valueLabel: fn(v) -> string
export function barChart(items, valueLabel) {
  if (!items.length) return `<p class="empty">No data yet.</p>`;
  const max = Math.max(...items.map((i) => i.value), 1);
  // Geometry must leave room for the longest value label: bars start at
  // x=118, the longest bar is 220 wide, so its label starts at x=344 and
  // needs ~80px ("Rp 10.000.000" at 11px) — the 440-wide viewBox fits it.
  // (B-1: the old 320-wide viewBox clipped the longest label at x=314.)
  const W = 440;
  const rowH = 34;
  const H = items.length * rowH + 6;
  const rows = items
    .map((it, i) => {
      const w = Math.max(4, Math.round((it.value / max) * 220));
      const y = 6 + i * rowH;
      return `
      <text x="0" y="${y + 12}" class="chart-label">${esc(it.label)}</text>
      <rect x="118" y="${y}" width="${w}" height="16" rx="3" class="chart-bar" />
      <text x="${118 + w + 6}" y="${y + 12}" class="chart-value">${esc(valueLabel(it.value))}</text>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Bar chart">${rows}</svg>`;
}

// Donut chart. items: [{ label, value }] — usually the top 5 categories.
// valueLabel: fn(v) -> string. grandTotal (optional): the true total all
// percentages and the centre number are computed against. When given and
// larger than the sum of `items`, the legend gains an "Other categories"
// row for the remainder, so the centre "total" is the real total and the
// legend sums to 100% (B-2: the centre used to show the top-5 subtotal
// labelled "total", and the percentages were of that subtotal).
export function donutChart(items, valueLabel, grandTotal) {
  if (!items.length) return `<p class="empty">No data yet.</p>`;
  const subtotal = items.reduce((s, i) => s + i.value, 0) || 1;
  const total = grandTotal && grandTotal > subtotal ? grandTotal : subtotal;
  const colors = ["#2f7d4f", "#d9a441", "#3a6ea5", "#b65c4d", "#7a5ea8"];
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const segs = items
    .map((it, i) => {
      const frac = it.value / total;
      const dash = frac * C;
      const seg = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="22" stroke-dasharray="${dash.toFixed(1)} ${(C - dash).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" />`;
      offset += dash;
      return seg;
    })
    .join("");
  const legendItems = [...items];
  if (total > subtotal) {
    legendItems.push({ label: "Other categories", value: total - subtotal, other: true });
  }
  const legend = legendItems
    .map(
      (it, i) =>
        `<li><span class="dot" style="background:${it.other ? "var(--border)" : colors[i % colors.length]}"></span>${esc(it.label)} — <strong>${esc(valueLabel(it.value))}</strong> (${Math.round((it.value / total) * 100)}%)</li>`
    )
    .join("");
  return `
  <div class="donut-wrap">
    <svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="Donut chart">
      <circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--border)" stroke-width="22" />
      ${segs}
      <text x="70" y="66" text-anchor="middle" class="donut-total">${esc(valueLabel(total))}</text>
      <text x="70" y="84" text-anchor="middle" class="donut-caption">total</text>
    </svg>
    <ul class="legend">${legend}</ul>
  </div>`;
}
