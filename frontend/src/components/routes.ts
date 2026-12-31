export const ROUTE_KEYS = ["fastest", "balanced", "lower_exposure"] as const;
export type RouteKey = (typeof ROUTE_KEYS)[number];

export const ROUTE_LABELS: Record<RouteKey, string> = {
  fastest: "Fastest",
  balanced: "Balanced",
  lower_exposure: "Lower exposure",
};
