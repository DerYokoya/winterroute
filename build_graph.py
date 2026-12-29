"""Download the walking graph from Guy-Concordia to the MUHC Glen site."""
import os
import osmnx as ox

BBOX = (-73.615, 45.465, -73.565, 45.505)  # left, bottom, right, top (osmnx 2.x)

os.makedirs("data", exist_ok=True)
G = ox.graph_from_bbox(BBOX, network_type="walk")
ox.save_graphml(G, "data/montreal_walk.graphml")
print(f"saved {len(G.nodes)} nodes, {len(G.edges)} edges")
