import { useState } from "react";
import { fetchRoutes, SHELTER_LABELS } from "./api";
import type { RoutesResponse } from "./api";
import { RouteCard } from "./components/RouteCard";
import { RouteMap } from "./components/RouteMap";
import { SegmentList } from "./components/SegmentList";
import clinics from "./clinics.json";

const DEFAULTS = {
  origin_lat: 45.47377,
  origin_lon: -73.60668, // ~200 m west of Vendôme station
  dest_lat: 45.47424,
  dest_lon: -73.60107, // Cedars Cancer Centre — MUHC Glen site (map pin; verify entrance)
  hours_ahead: 0,
} as const;

export default function App() {
  const [form, setForm] = useState<{
    origin_lat: number;
    origin_lon: number;
    dest_lat: number;
    dest_lon: number;
    hours_ahead: number;
  }>({ ...DEFAULTS });
  const [routes, setRoutes] = useState<RoutesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<{
    shelter_class: string;
    length_m: number;
    shelter_source: string;
    shelter_confidence: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await fetchRoutes({
        origin_lat: form.origin_lat,
        origin_lon: form.origin_lon,
        dest_lat: form.dest_lat,
        dest_lon: form.dest_lon,
        hours_ahead: form.hours_ahead,
      });
      setRoutes(data);
      setSelectedSegment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load routes");
    } finally {
      setLoading(false);
    }
  };

  if (error) {
    return (
      <div className="max-w-2xl mx-auto p-6 text-center">
        <h1 className="text-2xl font-semibold text-red-700 mb-3">Unable to load routes</h1>
        <p className="text-gray-600 mb-4">{error}</p>
        <button
          onClick={() => {
            setError(null);
            setRoutes(null);
          }}
          className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
        >
          Try again
        </button>
      </div>
    );
  }

  const routeList = routes
    ? [
        { key: "fastest" as const, name: "Fastest", route: routes.routes.fastest },
        { key: "balanced" as const, name: "Balanced", route: routes.routes.balanced },
        { key: "lower_exposure" as const, name: "Lower exposure", route: routes.routes.lower_exposure },
      ]
    : [];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-4 text-center">
          <img src="/header.png" alt="Winter Route" style={{ height: 192 }} className="w-auto mx-auto block" />
          <p className="text-sm text-gray-500">Weather-aware walking routes for oncology patients</p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-500 uppercase">Origin lat</label>
            <input
              type="number" step="any" required
              value={form.origin_lat}
              onChange={(e) => setForm({ ...form, origin_lat: Number(e.target.value) })}
              className="border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-500 uppercase">Origin lon</label>
            <input
              type="number" step="any" required
              value={form.origin_lon}
              onChange={(e) => setForm({ ...form, origin_lon: Number(e.target.value) })}
              className="border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-500 uppercase">Destination lat</label>
            <input
              type="number" step="any" required
              value={form.dest_lat}
              onChange={(e) => setForm({ ...form, dest_lat: Number(e.target.value) })}
              className="border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-500 uppercase">Destination lon</label>
            <input
              type="number" step="any" required
              value={form.dest_lon}
              onChange={(e) => setForm({ ...form, dest_lon: Number(e.target.value) })}
              className="border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-gray-500 uppercase">Hours ahead</label>
            <input
              type="number" min="0" max="72" step="1" required
              value={form.hours_ahead}
              onChange={(e) => setForm({ ...form, hours_ahead: Number(e.target.value) })}
              className="border border-gray-300 rounded px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
            <span className="text-xs text-gray-400">Affects tunnel-hours gating</span>
          </div>
          <div className="flex w-full justify-end md:col-span-4">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-blue-600 text-white rounded font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {loading ? "Computing routes…" : "Compare routes"}
            </button>
          </div>
        </form>

        {routes && (
          <>
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Weather at departure</h3>
                <div className="text-lg font-semibold">{routes.weather.apparent_c.toFixed(1)} °C</div>
                <div className="text-sm text-gray-600">
                  {routes.weather.temperature_c.toFixed(1)} °C · {routes.weather.wind_kmh.toFixed(0)} km/h wind
                </div>
                <div className="text-xs text-gray-400 mt-2">{routes.weather.source}</div>
              </div>
              {routes.weather.sample && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-amber-800 uppercase mb-1">Weather fallback</h3>
                  <p className="text-sm text-amber-700">
                    Live forecast unavailable · showing sample weather. Figures are illustrative only.
                  </p>
                </div>
              )}
              {routes.routes.hours_note && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-amber-800 uppercase mb-1">Timing note</h3>
                  <p className="text-sm text-amber-700">{routes.routes.hours_note}</p>
                  {routes.routes.closed_links && routes.routes.closed_links.length > 0 && (
                    <div className="mt-2 text-xs text-amber-600 font-mono">
                      Curated link(s) outside posted hours → surface fallback:{" "}
                      {routes.routes.closed_links.map((l) => `${l.u} → ${l.v} (${l.schedule})`).join(", ")}
                    </div>
                  )}
                  {routes.routes.hours_checked_at && (
                    <div className="mt-1 text-xs text-gray-400">Checked at {routes.routes.hours_checked_at}</div>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            {routes ? (
              routeList.map((r) => (
                <RouteCard key={r.key} name={r.key} route={r.route} />
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-500">
                Set an origin and destination above, then choose{" "}
                <span className="font-medium">Compare routes</span> to see the
                fastest, balanced, and lower-exposure options here.
              </div>
            )}
          </div>
          <div className="lg:col-span-8">
            <RouteMap
              routes={routes?.routes ?? {}}
              origin={{ lat: form.origin_lat, lon: form.origin_lon }}
              destination={{ lat: form.dest_lat, lon: form.dest_lon }}
              pois={clinics}
              onSegmentClick={setSelectedSegment}
            />
            {selectedSegment && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm">
                <span>
                  <span className="font-medium">
                    {SHELTER_LABELS[selectedSegment.shelter_class] ?? selectedSegment.shelter_class}
                  </span>
                  {" · "}
                  {selectedSegment.length_m.toFixed(0)} m · {selectedSegment.shelter_source} ·{" "}
                  {selectedSegment.shelter_confidence}
                </span>
                <button
                  onClick={() => setSelectedSegment(null)}
                  className="text-gray-400 hover:text-gray-600"
                  aria-label="Dismiss segment details"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        </section>

        {routes &&
          routeList.map((r) => (
            <SegmentList
              key={r.key}
              title={`${r.name} route · segment breakdown`}
              segments={r.route.segments}
            />
          ))}
      </main>

      <footer className="border-t border-gray-200 bg-white pt-6 pb-10">
        <div className="max-w-7xl mx-auto px-4 text-xs text-gray-500">
          <p>{routes ? routes.disclaimer : "Enter origin/destination and compare walking routes."}</p>
          <p className="mt-2">{routes ? routes.attribution : ""}</p>
        </div>
      </footer>
    </div>
  );
}
