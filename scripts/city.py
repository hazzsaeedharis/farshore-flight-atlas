"""Pack NYC Open Data extracts into the static map. See README for inputs."""
import gzip
import json
import math
import sys
from pathlib import Path
from random import Random

from shapely import affinity, box, STRtree
from shapely.geometry import Polygon, LineString

source = Path(sys.argv[1])
rng = Random(42)
# Local tangent plane, flying east along 42nd St from the Hudson.
sin, cos = math.sin(math.radians(29)), math.cos(math.radians(29))


def project(point):
    east = (point[0] + 74.001037177161) * 84450
    north = (point[1] - 40.761976601337) * 111054
    return -sin * east - cos * north, -cos * east + sin * north - 120


def features(name):
    for entry in json.loads((source / (name + ".json")).read_text())["features"]:
        if entry["geometry"]:
            for paths in entry["geometry"]["coordinates"]:
                yield entry["properties"], paths


def polygon(paths):
    return Polygon(list(map(project, paths[0]))).buffer(0)


def parts(geom):
    if geom.is_empty:
        return
    if geom.geom_type == "Polygon":
        yield geom
    elif hasattr(geom, "geoms"):
        for sub in geom.geoms:
            yield from parts(sub)


def pack(out, value, poly, tolerance=1.6):
    for part in parts(poly.simplify(tolerance, preserve_topology=False)):
        if part.area < (3 if tolerance < 1 else 26):
            continue
        coords = [round(v) for xy in list(part.exterior.coords)[:-1] for v in xy]
        if len(coords) >= 6:
            out.append([value, *coords])


land, parks, roads, roofs = [], [], [], []
for info, paths in features("boroughs"):
    for p in parts(polygon(paths)):
        if p.area > 1500:
            pack(land, int(info["borocode"]), p, 5)
green = []
for info, paths in features("parks"):
    park = polygon(paths)
    if park.area > 1500:
        green.append(park)
        pack(parks, 1, park, 3)

# Carve major parks out of the lower-detail massing outside Manhattan.
tree = STRtree(green)
for info, paths in features("blocks"):
    if info["borocode"] == "1":
        continue
    block = polygon(paths)
    if not 1350 < block.area < 80000:
        continue
    block = block.simplify(4).buffer(-15, join_style="mitre")
    for idx in tree.query(block):
        block = block.difference(green[idx])
    for part in parts(block):
        if part.area > 170:
            pack(roofs, rng.randint(6, 12 if info["borocode"] == "5" else 22), part, 4)

for dataset in ["buildings", "outer"]:
    for info, paths in features(dataset):
        base = polygon(paths)
        if base.area < 30:
            continue
        height = max(4, round(float(info.get("height_roof") or 0) * .3048) or 12)
        # City data has one height per footprint. Approximate podiums and crowns.
        special = {
            "1015862": [(39, 1), (76, .8), (263, .52), (320, .38), (356, .28), (381, .19), (443, .045)],
            "1088469": [(62, 1), (190, .92), (308, .85), (411, .78), (417, .68), (435, .22), (541, .065)],
            "1036156": [(62, 1), (174, .74), (241, .56), (260, .47), (275, .36), (291, .23), (319, .11)],
        }.get(info["bin"])
        if special:
            for h, scale in special:
                p = base if scale == 1 else affinity.scale(base.minimum_rotated_rectangle, scale, scale)
                pack(roofs, h, p, .3)
        elif height > 95 and base.area > 1100:
            pack(roofs, round(height * .24), base)
            tower = max(parts(base), key=lambda p: p.area)
            pack(roofs, height, affinity.scale(tower, .75, .77))
        else:
            pack(roofs, height, base)

cross_town = LineString([(0, -120), (0, -2980)])
for info, path in features("roads"):
    if info.get("rw_type") not in ("1", "2", "3", "9") or len(path) < 2:
        continue
    if info.get("post_type") == "TUNL":
        continue
    line = LineString([project(c) for c in path]).simplify(3)
    if line.length < 6:
        continue
    width = 20 if info.get("post_type") in ("AVE", "BLVD","PKWY") else 12
    if info.get("rw_type") != "1":
        width = 9
    if line.distance(cross_town) < 4 and abs(line.coords[0][0] - line.coords[-1][0]) < 6:
        width = 22
    roads.append([width, *[round(v) for xy in line.coords for v in xy]])

for group in [land, parks, roads, roofs]:
    group.sort(key=lambda p: (p[1] // 256, p[2] // 256, p[1], p[2]))
assert len(land) > 40 and len(roofs) > 60000 and len(roads) > 90000
print([len(group) for group in [land, parks, roads, roofs]])
data = json.dumps([land, parks, roads, roofs], separators=(",", ":")).encode()
Path("src/nyc.bin").write_bytes(gzip.compress(data, compresslevel=7, mtime=0))
