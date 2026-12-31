"""Load the walk graph and merge the curated RÉSO indoor overlay.

The OSM walk graph stays untouched and re-pullable. The overlay lives in
``data/reso_overlay.json`` (versioned, hand-editable) and is merged here:

* portal nodes are anchored to real OSM walk-graph nodes (snapped coords);
* synthetic corridor edges carry ``overlay_id`` (never ``osm_id``),
  ``is_indoor=True``, ``length_m``, ``hours_rule``, ``confidence`` and
  ``fallback_to_surface``.

``USE_RESO_OVERLAY`` is a kill-switch: when on (default) the indoor overlay
is merged into the walk graph, so curated RÉSO corridor edges are available
for routing. Flip to ``False`` to disable the layer if a bad data edit
breaks the demo.
"""
from pathlib import Path

import networkx as nx
import osmnx as ox

from backend import core

DATA = Path(__file__).resolve().parent.parent / "data"

# Kill-switch: on by default so curated RÉSO indoor corridor edges are
# available for routing. Set False to disable the layer if a bad data edit
# breaks the demo.
USE_RESO_OVERLAY = True


def load_graph(use_overlay: bool | None = None) -> nx.MultiDiGraph:
    """Load ``montreal_walk.graphml``; optionally merge the RÉSO overlay."""
    if use_overlay is None:
        use_overlay = USE_RESO_OVERLAY
    G = ox.load_graphml(DATA / "montreal_walk.graphml")
    if use_overlay:
        G = _merge_overlay(G)
    return G


def _merge_overlay(G: nx.MultiDiGraph) -> nx.MultiDiGraph:
    path = DATA / "reso_overlay.json"
    if not path.exists():
        return G

    import json

    data = json.loads(path.read_text())
    portals = {p["portal_id"]: p for p in data.get("portals", [])}

    # Ensure every portal anchor OSM node exists in the graph, even if it is
    # only an intermediate node of a way and not an edge endpoint. Nodes that
    # already exist keep their real OSM coordinates; overwriting them with
    # approximate portal coords would move street geometry (observed: up to
    # ~180 m) and corrupt edge lengths.
    for p in portals.values():
        nid = p.get("osm_node")
        if not nid:
            # Portal has no OSM anchor (unmatched verified portals are stored
            # with osm_node 0/None); skip, since it can't be routed to.
            continue
        if nid not in G:
            G.add_node(nid, x=p["lon"], y=p["lat"])

    for edge in data.get("edges", []):
        fp = portals[edge["from_portal"]]
        tp = portals[edge["to_portal"]]
        u, v = fp.get("osm_node"), tp.get("osm_node")

        # Skip edges whose portal anchors have no OSM node, and self-loops
        # left over when several verified portals share one anchor node.
        if not u or not v or u == v:
            continue

        # Ensure the anchor OSM nodes exist with snapped coordinates.
        if u not in G:
            G.add_node(u, x=fp["lon"], y=fp["lat"])
        if v not in G:
            G.add_node(v, x=tp["lon"], y=tp["lat"])

        length = float(edge["length_m"])
        nu, nv = G.nodes[u], G.nodes[v]
        span = core.distance_m(nu["y"], nu["x"], nv["y"], nv["x"])
        # An indoor path can be shorter than the surface route but never
        # shorter than the straight-line distance between its endpoints.
        # Edges violating that (beyond a 10% tolerance for the approximated
        # lengths/coords in the overlay) are georeferencing errors (e.g. the
        # "verified" edges logging 69 m across a 130 m gap) and would act as
        # impossible shortcuts.
        if length < 0.9 * span:
            continue

        attrs = {
            "length": length,
            "overlay_id": edge["overlay_id"],
            "is_indoor": True,
            "shelter_class": edge.get("shelter_class", "indoor"),
            "shelter_source": "curated",
            "shelter_confidence": edge.get("confidence", "inferred"),
            "fallback_to_surface": edge.get("fallback_to_surface", True),
            "hours_rule": edge.get("hours_rule", "unknown"),
        }
        if edge.get("open_schedule"):
            attrs["open_schedule"] = edge["open_schedule"]

        # Both walking directions. Added as parallel edges even when a street
        # edge already joins the same nodes: the indoor corridor is the whole
        # point of the overlay and the router picks the cheaper/sheltered one.
        G.add_edge(u, v, **attrs)
        G.add_edge(v, u, **attrs)

    return G
