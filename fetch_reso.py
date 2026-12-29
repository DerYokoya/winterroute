"""Fetch downtown Montréal underground pedestrian ways from Overpass API.

Saves raw Overpass JSON to data/reso_overpass_raw.json for review before
anything is written to data/reso_overlay.json.
"""
import json
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

# Downtown Montréal bbox: south, west, north, east
# Covers the RÉSO area from Atwater to Berri-UQAM
BBOX = (45.488, -73.588, 45.518, -73.552)

QUERY = f"""[out:json][timeout:25];
// Downtown Montréal underground pedestrian network
(
  way["highway"="footway"]["tunnel"="yes"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
  way["highway"="pedestrian"]["tunnel"="yes"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
  way["highway"="corridor"]["level"~"^-"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
);
out body;
>;
out skel qt;
"""

def main():
    out_path = Path("data/reso_overpass_raw.json")
    out_path.parent.mkdir(exist_ok=True)

    body = urllib.parse.urlencode({"data": QUERY}).encode()
    req = urllib.request.Request(
        OVERPASS_URL,
        data=body,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "winterroute-reso-fetch/1.0 (https://github.com/DerYokoya/winterroute)",
        },
        method="POST",
    )
    print("Querying Overpass API...")
    try:
        with urllib.request.urlopen(req, timeout=40) as resp:
            result = json.loads(resp.read().decode())
    except urllib.error.URLError as exc:
        print(f"Overpass request failed: {exc}")
        raise SystemExit(1)

    elements = result.get("elements", [])
    ways = [e for e in elements if e.get("type") == "way"]
    nodes = [e for e in elements if e.get("type") == "node"]
    print(f"Fetched {len(ways)} ways, {len(nodes)} nodes")

    with open(out_path, "w") as f:
        json.dump(result, f, indent=2)
    print(f"Saved raw response to {out_path}")


if __name__ == "__main__":
    main()
