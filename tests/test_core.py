from datetime import datetime

import networkx as nx
from backend import core


def test_unknown_tunnel_is_not_sheltered():
    assert core.classify(1, 2, {"tunnel": "yes"}, {})[0] == "unknown"


def test_schedule_window():
    assert core.schedule_is_open("06:00-22:00", datetime(2026, 12, 28, 12, 0))
    assert not core.schedule_is_open("06:00-22:00", datetime(2026, 12, 28, 23, 0))
    # boundaries inclusive
    assert core.schedule_is_open("06:00-22:00", datetime(2026, 12, 28, 6, 0))
    assert core.schedule_is_open("06:00-22:00", datetime(2026, 12, 28, 22, 0))
    # blank schedule => always open
    assert core.schedule_is_open(None, datetime(2026, 12, 28, 3, 0))
    assert core.schedule_is_open("", datetime(2026, 12, 28, 3, 0))
    # overnight window wraps past midnight
    assert core.schedule_is_open("22:00-06:00", datetime(2026, 12, 28, 23, 0))
    assert core.schedule_is_open("22:00-06:00", datetime(2026, 12, 29, 3, 0))
    assert not core.schedule_is_open("22:00-06:00", datetime(2026, 12, 28, 12, 0))


def _tunnel_graph():
    G = nx.MultiDiGraph()
    for n, x in ((1, 0.0), (2, 0.001), (3, 0.002)):
        G.add_node(n, x=x, y=0.0)
    G.add_edge(1, 3, length=200)                 # surface street (shorter when tunnel closed)
    G.add_edge(1, 2, length=90)                  # sheltered tunnel legs
    G.add_edge(2, 3, length=90)
    return G


def _tunnel_overrides():
    return {
        (1, 2): ("indoor", "inferred", "schedule", "06:00-22:00"),
        (2, 1): ("indoor", "inferred", "schedule", "06:00-22:00"),
        (2, 3): ("indoor", "inferred", "schedule", "06:00-22:00"),
        (3, 2): ("indoor", "inferred", "schedule", "06:00-22:00"),
    }


def test_routes_honour_tunnel_hours():
    overrides = _tunnel_overrides()
    when_open = datetime(2026, 12, 28, 12, 0)
    when_closed = datetime(2026, 12, 28, 23, 0)

    r_open = core.routes(_tunnel_graph(), (0, 0), (0, 0.002), -15,
                         overrides, at=when_open)
    r_closed = core.routes(_tunnel_graph(), (0, 0), (0, 0.002), -15,
                           overrides, at=when_closed)

    # Tunnel open: lower-exposure route uses the sheltered tunnel.
    open_classes = {s["shelter_class"] for s in r_open["lower_exposure"]["segments"]}
    assert open_classes == {"indoor"}
    assert r_open["lower_exposure"]["exposure_index"] == 0
    assert not r_open["closed_links"]

    # Tunnel closed: router falls back to the surface street.
    closed_classes = {s["shelter_class"] for s in r_closed["lower_exposure"]["segments"]}
    assert closed_classes == {"exposed"}
    assert r_closed["lower_exposure"]["exposure_index"] > 0
    assert r_closed["closed_links"]
    assert r_closed["hours_checked_at"]


def test_routes_without_time_keeps_current_behaviour():
    overrides = _tunnel_overrides()
    r = core.routes(_tunnel_graph(), (0, 0), (0, 0.002), -15, overrides)
    # No journey time => nothing is time-gated, tunnel stays usable.
    assert r["lower_exposure"]["exposure_index"] == 0
    assert "closed_links" not in r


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
