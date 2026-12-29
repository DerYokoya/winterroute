# Product Spec (MVP)

Condensed from the full project brief. The full brief lives in the project
description; this file is the buildable version.

## What it does

User enters an origin and a destination (oncology clinic). WinterRoute returns
2–3 walking route alternatives and compares them on:

- Total journey time (minutes)
- Estimated outdoor time (minutes)
- Forecast temperature / wind / wind chill during the journey window
- Shelter breakdown: exposed / partially sheltered / indoor / unknown segments
- An **estimated outdoor cold-exposure index** (experimental, configurable)

## Explicitly NOT in MVP

- Transit routing (STM/GTFS) — future work
- Symptom prediction, medical risk scores, treatment advice
- Accounts, saved journeys, clinic dashboard
- Postgres/PostGIS — in-memory graph is sufficient
- Health data collection of any kind

## Route objectives

- **Fastest** — minimize travel time
- **Lower exposure** — minimize exposure index subject to a max time penalty
  (e.g., ≤ 25% longer than fastest)
- **Balanced** — weighted combination of time and exposure

All three are always shown. No single "best" recommendation is hidden behind
a score; the UI shows the trade-offs side by side.

## Journey model

Journey = path through a pedestrian graph.

- **Node** = intersection, entrance, or connection point
- **Edge** = walkable segment with attributes:
  - `distance_m`, `duration_s`
  - `shelter_class`: `exposed | partial | indoor | unknown`
  - `shelter_source`: `osm | curated | default`
  - `shelter_confidence`: `verified | inferred | unknown`

## Demo scenario (required for submission)

- **Origin:** downtown Montreal near Guy-Concorde metro
- **Destination:** Place-du-Canada (downtown anchor near Place Ville-Marie)
  - Note: Institut de cancérologie du CUSM (Guy St.) remains a curated clinic POI
    in `data/clinics.json` for alternative demo scenarios.
- Show: fastest route, lower-exposure route, balanced route, map with
  shelter-colored segments, time/exposure breakdown, data limitations panel
