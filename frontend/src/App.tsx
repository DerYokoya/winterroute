import { useEffect, useRef, useState } from "react";
import { fetchRoutes, SHELTER_COLORS, SHELTER_LABELS } from "./api";
import type { RoutesResponse } from "./api";
import { RouteMap } from "./components/RouteMap";
import { ShelterBar } from "./components/ShelterBar";
import { toLegs } from "./components/legs";
import { ROUTE_KEYS, ROUTE_LABELS, type RouteKey } from "./components/routes";
import { DESTINATIONS, STARTS, type Place } from "./places";

const WHEN = [0, 1, 2, 3, 6, 12, 24, 48, 72];

function whenLabel(hours: number) {
  if (!hours) return "Now";
  const date = new Date(Date.now() + hours * 3_600_000);
  const time = date.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });
  const day = date.toDateString() === new Date().toDateString()
    ? "" : `${date.toLocaleDateString("en-CA", { weekday: "short" })} `;
  return `${day}${time} (in ${hours} h)`;
}

function friendlyError(message: string) {
  if (message.includes("outside the mapped area")) {
    return "That spot is outside the area we have mapped. Choose a start closer to the hospital.";
  }
  if (message.includes("Failed to fetch") || message.includes("NetworkError")) {
    return "We can’t reach the route service. Check your connection and try again.";
  }
  return "We couldn’t plan this walk. Try another start or destination.";
}

export default function App() {
  const [start, setStart] = useState<Place>(STARTS[0]);
  const [destination, setDestination] = useState<Place>(DESTINATIONS[0]);
  const [hours, setHours] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<RoutesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [selected, setSelected] = useState<RouteKey>("lower_exposure");
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current; // ignore answers to older choices
    fetchRoutes({
      origin_lat: start.lat, origin_lon: start.lon,
      dest_lat: destination.lat, dest_lon: destination.lon,
      hours_ahead: hours,
    }).then((result) => {
      if (id !== request.current) return;
      setData(result);
      setLoading(false);
    }).catch((err: unknown) => {
      if (id !== request.current) return;
      setData(null);
      setError(friendlyError(err instanceof Error ? err.message : ""));
      setLoading(false);
    });
  }, [start, destination, hours, attempt]);

  const begin = () => {
    setLoading(true);
    setError(null);
  };

  const chooseStart = (value: string) => {
    if (value !== start.id) begin();
    if (value !== "here") {
      setStart(STARTS.find((p) => p.id === value) ?? start);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        begin();
        setStart({ id: "here", name: "My location", lat: coords.latitude, lon: coords.longitude });
        setLocating(false);
      },
      () => {
        setLoading(false);
        setError("We couldn’t get your location. Allow location access, or choose a start from the list.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const canLocate = window.isSecureContext && "geolocation" in navigator;

  const routes = data?.routes;
  const route = routes?.[selected];
  const length = (key: RouteKey) => routes?.[key].segments.reduce((n, s) => n + s.length_m, 0) ?? 0;
  const scale = Math.max(1, ...ROUTE_KEYS.map(length));
  const path = (key: RouteKey) => routes?.[key].segments.map((s) => `${s.u}-${s.v}`).join();

  const compare = (key: RouteKey) => {
    if (!routes) return "";
    if (key === "fastest") return "Shortest walk";
    if (path(key) === path("fastest")) return "Same path as Fastest";
    const extra = routes[key].total_time_min - routes.fastest.total_time_min;
    const saved = routes.fastest.equivalent_exposed_min - routes[key].equivalent_exposed_min;
    const time = extra >= 0.05 ? `${extra.toFixed(1)} min longer` : "No longer";
    return saved >= 0.05 ? `${time}, ${saved.toFixed(1)} min less outside` : `${time}, no less time outside`;
  };

  return (
    <div className="app">
      <header className="masthead">
        <h1><img src="/logo.webp" alt="Winter Route" /></h1>
        <p>Walking routes to cancer care, compared by time out in the cold</p>
      </header>

      <main className="layout">
        <section className="trip" aria-label="Your trip">
          <label>
            <span>From</span>
            <select value={start.id} onChange={(e) => chooseStart(e.target.value)} disabled={locating}>
              {STARTS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              {canLocate && <option value="here">{locating ? "Finding you…" : "My location"}</option>}
            </select>
          </label>
          <label>
            <span>To</span>
            <select value={destination.id}
              onChange={(e) => {
                begin();
                setDestination(DESTINATIONS.find((p) => p.id === e.target.value) ?? destination);
              }}>
              {DESTINATIONS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>
            <span>Leaving</span>
            <select value={hours} onChange={(e) => { begin(); setHours(Number(e.target.value)); }}>
              {WHEN.map((h) => <option key={h} value={h}>{whenLabel(h)}</option>)}
            </select>
          </label>
        </section>

        <div className="mapcol">
          <RouteMap routes={routes} selected={selected} start={start} destination={destination} />
        </div>

        <div className="results" aria-busy={loading}>
          <p className="sr-only" role="status">{loading ? "Finding routes" : data ? "Routes ready" : ""}</p>
          {error && (
            <div className="notice notice--error" role="alert">
              <p>{error}</p>
              <button type="button" className="button" onClick={() => { begin(); setAttempt((n) => n + 1); }}>Try again</button>
            </div>
          )}
          {loading && !data && <p className="loading">Finding routes…</p>}

          {data && routes && (
            <div className={loading ? "stale" : undefined}>
              <section className="weather" aria-label="Weather when you leave">
                <p className="weather__feels"><strong>{Math.round(data.weather.apparent_c)}°</strong> feels like</p>
                <p className="weather__detail">
                  {Math.round(data.weather.temperature_c)} °C air<br />
                  {Math.round(data.weather.wind_kmh)} km/h wind
                </p>
              </section>
              {data.weather.sample && (
                <p className="notice">Sample weather. The live forecast is unavailable, so don’t plan around these temperatures.</p>
              )}
              {!!routes.closed_links?.length && (
                <p className="notice">An indoor link is closed at this hour. These routes go around it.</p>
              )}

              {routes.fastest.total_time_min > 30 && (
                <p className="notice notice--long">This is a {Math.round(routes.fastest.total_time_min)}-minute walk. Consider the bus, metro or a ride.</p>
              )}

              <fieldset className="choices">
                <legend>Choose a route</legend>
                {ROUTE_KEYS.map((key) => (
                  <label key={key} className="choice" data-walk={`${routes[key].total_time_min.toFixed(1)} min walk`}>
                    <input type="radio" name="route" className="sr-only" checked={selected === key}
                      onChange={() => setSelected(key)} />
                    <span className="choice__head">
                      <span className="choice__name">{ROUTE_LABELS[key]}</span>
                      <span className="choice__time">{routes[key].total_time_min.toFixed(1)} min walk</span>
                    </span>
                    <span className="choice__cold">
                      <strong>{routes[key].equivalent_exposed_min.toFixed(1)}</strong> min outside*
                    </span>
                    <ShelterBar segments={routes[key].segments} scale={scale} />
                    <span className="choice__compare">{compare(key)}</span>
                  </label>
                ))}
              </fieldset>
              <p className="picked">{ROUTE_LABELS[selected]}: {compare(selected).toLowerCase().replace("fastest", "Fastest")}.</p>

              <ul className="legend">
                {Object.entries(SHELTER_LABELS).map(([key, label]) => (
                  <li key={key}><i className={`bar__leg--${key}`} style={{ backgroundColor: SHELTER_COLORS[key] }} />{label}</li>
                ))}
              </ul>
              <p className="fine">*Estimate. Partly sheltered time counts half; unknown shelter counts as outside.</p>

              {route && (
                <details className="steps">
                  <summary>Walk step by step</summary>
                  <ol>
                    {toLegs(route.segments).map((leg, i) => (
                      <li key={i} style={{ borderColor: SHELTER_COLORS[leg.shelter] }}>
                        <span>{SHELTER_LABELS[leg.shelter]}</span>
                        <span>{Math.round(leg.length)} m</span>
                        <small>{leg.verified ? "Checked" : "Estimated from map data"}</small>
                      </li>
                    ))}
                  </ol>
                  <p className="fine">
                    {Math.round(length(selected))} m in total. Cold-exposure index: {route.exposure_index}.
                    {route.unclassified_time_min > 0 && ` Shelter unknown for ${route.unclassified_time_min.toFixed(1)} min.`}
                  </p>
                </details>
              )}
            </div>
          )}

          <footer className="fine">
            <p>{data?.disclaimer ?? "Approximate estimate, not a medical risk assessment. Follow your care team's guidance."}</p>
            <p>{data?.attribution ?? "© OpenStreetMap contributors (ODbL); weather by Open-Meteo (CC BY 4.0)"}</p>
          </footer>
        </div>
      </main>
    </div>
  );
}
