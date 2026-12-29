# Exposure Index (experimental)

**Label: "Estimated outdoor cold-exposure index."** Never call it a risk
score, safety rating, or medical metric.

## Formula

\[
E = \sum_{i} t_i \cdot C_i \cdot S_i
\]

- `t_i` — segment duration (seconds)
- `C_i` — cold-severity factor for the journey window (0–1+, see below)
- `S_i` — shelter multiplier (see SHELTER.md)

Units: exposure-seconds. Report also as "equivalent fully-exposed minutes"
for readability.

## Cold-severity factor C_i

Derived from the forecast for the segment's time window:

- Base: wind chill (Environment and Climate Change Canada formula /
  Open-Meteo `apparent_temperature` as approximation — document which).
- Proposed mapping (tunable, must be documented + tested):

| Wind chill | C |
|---|---:|
| ≥ 0 °C | 0.0 |
| −10 to 0 °C | 0.3 |
| −20 to −10 °C | 0.6 |
| −30 to −20 °C | 0.85 |
| < −30 °C | 1.0 |

These breakpoints are **prototype assumptions** pending user validation.

## Shelter multiplier S_i

| Class | S |
|---|---:|
| exposed | 1.0 |
| partial | 0.5 |
| indoor | 0.0 |
| unknown | excluded from E, reported separately as "unclassified time" |

`unknown` segments contribute **0 to E but their duration is shown
separately** — we never silently assume they're safe or unsafe.

## Per-route outputs

- `total_time_min`
- `outdoor_time_min` (exposed + partial + unknown, weighted by S for display)
- `indoor_time_min`
- `exposure_index` + `equivalent_exposed_minutes`
- `unclassified_time_min`
- `weather`: temp, wind, wind chill at journey window
- `worst_segments`: top-3 edges by `t·C·S` contribution, for explanation

## Honesty requirements (UI copy)

- "Approximate estimate based on forecast weather and mapped shelter data."
- "Shelter classifications marked 'verified' were checked against [source];
  others are inferred from OpenStreetMap or unknown."
- "This is not a medical risk assessment. If you have treatment-related
  cold sensitivity, follow your care team's guidance."
