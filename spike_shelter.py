"""Milestone 1 spike: pull a Montreal pedestrian graph and measure shelter-tag coverage."""
import osmnx as ox
import collections
import os

# Downtown Montreal core, covering the RÉSO underground network area
# (McGill, Guy-Concordia, Lucien-L'Allier, Place-d'Armes, Bonaventure)
G = ox.graph_from_place(
    "Downtown Montreal, Quebec, Canada",
    network_type="walk",
    custom_filter='["highway"~"footway|path|pedestrian|steps|residential|tertiary|secondary|primary|living_street|service|cycleway"]',
)
print(f"nodes={len(G.nodes)} edges={len(G.edges)}")

# Inspect what shelter-relevant tags exist on edges
keys = collections.Counter()
for _, _, data in G.edges(data=True):
    for k in data.keys():
        keys[k] += 1
print("\nAll edge attribute keys:", dict(keys))

# Look for covered/indoor/shelter-like tags
interesting = [k for k in keys if any(s in k.lower() for s in ("cover", "indoor", "shelter", "tunnel", "roof", "canopy", "level"))]
print("\nShelter-relevant keys:", interesting)
for k in interesting:
    vals = collections.Counter()
    for _, _, d in G.edges(data=True):
        if k in d:
            vals[str(d[k])] += 1
    print(f"  {k}: {dict(vals.most_common(10))}")

# Check node tags too (entrances)
nkeys = collections.Counter()
for _, d in G.nodes(data=True):
    for k in d.keys():
        nkeys[k] += 1
ninteresting = [k for k in nkeys if any(s in k.lower() for s in ("entrance", "level", "indoor", "ref", "name"))]
print("\nNode shelter-relevant keys:", ninteresting)
for k in ninteresting:
    vals = collections.Counter()
    for _, d in G.nodes(data=True):
        if k in d:
            vals[str(d[k])[:40]] += 1
    print(f"  {k}: {dict(vals.most_common(10))}")

# Save graph for later use
os.makedirs("data", exist_ok=True)
ox.save_graphml(G, "data/montreal_walk.graphml")
print("\nsaved data/montreal_walk.graphml")
