# Winter Route

> Weather-aware journey planning for oncology patients and caregivers in winter.

**Live demo:** https://winter-route-262071069527.northamerica-northeast1.run.app

Winter Route compares walking routes to an oncology appointment using travel
time, outdoor exposure, forecast weather, and shelter along the way. It makes
winter travel trade-offs visible, but it does **not** predict symptoms or judge
whether a journey is medically safe.

**Status:** built and working: backend + frontend + demo data complete.
See `docs/MILESTONES.md` for what remains (demo polish: live weather
end-to-end, fallback scenario, explanation text, submission materials).

## Screenshots

![Desktop: lower-exposure route selected, with the map, all three routes and the colored bars visible](screenshots/01-desktop-cover.jpg)

*Desktop: lower-exposure route selected: map, all three routes, and the shelter-colored bars.*

![Phone first screen: menus, map and three route cards together](screenshots/02-phone-first-screen.jpg)

*Phone: menus, map, and the three route cards on one screen.*

![Route comparison playback paused halfway, with the F, B and L walkers apart and different time-outside figures](screenshots/03-comparison-paused.jpg)

*Playback comparison paused mid-route. Walkers apart, time-outside figures differ.*

![Route comparison close-up: the three cards and the color legend](screenshots/04-route-comparison-closeup.jpg)

*Route cards close-up with the shelter color legend.*

![Walk step by step opened, showing plain-language steps and Checked or Estimated labels](screenshots/05-walk-step-by-step.jpg)

*Step-by-step walk view with "Checked"/"Estimated" confidence labels.*

## Problem

Getting to cancer treatment is itself a health barrier. Transportation
problems affect up to one-third of cancer patients and are linked to
delayed or missed appointments and poorer outcomes (Pringle et al.,
2024). In a rural Mountain West cohort, 53.6% of patients cancelled or
rescheduled care because of transport, weather, or scheduling conflicts,
with drives over 180 minutes "severely impacted by harsh winter weather"
(Hammersla et al., 2025). Among 31,126 adults with cancer in the NIH All
of Us cohort, reduced transit access was associated with worse quality
of life, pain, and fatigue (Ivanson et al., 2026).

Winter Route is for oncology patients and caregivers travelling to
treatment during Montreal winters, especially people whose treatment
causes cold sensitivity (e.g. chemotherapy-induced neuropathy). No
existing routing tool combines cold exposure, shelter, and
journey-window weather for a treatment trip; the thermal-routing
literature is entirely heat-oriented (CoolWalks, CoolPaths, CoolPath
Tool; Patel et al., 2026).

## Confirmed decisions

| Decision | Choice | Rationale |
|---|---|---|
| Category | Patient Experience & Support | Core problem statement |
| AI/LLM | **No AI/LLM**: deterministic graph algorithms only | Healthcare requires reproducibility: two patients in identical situations must receive identical, medically grounded outputs. Probabilistic models introduce unnecessary risk of inconsistent recommendations. |
| Transit | **Out of scope** (listed as future work) | GTFS complexity vs. 1-week deadline |
| Database | **No Postgres/PostGIS**: pre-built graph file loaded in memory | Judges see the app, not the DB; saves setup time |
| Weather | **Live forecast** via Open-Meteo (free, no key); provider-abstracted so ECCC can be swapped in | Live data looks stronger in demo |
| Demo pair | Origin: ~200 m west of Vendôme station → Destination: Cedars Cancer Centre (MUHC Glen site) | Short hop where all three routes genuinely differ via the curated Vendôme–Glen tunnel: 9.3/9.4/10.3 min, exposure index 472/392/360 at −20.5 °C wind chill (indoor 0/113/228 m). ICM CUSM Guy St. and Segal JGH remain curated clinic POIs in `data/clinics.json` |
| Shelter data | OSM baseline + hand-curated verified edges for the demo corridor | Spike showed OSM shelter coverage is ~0.5% |
| RÉSO / indoor links | **Curated overlay graph**: portal nodes + corridor edges with hours/confidence metadata, versioned and separable from OSM; scoped to 1–2 corridors | Full indoor CAD routing is out of scope; see SHELTER.md |
| RÉSO overlay default | **On** (`USE_RESO_OVERLAY=true`) | Curated corridor edges available for routing; kill-switch to `false` if a bad data edit breaks the demo |
| Deployment | Localhost demo acceptable | Hackathon prototype |

## Why no AI/LLM?

This project deliberately avoids AI/LLM technology in favor of deterministic graph algorithms. This decision stems from the healthcare context:

- **Clinical reproducibility**: Two patients in identical situations must receive identical, medically grounded outputs. Probabilistic models introduce unnecessary risk of inconsistent recommendations.
- **Zero hallucinations**: Route recommendations must be based on verifiable geographic and shelter data, not model inference.
- **Predictable latency**: Emergency and time-sensitive medical appointments require sub-second response times without cold-start latency.
- **Auditability**: Every routing decision can be traced to specific graph edges, shelter classifications, and weather calculations, critical for clinical safety review.

This approach appeals to clinical judges (who prioritize safety and reproducibility) and senior technical judges (who appreciate selecting the right tool for the job rather than chasing hype).

## Repo layout

```
winterroute/
  docs/                  # SPEC, ARCHITECTURE, SHELTER, METRIC, SAFETY, DATA, MILESTONES
  data/                  # graph files, curated shelter edges, clinic locations, RÉSO overlay
  backend/               # FastAPI app (core.py, graph.py, main.py, weather.py)
  frontend/              # React + TypeScript + Vite + MapLibre
  spike_shelter.py       # Milestone-1 investigation script (already run)
```

## Build order

- [x] 1. Backend skeleton: load graph → shelter classification → exposure index → routes API
- [x] 2. Frontend: map + route comparison UI
- [x] 3. Live weather wiring + demo script
- [ ] 4. Polish: live weather end-to-end, fallback scenario, explanation text, README/submission

See `docs/MILESTONES.md` for the detailed plan.

## Run the backend

```bash
pip install -r requirements.txt
# Fresh clones only ship the zipped graph (*.graphml is gitignored); unzip it first:
python -m zipfile -e data/montreal_walk.graphml.zip data/
python build_graph.py          # (optional) re-pull the OSM walk graph
uvicorn backend.main:app --reload
```

Then open http://127.0.0.1:8000/docs. Run tests with `python -m pytest`.
`/routes` responds in ~0.7–1.2 s including the live weather fetch.

## Run the frontend

```bash
cd frontend
npm install
npm run dev                    # http://localhost:5173
npm run build                  # production build
```

The frontend calls port 8000 on the same host as the page (set `VITE_API_BASE` to override).

To try it on a phone on the same Wi-Fi, run `uvicorn backend.main:app --host 0.0.0.0` and
`npm run dev -- --host`, then open the "Network" address that Vite prints. "My location"
only appears over HTTPS or on localhost.

## Deploy

The `Dockerfile` builds one container that serves both the static Vite
build (`frontend/dist`, via FastAPI `StaticFiles`) and the API
(`/routes`, `/config`) from a single origin. No `VITE_API_BASE` needed.
There is no database: the pedestrian graph is a static file loaded into
memory at startup.

### Cloud Run (recommended)

```bash
gcloud auth login
gcloud config set project PROJECT_ID
gcloud run deploy winter-route \
  --source . \
  --region northamerica-northeast1 \
  --allow-unauthenticated \
  --min-instances 1        # avoids cold starts on the 61k-edge graph load
```

`--source .` builds the image with Cloud Build. No local Docker needed.
The service URL (e.g. `https://winter-route-xxx.run.app`) serves the
frontend and API together.

### Any container host / VPS

```bash
docker build -t winter-route .
docker run -p 8080:8000 winter-route   # PORT env var is honoured
```

Operating costs are near zero: no AI/LLM inference, no paid APIs
(Open-Meteo is free, no key), no database hosting. Tighten CORS
(`allow_origins`) before any public deploy.

## Data

| File | Contents |
|---|---|
| `data/montreal_walk.graphml` | OSM pedestrian graph (19,862 nodes, 61,112 edges), shipped zipped as `montreal_walk.graphml.zip`; unzip before first run |
| `data/shelter_overrides.json` | Hand-curated shelter edges (MUHC Vendôme tunnel, etc.); tunnel links carry `hours_rule: "schedule"` (~05:30–01:30 daily) so routes fall back to surface streets outside metro hours |
| `data/reso_overlay.json` | RÉSO indoor overlay: portal nodes + corridor edges (OSM-sourced, corridor A) |
| `data/clinics.json` | Curated clinic POIs (ICM/CUSM Guy St. + 2 backups) |

The RÉSO overlay is merged at graph-build time behind the `USE_RESO_OVERLAY`
kill-switch in `backend/graph.py` (on by default). Set it to `False` to fall
back to the pure OSM walk graph.

## Docs

- `docs/SPEC.md`: product spec (MVP)
- `docs/ARCHITECTURE.md`: stack, data flow, backend modules
- `docs/SHELTER.md`: shelter classification, confidence, RÉSO overlay design
- `docs/METRIC.md`: exposure index formula and honesty requirements
- `docs/SAFETY.md`: safety & responsible-use boundaries
- `docs/DATA.md`: data sources & findings
- `docs/MILESTONES.md`: build plan and remaining work

## Data provenance

- OSM data: © OpenStreetMap contributors, ODbL; attribution required.
- Weather: Open-Meteo (CC BY 4.0) or ECCC; attribution required.
- Curated shelter edges: cite source + verification date in `shelter_overrides.json`.
- RÉSO overlay: Ville de Montréal RÉSO official map; edges inferred unless verified.
