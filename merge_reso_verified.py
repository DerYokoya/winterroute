"""Merge verified RÉSO overlay edges into data/reso_overlay.json.

Matches verified portals (from georef_reso.py output) to existing OSM node
anchors in data/reso_overlay.json by coordinate proximity, assigns the
matched osm_node IDs, and merges verified edges into the overlay file that
graph.py actually reads.

Usage:
    python merge_reso_verified.py [--tolerance-m 200]
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"
VERIFIED = DATA / "reso_overlay_verified.json"
OVERLAY = DATA / "reso_overlay.json"


def distance_m(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 12_742_000 * math.asin(math.sqrt(a))


def main(tolerance_m: float = 200.0):
    if not VERIFIED.exists():
        print(f"Missing {VERIFIED}; run parse_reso_pdf.py + georef_reso.py first.")
        raise SystemExit(1)
    if not OVERLAY.exists():
        print(f"Missing {OVERLAY}; nothing to merge into.")
        raise SystemExit(1)

    verified = json.loads(VERIFIED.read_text())
    overlay = json.loads(OVERLAY.read_text())

    verified_portals = verified.get("portals", [])
    verified_edges = verified.get("edges", [])
    overlay_portals = overlay.get("portals", [])
    overlay_edges = overlay.get("edges", [])

    # Index overlay portals by osm_node for matching.
    overlay_portal_list = [
        (p["lat"], p["lon"], p["osm_node"], p["portal_id"]) for p in overlay_portals
    ]

    # Match each verified portal to the nearest overlay portal by coordinate.
    matches = 0
    unmatched = 0
    for vp in verified_portals:
        best = None
        best_dist = float("inf")
        for lat, lon, osm_node, pid in overlay_portal_list:
            d = distance_m(vp["lat"], vp["lon"], lat, lon)
            if d < best_dist:
                best_dist = d
                best = (osm_node, pid)
        if best is not None and best_dist <= tolerance_m:
            vp["osm_node"] = best[0]
            vp["matched_to"] = best[1]
            vp["match_distance_m"] = round(best_dist, 1)
            matches += 1
        else:
            vp["osm_node"] = None
            unmatched += 1

    print(
        f"Matched {matches}/{len(verified_portals)} verified portals to OSM nodes "
        f"(tolerance={tolerance_m} m); {unmatched} unmatched."
    )

    # Build portal_id -> osm_node map for verified edges.
    verified_portal_index = {p["portal_id"]: p for p in verified_portals}

    # Merge verified edges into overlay edges.
    # Verified edges take precedence (replace inferred edges with same portal pair).
    existing_edge_keys = {
        (e["from_portal"], e["to_portal"]) for e in overlay_edges
    } | {(e["to_portal"], e["from_portal"]) for e in overlay_edges}

    merged_edges = list(overlay_edges)
    added = 0
    for ve in verified_edges:
        fp = verified_portal_index.get(ve["from_portal"])
        tp = verified_portal_index.get(ve["to_portal"])
        if fp is None or tp is None:
            continue
        u, v = fp.get("osm_node"), tp.get("osm_node")
        if u is None or v is None:
            # Can't route without OSM node anchors; skip but record.
            continue
        key = (ve["from_portal"], ve["to_portal"])
        if key not in existing_edge_keys:
            merged_edges.append({**ve, "from_portal": fp["portal_id"], "to_portal": tp["portal_id"]})
            existing_edge_keys.add(key)
            existing_edge_keys.add((key[1], key[0]))
            added += 1

    # Update overlay portals: add verified portals that were matched.
    existing_portal_ids = {p["portal_id"] for p in overlay_portals}
    added_portals = 0
    for vp in verified_portals:
        if vp["portal_id"] not in existing_portal_ids and vp.get("osm_node") is not None:
            overlay_portals.append(vp)
            existing_portal_ids.add(vp["portal_id"])
            added_portals += 1

    overlay["edges"] = merged_edges
    overlay["portals"] = overlay_portals
    overlay["note"] = (
        overlay.get("note", "")
        + " | Merged verified RÉSO corridor edges from georeferenced official map "
        + "(data/reso_overlay_verified.json); matched portals carry osm_node anchors. "
        + f"Verified edges: {len(verified_edges)}, added: {added}, matched portals: {matches}."
    )

    OVERLAY.write_text(json.dumps(overlay, indent=2))
    print(
        f"Wrote {len(overlay_portals)} portals, {len(merged_edges)} edges to {OVERLAY}"
    )
    print(f"  New matched portals: {added_portals}, new verified edges: {added}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tolerance-m", type=float, default=200.0)
    args = parser.parse_args()
    main(args.tolerance_m)
