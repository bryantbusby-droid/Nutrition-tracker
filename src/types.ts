export const AISLES = [
  "Produce",
  "Meat & Fish",
  "Dairy & Eggs",
  "Pantry",
  "Bakery",
  "Frozen",
  "Other",
] as const;

export const CATEGORIES = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
  "Pouch",
] as const;

export type Aisle = (typeof AISLES)[number];
export type Category = (typeof CATEGORIES)[number];
export type Theme = "light" | "dark";
export type Tab = "today" | "library" | "grocery" | "weight";

export interface Ingredient {
  name: string;
  amount: number;
  unit: string;
  aisle: Aisle;
}

export interface Meal {
  id: string;
  name: string;
  category: Category;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  kidNotes: string;
  ingredients: Ingredient[];
}

export interface FoodLogEntry {
  id: string;
  date: string;
  mealId?: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  notes?: string;
}

export interface WeightEntry {
  id: string;
  date: string;
  weight: number;
  note?: string;
}

export interface Targets {
  caloriesMin: number;
  caloriesMax: number;
  proteinMin: number;
  proteinMax: number;
  carbsMin: number;
  carbsMax: number;
  fatMin: number;
  fatMax: number;
  startingWeight: number;
  goalWeightMin: number;
  goalWeightMax: number;
  unit: string;
}

export interface GroceryExtra {
  id: string;
  name: string;
  amount: number | null;
  unit: string;
  aisle: Aisle;
}

export interface GroceryPlan {
  meals: Record<string, number>;
  extras: GroceryExtra[];
  checked: Record<string, boolean>;
  cleared: Record<string, boolean>;
}

export interface AppState {
  version: 1;
  targets: Targets;
  meals: Meal[];
  foodLog: FoodLogEntry[];
  weightLog: WeightEntry[];
  groceryPlan: GroceryPlan;
  theme: Theme;
  waterGoalOz: number;
  waterLogs: Record<string, number>;
}

export interface GroceryLine {
  key: string;
  name: string;
  amount: number | null;
  unit: string;
  aisle: Aisle;
  extraId?: string;
}
