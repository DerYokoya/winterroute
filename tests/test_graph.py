from backend import graph


def test_load_graph_plain_when_overlay_off():
    G = graph.load_graph(use_overlay=False)
    assert G.number_of_nodes() == 15832
    assert G.number_of_edges() == 42520


def test_merge_overlay_adds_curated_indoor_edges():
    G = graph.load_graph(use_overlay=True)
    overlay_edges = [(u, v, d) for u, v, d in G.edges(data=True) if d.get("overlay_id")]
    # 3 corridor edges x 2 directions
    assert len(overlay_edges) == 6
    for u, v, d in overlay_edges:
        assert d["is_indoor"] is True
        assert d["shelter_class"] == "indoor"
        assert d["shelter_source"] == "curated"
        assert d["shelter_confidence"] == "inferred"
        assert d["fallback_to_surface"] is True
        assert d["hours_rule"] == "unknown"


def test_overlay_edges_portal_anchors_exist():
    G = graph.load_graph(use_overlay=True)
    # All portal OSM nodes must already exist in the base graph.
    for node in (4024905289, 12351643445, 12207130889, 10743156607):
        assert node in G.nodes


def test_kill_switch_default_off():
    assert graph.USE_RESO_OVERLAY is False
