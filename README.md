# Nutrition Tracker

Mobile-first personal nutrition and weight-loss tracker. All data stays in the browser (`localStorage`). No accounts, no AI calls, and no network needed after the first load.

## Features

- **Today:** date switcher, calorie and protein progress, carbs/fat summary, meal log, weight badge
- **Library:** 14 starter meals, search, category filters, grocery quantities, custom meals with ingredients
- **Grocery:** aisle-grouped list that sums matching ingredients, checkboxes, extras, clear checked / clear plan
- **Weight:** starting weight, current weight, change, goal band, SVG trend chart, editable history
- **Settings:** macro and weight goals, light/dark mode, JSON export/import
- **PWA:** installable on iOS/Android with an offline service worker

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
