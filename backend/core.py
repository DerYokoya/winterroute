"""Shelter classification, routing and the experimental exposure index."""
import math
import networkx as nx

SPEED_M_S = 1.2            # assumed walking speed
MAX_DETOUR = 1.25          # lower-exposure routes may be at most 25% longer
MULTIPLIER = {"exposed": 1.0, "partial": 0.5, "indoor": 0.0}


def classify(u, v, data, overrides):
    """Return (shelter_class, source, confidence). Unknown stays unknown."""
    if (u, v) in overrides:
        cls, confidence = overrides[(u, v)]
        return cls, "curated", confidence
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

    exposed = sum(minutes([s]) * MULTIPLIER.get(s["shelter_class"], 0) for s in segments)
    return {
        "total_time_min": round(minutes(segments), 1),
        "equivalent_exposed_min": round(exposed, 1),
        "unclassified_time_min": round(minutes([s for s in segments if s["shelter_class"] == "unknown"]), 1),
        "exposure_index": round(exposed * 60 * cold),  # exposure-seconds
        "segments": segments,
    }


def routes(G, origin, destination, wind_chill_c, overrides=None):
    overrides = overrides or {}
    a, b = snap(G, *origin), snap(G, *destination)
    cold = cold_factor(wind_chill_c)
    result = {}
    for name, alpha in (("fastest", 0), ("balanced", 0.5), ("lower_exposure", 1)):
        path = nx.shortest_path(G, a, b, weight=_weight(alpha, overrides))
        route = _describe(G, path, alpha, cold, overrides)
        limit = result.get("fastest", route)["total_time_min"] * MAX_DETOUR
        result[name] = route if route["total_time_min"] <= limit else result["fastest"]
    return result
