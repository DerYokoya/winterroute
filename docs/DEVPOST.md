# Winter Route
## Inspiration

Transportation is a health barrier for up to one-third of cancer patients and is linked to missed appointments and poorer outcomes, while 53.6% of rural patients cancelled or rescheduled care due to transport, weather, or scheduling conflicts. No existing routing tool combines cold exposure, shelter, and journey-window weather for treatment trips, and Canadian oncology mobility evidence remains thin.

## The problem

Getting to cancer treatment is itself a health barrier. Transportation
problems affect up to one-third of cancer patients and are linked to
delayed or missed appointments and poorer outcomes (Pringle et al.,
2024). In a rural Mountain West cohort, 53.6% of patients reported
cancelling or rescheduling appointments because of transport, weather,
or scheduling conflicts, with drive times exceeding 180 minutes
"severely impacted by harsh winter weather" (Hammersla et al., 2025).
And in the NIH All of Us cohort of 31,126 adults with cancer, reduced
transit access was associated with worse quality of life, pain, and
fatigue (Ivanson et al., 2026).

The routing tools that do account for weather only account for heat.
CoolWalks, CoolPaths, and CoolPath Tool all optimize pedestrian routes
for sun and thermal comfort; the one paper that names winter use does
so as an untested hypothetical (Patel et al., 2026). No existing tool
combines cold exposure, shelter, and journey-window weather for a
treatment trip. Canadian evidence on oncology mobility remains
thin (D'Ambroise et al., 2026).

- **Statistic 1:** Transportation is a barrier for up to one-third of
  cancer patients, linked to delayed or missed appointments and poorer
  outcomes (Pringle et al., 2024).
- **Statistic 2:** 53.6% of rural cancer patients cancelled or
  rescheduled care due to transport, weather, or conflicts, with drives
  over 180 minutes "severely impacted by harsh winter weather"
  (Hammersla et al., 2025).
- **Statistic 3**: Among 31,126 adults with cancer in the NIH All of Us cohort, reduced transit access was associated with worse quality of life, pain, and fatigue (Ivanson et al., 2026). Journey conditions measurably affect how patients feel.

**Who it is for.**

Winter Route is for oncology patients and their caregivers making trips to cancer treatment appointments during Montreal winters, more specifically people whose treatment causes cold sensitivity, such as ***chemotherapy-induced neuropathy***, where cold exposure triggers pain or tingling. 

It's useful for:
- Patients traveling to downtown Montreal clinics for appointments 
- Caregivers accompanying them or making the trip on their behalf
- Anyone for whom an extra few minutes indoors vs. exposed to −20 °C wind chill meaningfully affects comfort or safety

---

## What it does

Winter Route is a weather-aware walking router that shows oncology patients and caregivers exactly how much cold exposure each route to a winter appointment involves, comparing fastest, lowest-exposure, and balanced options with honest shelter data.

[Live app](https://winter-route-262071069527.northamerica-northeast1.run.app) · [Demo video](https://www.youtube.com/watch?v=HU1Ruvj7ONk) · [Repository](https://github.com/DerYokoya/winterroute)

**Proposed solution.**

1. **Three route objectives, side by side.** Every query returns fastest,
   lower-exposure, and balanced walking routes so patients see the real
   trade-off (e.g., +1 minute indoors vs. -112 exposure index) instead
   of a single hidden "best" answer.

2. **Exposure index with honest uncertainty.** A configurable metric
   (`time × cold-severity × shelter`) estimates outdoor cold exposure per
   route, labels itself an estimate rather than a medical risk score, and
   reports unclassified shelter time separately instead of guessing.

3. **Shelter-aware routing on real data.** Routes are computed on the
   actual OSM pedestrian graph, enhanced with hand-curated sheltered
   segments (building passages, the Vendôme–Glen tunnel) and a curated
   RÉSO indoor overlay with verified/inferred/unknown badges on every
   segment so users know what to trust.

4. **Winter-aware details that matter.** Journey-window weather (not
   "right now"), tunnel opening-hours gating with automatic surface-street
   fallback, and per-segment breakdowns explaining *why* routes differ.

**Intended impact.**

To help patients and caregivers choose routes that reduce cold exposure on trips to treatment, e.g., on the demo corridor the lower-exposure route cuts the exposure index ~24% (472 → 360) and adds 228 m of indoor travel versus 0 m on the fastest
route.

**Quick path to try it:** Open [the Website](https://winter-route-262071069527.northamerica-northeast1.run.app) → click "Compare
routes" (defaults to the Vendôme → Cedars Glen demo trip) → compare the
three route cards and the shelter-colored map.

---

## What makes it different

Winter Route is the only walking router that treats cold exposure and
shelter as first-class route costs for a healthcare journey. It does
so with deterministic, auditable algorithms.

| Existing approach | What it does | What my project does differently |
|---|---|---|
| Google Maps / Apple Maps | Fastest or shortest walking route; no weather, shelter, or exposure modeling | Compares three objectives side by side (fastest, lower-exposure, balanced) using forecast weather and per-segment shelter data |
| Heat-stress routers (CoolWalks, CoolPaths, CoolPath Tool) | Pedestrian routing that minimizes sun/heat exposure. The entire thermal-routing literature is heat-oriented | Optimizes for the opposite problem: cold severity, wind chill, and indoor shelter during winter journeys; cold-season routing is essentially unstudied |
| Clinical travel-assistance programs | Human coordination (volunteer drivers, paratransit) with eligibility gaps | Self-serve, instant route comparison any patient or caregiver can run; no eligibility gatekeeping, no appointments needed |
| General transit planners (STM/Google Transit) | Schedule-based transit itineraries | Walking-first with optional indoor links (curated RÉSO overlay), exposure index, and honest unknown-data labeling |

## How I built it

**Architecture overview.**

A Python FastAPI backend loads a pre-built OpenStreetMap pedestrian
graph (~20k nodes, 61k edges) into memory at startup, merges a curated
shelter overlay (hand-verified edges + RÉSO indoor corridors), classifies
every edge by shelter class with provenance, and answers `/routes`
requests by generating three route alternatives scored on travel time
and a configurable exposure index. A React + MapLibre frontend renders
the routes colored by shelter class with per-segment breakdowns,
confidence badges, and a playback comparison animation. Live weather
comes from Open-Meteo per request.

### Technology stack

| Component | Technology | Purpose |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | Route comparison UI, forms, segment tables |
| Frontend | MapLibre GL JS + Tailwind CSS | Shelter-colored route map, dark navigation view |
| Backend | Python + FastAPI + Uvicorn | `/routes`, `/config` REST endpoints |
| Routing | OSMnx + NetworkX | Graph load, k-shortest/penalty-based alternatives |
| Data | GraphML + JSON sidecars | OSM walk graph, shelter overrides, RÉSO overlay, clinic POIs |
| AI / ML | None (deliberate) | Deterministic algorithms for reproducibility and auditability |
| APIs | Open-Meteo | Live hourly forecast (free, no key) |
| Infrastructure | Localhost demo; static files + one process | No database; graph in memory |
| Testing | pytest | Shelter classification, exposure math, route validity (10 tests) |
| Deployment | Vite build + uvicorn | Any container host or VPS |

### Technical explanation

- **Graph pipeline:** `graph.py` loads `montreal_walk.graphml`, snaps
  user coordinates to real OSM nodes, and merges `reso_overlay.json`,
  synthetic indoor edges anchored to OSM nodes via portal nodes, behind
  the `USE_RESO_OVERLAY` kill-switch. Overlay edges are validated against
  a geometric sanity check (length can't beat straight-line distance)
  to catch georeferencing errors.
- **Shelter classification:** `core.py` assigns every edge a class
  (`exposed`/`partial`/`indoor`/`unknown`), a source (`osm`/`curated`/
  `default`), and a confidence (`verified`/`inferred`/`unknown`). OSM
  `building_passage` → `partial`; curated overrides → verified classes;
  no evidence → `unknown`, which counts as exposed in the index
  (conservative) and is reported separately as unclassified time.
- **Exposure index:** `E = Σ t_i · C_i · S_i`, as in segment duration ×
  cold-severity factor (wind-chill bands, configurable) × shelter
  multiplier (exposed 1.0 / partial 0.5 / indoor 0.0). Labeled an
  estimate, never a risk score, per METRIC.md honesty requirements.
- **Tunnel hours:** curated links carry `hours_rule`/`open_schedule`;
  outside posted hours they're dropped before routing, so the router
  falls back to surface streets and reports `closed_links`. Constraints are
  enforced by graph construction.
- **Frontend:** MapLibre renders polylines colored by shelter class with
  clickable segments; route choices show time/exposure totals; the API
  returns a generated "why routes differ" explanation; a playback panel
  animates travel time and exposed distance together.

## Feasibility and Scalability

Winter Route is already deployable: a static frontend build plus one
Python process, without a  database nor a paid APIs.

- **Deployment:** `frontend/dist` on any static host + `uvicorn` on any
  container/VPS. Set `VITE_API_BASE` at build time; tighten CORS before
  public release.
- **Scalability:** The 61k-edge graph loads once into memory;
  `/routes` answers in ~0.7-1.2 s. Routing is bbox-restricted to the
  service area. For city-wide scale: shard the graph by borough or move
  to Postgres/PostGIS / a precomputed distance matrix.
- **Operating costs:** Near zero at prototype scale. Winter Route uses no AI/LLM
  inference, Open-Meteo is free without a key, and there is no database hosting.
  Production costs would be a single small VPS (~$5-20/mo) plus optional
  ECCC/paid weather SLA.
- **Integration:** The provider-abstracted weather layer allows an ECCC
  swap; the overlay JSON format is versioned and could ingest GTFS
  transit edges or clinic scheduling systems (appointment-aware departure
  times) without schema changes.
- **Maintenance:** Data freshness is the main cost. OSM re-pulls via
  `build_graph.py`, shelter overrides require source-cited manual
  curation, and the kill-switch allows disabling any bad data layer instantly. Multipliers and breakpoints are config constants with unit tests, so clinical
  review can tune them safely.

## Challenges I Ran Into

**Challenge:** OpenStreetMap's walk graph had almost no shelter data (328 tagged edges out of 61k), so routes couldn't know where patients would be indoors. **Response:** a hand-curated shelter_overrides.json + RÉSO overlay layer with per-edge confidence and provenance, merged at graph-build time.

**Challenge:** The RÉSO underground network doesn't exist in OSM, so true indoor routing was impossible with free data. **Response:** modeled it as synthetic "portal node" edges anchored to real OSM nodes, scoped to 1-2 demo corridors behind a kill-switch.

**Challenge:** Indoor links like the Vendôme–Glen tunnel close overnight, but a static graph can't express opening hours. **Response:** hours_rule/open_schedule metadata that drops closed links before routing, falling back to surface streets automatically.

**Challenge:** "Is this route safer?" is unanswerable with a single number in a medical context. **Response:** a configurable exposure index (time × cold-severity × shelter multiplier) that labels itself an estimate, reports unknown time separately, and never claims to measure risk.

---

## Accomplishments That I am Proud Of

- Built a shelter-aware pedestrian router on a curated RÉSO overlay graph: synthetic indoor edges anchored to real OSM nodes via portal nodes, merged at build time behind a kill-switch, solving indoor routing with zero indoor map data.
- Three route objectives (fastest, lower-exposure, balanced) generated from a single graph, each decomposed into per-segment time, cold-severity, and shelter contributions with verified/inferred/unknown provenance badges.
- /routes returns three fully explained route alternatives with live weather in ~0.7 to 1.2 seconds using an in-memory 61k-edge graph and no database.
- Integrated four heterogeneous data sources (OSM pedestrian graph, hand-curated shelter overrides, RÉSO overlay, and live Open-Meteo forecasts) into one deterministic pipeline where every estimate carries source and confidence metadata.
- Turned an unanswerable question ("is this winter trip to treatment safe?") into a visual side-by-side comparison showing exactly where each route exposes a patient to cold, honestly labeled as an estimate rather than a medical verdict.

---

## What I Learned

- Modelling real-world road networks as graphs and understanding the mechanics of geospatial routing.
- Making sophisticated geospatial applications using accessible tools without relying on expensive proprietary services or restrictive APIs.
- Going from integrating real-time weather forecasts to translating environmental data into actionable information that influences routing decisions.
- Unknown segments count as *exposed* in the index and their time is reported separately, so missing data can't make the numbers look better than what they are.
- Exposure index instead of risk score to not make it seem like a medical assessment.
- **Some projects don't need an LLM.** Deterministic graph algorithms were used so identical patients get identical outputs.
- The RÉSO indoor layer lives in a versioned sidecar JSON merged at build time behind `USE_RESO_OVERLAY`. OSM re-pulls never wipe manual work, and the whole layer can be killed with one flag.
- Instead of using a 'best' label, I labelled three different objectives. Fastest / lower-exposure / balanced shown side by side. Which of the three routes is better will vary depending on the person, so I didn't want to force the lower exposure route into being the ***only*** route. 

---

## What's Next

- Verifying the RÉSO overlay corridors against official RÉSO maps and upgrade
  `inferred` entries to `verified` with cited sources.
- Running the app with oncology patients/caregivers (or a
  patient navigator) and iterating on whether the exposure index and
  explanations are understandable and trustworthy.
- Public transit routes, transfers, and multi-modal itineraries alongside walking options.
- Postgres/PostGIS persistence for shelters, overrides, and saved journeys;
  caregiver sharing of journeys.
- ECCC weather provider swap behind the existing provider interface, with
  Environment Canada wind-chill as the canonical cold-severity source.
- Accessible-route preferences (step-free, shorter walks) as additional
  route objectives.
- Clinical validation of the shelter multipliers and cold-severity
  breakpoints with oncology care teams; formal evaluation of whether the
  tool changes real travel decisions.
- Replicating the shelter-aware routing approach for other
  cities and other weather hazards (heat, air quality, ice).

---

## Responsible AI and Privacy

- **Privacy:** Winter Route collects no personal data. There are no accounts,
  no health information, and no location history. Origin and destination are entered per session and are never persisted server-side. The only external calls are read-only weather lookups to Open-Meteo.

- **Biases:** Winter Route uses no AI/ML model, so there is no training-data
  bias or hallucination risk. Routing is deterministic graph algorithms,
  and identical inputs always produce identical outputs. Residual data bias
  is handled explicitly: OpenStreetMap shelter tagging is sparse, so edges
  without evidence are classified `unknown` (never silently assumed safe),
  curated shelter entries carry `verified`/`inferred` confidence labels,
  and unknown segments count as exposed in the exposure index (a
  conservative assumption). Cold-severity breakpoints are documented
  prototype assumptions pending clinical validation.

- **Limitations:** The exposure index is an approximate estimate, not a
  medical risk assessment or safety rating. Shelter classifications may be
  inferred rather than verified. The RÉSO indoor overlay covers only 1-2
  corridors and is illustrative pending verification against official RÉSO
  maps. The MVP supports walking routes only (no transit), uses forecast
  (not measured) weather, and assumes a fixed walking speed.

- **Safety measures:** The system cannot predict symptoms, label routes
  "safe" or "unsafe," or recommend treatment changes. Every UI surface
  shows uncertainty badges (verified/inferred/unknown), data limitations,
  and a disclaimer directing users to their care team. Shelter multipliers
  and breakpoints are configurable, documented, and unit-tested. The RÉSO
  overlay has a kill-switch (`USE_RESO_OVERLAY`) so bad data can't break
  routing. Every routing decision is traceable to specific graph edges and
  provenance fields for clinical audit.

- **Human oversight:** Clinical safety review is required before any real
  deployment. Shelter classifications marked `verified` must cite a
  source and verification date. The user's oncology care team remains the
  sole authority on travel decisions; Winter Route only makes trade-offs
  visible.

- **Unverified impact:** No user studies have been conducted. Intended
  outcomes, helping patients choose less-exposed routes and feel more
  supported, are hypotheses, not validated results. The exposure index
  measures modeled outdoor cold exposure, not health outcomes.

---

## AI Disclosure and Credits

- **AI tools used:**

  - Research & Planning: ChatGPT to verify ideas against existing studies and outline the project structure.
  - Visual Assets: Gemini to generate the Winter Route banner and ChatGPT to create the favicon.
  - Development & Refactoring: Devin for feature implementation, debugging, and documentation edits, and Claude for larger architectural changes.

- **Code and documentation:** AI assistance was used for boilerplate,
  documentation drafting, and targeted edits. All architecture decisions,
  data curation (shelter overrides, RÉSO overlay), routing logic, and
  safety boundaries were designed and reviewed by me; every change
  was read and verified before acceptance.

- **Data and content:** All datasets are public and
  cited: OpenStreetMap pedestrian graph (© OpenStreetMap contributors,
  ODbL), Ville de Montréal RÉSO official map, Open-Meteo weather API
  (CC BY 4.0). Clinic coordinates are approximate and flagged for
  verification in `frontend/src/places.ts`.

- **Third-party resources and licenses:** React, TypeScript, Vite, and
  Tailwind CSS (MIT); MapLibre GL JS (BSD-3-Clause); FastAPI, Uvicorn,
  OSMnx, and NetworkX (MIT/BSD); font Atkinson
  Hyperlegible Next (SIL OFL); Open-Meteo (CC BY 4.0); OpenStreetMap
  data (ODbL, attribution in-app).

---

## References

D'Ambroise, A., Bergeron, P., Simard, S., & Lavallière, M. (2026). Comment le cancer conduit ma vie : étalement urbain, mobilité et continuum de soins. *Bulletin du Cancer, 113*, 910–923. https://doi.org/10.1016/j.bulcan.2026.01.026

Hammersla, M., Merrill, J. K., Afroilan, H., Morgante, J. D., & Hensold, J. O. (2025). Travel impacts for patients with cancer living in the rural Mountain West. *Journal of Clinical Oncology, 43*. https://doi.org/10.1200/JCO.2025.43.16_suppl.e13533

Ivanson, H., Nguyen, A. D., Musembi, I., Bookstein, A., Po, J., & ARCH Collaborative. (2026). Transportation access as a structural determinant of quality of life and symptom burden among cancer patients. *Journal of Clinical Oncology, 44*, 1536. https://doi.org/10.1200/JCO.2026.44.16_suppl.1536

Patel, A., Sudharsan, N., Brooks, T., Kamath, H. G., Crawley, D. B., Coudert, M., Baumer, Z., & Niyogi, D. (2026). *CoolPath Tool: A thermal comfort path planning tool for urban mobility*. arXiv. https://doi.org/10.48550/arXiv.2602.02540

Pringle, S., Ko, E. M., Doherty, M. J., & Smith, A. J. B. (2024). Addressing transportation barriers in oncology: Existing programs and new solutions. *Supportive Care in Cancer, 32*, 317. https://doi.org/10.1007/s00520-024-08514-2