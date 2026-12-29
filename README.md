# WinterRoute

> Weather-aware journey planning for oncology patients and caregivers in winter.

WinterRoute compares walking routes to an oncology appointment using travel
time, outdoor exposure, forecast weather, and shelter along the way. It makes
winter travel trade-offs visible — it does **not** predict symptoms or judge
whether a journey is medically safe.

**Status:** built and working — backend + frontend + demo data complete. See `docs/MILESTONES.md` for what remains (demo polish).

## Confirmed decisions

| Decision | Choice | Rationale |
|---|---|---|
| Category | Patient Experience & Support | Core problem statement |
| Transit | **Out of scope** (listed as future work) | GTFS complexity vs. 1-week deadline |
| Database | **No Postgres/PostGIS** — pre-built graph file loaded in memory | Judges see the app, not the DB; saves setup time |
| Weather | **Live forecast** via Open-Meteo (free, no key); provider-abstracted so ECCC can be swapped in | Live data looks stronger in demo |
| Demo pair | Origin: Guy-Concordia metro → Destination: Place-du-Canada | Chosen because all three routes diverge meaningfully using real OSM shelter data (partial-shelter building passages); CUSM Guy St. remains a curated clinic POI in `data/clinics.json` |
| Shelter data | OSM baseline + **hand-curated verified edges** for the demo corridor | Spike showed OSM shelter coverage is ~0.5% |
| RÉSO / indoor links | **Curated overlay graph** — portal nodes + corridor edges with hours/confidence metadata, versioned and separable from OSM; scoped to 1–2 corridors | Full indoor CAD routing is out of scope; see SHELTER.md |
| Deployment | Localhost demo acceptable | Hackathon prototype |

## Repo layout (planned)

```
winterroute/
  docs/                  # this folder
  data/                  # graph files, curated shelter edges, clinic locations
  backend/               # FastAPI app
  frontend/              # React + TypeScript + MapLibre
  spike_shelter.py       # Milestone-1 investigation script (already run)
```

## Build order

- [x] 1. Backend skeleton: load graph → shelter classification → exposure index → routes API
- [x] 2. Frontend: map + route comparison UI
- [x] 3. Live weather wiring + demo script
- [ ] 4. Polish: uncertainty labels, plain-language explanations, README/submission

See `docs/MILESTONES.md` for the detailed plan.

## Run the backend

```
pip install -r requirements.txt
python build_graph.py
uvicorn backend.main:app --reload
```

Then open http://127.0.0.1:8000/docs. Run tests with `python -m pytest`.
