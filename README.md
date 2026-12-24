# Nutrition Tracker

Mobile-first personal nutrition and weight-loss tracker. All data stays in the browser (`localStorage`). No accounts, no AI calls, and no network needed after the first load.

## Features

- **Today:** date switcher, calorie and protein progress, carbs/fat summary, per-day water tracker, meal log, weight badge
- **Library:** 14 starter meals, search, category filters, grocery quantities, custom meals with ingredients
- **Grocery:** aisle-grouped list that sums matching ingredients, checkboxes, extras, clear checked / clear plan
- **Weight:** starting weight, current weight, change, goal band, SVG trend chart, editable history
- **Settings:** macro, weight, and water goals, light/dark mode, JSON export/import
- **PWA:** installable on iOS/Android with an offline service worker
- **URL import:** open `/?import=1&name=...&cal=...&p=...&c=...&f=...` to review and save a meal from a chat link

## Run locally

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

On first visit the app seeds daily targets, the 2026-12-23 dinner and starting weight, and the starter meal library. Later visits keep whatever is saved on the device.

A chat link can open a pre-filled Import Meal sheet. Example:

```
/?import=1&name=Test+Meal&cal=480&p=42&c=38&f=16&cat=Lunch&notes=Photo+estimate
```

Optional params: `date=YYYY-MM-DD`, `library=1`, and `mode=library`. **Save to Library Only** stores the meal without logging it to Today. With `mode=library`, that button is the highlighted primary action. After Save or Cancel, the query string is cleared so a reload does not log the meal twice.
