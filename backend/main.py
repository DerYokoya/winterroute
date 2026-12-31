import json
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import networkx as nx

from . import core, graph, weather

DATA = Path(__file__).resolve().parent.parent / "data"
# Default demo pair (verified against the graph): each coordinate snaps to a real
# OSM walk-graph node within ~20 m. Chosen because it produces three meaningfully
# different routes using real OSM shelter data (see explore results); treat coords
# as approximate until site-checked.
VENDOME_WEST = (45.47377, -73.60668)    # ~200 m west of Vendôme station
CEDARS_GLEN = (45.47424, -73.60107)    # Cedars Cancer Centre, MUHC Glen site (map pin;
                                      # verify the real entrance). Short hop where all
                                      # three routes genuinely differ via the curated
                                      # Vendôme–Glen tunnel: 9.3/9.4/10.3 min, exposure
                                      # index 472/392/360 at -20.5 °C wind chill.

app = FastAPI(title="Winter Route")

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


@app.get("/config")
def get_config():
    return {
        "use_reso_overlay": graph.USE_RESO_OVERLAY,
        "walking_speed_m_s": core.SPEED_M_S,
        "max_detour_ratio": core.MAX_DETOUR,
        "shelter_multipliers": core.MULTIPLIER,
        "default_hours_rule": core.DEFAULT_HOURS_RULE,
    }


@app.get("/routes")
def get_routes(origin_lat: float = VENDOME_WEST[0], origin_lon: float = VENDOME_WEST[1],
               dest_lat: float = CEDARS_GLEN[0], dest_lon: float = CEDARS_GLEN[1],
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


# Serve the built frontend from the same origin when present (single-service
# deploy). Mounted last so /routes and /config keep priority.
DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if DIST.is_dir():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="static")
