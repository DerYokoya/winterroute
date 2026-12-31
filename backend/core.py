"""Shelter classification, routing and the experimental exposure index."""
from datetime import time

import math
import networkx as nx

SPEED_M_S = 1.2            # assumed walking speed
MAX_DETOUR = 1.25          # lower-exposure routes may be at most 25% longer
MULTIPLIER = {"exposed": 1.0, "partial": 0.5, "indoor": 0.0}

DEFAULT_HOURS_RULE = "always"   # curated entry with no verified hours stays open
HOURS_RULE_SCHEDULE = "schedule"


def classify(u, v, data, overrides):
    """Return (shelter_class, source, confidence). Unknown stays unknown."""
    if (u, v) in overrides:
        value = overrides[(u, v)]
        cls, confidence = value[0], value[1]
        return cls, "curated", confidence
    # Overlay edges carry their own shelter metadata (set by graph._merge_overlay).
    if data.get("is_indoor") or data.get("shelter_class"):
        return (data.get("shelter_class", "indoor"),
                data.get("shelter_source", "curated"),
                data.get("shelter_confidence", "inferred"))
    tunnel = str(data.get("tunnel", ""))
    if "building_passage" in tunnel:
        return "partial", "osm", "inferred"
    if tunnel and tunnel != "no":
        return "unknown", "osm", "unknown"
    return "exposed", "default", "inferred"


def cold_factor(wind_chill_c):
    for limit, factor in ((0, 0.0), (-10, 0.3), (-20, 0.6), (-30, 0.85)):
        if wind_chill_c >= limit:
            return factor
    return 1.0


def distance_m(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 12_742_000 * math.asin(math.sqrt(a))


def snap(G, lat, lon, limit_m=300):
    node = min(G.nodes, key=lambda n: distance_m(lat, lon, G.nodes[n]["y"], G.nodes[n]["x"]))
    if distance_m(lat, lon, G.nodes[node]["y"], G.nodes[node]["x"]) > limit_m:
        raise ValueError("Point is outside the mapped area")
    return node


def _parse_hhmm(text):
    hours, minutes = text.strip().split(":")
    return time(int(hours), int(minutes))


def schedule_is_open(open_schedule, when):
    """True if `when` falls inside the daily HH:MM-HH:MM window.

    Blank/None means always open. Overnight windows (e.g. "22:00-06:00")
    wrap past midnight. Holidays and seasonal changes are not modelled;
    entries that need them should keep hours_rule "always" or "unknown".
    """
    if not open_schedule:
        return True
    start_s, end_s = open_schedule.split("-", 1)
    start, end = _parse_hhmm(start_s), _parse_hhmm(end_s)
    t = when.time()
    if start <= end:
        return start <= t <= end
    return t >= start or t <= end


def _hours_value(value):
    """Extract (hours_rule, open_schedule) from an override tuple of any length."""
    rule = value[2] if len(value) > 2 else DEFAULT_HOURS_RULE
    schedule = value[3] if len(value) > 3 else None
    return rule, schedule


def _weight(alpha, overrides):
    """alpha=0 is shortest distance, alpha=1 is shelter-weighted distance.
    Unknown edges are routed as if outdoors, so they are never preferred."""
    def weight(u, v, edges):
        costs = []
        for d in edges.values():
            s = MULTIPLIER.get(classify(u, v, d, overrides)[0], 1.0)
            costs.append(float(d["length"]) * (1 - alpha + alpha * max(s, 0.05)))
        return min(costs)
    return weight


def _describe(G, path, alpha, cold, overrides):
    w = _weight(alpha, overrides)
    segments = []
    for u, v in zip(path, path[1:]):
        edges = G[u][v]
        d = min(edges.values(), key=lambda e: w(u, v, {0: e}))
        cls, source, confidence = classify(u, v, d, overrides)
        if "geometry" in d:
            coords = [list(c) for c in d["geometry"].coords]
        else:
            coords = [[G.nodes[n]["x"], G.nodes[n]["y"]] for n in (u, v)]
        segments.append({"u": u, "v": v, "coords": coords, "length_m": float(d["length"]),
                         "shelter_class": cls, "shelter_source": source,
                         "shelter_confidence": confidence})

    def minutes(items):
        return sum(s["length_m"] for s in items) / SPEED_M_S / 60

    # Unknown shelter is counted as exposed, the same conservative assumption
    # the router uses, so unclassified tunnels can't flatter the exposure numbers.
    exposed = sum(minutes([s]) * MULTIPLIER.get(s["shelter_class"], 1.0) for s in segments)
    return {
        "total_time_min": round(minutes(segments), 1),
        "equivalent_exposed_min": round(exposed, 1),
        "unclassified_time_min": round(minutes([s for s in segments if s["shelter_class"] == "unknown"]), 1),
        "exposure_index": round(exposed * 60 * cold),  # exposure-seconds
        "segments": segments,
    }


def _explanation(name, route, fastest_route, fell_back=False):
    """Human-readable 'why this route' text compared with the fastest."""
    if name == "fastest":
        return (f"Fastest route · {route['total_time_min']} min, "
                f"{route['equivalent_exposed_min']:.0f} min equivalent exposed time.")
    if fell_back:
        return (f"Falls back to the fastest route · the {name} alternative "
                f"exceeds the {int((MAX_DETOUR - 1) * 100)}% detour limit.")
    delta = route["total_time_min"] - fastest_route["total_time_min"]
    if fastest_route["exposure_index"]:
        idx_reduction = 1 - route["exposure_index"] / fastest_route["exposure_index"]
    else:
        idx_reduction = 0.0
    if name == "lower_exposure":
        return (f"Sheltered detour · {delta:+.1f} min longer than fastest, "
                f"{idx_reduction:.0%} lower exposure.")
    return (f"Balanced · {delta:+.1f} min longer than fastest, "
            f"{idx_reduction:.0%} lower exposure.")


def _worst_segments(segments, top=3):
    """Top segments by exposure contribution (length × shelter multiplier)."""
    scored = []
    for s in segments:
        mult = MULTIPLIER.get(s["shelter_class"], 1.0)
        if mult <= 0:
            continue
        scored.append((s["length_m"] * mult, s))
    scored.sort(key=lambda t: -t[0])
    return [
        {
            "coords": s["coords"],
            "length_m": round(s["length_m"], 1),
            "shelter_class": s["shelter_class"],
            "contribution_m": round(c, 1),
        }
        for c, s in scored[:top]
    ]


def routes(G, origin, destination, wind_chill_c, overrides=None, at=None):
    """`at` is the naive local journey time. Curated links whose posted
    schedule doesn't cover it are dropped so the router falls back to
    surface streets (see SHELTER.md fallback_to_surface)."""
    overrides = overrides or {}
    a, b = snap(G, *origin), snap(G, *destination)
    cold = cold_factor(wind_chill_c)

    closed_links = []
    Ga = G
    if at is not None:
        Ga = G.copy()
        for u, v in set(Ga.edges()):
            value = overrides.get((u, v)) or overrides.get((v, u))
            if value is None:
                continue
            rule, schedule = _hours_value(value)
            if rule == HOURS_RULE_SCHEDULE and schedule and not schedule_is_open(schedule, at):
                Ga.remove_edge(u, v)
                closed_links.append({"u": u, "v": v, "schedule": schedule})

    ALPHA = {"fastest": 0, "balanced": 0.5, "lower_exposure": 1}
    route_names = ("fastest", "balanced", "lower_exposure")
    result = {}
    for name in route_names:
        path = nx.shortest_path(Ga, a, b, weight=_weight(ALPHA[name], overrides))
        result[name] = _describe(Ga, path, ALPHA[name], cold, overrides)

    fastest_route = result["fastest"]
    for name in route_names:
        route = result[name]
        limit = fastest_route["total_time_min"] * MAX_DETOUR
        kept = route if route["total_time_min"] <= limit else fastest_route
        result[name] = kept
        result[name]["explanation"] = _explanation(
            name, kept, fastest_route,
            fell_back=(kept is fastest_route and name != "fastest"),
        )
        result[name]["worst_segments"] = _worst_segments(kept["segments"])
    if at is not None:
        result["hours_checked_at"] = at.isoformat()
        result["closed_links"] = closed_links
    return result
