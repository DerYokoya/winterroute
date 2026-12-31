# Architecture

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React + TypeScript + Vite | Route comparison cards + MapLibre map |
| Map | MapLibre GL JS | Route geometry colored by shelter class |
| Backend | Python + FastAPI | `/routes`, `/weather`, `/explain` endpoints |
| Routing | OSMnx graph → NetworkX | Graph loaded once at startup, cached in memory |
| Weather | Open-Meteo API (live) | Hourly temp/wind; provider interface allows ECCC swap |
| Storage | Files only | `data/*.graphml`, `data/shelter_overrides.json`, `data/pois.json` |

## Data flow

```
OSM (once, offline)                Live weather (per request)
      │                                    │
      ▼                                    ▼
 montreal_walk.graphml          Open-Meteo hourly forecast
      │                                    │
      ▼                                    │
 shelter classification ◄── curated edges │
      │                                    │
      ▼                                    │
 exposure-aware routing ──────────────────►│
      │                                    │
      ▼                                    ▼
 FastAPI: route alternatives + explanations
      │
      ▼
 React + MapLibre UI
```

## Backend modules

```
backend/
  main.py               # FastAPI app, CORS, startup graph load
  graph.py              # load graphml, snap coordinates to nodes, cache
  shelter.py            # classify edges: osm tags + curated overrides + defaults
  routes.py             # k-shortest / objective-based alternatives
  weather.py            # provider interface + Open-Meteo impl
  exposure.py           # cold-severity + exposure index computation
  models.py             # request/response schemas (pydantic)
```

## Key design rules

- **Unknown stays unknown.** An edge with no shelter evidence is `unknown`,
  never silently treated as sheltered or exposed.
- **Overlay is separable.** RÉSO/synthetic edges live in a sidecar JSON
  (`data/reso_overlay.json`) merged at graph-build time behind the
  `USE_RESO_OVERLAY` flag: OSM re-pulls never wipe manual work, and the
  layer can be disabled without touching the base graph.
- **Every estimate carries provenance.** Each edge response includes
  `shelter_source` and `shelter_confidence` so the UI can show uncertainty.
- **Weather is per-journey-window.** Conditions are sampled along the route's
  expected time window, not just "right now".
- **The metric is labelled an exposure index**, never a risk score.

## Performance & scalability

- The OSM walk graph (~20k nodes, ~61k edges) is loaded once at startup
  and kept in memory; `/routes` answers in ~0.7–1.2 s including the live
  weather fetch, with no database or runtime geocoding.
- Routing is restricted to a configurable bounding box around the demo
  corridor, which keeps k-shortest searches sub-second.
- Scaling path if the area grows: swap the in-memory graph for
  Postgres/PostGIS or a precomputed distance matrix, and shard the graph
  by borough. For the MVP scope (downtown Montreal demo corridor) the
  in-memory approach is deliberately simpler and fast enough.
