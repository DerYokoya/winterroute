import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { SHELTER_COLORS, SHELTER_LABELS, type RoutesResponse, type Segment } from "../api";
import type { Place } from "../places";
import { buildPlaybackRoute, playbackTrail, samplePlayback } from "./routePlayback";
import { ROUTE_KEYS, ROUTE_LABELS, type RouteKey } from "./routes";

maplibregl.setWorkerUrl(workerUrl);

interface Props {
  routes?: RoutesResponse["routes"];
  selected: RouteKey;
  start: Place;
  destination: Place;
}

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const EMPTY = { type: "FeatureCollection" as const, features: [] };
const INK = "#102a43";

// A snowy tint on the basemap. Street names stay visible; the flat view is easier to read.
const winterStyle: NonNullable<maplibregl.MapOptions["transformStyle"]> = (_, style) => ({
  ...style,
  layers: style.layers
    .filter((layer) => layer.type !== "fill-extrusion")
    .map((layer): maplibregl.LayerSpecification => {
      if (layer.type === "background") return { ...layer, paint: { "background-color": "#eef3f7" } };
      if (layer.type === "fill" && layer.id.includes("water")) {
        return { ...layer, paint: { ...layer.paint, "fill-color": "#bcd9ee" } };
      }
      return layer;
    }),
});

const shelterColor: maplibregl.ExpressionSpecification = [
  "match", ["get", "shelter"],
  "exposed", SHELTER_COLORS.exposed, "partial", SHELTER_COLORS.partial,
  "indoor", SHELTER_COLORS.indoor, SHELTER_COLORS.unknown,
];

function line(coordinates: [number, number][], properties: Record<string, unknown> = {}) {
  return { type: "Feature" as const, properties, geometry: { type: "LineString" as const, coordinates } };
}

function pin(className: string, label: string, text: string) {
  const el = document.createElement("div");
  el.className = className;
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", label);
  el.textContent = text;
  return el;
}

function fit(map: maplibregl.Map, points: [number, number][]) {
  const bounds = new maplibregl.LngLatBounds();
  points.forEach((p) => bounds.extend(p));
  const narrow = map.getContainer().clientWidth < 600;
  map.fitBounds(bounds, {
    padding: narrow ? { top: 56, bottom: 72, left: 36, right: 36 } : 90,
    maxZoom: 17,
    duration: 0,
  });
}

export function RouteMap({ routes, selected, start, destination }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const travelersRef = useRef<Partial<Record<RouteKey, maplibregl.Marker>>>({});
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<"idle" | "playing" | "paused" | "finished">("idle");
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);

  const playback = useMemo(() => ROUTE_KEYS
    .map((key) => buildPlaybackRoute(key, routes?.[key], [start.lon, start.lat]))
    .filter((r) => r !== null), [routes, start]);
  const playbackMinutes = Math.max(0, ...playback.map((r) => r.minutes));

  const reset = () => {
    progressRef.current = 0;
    setProgress(0);
    setState("idle");
  };

  useEffect(() => {
    // New routes invalidate the running comparison and its clock.
    progressRef.current = 0;
    // oxlint-disable-next-line react/set-state-in-effect
    setProgress(0);
    setState("idle");
  }, [playback]);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      center: [start.lon, start.lat],
      zoom: 15,
      attributionControl: { compact: true },
      // On touch screens one finger scrolls the page and two move the map.
      cooperativeGestures: window.matchMedia("(max-width: 899px) and (pointer: coarse)").matches,
      dragRotate: false,
    });
    map.setStyle(STYLE_URL, { transformStyle: winterStyle });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    const popup = new maplibregl.Popup({ maxWidth: "240px" });

    map.on("error", () => { if (!map.isStyleLoaded()) setFailed(true); });
    map.on("load", () => {
      for (const id of ["others", "route", "glow", "trail"]) {
        map.addSource(id, { type: "geojson", data: EMPTY });
      }
      const round = { "line-cap": "round", "line-join": "round" } as const;
      const add = (id: string, source: string, paint: maplibregl.LineLayerSpecification["paint"]) =>
        map.addLayer({ id, type: "line", source, layout: round, paint });
      add("others", "others", { "line-color": "#627d98", "line-width": 4, "line-dasharray": [0.5, 2] });
      add("glow", "glow", { "line-color": shelterColor, "line-width": 24, "line-blur": 10, "line-opacity": 0.7 });
      add("casing", "route", { "line-color": "#ffffff", "line-width": 12 });
      add("route", "route", { "line-color": shelterColor, "line-width": 7 });
      add("trail", "trail", { "line-color": INK, "line-width": 3, "line-opacity": ["get", "opacity"] });
      add("hit", "route", { "line-width": 28, "line-opacity": 0 }); // finger-sized tap target
      map.on("click", "hit", (e) => {
        const p = e.features?.[0]?.properties;
        if (!p) return;
        const content = document.createElement("p");
        content.textContent = `${SHELTER_LABELS[p.shelter]}, ${Math.round(p.length)} m. ` +
          (p.confidence === "verified" ? "Checked." : "Estimated from map data.");
        popup.setLngLat(e.lngLat).setDOMContent(content).addTo(map);
      });
      map.on("mouseenter", "hit", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "hit", () => { map.getCanvas().style.cursor = ""; });
      setReady(true);
    });
    return () => {
      popup.remove();
      map.remove();
      mapRef.current = null;
      travelersRef.current = {};
      setReady(false);
    };
    // The map is created once; later changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = [
      new maplibregl.Marker({ element: pin("pin pin--start", `Start: ${start.name}`, "") })
        .setLngLat([start.lon, start.lat]).addTo(map),
      new maplibregl.Marker({ element: pin("pin pin--end", `Destination: ${destination.name}`, "H") })
        .setLngLat([destination.lon, destination.lat]).addTo(map),
    ];
    return () => markers.forEach((m) => m.remove());
  }, [start, destination]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource;
    const toLine = (s: Segment) =>
      line(s.coords, { shelter: s.shelter_class, length: s.length_m, confidence: s.shelter_confidence });
    source("route").setData({ type: "FeatureCollection", features: routes?.[selected].segments.map(toLine) ?? [] });
    source("others").setData({
      type: "FeatureCollection",
      features: routes ? ROUTE_KEYS.filter((k) => k !== selected).flatMap((k) => routes[k].segments.map(toLine)) : [],
    });
  }, [routes, selected, ready]);

  // Frame all routes when the trip or the map size changes, not when a choice changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const points: [number, number][] = [[start.lon, start.lat], [destination.lon, destination.lat]];
    if (routes) ROUTE_KEYS.forEach((k) => routes[k].segments.forEach((s) => points.push(...s.coords)));
    const frame = () => fit(map, points);
    frame();
    map.on("resize", frame);
    return () => { map.off("resize", frame); };
  }, [routes, start, destination, ready]);

  useEffect(() => {
    if (state !== "playing") return;
    const initial = progressRef.current;
    let frame = 0;
    let started: number | undefined;
    let lastUpdate = 0;
    const tick = (now: number) => {
      started ??= now;
      const next = Math.min(1, initial + (now - started) / 12000);
      if (now - lastUpdate >= 33 || next === 1) {
        progressRef.current = next;
        setProgress(next);
        lastUpdate = now;
      }
      if (next < 1) frame = requestAnimationFrame(tick);
      else setState("finished");
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const travelers = travelersRef.current;
    const glow = map.getSource("glow") as maplibregl.GeoJSONSource;
    const trail = map.getSource("trail") as maplibregl.GeoJSONSource;
    if (state === "idle") {
      Object.values(travelers).forEach((m) => m.remove());
      travelersRef.current = {};
      glow.setData(EMPTY);
      trail.setData(EMPTY);
      return;
    }
    const glows: ReturnType<typeof line>[] = [];
    const trails: ReturnType<typeof line>[] = [];
    playback.forEach((route) => {
      const key = route.name as RouteKey;
      const minutes = progress * playbackMinutes;
      const sample = samplePlayback(route, minutes);
      playbackTrail(route, minutes).forEach((p) => trails.push(line(p.coords, { opacity: p.opacity })));
      if (!sample.arrived) glows.push(line(sample.coords, { shelter: sample.shelter }));
      const marker = travelers[key] ??= new maplibregl.Marker({
        element: pin("traveler", `${ROUTE_LABELS[key]} walker`, ROUTE_LABELS[key][0]),
      }).setLngLat(sample.position).addTo(map);
      // Side-by-side offsets keep walkers readable when routes overlap.
      marker.setLngLat(sample.position).setOffset([(ROUTE_KEYS.indexOf(key) - 1) * 26, -16]);
    });
    glow.setData({ type: "FeatureCollection", features: glows });
    trail.setData({ type: "FeatureCollection", features: trails });
  }, [progress, state, playback, playbackMinutes, ready]);

  const toggle = () => {
    if (state === "playing") return setState("paused");
    if (state === "finished") {
      progressRef.current = 0;
      setProgress(0);
    }
    setState("playing");
    frameRef.current?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <div className="mapframe" ref={frameRef}>
      <div className="mapframe__map">
        <div ref={containerRef} className="mapframe__canvas" />
        {failed && <p className="mapframe__failed">The street map didn’t load. Route times below still work.</p>}
      </div>
      {playback.length > 0 && (
        <section className={`playback playback--${state}`} aria-label="Animated route comparison">
          <div className="playback__controls">
            <button type="button" className="button button--primary" onClick={toggle}>
              {state === "playing" ? "Pause" : state === "paused" ? "Resume" :
                state === "finished" ? "Replay" : "Play comparison"}
            </button>
            {state !== "idle" && <button type="button" className="button" onClick={reset}>Reset</button>}
            {state !== "idle" && <strong className="playback__clock">{(progress * playbackMinutes).toFixed(1)} min</strong>}
          </div>
          {state !== "idle" && (
            <>
              <div className="playback__track" role="progressbar" aria-label="Comparison progress"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div style={{ width: `${progress * 100}%` }} />
              </div>
              <ul className="playback__walkers">
                {playback.map((route) => {
                  const key = route.name as RouteKey;
                  const sample = samplePlayback(route, progress * playbackMinutes);
                  return (
                    <li key={key} style={{ borderColor: sample.arrived ? INK : SHELTER_COLORS[sample.shelter] }}>
                      <strong><span className="traveler traveler--key" aria-hidden="true">{ROUTE_LABELS[key][0]}</span>{ROUTE_LABELS[key]}</strong>
                      <span>{sample.arrived ? "Arrived" : SHELTER_LABELS[sample.shelter]}</span>
                      <span>{sample.exposedMinutes.toFixed(1)} min outside</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
