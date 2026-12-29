const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";

export interface RouteParams {
  origin_lat: number;
  origin_lon: number;
  dest_lat: number;
  dest_lon: number;
  hours_ahead: number;
}

export interface Segment {
  u: number;
  v: number;
  coords: [number, number][]; // [lon, lat]
  length_m: number;
  shelter_class: "exposed" | "partial" | "indoor" | "unknown";
  shelter_source: "osm" | "curated" | "default";
  shelter_confidence: "verified" | "inferred" | "unknown";
}

export interface WorstSegment {
  coords: [number, number][];
  length_m: number;
  shelter_class: string;
  contribution_m: number;
}

export interface RouteResult {
  total_time_min: number;
  equivalent_exposed_min: number;
  unclassified_time_min: number;
  exposure_index: number;
  segments: Segment[];
  explanation?: string;
  worst_segments?: WorstSegment[];
  [key: string]: unknown;
}

export interface RoutesResponse {
  weather: {
    temperature_c: number;
    wind_kmh: number;
    apparent_c: number;
    time: string | null;
    source: string;
    sample: boolean;
  };
  routes: {
    fastest: RouteResult & { segments: Segment[] };
    balanced: RouteResult & { segments: Segment[] };
    lower_exposure: RouteResult & { segments: Segment[] };
    hours_checked_at?: string;
    closed_links?: Array<{ u: number; v: number; schedule: string }>;
    hours_note?: string;
  };
  disclaimer: string;
  attribution: string;
}

export async function fetchRoutes(params: RouteParams): Promise<RoutesResponse> {
  const qs = new URLSearchParams({
    origin_lat: String(params.origin_lat),
    origin_lon: String(params.origin_lon),
    dest_lat: String(params.dest_lat),
    dest_lon: String(params.dest_lon),
    hours_ahead: String(params.hours_ahead),
  });
  const res = await fetch(`${API_BASE}/routes?${qs}`, { cache: "no-store" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Routes request failed (${res.status})`);
  }
  return (await res.json()) as RoutesResponse;
}

export const SHELTER_COLORS: Record<string, string> = {
  exposed: "#ef4444",
  partial: "#f59e0b",
  indoor: "#0ea5e9",
  unknown: "#9ca3af",
};

export const SHELTER_LABELS: Record<string, string> = {
  exposed: "Exposed",
  partial: "Partially sheltered",
  indoor: "Indoor",
  unknown: "Unclassified",
};

export const CONFIDENCE_LABELS: Record<string, string> = {
  verified: "verified",
  inferred: "inferred",
  unknown: "unknown",
};
