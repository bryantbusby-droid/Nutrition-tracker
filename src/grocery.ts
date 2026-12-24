import { AISLES, type AppState, type Aisle, type GroceryLine } from "./types";
import { formatAmount } from "./store";

export function ingredientKey(name: string, unit: string): string {
  return `${name.trim().toLowerCase()}|${unit.trim().toLowerCase()}`;
}

export function extraKey(id: string): string {
  return `extra:${id}`;
}

export function aggregateGrocery(state: AppState): GroceryLine[] {
  const map = new Map<string, GroceryLine>();

  for (const [mealId, qty] of Object.entries(state.groceryPlan.meals)) {
    if (qty <= 0) continue;
    const meal = state.meals.find((item) => item.id === mealId);
    if (!meal) continue;
    for (const ingredient of meal.ingredients) {
      const key = ingredientKey(ingredient.name, ingredient.unit);
      const existing = map.get(key);
      const amount = ingredient.amount * qty;
      if (existing) {
        existing.amount = (existing.amount ?? 0) + amount;
      } else {
        map.set(key, {
          key,
          name: ingredient.name,
          amount,
          unit: ingredient.unit,
          aisle: ingredient.aisle,
        });
      }
    }
  }

  const lines = [...map.values()].filter((line) => !state.groceryPlan.cleared?.[line.key]);
  for (const extra of state.groceryPlan.extras) {
    const key = extraKey(extra.id);
    if (state.groceryPlan.cleared?.[key]) continue;
    lines.push({
      key,
      name: extra.name,
      amount: extra.amount,
      unit: extra.unit,
      aisle: extra.aisle,
      extraId: extra.id,
    });
  }

  return lines.sort((a, b) => {
    const aisleDelta = AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle);
    if (aisleDelta !== 0) return aisleDelta;
    return a.name.localeCompare(b.name);
  });
}

export function groupByAisle(lines: GroceryLine[]): { aisle: Aisle; items: GroceryLine[] }[] {
  return AISLES.map((aisle) => ({
    aisle,
    items: lines.filter((line) => line.aisle === aisle),
  })).filter((group) => group.items.length > 0);
}

export function groceryLabel(line: GroceryLine): string {
  if (line.amount == null) return line.name;
  const unit = line.unit ? ` ${line.unit}` : "";
  return `${formatAmount(line.amount)}${unit} ${line.name}`;
}
