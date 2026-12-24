import { createSeedState } from "./seed";
import type { AppState, Theme } from "./types";

export const STORAGE_KEY = "nutrition-tracker-v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isAppState(value: unknown): value is AppState {
  if (!isRecord(value)) return false;
  return (
    value.version === 1 &&
    isRecord(value.targets) &&
    Array.isArray(value.meals) &&
    Array.isArray(value.foodLog) &&
    Array.isArray(value.weightLog) &&
    isRecord(value.groceryPlan) &&
    (value.theme === "light" || value.theme === "dark")
  );
}

export function normalizeState(state: AppState): AppState {
  const waterGoal = Number(state.waterGoalOz);
  const waterLogs: Record<string, number> = {};
  if (isRecord(state.waterLogs)) {
    for (const [date, amount] of Object.entries(state.waterLogs)) {
      const oz = Number(amount);
      if (Number.isFinite(oz) && oz > 0) waterLogs[date] = oz;
    }
  }
  return {
    ...state,
    groceryPlan: {
      meals: state.groceryPlan.meals ?? {},
      extras: state.groceryPlan.extras ?? [],
      checked: state.groceryPlan.checked ?? {},
      cleared: state.groceryPlan.cleared ?? {},
    },
    waterGoalOz: Number.isFinite(waterGoal) && waterGoal > 0 ? waterGoal : 90,
    waterLogs,
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedState();
      saveState(seeded);
      return seeded;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isAppState(parsed)) {
      const seeded = createSeedState();
      saveState(seeded);
      return seeded;
    }
    const normalized = normalizeState(parsed);
    if (parsed.waterGoalOz !== normalized.waterGoalOz || !isRecord(parsed.waterLogs)) {
      saveState(normalized);
    }
    return normalized;
  } catch {
    const seeded = createSeedState();
    saveState(seeded);
    return seeded;
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#0f172a" : "#1b365d");
  }
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatAmount(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function clampNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}
