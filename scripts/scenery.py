"""Pack park survey outlines and trees, and quantize Mint's CC0 Liberty mesh."""
import gzip
import json
import math
from pathlib import Path
import random
import struct
import sys
import numpy as np
from shapely import Point, Polygon, LineString, STRtree

source = Path(sys.argv[1])
sin, cos = math.sin(math.radians(29)), math.cos(math.radians(29))


def project(point):
    east = (point[0] + 74.001037177161) * 84450
    north = (point[1] - 40.761976601337) * 111054
    return -sin * east - cos * north, -cos * east + sin * north - 120


def features(file):
    return json.loads((source / file).read_text())["features"]


def pack():
    _, parks, roads, roofs = json.loads(gzip.decompress(Path("src/nyc.bin").read_bytes()))
    park = next(Polygon(list(zip(p[1::2], p[2::2]))) for p in parks
                if min(p[1::2]) < -5400 and max(p[1::2]) > -1500 and -2100 < p[2] < -1200)
    lakes = []
    avoid = []
    for f in features("hydro.json"):
        for rings in f["geometry"]["coordinates"]:
            water = Polygon([project(p) for p in rings[0]]).simplify(2)
            if water.area < 2200 or not park.contains(water.centroid):
                continue
            lakes.append([round(n) for xy in list(water.exterior.coords)[:-1] for n in xy])
            avoid.append(water.buffer(6))
    assert len(lakes) == 7
    for collection, shape in [(roads, LineString), (roofs, Polygon)]:
        for p in collection:
            if -5700 < p[1] < -1250 and -2220 < p[2] < -1020:
                avoid.append(shape(list(zip(p[1::2], p[2::2]))).buffer(6 + (p[0] / 2 if shape == LineString else 0)))
    # Great Lawn, Sheep Meadow, North Meadow and ball fields.
    from shapely.affinity import scale
    for x, z, a, b in [(-3310,-1610,169,128),(-2030,-1500,161,125),(-4635,-1540,154,134),(-1530,-1440,112,89)]:
        avoid.append(scale(Point(x,z).buffer(1),a,b))
    exclusion = STRtree(avoid)
    interior = park.buffer(-12)
    trees = []
    rng = random.Random(1858)
    def plant(x, z, h):
        p = Point(x,z)
        if interior.contains(p) and not len(exclusion.query(p, predicate="intersects")):
            trees.extend([round(x),round(z),h])
    # Forestry points cover very little of the interior. Fill the groves deterministically.
    for f in features("trees.json"):
        x,z = project(f["geometry"]["coordinates"])
        plant(x,z,min(22, 7+round(float(f["properties"].get("dbh") or 10)*.45)))
    for x in range(-5480, -1410, 13):
        for z in range(-2042, -1230, 13):
            density = .68 + .28 * math.sin(x*.022)*math.cos(z*.035)
            if rng.random() < density:
                plant(x+rng.uniform(-6,6),z+rng.uniform(-6,6),rng.randint(8,21))
    assert len(trees) > 9000
    print(len(trees)//3, "trees,", len(lakes), "water bodies")
    return [lakes, trees]


def liberty():
    # Coordinates in centimetres, with indexed triangles and normals rebuilt at load.
    buf = (source / "libmint.glb").read_bytes()
    end = 20 + struct.unpack_from("<I",buf,12)[0]
    doc = json.loads(buf[20:end])
    def read(i,n):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        dtype = {5126:"<f4",5123:"<u2",5125:"<u4"}[a["componentType"]]
        return np.frombuffer(buf,dtype=dtype,count=a["count"]*n,
            offset=end+8+v.get("byteOffset",0)+a.get("byteOffset",0)).reshape((-1,n))
    points, faces = read(0,3), read(3,1)
    points = (points-[0,points[:,1].min(),0])*8500/np.ptp(points[:,1])
    pos, index = np.unique(points.round().astype("<i2"),axis=0,return_inverse=True)
    assert len(pos)<65536 and len(faces)==19172*3
    return struct.pack("<H",len(pos))+pos.tobytes()+index.flatten()[faces].astype("<u2").tobytes()


Path("src/park.bin").write_bytes(gzip.compress(json.dumps(pack(),separators=(",",":")).encode(),mtime=0))
Path("src/liberty.bin").write_bytes(gzip.compress(liberty(),mtime=0))
