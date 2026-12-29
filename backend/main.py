import json
from functools import lru_cache
from pathlib import Path

import osmnx as ox
from fastapi import FastAPI, HTTPException, Query
import networkx as nx

from . import core, weather

DATA = Path(__file__).resolve().parent.parent / "data"
GUY_CONCORDIA = (45.4955, -73.5794)   # approximate
CEDARS_GLEN = (45.4727, -73.6013)     # approximate; verify the entrance

app = FastAPI(title="WinterRoute")


@lru_cache
def load():
    G = ox.load_graphml(DATA / "montreal_walk.graphml")
    path = DATA / "shelter_overrides.json"
    items = json.loads(path.read_text()) if path.exists() else []
    overrides = {}
    for i in items:  # each entry applies in both walking directions
        value = (i["shelter_class"], i["confidence"])
        overrides[(i["u"], i["v"])] = overrides[(i["v"], i["u"])] = value
    return G, overrides


@app.get("/routes")
def get_routes(origin_lat: float = GUY_CONCORDIA[0], origin_lon: float = GUY_CONCORDIA[1],
               dest_lat: float = CEDARS_GLEN[0], dest_lon: float = CEDARS_GLEN[1],
               hours_ahead: int = Query(0, ge=0, le=72)):
    G, overrides = load()
    wx = weather.forecast(origin_lat, origin_lon, hours_ahead)
    try:
        found = core.routes(G, (origin_lat, origin_lon), (dest_lat, dest_lon),
                            wx["apparent_c"], overrides)
    except (ValueError, nx.NetworkXNoPath) as e:
        raise HTTPException(400, str(e))
    return {"weather": wx, "routes": found,
            "disclaimer": "Approximate estimate, not a medical risk assessment. "
                          "Follow your care team's guidance.",
            "attribution": "(c) OpenStreetMap contributors (ODbL); weather by Open-Meteo (CC BY 4.0)"}
