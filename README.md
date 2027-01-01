# Done.

**Calm focus. Daily edge.**

A minimal, relaxing-yet-competitive to-do web app designed to help you finish tasks without clutter or overwhelm.

## Features

- **Add, edit, complete, and delete tasks** with smooth, calm interactions.
- **Persistent on refresh** — tasks, categories, XP, streaks, personal best, theme, and sound preferences are saved automatically in `localStorage`. Includes an in-app **Refresh** button to re-sync and confirm saved tasks.
- **Empty-task protection** — blank or whitespace-only inputs are rejected so no empty toggle items are ever created.
- **Completed tasks below active** — ticking a task strikes it through and moves it cleanly into the **Completed** section below all active tasks.
- **Task categories** — separate tasks into `Productivity`, `Health`, `Learning`, `Fitness`, `Personal`, and `Finance`, filter or group by type, track per-category progress, and create custom types.
- **LiquidDrag Active Tasks deck** — WebGL2 liquid-edge carousel (inspired by React Bits `<LiquidDrag />`) lets you drag/swipe through active tasks with smooth distortion, chromatic dispersion, and subtle shine. Switch anytime between **Liquid** and **List** views.
- **Gentle competitive edge** — daily completion ring, XP & ranks (`Settler` → `Grandmaster`), day streak counter, personal best tracking, Daily Balance challenge, light/dark mode, and optional calm completion chime.

## Run Locally

Open `index.html` directly in your browser, or serve the folder locally:

```bash
python -m http.server 4173
```

Then visit `http://localhost:4173`.

## Files

- `index.html` — App structure and layout
- `styles.css` — Light/dark theme, animations, and responsive design
- `liquid-drag.css` — Styling for the LiquidDrag carousel, controls, and view switcher
- `liquid-drag.js` — Vanilla WebGL2 LiquidDrag shader and spring physics engine
- `app.js` — State management, `localStorage` persistence, categories, and XP/streak logic
