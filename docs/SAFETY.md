# Safety & Responsible-Use Boundaries

WinterRoute is a journey-planning prototype. It is **not** a medical device
and **not** clinical decision support.

## Must not

- Predict neuropathy or any symptoms
- Label any route "medically safe" or "unsafe"
- Recommend delaying, cancelling, or changing treatment
- Present the exposure index or wind chill as personal medical risk
- Replace or contradict oncology-team advice
- Collect diagnosis, treatment, or other health information

## Must

- Label estimates as approximate
- Distinguish forecast data (measured/modelled) from shelter
  classifications (verified/inferred/unknown)
- Show missing or uncertain data visibly
- Keep shelter multipliers and cold-severity breakpoints configurable,
  documented, and tested
- Include disclaimer: treatment-specific cold-sensitivity concerns →
  follow care team guidance
- Credit data sources (OSM/ODbL, Open-Meteo, Ville de Montréal if used)

## Privacy

- MVP collects nothing: no accounts, no health data, no location history.
- Origin/destination entered per-session only; nothing persisted server-side.

## Data provenance

- OSM data: © OpenStreetMap contributors, ODbL — attribution required.
- Weather: Open-Meteo (CC BY 4.0) or ECCC — attribution required.
- Curated shelter edges: cite source + verification date in
  `shelter_overrides.json`.
