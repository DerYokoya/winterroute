import json

from backend import graph


def test_load_graph_plain_when_overlay_off():
    G = graph.load_graph(use_overlay=False)
    assert G.number_of_nodes() == 15832
    assert G.number_of_edges() == 42520


def test_merge_overlay_adds_curated_indoor_edges():
    G = graph.load_graph(use_overlay=True)
    overlay_edges = [(u, v, d) for u, v, d in G.edges(data=True) if d.get("overlay_id")]
    # At least one overlay edge per OSM way (some ways share node pairs already
    # present in the base OSM graph and are skipped by has_edge).
    assert len(overlay_edges) >= 100
    for u, v, d in overlay_edges:
        assert d["is_indoor"] is True
        assert d["shelter_class"] == "indoor"
        assert d["shelter_source"] == "curated"
        assert d["shelter_confidence"] in ("inferred", "verified")
        assert d["fallback_to_surface"] is True
        assert d["hours_rule"] == "unknown"


def test_overlay_edges_portal_anchors_exist():
    G = graph.load_graph(use_overlay=True)
    # Every portal OSM node referenced by the overlay must exist in the graph.
    path = graph.DATA / "reso_overlay.json"
    data = json.loads(path.read_text())
    portal_ids = {p.get("osm_node") for p in data.get("portals", [])}
    for nid in portal_ids:
        if not nid:
            continue  # unmatched portals (osm_node 0/None) are not routed to
        assert nid in G.nodes, f"portal anchor {nid} missing from graph"


def test_kill_switch_is_on():
    assert graph.USE_RESO_OVERLAY is True
