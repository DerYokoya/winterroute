import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { SHELTER_COLORS } from "../api";

interface Segment {
  coords: [number, number][];
  shelter_class: string;
  length_m: number;
  shelter_source: string;
  shelter_confidence: string;
}

interface RouteMapProps {
  routes: {
    fastest?: { segments: Segment[] };
    balanced?: { segments: Segment[] };
    lower_exposure?: { segments: Segment[] };
  };
  onSegmentClick?: (segment: Segment) => void;
}

const DEFAULT_CENTER: [number, number] = [-73.58, 45.485];

export function RouteMap({ routes, onSegmentClick }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://demotiles.maplibre.org/style.json",
      center: DEFAULT_CENTER,
      zoom: 13,
    });
    mapRef.current = map;
    popupRef.current = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: false,
    });
    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const features: Record<string, unknown>[] = [];
    const allCoords: [number, number][] = [];

    Object.entries(routes).forEach(([routeName, route]) => {
      if (!route) return;
      route.segments.forEach((seg, i) => {
        seg.coords.forEach((c) => allCoords.push(c));
        features.push({
          type: "Feature",
          properties: { route: routeName, idx: i, ...seg },
          geometry: { type: "LineString", coordinates: seg.coords },
        });
      });
    });

    const sourceId = "winterroute-segments";
    const layerId = "winterroute-segment-lines";
    const geojson = { type: "FeatureCollection", features } as any;

    if (map.getSource(sourceId)) {
      (map.getSource(sourceId) as any).setData(geojson);
    } else {
      map.addSource(sourceId, { type: "geojson", data: geojson } as any);
      map.addLayer({
        id: layerId,
        type: "line",
        source: sourceId,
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
          "line-opacity": 0.85,
        },
      });
      map.on(
        "click",
        layerId,
        (e: any) => {
          const f = e.features?.[0];
          if (!f || !onSegmentClick) return;
          const props = f.properties as Record<string, unknown>;
          const ll = e.lngLat;
          popupRef.current
            ?.setLngLat([ll.lng, ll.lat])
            .setHTML(
              `<div style="min-width:160px">` +
                `<div style="font-weight:600">${String(props["shelter_class"])}</div>` +
                `<div>length: ${Number(props["length_m"] ?? 0).toFixed(0)} m</div>` +
                `<div>source: ${String(props["shelter_source"])}</div>` +
                `<div>confidence: ${String(props["shelter_confidence"])}</div>` +
                `</div>`,
            )
            .addTo(map);
          onSegmentClick({
            shelter_class: String(props["shelter_class"]),
            length_m: Number(props["length_m"] ?? 0),
            shelter_source: String(props["shelter_source"]),
            shelter_confidence: String(props["shelter_confidence"]),
            coords: [],
          });
        },
      );
    }

    if (allCoords.length) {
      const bounds = new maplibregl.LngLatBounds();
      allCoords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 40, duration: 0 });
    }
  }, [routes, onSegmentClick]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "420px",
        border: "1px solid #e5e7eb",
        borderRadius: "8px",
      }}
    />
  );
}
