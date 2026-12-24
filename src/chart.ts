import type { Targets, WeightEntry } from "./types";
import { escapeHtml } from "./store";

export function renderWeightChart(
  entries: WeightEntry[],
  targets: Targets,
): string {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    return `<div class="chart-empty">Log a weigh-in to see your trend.</div>`;
  }

  const width = 340;
  const height = 180;
  const pad = { top: 16, right: 12, bottom: 28, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const weights = sorted.map((entry) => entry.weight);
  const minW = Math.min(...weights, targets.goalWeightMin) - 2;
  const maxW = Math.max(...weights, targets.startingWeight, targets.goalWeightMax) + 2;
  const span = Math.max(maxW - minW, 1);

  const xFor = (index: number) => {
    if (sorted.length === 1) return pad.left + innerW / 2;
    return pad.left + (index / (sorted.length - 1)) * innerW;
  };
  const yFor = (weight: number) => pad.top + ((maxW - weight) / span) * innerH;

  const goalTop = yFor(targets.goalWeightMax);
  const goalBottom = yFor(targets.goalWeightMin);
  const points = sorted
    .map((entry, index) => `${xFor(index).toFixed(1)},${yFor(entry.weight).toFixed(1)}`)
    .join(" ");

  const dots = sorted
    .map((entry, index) => {
      const x = xFor(index);
      const y = yFor(entry.weight);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" class="chart-dot" />`;
    })
    .join("");

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const yTicks = [maxW, (maxW + minW) / 2, minW];

  const tickMarks = yTicks
    .map((tick) => {
      const y = yFor(tick);
      return `<text x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" class="chart-tick" text-anchor="end">${Math.round(tick)}</text>
        <line x1="${pad.left}" x2="${width - pad.right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="chart-grid" />`;
    })
    .join("");

  return `
    <svg class="weight-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Weight trend chart">
      <rect x="${pad.left}" y="${goalTop.toFixed(1)}" width="${innerW}" height="${Math.max(goalBottom - goalTop, 2).toFixed(1)}" class="chart-goal" />
      ${tickMarks}
      <polyline points="${points}" class="chart-line" fill="none" />
      ${dots}
      <text x="${pad.left}" y="${height - 8}" class="chart-tick">${escapeHtml(first.date.slice(5))}</text>
      <text x="${width - pad.right}" y="${height - 8}" class="chart-tick" text-anchor="end">${escapeHtml(last.date.slice(5))}</text>
    </svg>
    <p class="chart-caption">Shaded band is the ${targets.goalWeightMin}–${targets.goalWeightMax} ${escapeHtml(targets.unit)} goal range.</p>
  `;
}
