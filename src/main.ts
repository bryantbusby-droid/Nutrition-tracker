import "./style.css";
import { renderWeightChart } from "./chart";
import { aggregateGrocery, groceryLabel, groupByAisle } from "./grocery";
import {
  applyTheme,
  clampNumber,
  escapeHtml,
  formatDisplayDate,
  loadState,
  normalizeState,
  saveState,
  shiftDate,
  todayISO,
  uid,
} from "./store";
import {
  AISLES,
  CATEGORIES,
  type Aisle,
  type AppState,
  type Category,
  type FoodLogEntry,
  type Ingredient,
  type Meal,
  type Tab,
  type WeightEntry,
} from "./types";

interface ImportDraft {
  name: string;
  date: string;
  category: Category;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  notes: string;
  saveToLibrary: boolean;
  libraryMode: boolean;
}

type Modal =
  | { kind: "none" }
  | { kind: "settings" }
  | { kind: "log-meal" }
  | { kind: "custom-meal"; entry?: FoodLogEntry }
  | { kind: "edit-log"; entry: FoodLogEntry }
  | { kind: "log-weight"; entry?: WeightEntry }
  | { kind: "meal-form"; meal?: Meal }
  | { kind: "import-meal"; draft: ImportDraft };

interface UiState {
  tab: Tab;
  date: string;
  search: string;
  category: Category | "All";
  modal: Modal;
}

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("Missing #app");
const app: HTMLDivElement = root;

let state: AppState = loadState();
const importDraft = parseImportFromUrl();
const ui: UiState = {
  tab: "today",
  date: importDraft?.date ?? todayISO(),
  search: "",
  category: "All",
  modal: importDraft ? { kind: "import-meal", draft: importDraft } : { kind: "none" },
};

applyTheme(state.theme);
registerServiceWorker();
render();

app.addEventListener("click", onClick);
app.addEventListener("input", onInput);
app.addEventListener("change", onChange);
app.addEventListener("submit", onSubmit);

function persist(): void {
  saveState(state);
  applyTheme(state.theme);
  render();
}

function render(): void {
  app.innerHTML = `
    <div class="shell">
      <header class="header">
        <div>
          <h1>Nutrition</h1>
          <div class="muted">On-device tracker</div>
        </div>
        <button class="icon-btn" data-action="open-settings" aria-label="Settings">${gearIcon()}</button>
      </header>
      <main class="main">${renderTab()}</main>
      <nav class="nav">
        ${navButton("today", "Today", todayIcon())}
        ${navButton("library", "Library", libraryIcon())}
        ${navButton("grocery", "Grocery", groceryIcon())}
        ${navButton("weight", "Weight", weightIcon())}
      </nav>
      ${renderModal()}
    </div>
  `;
}

function renderTab(): string {
  if (ui.tab === "library") return renderLibrary();
  if (ui.tab === "grocery") return renderGrocery();
  if (ui.tab === "weight") return renderWeight();
  return renderToday();
}

function renderToday(): string {
  const logs = state.foodLog.filter((entry) => entry.date === ui.date);
  const totals = sumMacros(logs);
  const latest = latestWeight();
  const t = state.targets;
  return `
    <div class="date-switch">
      <button class="icon-btn" data-action="prev-day" aria-label="Previous day">‹</button>
      <strong>${escapeHtml(formatDisplayDate(ui.date))}</strong>
      <button class="icon-btn" data-action="next-day" aria-label="Next day">›</button>
    </div>
    <div class="spread" style="margin-bottom:12px">
      <span class="muted">${escapeHtml(ui.date)}</span>
      <button class="chip" data-action="jump-today">Jump to Today</button>
    </div>
    <section class="card">
      ${progressBar("Calories", totals.calories, t.caloriesMax, `${t.caloriesMin}–${t.caloriesMax} kcal`)}
      ${progressBar("Protein", totals.protein, t.proteinMin, `${t.proteinMin}–${t.proteinMax} g`)}
      <div class="macro-grid">
        <div class="macro-pill"><div class="muted">Carbs</div><strong>${totals.carbs} g</strong><div class="muted">${t.carbsMin}–${t.carbsMax} g</div></div>
        <div class="macro-pill"><div class="muted">Fat</div><strong>${totals.fat} g</strong><div class="muted">${t.fatMin}–${t.fatMax} g</div></div>
      </div>
      <div class="spread" style="margin-top:12px">
        <span class="badge">Latest weight ${latest ? `${latest.weight} ${escapeHtml(t.unit)}` : "—"}</span>
      </div>
    </section>
    <section class="card">
      ${progressBar("Water", waterForDate(ui.date), state.waterGoalOz, `${state.waterGoalOz} oz`)}
      <div class="water-actions">
        <button class="secondary" data-action="water-add" data-oz="8">+8 oz</button>
        <button class="secondary" data-action="water-add" data-oz="16">+16 oz</button>
        <button class="secondary" data-action="water-add" data-oz="24">+24 oz</button>
        <button class="ghost water-undo" data-action="water-sub" data-oz="8">−8 oz</button>
      </div>
    </section>
    <section class="card">
      <div class="spread">
        <strong>Logged meals</strong>
        <span class="muted">${logs.length}</span>
      </div>
      ${
        logs.length
          ? logs
              .map(
                (entry) => `
            <article class="meal-item">
              <div class="grow">
                <div class="item-title">${escapeHtml(entry.name)}</div>
                <div class="muted">${entry.calories} kcal · ${entry.protein}P · ${entry.carbs}C · ${entry.fat}F</div>
                ${entry.notes ? `<div class="muted">${escapeHtml(entry.notes)}</div>` : ""}
              </div>
              <div class="actions">
                <button class="ghost tiny" data-action="edit-log" data-id="${entry.id}">Edit</button>
                <button class="danger tiny" data-action="delete-log" data-id="${entry.id}">Delete</button>
              </div>
            </article>`,
              )
              .join("")
          : `<p class="empty">No meals logged for this day.</p>`
      }
    </section>
    <div class="btn-row">
      <button class="primary" data-action="open-log-meal">+ Log Meal</button>
      <button class="secondary" data-action="open-log-weight">+ Log Weight</button>
    </div>
  `;
}

function renderLibrary(): string {
  const query = ui.search.trim().toLowerCase();
  const meals = state.meals.filter((meal) => {
    const categoryOk = ui.category === "All" || meal.category === ui.category;
    const searchOk =
      !query ||
      meal.name.toLowerCase().includes(query) ||
      meal.kidNotes.toLowerCase().includes(query);
    return categoryOk && searchOk;
  });

  return `
    <input class="search" data-field="search" value="${escapeHtml(ui.search)}" placeholder="Search meals" />
    <div class="filters">
      ${["All", ...CATEGORIES]
        .map(
          (category) =>
            `<button class="chip ${ui.category === category ? "active" : ""}" data-action="filter-category" data-category="${category}">${category}</button>`,
        )
        .join("")}
    </div>
    <button class="primary full" data-action="new-meal">+ New Meal</button>
    <section class="card" style="margin-top:12px">
      ${
        meals.length
          ? meals
              .map((meal) => {
                const qty = state.groceryPlan.meals[meal.id] ?? 0;
                return `
                <article class="library-item">
                  <div class="grow">
                    <div class="item-title">${escapeHtml(meal.name)}</div>
                    <div class="muted">${meal.category} · ${meal.calories} kcal · ${meal.protein}P · ${meal.carbs}C · ${meal.fat}F</div>
                    <div class="muted">Kids: ${escapeHtml(meal.kidNotes)}</div>
                    <div class="actions" style="margin-top:8px">
                      <button class="secondary tiny" data-action="log-library" data-id="${meal.id}">Log to Today</button>
                      <button class="ghost tiny" data-action="edit-meal" data-id="${meal.id}">Edit</button>
                      <button class="danger tiny" data-action="delete-meal" data-id="${meal.id}">Delete</button>
                    </div>
                  </div>
                  <div class="qty" aria-label="Grocery quantity">
                    <button data-action="grocery-minus" data-id="${meal.id}">−</button>
                    <strong>${qty}</strong>
                    <button data-action="grocery-plus" data-id="${meal.id}">+</button>
                  </div>
                </article>`;
              })
              .join("")
          : `<p class="empty">No meals match this filter.</p>`
      }
    </section>
  `;
}

function renderGrocery(): string {
  const lines = aggregateGrocery(state);
  const groups = groupByAisle(lines);
  const planned = Object.values(state.groceryPlan.meals).reduce((sum, qty) => sum + qty, 0);

  return `
    <section class="card">
      <div class="spread">
        <strong>Grocery plan</strong>
        <span class="muted">${planned} meal${planned === 1 ? "" : "s"}</span>
      </div>
      <p class="muted">Add meals from Library with + / −. Matching ingredients are summed by name and unit.</p>
      <div class="btn-row">
        <button class="ghost" data-action="clear-checked">Clear checked</button>
        <button class="danger" data-action="clear-plan">Clear plan</button>
      </div>
    </section>
    <section class="card">
      <strong>Add extra item</strong>
      <form class="stack" data-form="extra" style="margin-top:10px">
        <input class="field" name="name" placeholder="Item name" required />
        <div class="row">
          <input class="field" name="amount" type="number" step="0.01" min="0" placeholder="Amount" />
          <input class="field" name="unit" placeholder="Unit" />
        </div>
        <select class="field" name="aisle">
          ${AISLES.map((aisle) => `<option value="${aisle}">${aisle}</option>`).join("")}
        </select>
        <button class="secondary" type="submit">Add item</button>
      </form>
    </section>
    ${
      groups.length
        ? groups
            .map(
              (group) => `
          <section class="card">
            <strong>${escapeHtml(group.aisle)}</strong>
            ${group.items
              .map((line) => {
                const checked = Boolean(state.groceryPlan.checked[line.key]);
                return `
                  <div class="grocery-item ${checked ? "checked" : ""}">
                    <label>
                      <input type="checkbox" data-action="toggle-grocery" data-key="${escapeHtml(line.key)}" ${checked ? "checked" : ""} />
                      <span class="item-title">${escapeHtml(groceryLabel(line))}</span>
                    </label>
                  </div>`;
              })
              .join("")}
          </section>`,
            )
            .join("")
        : `<section class="card"><p class="empty">Your grocery list is empty. Add meals from Library.</p></section>`
    }
  `;
}

function renderWeight(): string {
  const t = state.targets;
  const current = latestWeight();
  const start = t.startingWeight;
  const change = current ? current.weight - start : 0;
  const history = [...state.weightLog].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  return `
    <section class="card">
      <div class="stat-grid">
        <div class="stat"><div class="muted">Starting</div><strong>${start} ${escapeHtml(t.unit)}</strong></div>
        <div class="stat"><div class="muted">Current</div><strong>${current ? `${current.weight} ${escapeHtml(t.unit)}` : "—"}</strong></div>
        <div class="stat"><div class="muted">Change</div><strong>${change > 0 ? "+" : ""}${change.toFixed(1)} ${escapeHtml(t.unit)}</strong></div>
        <div class="stat"><div class="muted">Goal range</div><strong>${t.goalWeightMin}–${t.goalWeightMax} ${escapeHtml(t.unit)}</strong></div>
      </div>
    </section>
    <section class="card">
      ${renderWeightChart(state.weightLog, t)}
    </section>
    <button class="primary full" data-action="open-log-weight">+ Log Weight</button>
    <section class="card" style="margin-top:12px">
      <strong>History</strong>
      ${
        history.length
          ? history
              .map(
                (entry) => `
            <article class="weight-item">
              <div class="grow">
                <div class="item-title">${entry.weight} ${escapeHtml(t.unit)}</div>
                <div class="muted">${escapeHtml(entry.date)}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</div>
              </div>
              <div class="actions">
                <button class="ghost tiny" data-action="edit-weight" data-id="${entry.id}">Edit</button>
                <button class="danger tiny" data-action="delete-weight" data-id="${entry.id}">Delete</button>
              </div>
            </article>`,
              )
              .join("")
          : `<p class="empty">No weigh-ins yet.</p>`
      }
    </section>
  `;
}

function renderModal(): string {
  const modal = ui.modal;
  if (modal.kind === "none") return "";
  if (modal.kind === "settings") return sheet("Settings", renderSettingsForm());
  if (modal.kind === "log-meal") return sheet("Log meal", renderLogMealPicker());
  if (modal.kind === "custom-meal") return sheet(modal.entry ? "Edit custom meal" : "Custom meal", renderCustomMealForm(modal.entry));
  if (modal.kind === "edit-log") return sheet("Edit logged meal", renderCustomMealForm(modal.entry));
  if (modal.kind === "log-weight") return sheet(modal.entry ? "Edit weigh-in" : "Log weight", renderWeightForm(modal.entry));
  if (modal.kind === "meal-form") return sheet(modal.meal ? "Edit meal" : "New meal", renderMealForm(modal.meal));
  if (modal.kind === "import-meal") return sheet("Import Meal", renderImportForm(modal.draft));
  return "";
}

function renderImportForm(draft: ImportDraft): string {
  return `
    <form class="stack" data-form="import-meal">
      <p class="muted">Review the meal from this link, edit anything that looks off, then save it to this phone.</p>
      <label>Name<input class="field" name="name" value="${escapeHtml(draft.name)}" required /></label>
      <label>Date<input class="field" name="date" type="date" value="${escapeHtml(draft.date)}" required /></label>
      <label>Category
        <select class="field" name="category">
          ${CATEGORIES.map((category) => `<option ${draft.category === category ? "selected" : ""}>${category}</option>`).join("")}
        </select>
      </label>
      <label>Calories<input class="field" name="calories" type="number" step="0.1" value="${draft.calories}" required /></label>
      <label>Protein (g)<input class="field" name="protein" type="number" step="0.1" value="${draft.protein}" required /></label>
      <label>Carbs (g)<input class="field" name="carbs" type="number" step="0.1" value="${draft.carbs}" required /></label>
      <label>Fat (g)<input class="field" name="fat" type="number" step="0.1" value="${draft.fat}" required /></label>
      <label>Notes<textarea class="field" name="notes" rows="2">${escapeHtml(draft.notes)}</textarea></label>
      <label class="check-row">
        <input type="checkbox" name="saveToLibrary" ${draft.saveToLibrary ? "checked" : ""} />
        <span>Also save to Meal Library</span>
      </label>
      <div class="sheet-actions">
        ${
          draft.libraryMode
            ? `<button class="primary" type="button" data-action="save-library-only">Save to Library Only</button>
        <button class="secondary" type="submit">Save &amp; Log Meal</button>`
            : `<button class="primary" type="submit">Save &amp; Log Meal</button>
        <button class="secondary" type="button" data-action="save-library-only">Save to Library Only</button>`
        }
        <button class="ghost" type="button" data-action="cancel-import">Cancel</button>
      </div>
    </form>
  `;
}

function renderSettingsForm(): string {
  const t = state.targets;
  return `
    <form class="stack" data-form="settings">
      <label>Calories min<input class="field" name="caloriesMin" type="number" value="${t.caloriesMin}" required /></label>
      <label>Calories max<input class="field" name="caloriesMax" type="number" value="${t.caloriesMax}" required /></label>
      <label>Protein min (g)<input class="field" name="proteinMin" type="number" value="${t.proteinMin}" required /></label>
      <label>Protein max (g)<input class="field" name="proteinMax" type="number" value="${t.proteinMax}" required /></label>
      <label>Carbs min (g)<input class="field" name="carbsMin" type="number" value="${t.carbsMin}" required /></label>
      <label>Carbs max (g)<input class="field" name="carbsMax" type="number" value="${t.carbsMax}" required /></label>
      <label>Fat min (g)<input class="field" name="fatMin" type="number" value="${t.fatMin}" required /></label>
      <label>Fat max (g)<input class="field" name="fatMax" type="number" value="${t.fatMax}" required /></label>
      <label>Starting weight<input class="field" name="startingWeight" type="number" step="0.1" value="${t.startingWeight}" required /></label>
      <label>Goal min<input class="field" name="goalWeightMin" type="number" step="0.1" value="${t.goalWeightMin}" required /></label>
      <label>Goal max<input class="field" name="goalWeightMax" type="number" step="0.1" value="${t.goalWeightMax}" required /></label>
      <label>Unit<input class="field" name="unit" value="${escapeHtml(t.unit)}" required /></label>
      <label>Daily water goal (oz)<input class="field" name="waterGoalOz" type="number" min="1" step="1" value="${state.waterGoalOz}" required /></label>
      <div class="spread">
        <span>Dark mode</span>
        <button type="button" class="chip ${state.theme === "dark" ? "active" : ""}" data-action="toggle-theme">${state.theme === "dark" ? "On" : "Off"}</button>
      </div>
      <button class="primary" type="submit">Save goals</button>
    </form>
    <div class="stack" style="margin-top:12px">
      <button class="secondary" data-action="export-json">Export JSON backup</button>
      <label class="ghost" style="display:block;text-align:center">Import JSON backup
        <input type="file" accept="application/json" data-action="import-json" hidden />
      </label>
    </div>
  `;
}

function renderLogMealPicker(): string {
  return `
    <div class="stack">
      <button class="secondary" data-action="open-custom-meal">Enter custom meal</button>
      ${state.meals
        .map(
          (meal) => `
          <button class="ghost" data-action="log-library-date" data-id="${meal.id}" style="text-align:left">
            <strong>${escapeHtml(meal.name)}</strong>
            <div class="muted">${meal.calories} kcal · ${meal.protein}P</div>
          </button>`,
        )
        .join("")}
    </div>
  `;
}

function renderCustomMealForm(entry?: FoodLogEntry): string {
  return `
    <form class="stack" data-form="custom-meal" data-id="${entry?.id ?? ""}">
      <label>Name<input class="field" name="name" value="${escapeHtml(entry?.name ?? "")}" required /></label>
      <label>Calories<input class="field" name="calories" type="number" value="${entry?.calories ?? ""}" required /></label>
      <label>Protein (g)<input class="field" name="protein" type="number" value="${entry?.protein ?? ""}" required /></label>
      <label>Carbs (g)<input class="field" name="carbs" type="number" value="${entry?.carbs ?? ""}" required /></label>
      <label>Fat (g)<input class="field" name="fat" type="number" value="${entry?.fat ?? ""}" required /></label>
      <label>Notes<textarea class="field" name="notes" rows="2">${escapeHtml(entry?.notes ?? "")}</textarea></label>
      <button class="primary" type="submit">Save meal</button>
    </form>
  `;
}

function renderWeightForm(entry?: WeightEntry): string {
  return `
    <form class="stack" data-form="weight" data-id="${entry?.id ?? ""}">
      <label>Date<input class="field" name="date" type="date" value="${entry?.date ?? ui.date}" required /></label>
      <label>Weight (${escapeHtml(state.targets.unit)})<input class="field" name="weight" type="number" step="0.1" value="${entry?.weight ?? ""}" required /></label>
      <label>Note<input class="field" name="note" value="${escapeHtml(entry?.note ?? "")}" /></label>
      <button class="primary" type="submit">Save weigh-in</button>
    </form>
  `;
}

function renderMealForm(meal?: Meal): string {
  const ingredients = meal?.ingredients.length ? meal.ingredients : [{ name: "", amount: 1, unit: "", aisle: "Produce" as Aisle }];
  return `
    <form class="stack" data-form="meal" data-id="${meal?.id ?? ""}">
      <label>Name<input class="field" name="name" value="${escapeHtml(meal?.name ?? "")}" required /></label>
      <label>Category
        <select class="field" name="category">
          ${CATEGORIES.map((category) => `<option ${meal?.category === category ? "selected" : ""}>${category}</option>`).join("")}
        </select>
      </label>
      <label>Calories<input class="field" name="calories" type="number" value="${meal?.calories ?? ""}" required /></label>
      <label>Protein (g)<input class="field" name="protein" type="number" value="${meal?.protein ?? ""}" required /></label>
      <label>Carbs (g)<input class="field" name="carbs" type="number" value="${meal?.carbs ?? ""}" required /></label>
      <label>Fat (g)<input class="field" name="fat" type="number" value="${meal?.fat ?? ""}" required /></label>
      <label>Kid notes<textarea class="field" name="kidNotes" rows="2">${escapeHtml(meal?.kidNotes ?? "")}</textarea></label>
      <div class="spread">
        <strong>Ingredients</strong>
        <button type="button" class="chip" data-action="add-ingredient">+ Ingredient</button>
      </div>
      <div class="stack" data-ingredients>
        ${ingredients.map((item) => ingredientRow(item)).join("")}
      </div>
      <button class="primary" type="submit">Save meal</button>
    </form>
  `;
}

function ingredientRow(item: Ingredient): string {
  return `
    <div class="ingredient-row" data-ingredient>
      <input class="field" name="ing-name" placeholder="Name" value="${escapeHtml(item.name)}" required />
      <input class="field" name="ing-amount" type="number" step="0.01" min="0" value="${item.amount}" required />
      <input class="field" name="ing-unit" placeholder="Unit" value="${escapeHtml(item.unit)}" />
      <select class="field" name="ing-aisle">
        ${AISLES.map((aisle) => `<option ${item.aisle === aisle ? "selected" : ""}>${aisle}</option>`).join("")}
      </select>
      <button type="button" class="danger tiny" data-action="remove-ingredient">×</button>
    </div>
  `;
}

function sheet(title: string, body: string): string {
  return `
    <div class="overlay" data-overlay>
      <div class="sheet" data-sheet>
        <div class="spread">
          <h2>${escapeHtml(title)}</h2>
          <button class="icon-btn" data-action="close-modal" aria-label="Close">×</button>
        </div>
        ${body}
      </div>
    </div>
  `;
}

function progressBar(label: string, value: number, goal: number, hint: string): string {
  const pct = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  const over = value > goal;
  return `
    <div class="progress-block">
      <div class="progress-label"><span>${label}</span><span>${value} / ${hint}</span></div>
      <div class="bar ${over ? "over" : ""}"><span style="width:${pct}%"></span></div>
    </div>
  `;
}

function navButton(tab: Tab, label: string, icon: string): string {
  return `<button class="${ui.tab === tab ? "active" : ""}" data-action="tab" data-tab="${tab}">${icon}<span>${label}</span></button>`;
}

function onClick(event: Event): void {
  const target = event.target as HTMLElement;
  if (target.hasAttribute("data-overlay")) {
    dismissModal();
    return;
  }
  const actionEl = target.closest<HTMLElement>("[data-action]");
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  if (!action) return;

  if (action === "close-modal" || action === "cancel-import") {
    dismissModal();
    return;
  }

  if (action === "save-library-only") {
    saveImportToLibraryOnly();
    return;
  }

  if (action === "tab") {
    ui.tab = (actionEl.dataset.tab as Tab) ?? "today";
    dismissModal();
    return;
  }
  if (action === "open-settings") {
    ui.modal = { kind: "settings" };
    render();
    return;
  }
  if (action === "water-add" || action === "water-sub") {
    const oz = Number(actionEl.dataset.oz || 0);
    const current = waterForDate(ui.date);
    const next = action === "water-add" ? current + oz : Math.max(0, current - oz);
    if (next <= 0) delete state.waterLogs[ui.date];
    else state.waterLogs[ui.date] = next;
    persist();
    return;
  }
  if (action === "prev-day") {
    ui.date = shiftDate(ui.date, -1);
    render();
    return;
  }
  if (action === "next-day") {
    ui.date = shiftDate(ui.date, 1);
    render();
    return;
  }
  if (action === "jump-today") {
    ui.date = todayISO();
    render();
    return;
  }
  if (action === "open-log-meal") {
    ui.modal = { kind: "log-meal" };
    render();
    return;
  }
  if (action === "open-custom-meal") {
    ui.modal = { kind: "custom-meal" };
    render();
    return;
  }
  if (action === "open-log-weight") {
    ui.modal = { kind: "log-weight" };
    render();
    return;
  }
  if (action === "edit-log") {
    const entry = state.foodLog.find((item) => item.id === actionEl.dataset.id);
    if (entry) {
      ui.modal = { kind: "edit-log", entry };
      render();
    }
    return;
  }
  if (action === "delete-log") {
    state.foodLog = state.foodLog.filter((item) => item.id !== actionEl.dataset.id);
    persist();
    return;
  }
  if (action === "filter-category") {
    ui.category = (actionEl.dataset.category as Category | "All") ?? "All";
    render();
    return;
  }
  if (action === "new-meal") {
    ui.modal = { kind: "meal-form" };
    render();
    return;
  }
  if (action === "edit-meal") {
    const meal = state.meals.find((item) => item.id === actionEl.dataset.id);
    if (meal) {
      ui.modal = { kind: "meal-form", meal };
      render();
    }
    return;
  }
  if (action === "delete-meal") {
    const id = actionEl.dataset.id;
    if (!id) return;
    state.meals = state.meals.filter((meal) => meal.id !== id);
    delete state.groceryPlan.meals[id];
    persist();
    return;
  }
  if (action === "log-library" || action === "log-library-date") {
    const meal = state.meals.find((item) => item.id === actionEl.dataset.id);
    if (!meal) return;
    const date = action === "log-library" ? todayISO() : ui.date;
    state.foodLog.push({
      id: uid("log"),
      date,
      mealId: meal.id,
      name: meal.name,
      calories: meal.calories,
      protein: meal.protein,
      carbs: meal.carbs,
      fat: meal.fat,
    });
    ui.date = date;
    ui.tab = "today";
    ui.modal = { kind: "none" };
    persist();
    return;
  }
  if (action === "grocery-plus" || action === "grocery-minus") {
    const id = actionEl.dataset.id;
    if (!id) return;
    const next = (state.groceryPlan.meals[id] ?? 0) + (action === "grocery-plus" ? 1 : -1);
    if (next <= 0) delete state.groceryPlan.meals[id];
    else state.groceryPlan.meals[id] = next;
    state.groceryPlan.cleared = {};
    persist();
    return;
  }
  if (action === "clear-checked") {
    const lines = aggregateGrocery(state);
    for (const line of lines) {
      if (!state.groceryPlan.checked[line.key]) continue;
      if (line.extraId) {
        state.groceryPlan.extras = state.groceryPlan.extras.filter((extra) => extra.id !== line.extraId);
      } else {
        state.groceryPlan.cleared[line.key] = true;
      }
      delete state.groceryPlan.checked[line.key];
    }
    persist();
    return;
  }
  if (action === "clear-plan") {
    state.groceryPlan = { meals: {}, extras: [], checked: {}, cleared: {} };
    persist();
    return;
  }
  if (action === "edit-weight") {
    const entry = state.weightLog.find((item) => item.id === actionEl.dataset.id);
    if (entry) {
      ui.modal = { kind: "log-weight", entry };
      render();
    }
    return;
  }
  if (action === "delete-weight") {
    state.weightLog = state.weightLog.filter((item) => item.id !== actionEl.dataset.id);
    persist();
    return;
  }
  if (action === "toggle-theme") {
    state.theme = state.theme === "dark" ? "light" : "dark";
    persist();
    ui.modal = { kind: "settings" };
    render();
    return;
  }
  if (action === "export-json") {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nutrition-backup-${todayISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  if (action === "add-ingredient") {
    const list = app.querySelector("[data-ingredients]");
    if (list) {
      list.insertAdjacentHTML("beforeend", ingredientRow({ name: "", amount: 1, unit: "", aisle: "Produce" }));
    }
    return;
  }
  if (action === "remove-ingredient") {
    actionEl.closest("[data-ingredient]")?.remove();
  }
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (target.dataset.field === "search") {
    ui.search = target.value;
    const cursor = target.selectionStart;
    render();
    const next = app.querySelector<HTMLInputElement>("[data-field='search']");
    if (next) {
      next.focus();
      if (cursor != null) next.setSelectionRange(cursor, cursor);
    }
  }
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (target.dataset.action === "toggle-grocery" && target.dataset.key) {
    state.groceryPlan.checked[target.dataset.key] = target.checked;
    saveState(state);
    render();
    return;
  }
  if (target.dataset.action === "import-json" && target.files?.[0]) {
    const file = target.files[0];
    file.text().then((text) => {
      try {
        const parsed: unknown = JSON.parse(text);
        if (!isImportedState(parsed)) {
          alert("That file is not a valid nutrition backup.");
          return;
        }
        state = normalizeState(parsed);
        persist();
        ui.modal = { kind: "none" };
        render();
      } catch {
        alert("Could not read that backup file.");
      }
    });
  }
}

function onSubmit(event: Event): void {
  const form = event.target as HTMLFormElement;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const kind = form.dataset.form;
  const data = new FormData(form);

  if (kind === "settings") {
    state.targets = {
      caloriesMin: num(data, "caloriesMin"),
      caloriesMax: num(data, "caloriesMax"),
      proteinMin: num(data, "proteinMin"),
      proteinMax: num(data, "proteinMax"),
      carbsMin: num(data, "carbsMin"),
      carbsMax: num(data, "carbsMax"),
      fatMin: num(data, "fatMin"),
      fatMax: num(data, "fatMax"),
      startingWeight: num(data, "startingWeight"),
      goalWeightMin: num(data, "goalWeightMin"),
      goalWeightMax: num(data, "goalWeightMax"),
      unit: String(data.get("unit") || "lb"),
    };
    const waterGoal = num(data, "waterGoalOz");
    state.waterGoalOz = waterGoal > 0 ? waterGoal : 90;
    ui.modal = { kind: "none" };
    persist();
    return;
  }

  if (kind === "custom-meal") {
    const id = form.dataset.id;
    const entry: FoodLogEntry = {
      id: id || uid("log"),
      date: id ? state.foodLog.find((item) => item.id === id)?.date ?? ui.date : ui.date,
      name: String(data.get("name") || "Meal"),
      calories: num(data, "calories"),
      protein: num(data, "protein"),
      carbs: num(data, "carbs"),
      fat: num(data, "fat"),
      notes: String(data.get("notes") || "") || undefined,
    };
    if (id) {
      state.foodLog = state.foodLog.map((item) => (item.id === id ? { ...item, ...entry, mealId: item.mealId } : item));
    } else {
      state.foodLog.push(entry);
    }
    ui.modal = { kind: "none" };
    persist();
    return;
  }

  if (kind === "weight") {
    const id = form.dataset.id;
    const entry: WeightEntry = {
      id: id || uid("weight"),
      date: String(data.get("date") || ui.date),
      weight: num(data, "weight"),
      note: String(data.get("note") || "") || undefined,
    };
    if (id) state.weightLog = state.weightLog.map((item) => (item.id === id ? entry : item));
    else state.weightLog.push(entry);
    ui.modal = { kind: "none" };
    persist();
    return;
  }

  if (kind === "meal") {
    const id = form.dataset.id;
    const ingredients = [...form.querySelectorAll<HTMLElement>("[data-ingredient]")]
      .map((row) => ({
        name: (row.querySelector<HTMLInputElement>("[name='ing-name']")?.value ?? "").trim(),
        amount: clampNumber(Number(row.querySelector<HTMLInputElement>("[name='ing-amount']")?.value ?? 0)),
        unit: (row.querySelector<HTMLInputElement>("[name='ing-unit']")?.value ?? "").trim(),
        aisle: (row.querySelector<HTMLSelectElement>("[name='ing-aisle']")?.value ?? "Other") as Aisle,
      }))
      .filter((item) => item.name);
    const meal: Meal = {
      id: id || uid("meal"),
      name: String(data.get("name") || "Meal"),
      category: String(data.get("category") || "Dinner") as Category,
      calories: num(data, "calories"),
      protein: num(data, "protein"),
      carbs: num(data, "carbs"),
      fat: num(data, "fat"),
      kidNotes: String(data.get("kidNotes") || ""),
      ingredients,
    };
    if (id) state.meals = state.meals.map((item) => (item.id === id ? meal : item));
    else state.meals.unshift(meal);
    ui.modal = { kind: "none" };
    persist();
    return;
  }

  if (kind === "import-meal") {
    const draft = readImportForm();
    if (!draft) return;
    const { name, date, category, calories, protein, carbs, fat, notes, saveToLibrary } = draft;
    const mealId = saveToLibrary ? uid("meal") : undefined;

    if (saveToLibrary && mealId) {
      state.meals.unshift({
        id: mealId,
        name,
        category,
        calories,
        protein,
        carbs,
        fat,
        kidNotes: notes,
        ingredients: [],
      });
    }

    state.foodLog.push({
      id: uid("log"),
      date,
      mealId,
      name,
      calories,
      protein,
      carbs,
      fat,
      notes: notes || undefined,
    });

    ui.tab = "today";
    ui.date = date;
    ui.modal = { kind: "none" };
    clearImportQuery();
    persist();
    return;
  }

  if (kind === "extra") {
    const name = String(data.get("name") || "").trim();
    if (!name) return;
    const amountRaw = String(data.get("amount") || "").trim();
    state.groceryPlan.extras.push({
      id: uid("extra"),
      name,
      amount: amountRaw ? clampNumber(Number(amountRaw)) : null,
      unit: String(data.get("unit") || "").trim(),
      aisle: (String(data.get("aisle") || "Other") as Aisle),
    });
    persist();
  }
}

function num(data: FormData, key: string): number {
  return clampNumber(Number(data.get(key) || 0));
}

function parseImportFromUrl(): ImportDraft | null {
  const params = new URLSearchParams(window.location.search);
  const importFlag = params.get("import") === "1";
  const name = params.get("name");
  const cal = params.get("cal");
  if (!importFlag && !(name && cal)) return null;

  return {
    name: (name ?? "").trim(),
    date: normalizeDate(params.get("date") ?? todayISO()),
    category: normalizeCategory(params.get("cat") ?? ""),
    calories: parseMacro(cal),
    protein: parseMacro(params.get("p")),
    carbs: parseMacro(params.get("c")),
    fat: parseMacro(params.get("f")),
    notes: (params.get("notes") ?? "").trim(),
    saveToLibrary: isTruthyFlag(params.get("library")),
    libraryMode: (params.get("mode") ?? "").trim().toLowerCase() === "library",
  };
}

function readImportForm(): {
  name: string;
  date: string;
  category: Category;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  notes: string;
  saveToLibrary: boolean;
} | null {
  const form = app.querySelector<HTMLFormElement>("form[data-form='import-meal']");
  if (!form) return null;
  if (!form.reportValidity()) return null;
  const data = new FormData(form);
  return {
    name: String(data.get("name") || "Meal").trim() || "Meal",
    date: normalizeDate(String(data.get("date") || todayISO())),
    category: normalizeCategory(String(data.get("category") || "Dinner")),
    calories: num(data, "calories"),
    protein: num(data, "protein"),
    carbs: num(data, "carbs"),
    fat: num(data, "fat"),
    notes: String(data.get("notes") || "").trim(),
    saveToLibrary: data.get("saveToLibrary") === "on",
  };
}

function saveImportToLibraryOnly(): void {
  const draft = readImportForm();
  if (!draft) return;
  state.meals.unshift({
    id: uid("meal"),
    name: draft.name,
    category: draft.category,
    calories: draft.calories,
    protein: draft.protein,
    carbs: draft.carbs,
    fat: draft.fat,
    kidNotes: draft.notes,
    ingredients: [],
  });
  ui.tab = "library";
  ui.search = "";
  ui.category = "All";
  ui.modal = { kind: "none" };
  clearImportQuery();
  persist();
}

function parseMacro(value: string | null): number {
  if (value == null || value.trim() === "") return 0;
  return clampNumber(Number(value));
}

function normalizeCategory(value: string): Category {
  return (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : "Dinner";
}

function normalizeDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return todayISO();
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return todayISO();
  }
  return value;
}

function isTruthyFlag(value: string | null): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

function clearImportQuery(): void {
  if (!window.location.search) return;
  window.history.replaceState({}, "", window.location.pathname);
}

function dismissModal(): void {
  if (ui.modal.kind === "import-meal") clearImportQuery();
  ui.modal = { kind: "none" };
  render();
}

function sumMacros(entries: FoodLogEntry[]) {
  return entries.reduce(
    (sum, entry) => ({
      calories: sum.calories + entry.calories,
      protein: sum.protein + entry.protein,
      carbs: sum.carbs + entry.carbs,
      fat: sum.fat + entry.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

function waterForDate(date: string): number {
  return state.waterLogs[date] ?? 0;
}

function latestWeight(): WeightEntry | undefined {
  return [...state.weightLog].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).at(-1);
}

function isImportedState(value: unknown): value is AppState {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as AppState).version === 1 &&
    Array.isArray((value as AppState).meals) &&
    Array.isArray((value as AppState).foodLog) &&
    Array.isArray((value as AppState).weightLog)
  );
}

function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register);
}

function gearIcon(): string {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
}
function todayIcon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
}
function libraryIcon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h7v14H4zM13 5h7v14h-7z"/></svg>`;
}
function groceryIcon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 7h15l-1.5 9h-12z"/><path d="M6 7 5 4H2"/><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>`;
}
function weightIcon(): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg>`;
}

