"""Convert Overpass RÉSO fetch into data/reso_overlay.json overlay format.

Reads data/reso_overpass_raw.json (Stage 1 output) and writes data/reso_overlay.json
with one portal per unique OSM node and one corridor edge per OSM way.
All edges carry confidence=inferred and hours_rule=unknown — not site-checked.
"""
import json
import math
from pathlib import Path
from datetime import date

RAW = Path("data/reso_overpass_raw.json")
OUT = Path("data/reso_overlay.json")


def distance_m(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 12_742_000 * math.asin(math.sqrt(a))


def main():
    if not RAW.exists():
        print(f"Missing {RAW}; run fetch_reso.py first.")
        raise SystemExit(1)

    raw = json.loads(RAW.read_text())
    elements = raw["elements"]

    nodes = {e["id"]: e for e in elements if e.get("type") == "node"}
    ways = [e for e in elements if e.get("type") == "way"]

    # Collect every node referenced by any way as a potential portal anchor.
    portal_node_ids = set()
    for w in ways:
        for nd in w.get("nodes", []):
            portal_node_ids.add(nd)

    # Build portals.
    portals = []
    for nid in sorted(portal_node_ids):
        if nid in nodes:
            n = nodes[nid]
            portals.append({
                "portal_id": f"reso-node-{nid}",
                "osm_node": nid,
                "lat": n["lat"],
                "lon": n["lon"],
                "name": f"OSM node {nid}",
                "approx_distance_m_to_osm_node": 0,
            })

    portal_index = {p["osm_node"]: p["portal_id"] for p in portals}

    # Build edges — one corridor edge per OSM way, from first node to last node.
    edges = []
    today = date.today().isoformat()
    for w in ways:
        nds = w.get("nodes", [])
        if len(nds) < 2:
            continue
        first, last = nds[0], nds[-1]
        if first not in nodes or last not in nodes:
            continue

        # Total way length along its node chain.
        total_len = 0.0
        coords = []
        for nd in nds:
            if nd in nodes:
                coords.append([nodes[nd]["lon"], nodes[nd]["lat"]])
        for i in range(len(nds) - 1):
            if nds[i] in nodes and nds[i + 1] in nodes:
                n1 = nodes[nds[i]]
                n2 = nodes[nds[i + 1]]
                total_len += distance_m(n1["lat"], n1["lon"], n2["lat"], n2["lon"])

        tags = w.get("tags", {})
        name = tags.get("name", tags.get("name:en", f"RÉSO corridor way {w['id']}"))

        edges.append({
            "overlay_id": f"reso-osm-way-{w['id']}",
            "from_portal": portal_index[first],
            "to_portal": portal_index[last],
            "length_m": round(total_len, 1),
            "is_indoor": True,
            "shelter_class": "indoor",
            "hours_rule": "unknown",
            "open_schedule": None,
            "requires_fare": False,
            "confidence": "inferred",
            "source": ("OpenStreetMap via Overpass API "
                       "(highway=footway|pedestrian|corridor, tunnel=yes, level<0); "
                       "not site-checked"),
            "verified_date": None,
            "fallback_to_surface": True,
            "osm_way_id": w["id"],
            "osm_name": name,
            "geometry": coords,
        })

    overlay = {
        "corridor": "A",
        "name": "Guy-Concordia <-> Lucien-L'Allier <-> Place-des-Arts <-> ICM (Guy St.)",
        "note": ("OSM-sourced underground pedestrian network (tunnel=yes footways/corridors) "
                 "from Overpass API, downtown Montréal. All edges inferred, not site-checked. "
                 "Hours unknown; kill-switch USE_RESO_OVERLAY gates this layer. "
                 "Requires verification against RÉSO official map before production use."),
        "portals": portals,
        "edges": edges,
    }

    OUT.write_text(json.dumps(overlay, indent=2))
    print(f"Wrote {len(portals)} portals, {len(edges)} edges to {OUT}")


if __name__ == "__main__":
    main()
