# Fitness & Health Tracker

Shared web app (PWA-ready) for you and your fiancée.

https://mitchstratton24.github.io/fitness-tracker/

## MVP Features
- Workout logging
- Nutrition tracking (calories, macros, water)
- Weight tracking
- Shared goals & milestones
- Progress dashboards & charts
- TDEE calculator
- User profiles (own + partner)

## Getting Started

```bash
cd fitness-tracker
npm install
npm run dev
```

Then open the local URL (usually http://localhost:5173).

## Current Status
Basic scaffold with tab navigation and placeholder screens for Dashboard, TDEE, Profiles, Logging, and Goals.

Next: wire up real data models, localStorage persistence, working TDEE calculation, and forms.

## Tech
- React + TypeScript + Vite
- Local storage for MVP (easy to add backend later)
- Ready for PWA plugin

See `/workspace/artifacts/mvp-outline.md` for the full design.
