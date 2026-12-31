import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";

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
  fastest: "#ff383e",
  balanced: "#a78bfa",
  lower_exposure: "#2dd4bf",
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
const ARROW_LAYER_ID = "winterroute-arrows";

// Reuse the vector tiles and labels from the basemap, with a navigation palette.
const darkNavigationStyle: NonNullable<maplibregl.MapOptions["transformStyle"]> = (_, style) => {
  const building = style.layers.find(
    (layer) => "source-layer" in layer && layer["source-layer"] === "building" && "source" in layer,
  );
  const layers = style.layers.map((layer): maplibregl.LayerSpecification => {
    switch (layer.type) {
      case "background":
        return { ...layer, paint: { "background-color": "#242629" } };
      case "fill": {
        const id = layer.id.toLowerCase();
        const color = id.includes("water") ? "#171c21"
          : id.includes("building") ? "#303236"
          : id.includes("road") || id.includes("transport") ? "#34373b"
          : "#242629";
        return { ...layer, paint: { "fill-color": color, "fill-opacity": 1 } };
      }
      case "line":
        return { ...layer, paint: { "line-color": layer.id.toLowerCase().includes("casing") ? "#414449" : "#191b1e", "line-width": layer.paint?.["line-width"] ?? 1 } };
      case "symbol":
        return { ...layer, layout: { ...layer.layout, visibility: "none" } };
      case "fill-extrusion":
        return { ...layer, layout: { ...layer.layout, visibility: "none" } };
      default:
        return layer;
    }
  });
  if (building && "source" in building) {
    const extrusion: maplibregl.LayerSpecification = {
      id: "winterroute-buildings",
      type: "fill-extrusion",
      source: building.source,
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-extrusion-color": "#383a3e",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 8],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 1,
      },
    };
    layers.push(extrusion);
  }
  return { ...style, layers, light: { anchor: "viewport", color: "#ffffff", intensity: 0.45 } };
};

function navigationMarker(kind: "origin" | "destination"): HTMLElement {
  const el = document.createElement("div");
  el.className = `navigation-marker navigation-marker--${kind}`;
  el.setAttribute("aria-label", kind === "origin" ? "Route origin" : "Destination");
  el.innerHTML = kind === "origin"
    ? '<span class="navigation-marker__pawn"></span>'
    : '<span class="navigation-marker__pin"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 4h4a2 2 0 0 1 2 2v2h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3V6a2 2 0 0 1 2-2Zm0 4h4V6h-4v2Z"/></svg></span>';
  return el;
}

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
      // A soft casing keeps routes legible over the dark 3D buildings.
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
          "line-width": 13,
          "line-opacity": 0.35,
        },
      });
      map.addLayer({
        id: LINE_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
          "line-sort-key": ["match", ["get", "route"], "fastest", 3, "balanced", 2, 1],
        },
        paint: {
          "line-color": ["match", ["get", "route"], "fastest", ROUTE_COLORS.fastest,
            "balanced", ROUTE_COLORS.balanced, "lower_exposure", ROUTE_COLORS.lower_exposure, "#9ca3af"],
          "line-width": 6,
          "line-opacity": 0.98,
        },
      });
      if (!map.hasImage("route-chevron")) {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(8, 5);
          ctx.lineTo(15, 12);
          ctx.lineTo(8, 19);
          ctx.stroke();
          map.addImage("route-chevron", ctx.getImageData(0, 0, 24, 24));
        }
      }
      if (map.hasImage("route-chevron")) {
        map.addLayer({
          id: ARROW_LAYER_ID,
          type: "symbol",
          source: SOURCE_ID,
          layout: {
            "symbol-placement": "line",
            "symbol-spacing": 75,
            "icon-image": "route-chevron",
            "icon-size": 0.65,
            "icon-rotation-alignment": "map",
            "icon-keep-upright": false,
            "icon-allow-overlap": true,
          },
          paint: { "icon-opacity": 0.75 },
        });
      }
      map.on("click", LINE_LAYER_ID, (e: maplibregl.MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const props = f.properties as Record<string, unknown>;
        const ll = e.lngLat;
        popupRef.current
          ?.setLngLat([ll.lng, ll.lat])
          .setHTML(
            `<div style="min-width:160px">` +
              `<div style="font-weight:600">${String(props["route"] ?? "")} · ${String(props["shelter_class"])}</div>` +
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
      map.fitBounds(bounds, { padding: 65, duration: 0, maxZoom: 17 });
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      transformStyle: darkNavigationStyle,
      center: DEFAULT_CENTER,
      zoom: 15.5,
      pitch: 55,
      bearing: -15,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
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
          element: navigationMarker(key),
          anchor: "bottom",
        })
          .setLngLat([ll.lon, ll.lat])
          .addTo(map);
      }
    };
    upsert("origin", origin);
    upsert("destination", destination);
    if (map.getLayer("winterroute-buildings")) {
      map.setPaintProperty("winterroute-buildings", "fill-extrusion-color", destination
        ? ["case", ["<", ["distance", {
          type: "Point", coordinates: [destination.lon, destination.lat],
        }], 18], "#ef8588", "#383a3e"]
        : "#383a3e");
    }
    pointsRef.current = [origin, destination]
      .filter((p): p is LatLon => !!p)
      .map((p) => [p.lon, p.lat]);
    if (pointsRef.current.length && !geojsonRef.current?.features.length) {
      const bounds = new maplibregl.LngLatBounds();
      pointsRef.current.forEach((point) => bounds.extend(point));
      map.fitBounds(bounds, { padding: 65, duration: 0, maxZoom: 16 });
    }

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

  const primaryRoute = Object.keys(ROUTE_COLORS).find(
    (name) => !hiddenRoutes[name] && isRoute(routes[name]),
  );
  const primaryData = primaryRoute ? routes[primaryRoute] : undefined;
  const distance = isRoute(primaryData)
    ? primaryData.segments.reduce((total, segment) => total + segment.length_m, 0)
    : 0;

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
      <div className="navigation-map">
        <div ref={containerRef} className="navigation-map__canvas" />
        {primaryRoute && (
          <div className="navigation-map__summary">
            <span className="navigation-map__direction" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 3 4 21l8-5 8 5z" fill="currentColor" /></svg>
            </span>
            <div>
              <div className="navigation-map__distance">{distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`}</div>
              <div className="navigation-map__caption">{ROUTE_LABELS[primaryRoute]} route</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
