import networkx as nx
from backend import core


def test_unknown_tunnel_is_not_sheltered():
    assert core.classify(1, 2, {"tunnel": "yes"}, {})[0] == "unknown"


def test_cold_factor():
    assert [core.cold_factor(t) for t in (2, -5, -15, -25, -35)] == [0.0, 0.3, 0.6, 0.85, 1.0]


def test_prefers_building_passage_within_detour_limit():
    G = nx.MultiDiGraph()
    for n, x in ((1, 0.0), (2, 0.001), (3, 0.002)):
        G.add_node(n, x=x, y=0.0)
    G.add_edge(1, 3, length=200)
    G.add_edge(1, 2, length=110, tunnel="building_passage")
    G.add_edge(2, 3, length=110, tunnel="building_passage")
    r = core.routes(G, (0, 0), (0, 0.002), -15)
    assert r["lower_exposure"]["exposure_index"] < r["fastest"]["exposure_index"]
