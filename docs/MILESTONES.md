# Milestones & Build Plan

Deadline: **end of Jan 5, 2027 (Eastern)**. Ordered for fastest demonstrable value.

## M0 — Docs & decisions ✅

- [x] Product spec condensed
- [x] Architecture decided (no Postgres, no transit)
- [x] OSM spike run — shelter coverage measured
- [x] **RÉSO decision made:** curated overlay graph + portal nodes, scoped
      to 1–2 corridors (see SHELTER.md "Indoor overlay"). Kill-switch:
      `USE_RESO_OVERLAY` (on by default; set `false` in config so a bad
      data edit can't break the demo).

### Corridor candidates for the overlay slice

Pick ONE for M2 (highest demo value for effort):

- **A. Guy-Concorde ↔ Lucien-L'Allier ↔ Place-des-Arts ↔ ICM (Guy St.)** —
  closest to our demo pair; likely shortest overlay.
- **B. Place Ville-Marie ↔ McGill ↔ Complexe Desjardins ↔ Palais des
  congrès** — densest RÉSO cluster, most impressive map, but longer to
  digitize and farther from the clinic destination.

## M1 — Backend core

- [x] `graph.py`: load `montreal_walk.graphml`, coordinate→node snapping,
      restrict to demo bbox if graph too big for snappy routing
- [x] `shelter.py`: classification pipeline (OSM tags → curated overrides →
      defaults) with provenance fields (implemented in `backend/core.py`)
- [x] `routes.py`: alternative generation — shortest path + k-shortest or
      penalty-based variants for lower-exposure/balanced (implemented in
      `backend/core.py`)
- [x] `weather.py`: Open-Meteo client, journey-window sampling
- [x] `exposure.py`: index computation per METRIC.md (implemented in
      `backend/core.py`)
- [x] `main.py`: FastAPI endpoints `/routes`, `/config`
- [x] Unit tests: shelter classification, exposure math, route validity

## M2 — Demo corridor data

- [x] Pick exact origin point near Guy-Concorde (snaps to OSM node 4024905289; documented in backend/main.py)
- [x] Clinic POIs JSON (ICM/CUSM Guy St. + 2 backups) — `data/clinics.json`, coordinates marked approximate
- [x] Generate candidate surface routes; identify sheltered segments (see `explore_demo.py`)
- [x] Curate `shelter_overrides.json` with sources — added `verified_date`, tightened source text; confidence kept `inferred` (not site-checked for access/hours)
- [x] Pick overlay corridor A and digitize `data/reso_overlay.json` portal nodes + corridor edges — illustrative/inferred, hours unknown, flagged as requiring RÉSO verification
- [x] Merge step in `graph.py`: overlay → graph, honours `USE_RESO_OVERLAY` (kill-switch, on by default), `hours_rule`, `fallback_to_surface`

## M3 — Frontend

- [x] Vite + React + TS scaffold, MapLibre map
- [x] Route comparison cards: time, outdoor time, exposure, weather
- [x] Map: polylines colored by shelter class; click segment → details
- [x] Breakdown panel: per-segment contribution to exposure index
- [x] Uncertainty badges (verified/inferred/unknown) + disclaimer copy

## M4 — Demo polish

- [x] Live weather end-to-end on demo day (Open-Meteo) — verified live API returns forecast, sample fallback verified on API failure
- [x] Fallback: labelled sample-weather scenario if API fails on stage — `weather.py` returns `SAMPLE` data with `sample: true`; frontend shows amber banner
- [x] Explanation text: "why routes differ" per route — `core._explanation` generates per-route explanation; displayed in `RouteCard`
- [ ] README with run instructions; Devpost abstract (≤300 words)
- [ ] 3-min demo video script

## Explicitly deferred (mark as future work in submission)

- STM GTFS transit + transfers + real-time alerts
- Postgres/PostGIS persistence
- Saved journeys, clinic dashboard, caregiver sharing
- Accessible-route preferences
- ECCC weather provider swap (interface ready, key optional)
