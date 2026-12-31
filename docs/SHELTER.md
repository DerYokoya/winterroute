# Shelter Classification

The hardest data problem in the project. This file defines the strategy.

## Classes

| Class | Meaning | Exposure multiplier (default) |
|---|---|---:|
| `exposed` | Outdoor walkway, no shelter | 1.0 |
| `partial` | Some protection: canopy, building passage, bus-shelter adjacency | 0.5 |
| `indoor` | Fully indoors / climate-controlled (RÉSO, malls, atriums) | 0.0 |
| `unknown` | No evidence either way; shown as unknown, NOT assumed sheltered | - |

Multipliers are **prototype assumptions**, configurable in
`backend/config.py`, documented, and unit-tested. They are not thermal
measurements.

## Sources & confidence

Every classified edge records:

- `shelter_source`: `osm` | `curated` | `default`
- `shelter_confidence`: `verified` | `inferred` | `unknown`

Rules:

- OSM `building_passage` → `partial` / `inferred` (OSM doesn't say if it's
  publicly walkable year-round).
- Curated edges → whatever we verified, `verified`, with source note.
- No evidence → `unknown` for ambiguous cases (tunnels, ambiguous indoor
  tags); `exposed`/`inferred` for ordinary outdoor highway tags
  (footway/path/residential etc. are definitionally outdoors).

## What we must NOT do

- Infer indoor connectivity or public access from building footprints.
- Treat a bus shelter as equivalent to an enclosed corridor.
- Assume opening hours or accessibility we haven't verified.
- Silently upgrade `unknown` to sheltered to make numbers look better.

## Demo corridor curation (to do)

Origin: downtown near Guy-Concorde → Institut de cancérologie du CUSM (Guy St.).

Candidate sheltered assets to verify and encode:

- **RÉSO network**: underground city downtown (McGill, Guy-Concorde,
  Lucien-L'Allier, Bonaventure stations). Note: RÉSO is NOT in the OSM walk
  graph, so a true indoor route may require either (a) modelling RÉSO
  corridors as synthetic edges, or (b) demonstrating with building passages
  and covered segments only. **Decision needed at build time**; see
  MILESTONES.md open question.
- **Promenades / indoor malls**: shopping-centre passages may be tagged
  `building_passage` or `indoor=yes` on some ways.
- **Place-des-Arts / Quartier des spectacles** covered segments.

## Verification standard

A curated edge is `verified` only if we can cite a source: RÉSO official map,
municipal open data, or documented site check. Otherwise `inferred`.

## Indoor overlay (RÉSO): decided approach

RÉSO is **not** in the OSM walk graph. Rather than solving indoor CAD routing,
we model it as a **curated overlay layer** merged at graph-build time:

- OSM walk graph stays untouched and re-pullable.
- Overlay lives in `data/reso_overlay.json` (versioned, hand-editable).
- Synthetic edges carry `overlay_id` (never `osm_id`), `is_indoor=true`,
  `length_m`, `hours_rule`, `confidence`, `verified_date`,
  `fallback_to_surface`.
- Portal nodes anchor overlay endpoints to real OSM nodes (metro exits,
  mall entrances) via snapped coordinates.

### Edge schema (overlay)

```json
{
  "overlay_id": "reso-mcgill-guyconcorde-001",
  "from_portal": "metro-guy-concorde-north",
  "to_portal": "desjardins-pvm-link",
  "length_m": 180,
  "is_indoor": true,
  "shelter_class": "indoor",
  "hours_rule": "building_hours | always | schedule | unknown",
  "open_schedule": "09:00-21:00",
  "requires_fare": false,
  "confidence": "verified | inferred",
  "source": "RESO official map / site check",
  "verified_date": "2026-12-28",
  "fallback_to_surface": true
}
```

### Guardrails

- `requires_fare`: public concourse vs. past-fare-gates, encoded as an
  attribute/penalty, not guessed geometry.
- Tunnel hours are **opt-in and unverified by default**. A curated override
  without `hours_rule: "schedule"` stays open at all times (today's
  behaviour); we never post hours for a tunnel we haven't verified.
- OSM-derived edges (`building_passage`, `tunnel=yes`) are never time-gated:
  their hours are unknown, not assumed.

### Tunnel hours (low complexity)

When the request carries a journey time (`hours_ahead` on `/routes`), curated
override entries may carry:

- `hours_rule`: `always` (default) | `schedule` | `unknown`
- `open_schedule`: `HH:MM-HH:MM` in local time (America/Toronto for the demo
  corridor), repeating daily, no holiday modelling

Links with `hours_rule: "schedule"` whose window doesn't cover the journey
time are dropped from the graph before routing, so the router falls back to
surface streets (`fallback_to_surface`). The response reports `closed_links`
and `hours_checked_at` so the UI can badge affected legs ("curated indoor
link (closed at this time, using surface fallback").

Example entry:

```json
{
  "u": 7154871324, "v": 11665141424,
  "shelter_class": "indoor", "confidence": "inferred",
  "hours_rule": "schedule", "open_schedule": "05:30-01:30",
  "source": "...",
  "verified_date": "2026-12-28"
}
```

Hours data belongs in the override file next to its source citation, under
the same provenance standard as the shelter class itself.
- `level`/`elevation_penalty` for verticality (a penalty, not 3D coords).
- `fallback_to_surface`: if hours unknown or link closed, router degrades
  to the surface OSM route instead of failing.
- `USE_RESO_OVERLAY` config flag: kill-switch for the whole layer.
- UI badge on synthetic legs: *"Curated indoor link: verify signage/hours."*
- Scope: **1–2 corridors only** (candidates in MILESTONES.md M0). No
  pretense of full 32 km RÉSO coverage.

### Deferred

- Hub-spoke macro-node model (Option 2), a fallback if overlay digitizing
  takes too long.
- Hybrid multimodal RÉSO+transit (Option 3); needs GTFS, out of scope.
- Upstream OSM tagging of verified corridors, a post-M0 nice-to-have.
