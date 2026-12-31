import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { SHELTER_COLORS } from "../api";

maplibregl.setWorkerUrl(workerUrl);

interface Segment {
  coords: [number, number][];
  shelter_class: string;
  length_m: number;
  shelter_source: string;
  shelter_confidence: string;
}

interface LatLon {
  lat: number;
  lon: number;
}

interface RouteMapProps {
  // `routes` also carries non-route fields (hours_note, closed_links, ...);
  // only entries with a `segments` array are actual routes.
  routes: Record<string, unknown>;
  origin?: LatLon | null;
  destination?: LatLon | null;
  pois?: Array<LatLon & { name?: string }>;
  onSegmentClick?: (segment: Segment) => void;
}

const DEFAULT_CENTER: [number, number] = [-73.58, 45.485];
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

const ROUTE_COLORS: Record<string, string> = {
  fastest: "#2563eb",
  balanced: "#7c3aed",
  lower_exposure: "#059669",
};

const ROUTE_LABELS: Record<string, string> = {
  fastest: "Fastest",
  balanced: "Balanced",
  lower_exposure: "Lower exposure",
};

interface RouteFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: "LineString"; coordinates: [number, number][] };
}

interface RouteFeatureCollection {
  type: "FeatureCollection";
  features: RouteFeature[];
}

const SOURCE_ID = "winterroute-segments";
const CASING_LAYER_ID = "winterroute-route-casing";
const LINE_LAYER_ID = "winterroute-segment-lines";

function isRoute(value: unknown): value is { segments: Segment[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { segments?: unknown }).segments)
  );
}

function badgeElement(label: string, background: string, size = 26): HTMLElement {
  const el = document.createElement("div");
  el.textContent = label;
  el.style.cssText =
    `width:${size}px;height:${size}px;border-radius:50%;background:${background};` +
    `border:2px solid #fff;color:#fff;font:bold ${size * 0.5}px system-ui;` +
    `display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.4);` +
    `cursor:pointer;`;
  return el;
}

export function RouteMap({ routes, origin, destination, pois, onSegmentClick }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const styleLoadedRef = useRef(false);
  const geojsonRef = useRef<RouteFeatureCollection | null>(null);
  const onSegmentClickRef = useRef(onSegmentClick);
  const [hiddenRoutes, setHiddenRoutes] = useState<Record<string, boolean>>({});
  const [mapReady, setMapReady] = useState(false);
  const markersRef = useRef<{
    origin?: maplibregl.Marker;
    destination?: maplibregl.Marker;
    pois: maplibregl.Marker[];
  }>({ pois: [] });
  const pointsRef = useRef<[number, number][]>([]);

  useEffect(() => {
    onSegmentClickRef.current = onSegmentClick;
  }, [onSegmentClick]);

  const renderData = () => {
    const map = mapRef.current;
    const geojson = geojsonRef.current;
    if (!map || !styleLoadedRef.current || !geojson) return;

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, { type: "geojson", data: geojson });
      // Wide translucent casing identifies which route a segment belongs to;
      // the inner line keeps the shelter-class colour.
      map.addLayer({
        id: CASING_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": [
            "match",
            ["get", "route"],
            "fastest", ROUTE_COLORS.fastest,
            "balanced", ROUTE_COLORS.balanced,
            "lower_exposure", ROUTE_COLORS.lower_exposure,
            "#6b7280",
          ],
          "line-width": 9,
          "line-opacity": 0.3,
        },
      });
      map.addLayer({
        id: LINE_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": [
            "match",
            ["get", "shelter_class"],
            "exposed",
            SHELTER_COLORS.exposed,
            "partial",
            SHELTER_COLORS.partial,
            "indoor",
            SHELTER_COLORS.indoor,
            "#9ca3af",
          ],
          "line-width": 4,
          "line-opacity": 0.9,
        },
      });
      map.on("click", LINE_LAYER_ID, (e: maplibregl.MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const props = f.properties as Record<string, unknown>;
        const ll = e.lngLat;
        popupRef.current
          ?.setLngLat([ll.lng, ll.lat])
          .setHTML(
            `<div style="min-width:160px">` +
              `<div style="font-weight:600">${String(props["route"] ?? "")} — ${String(props["shelter_class"])}</div>` +
              `<div>length: ${Number(props["length_m"] ?? 0).toFixed(0)} m</div>` +
              `<div>source: ${String(props["shelter_source"])}</div>` +
              `<div>confidence: ${String(props["shelter_confidence"])}</div>` +
              `</div>`,
          )
          .addTo(map);
        onSegmentClickRef.current?.({
          shelter_class: String(props["shelter_class"]),
          length_m: Number(props["length_m"] ?? 0),
          shelter_source: String(props["shelter_source"]),
          shelter_confidence: String(props["shelter_confidence"]),
          coords: [],
        });
      });
      map.on("mouseenter", LINE_LAYER_ID, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", LINE_LAYER_ID, () => {
        map.getCanvas().style.cursor = "";
      });
    } else {
      (map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource).setData(geojson);
    }

    const coords: [number, number][] = [...pointsRef.current];
    geojson.features.forEach((f: RouteFeature) => {
      f.geometry.coordinates.forEach((c: [number, number]) => coords.push(c));
    });
    if (coords.length) {
      const bounds = new maplibregl.LngLatBounds();
      coords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 40, duration: 0 });
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: DEFAULT_CENTER,
      zoom: 13,
    });
    mapRef.current = map;
    popupRef.current = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: false,
    });
    map.on("load", () => {
      styleLoadedRef.current = true;
      setMapReady(true);
      renderData();
    });
    return () => {
      popupRef.current?.remove();
      markersRef.current.origin?.remove();
      markersRef.current.destination?.remove();
      markersRef.current.pois.forEach((m) => m.remove());
      markersRef.current = { pois: [] };
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const features: RouteFeature[] = [];
    Object.entries(routes).forEach(([routeName, route]) => {
      if (!isRoute(route) || hiddenRoutes[routeName]) return;
      route.segments.forEach((seg, i) => {
        features.push({
          type: "Feature",
          properties: {
            route: routeName,
            idx: i,
            shelter_class: seg.shelter_class,
            length_m: seg.length_m,
            shelter_source: seg.shelter_source,
            shelter_confidence: seg.shelter_confidence,
          },
          geometry: { type: "LineString", coordinates: seg.coords },
        });
      });
    });
    geojsonRef.current = { type: "FeatureCollection", features } as RouteFeatureCollection;
    renderData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, hiddenRoutes]);

  // Origin / destination / POI markers follow the form coordinates.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const markers = markersRef.current;

    const upsert = (
      key: "origin" | "destination",
      ll: LatLon | null | undefined,
      label: string,
      color: string,
    ) => {
      if (!ll) {
        markers[key]?.remove();
        markers[key] = undefined;
        return;
      }
      if (markers[key]) {
        markers[key]!.setLngLat([ll.lon, ll.lat]);
      } else {
        markers[key] = new maplibregl.Marker({
          element: badgeElement(label, color),
        })
          .setLngLat([ll.lon, ll.lat])
          .addTo(map);
      }
    };
    upsert("origin", origin, "A", "#16a34a");
    upsert("destination", destination, "B", "#dc2626");
    pointsRef.current = [origin, destination]
      .filter((p): p is LatLon => !!p)
      .map((p) => [p.lon, p.lat]);

    markers.pois.forEach((m) => m.remove());
    markers.pois = (pois ?? []).map(
      (p) =>
        new maplibregl.Marker({
          element: badgeElement("✚", "#4b5563", 18),
        })
          .setLngLat([p.lon, p.lat])
          .setPopup(
            new maplibregl.Popup({ closeButton: true }).setText(p.name ?? "Clinic"),
          )
          .addTo(map),
    );
  }, [origin, destination, pois, mapReady]);

  return (
    <div>
      <div className="flex flex-wrap gap-4 mb-2">
        {Object.keys(ROUTE_COLORS).map((name) => {
          const hidden = !!hiddenRoutes[name];
          const routeVisible = Object.entries(routes).some(
            ([key, r]) => key === name && isRoute(r),
          );
          if (!routeVisible) return null;
          return (
            <label
              key={name}
              className={`flex items-center gap-1.5 text-xs cursor-pointer ${hidden ? "text-gray-400" : "text-gray-600"}`}
            >
              <input
                type="checkbox"
                checked={!hidden}
                onChange={() =>
                  setHiddenRoutes((h) => ({ ...h, [name]: !h[name] }))
                }
              />
              <span
                className="inline-block w-3 h-3 rounded-full"
                style={{
                  backgroundColor: ROUTE_COLORS[name],
                  opacity: hidden ? 0.3 : 1,
                }}
              />
              {ROUTE_LABELS[name] ?? name}
            </label>
          );
        })}
      </div>
      <div
        ref={containerRef}
        style={{
          width: "100%",
          height: "420px",
          border: "1px solid #e5e7eb",
          borderRadius: "8px",
        }}
      />
    </div>
  );
}
