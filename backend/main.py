import json
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import networkx as nx

from . import core, graph, weather

DATA = Path(__file__).resolve().parent.parent / "data"
# Default demo pair (verified against the graph): each coordinate snaps to a real
# OSM walk-graph node within ~20 m. Chosen because it produces three meaningfully
# different routes using real OSM shelter data (see explore results); treat coords
# as approximate until site-checked.
GUY_CONCORDIA = (45.4955, -73.5794)   # snaps to node 4024905289 (~13 m) — near Guy-Concordia metro
SEGAL_JGH = (45.50491, -73.59964)     # Segal Cancer Centre, Jewish General Hospital —
                                    # the clinic destination where routes diverge most
                                    # (lower-exposure route uses ~190 m of RÉSO overlay)

app = FastAPI(title="WinterRoute")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # localhost demo; tighten before any public deploy
    allow_methods=["GET"],
    allow_headers=["*"],
)


@lru_cache
def load():
    G = graph.load_graph()
    path = DATA / "shelter_overrides.json"
    items = json.loads(path.read_text()) if path.exists() else []
    overrides = {}
    for i in items:  # each entry applies in both walking directions
        value = (i["shelter_class"], i["confidence"],
                 i.get("hours_rule", core.DEFAULT_HOURS_RULE),
                 i.get("open_schedule"))
        overrides[(i["u"], i["v"])] = overrides[(i["v"], i["u"])] = value
    return G, overrides


@app.get("/routes")
def get_routes(origin_lat: float = GUY_CONCORDIA[0], origin_lon: float = GUY_CONCORDIA[1],
               dest_lat: float = SEGAL_JGH[0], dest_lon: float = SEGAL_JGH[1],
               hours_ahead: int = Query(0, ge=0, le=72)):
    G, overrides = load()
    wx = weather.forecast(origin_lat, origin_lon, hours_ahead)
    # Naive local clock (America/Toronto = demo corridor zone) vs the
    # HH:MM schedules carried by curated override entries.
    when = datetime.now() + timedelta(hours=hours_ahead)
    try:
        found = core.routes(G, (origin_lat, origin_lon), (dest_lat, dest_lon),
                            wx["apparent_c"], overrides, at=when)
    except (ValueError, nx.NetworkXNoPath) as e:
        raise HTTPException(400, str(e))
    found["hours_note"] = ("Curated indoor links with a posted schedule "
                           "(hours_rule=schedule) are hidden outside their posted "
                           "hours and the router falls back to surface streets.")
    return {"weather": wx, "routes": found,
            "disclaimer": "Approximate estimate, not a medical risk assessment. "
                          "Follow your care team's guidance.",
            "attribution": "(c) OpenStreetMap contributors (ODbL); weather by Open-Meteo (CC BY 4.0)"}
