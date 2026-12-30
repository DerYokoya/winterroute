# Data Sources & Findings

## Milestone-1 spike results (run 2026-12-28)

Script: `../spike_shelter.py` — pulled `graph_from_place("Downtown Montreal")`,
`network_type="walk"`. Output saved to `../data/montreal_walk.graphml`.

| Metric | Value |
|---|---|
| Nodes | 19,862 |
| Edges | 61,112 |
| Edges with `tunnel=building_passage` | 328 |
| Edges with `tunnel=yes` | 246 |
| Edges with `covered` / `indoor` / `shelter` / `level` / `canopy` | **0** |

**Conclusion:** OSM's pedestrian graph has excellent geometry coverage but
almost no shelter tagging. `building_passage` is the only reliable free signal.
The RÉSO underground network is not represented as walkable edges.

## Data sources

| Data | Source | Status |
|---|---|---|
| Pedestrian network | OSM via OSMnx | ✅ pulled, `data/montreal_walk.graphml` |
| Shelter baseline | OSM `tunnel=building_passage` | ✅ 328 edges |
| Shelter curated layer | Manual verification (RÉSO maps, site knowledge) | ⚠️ `shelter_overrides.json` enhanced (verified_date, sources) but still `inferred` — not site-checked |
| RÉSO indoor overlay | Curated portal nodes + corridor edges (`reso_overlay.json`) | ⚠️ corridor A digitized as illustrative/inferred placeholders; requires RÉSO map verification; overlay on by default (`USE_RESO_OVERLAY=true`), kill-switchable |
| Weather | Open-Meteo (live forecast) | ✅ implemented in `backend/weather.py` |
| Clinic POIs | JSON for demo | ✅ `data/clinics.json` (ICM/CUSM Guy St. + 2 backups, coords approximate); CUSM Guy St. remains a curated POI but is no longer the default demo destination — see SPEC.md |
| Transit (STM GTFS) | — | ❌ out of scope, future work |

## Shelter classification rules (initial)

| Condition | shelter_class | confidence |
|---|---|---|
| `tunnel=building_passage` | `partial` | `inferred` |
| Curated override edge | `indoor`/`partial` | `verified` |
| `tunnel=yes` (non-building) | `unknown` | `unknown` |
| Everything else | `exposed` (outdoor walkways) | `inferred` |

Note: "exposed" here means *outdoor*, not wind-blasted — the exposure index
combines shelter class with weather severity. Sidewalks vs. roads are not
distinguished in MVP.

## Curated shelter workflow

For the demo corridor only:

1. Identify the 1–3 candidate routes between origin and clinic.
2. For each route, list edges passing through known sheltered areas
   (RÉSO corridors, indoor malls like Promenades shopping centres, building
   passages).
3. Add overrides to `data/shelter_overrides.json` keyed by OSM edge ID
   (`u`, `v` node pair) with `shelter_class`, `source`, `verified_date`.
   For an indoor link with verified opening hours, add `hours_rule: "schedule"`
   and `open_schedule: "HH:MM-HH:MM"` (local time, daily); outside those hours
   the router automatically falls back to surface streets (see SHELTER.md).
   Entries without `hours_rule` stay open at all times — today's behaviour.
4. Keep the override file small and auditable — it IS the demo's evidence
   of honest data provenance.
