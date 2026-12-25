"""Makes the map on the touchscreen (src/map.js) from OpenStreetMap data.

  uv run --with shapely python tools/map.py "Amsterdam Centraal" 52.3784 4.9000 3.0

The name, the latitude and longitude of the marker and how many kilometres wide the map is. Keep it between 2 and 6 km: a wider map of a city
gets very big. The answers of the server are kept in tools/osm, so a second run with the same place does not ask again.
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

from shapely.geometry import LineString, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
W, H = 1380, 1560  # the grid the lines are on; the map on the screen is 436 by 390
KIND = {"motorway": "motorway", "trunk": "motorway", "motorway_link": "main", "trunk_link": "main", "primary": "main",
        "secondary": "main", "tertiary": "middle"}
ROADS = ('(way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)(_link)?$"][!area];'
         'way[railway=rail][!service];);out geom;')
AREAS = ('(way[natural~"^(water|wood)$"];relation[natural=water];way[landuse~"^(forest|recreation_ground|cemetery|industrial)$"];'
         'way[leisure~"^(park|golf_course|nature_reserve)$"];relation[leisure=park];);out geom;')


def ask(what, query, bounds):
    path = os.path.join(HERE, "osm", f"{what}_{'_'.join(f'{x:.4f}' for x in bounds)}.json")
    if not os.path.exists(path):
        data = urllib.parse.urlencode({"data": f"[out:json][timeout:25][bbox:{','.join(f'{x:.5f}' for x in bounds)}];{query}"}).encode()
        for attempt in range(6):  # the free servers are often busy
            try:
                request = urllib.request.Request(SERVERS[attempt % 2], data, {"User-Agent": "tesla-3d-card-map/1.0"})
                answer = json.load(urllib.request.urlopen(request, timeout=40))
                break
            except OSError as e:
                print(f"{what}: {e}, trying again")
                time.sleep(4)
        else:
            sys.exit("the OpenStreetMap servers are too busy, try again later")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            json.dump(answer, f)
    with open(path) as f:
        return json.load(f)["elements"]


def main(name, lat, lon, wide):
    half_x = wide / 2 / (111.32 * math.cos(math.radians(lat)))
    half_y = wide * 390 / 436 / 2 / 111.32
    s, w, n, e = bounds = (lat - half_y, lon - half_x, lat + half_y, lon + half_x)
    frame = box(-20, -20, W + 20, H + 20)

    def points(geometry):
        return [((p["lon"] - w) / (e - w) * W, (n - p["lat"]) / (n - s) * H) for p in geometry if p]

    roads, areas = {}, {}
    for x in ask("roads", ROADS, bounds):
        kind = "rail" if "railway" in x["tags"] else KIND.get(x["tags"]["highway"], "small")
        roads.setdefault(kind, []).append(LineString(points(x["geometry"])))
    for x in ask("areas", AREAS, bounds):
        t = x["tags"]
        kind = "water" if t.get("natural") == "water" else "industry" if t.get("landuse") == "industrial" else "green"
        if x["type"] == "relation":
            def rings(role):
                lines = [LineString(points(m["geometry"])) for m in x["members"] if m["role"] == role and len(m.get("geometry") or []) > 1]
                return list(polygonize(unary_union(lines))) if lines else []
            outer, inner = rings("outer"), rings("inner")
            if outer:
                areas.setdefault(kind, []).append(unary_union(outer).difference(unary_union(inner)) if inner else unary_union(outer))
        elif x["geometry"][0] == x["geometry"][-1] and len(x["geometry"]) > 3:
            areas.setdefault(kind, []).append(Polygon(points(x["geometry"])).buffer(0))

    def flat(line):
        return [round(v) for c in line for v in c[:2]]

    def parts(g):
        return list(getattr(g, "geoms", [g]))

    def merged(lines):
        g = unary_union(lines).intersection(frame)
        return parts(linemerge(g) if g.geom_type == "MultiLineString" else g)

    out = {"name": name, "roads": {}, "areas": {}}
    for kind, lines in roads.items():
        out["roads"][kind] = [flat(line.simplify(2.5).coords) for line in merged(lines) if line.geom_type == "LineString" and line.length > 14]
    for kind, shapes in areas.items():
        g = unary_union(shapes).buffer(1).intersection(frame).simplify(2.5)
        out["areas"][kind] = [[flat(r.coords) for r in (p.exterior, *p.interiors)] for p in parts(g) if p.geom_type == "Polygon" and p.area > 250]
    text = ("// Made by tools/map.py from OpenStreetMap data. © OpenStreetMap contributors, openstreetmap.org/copyright (ODbL).\n"
            f"// Every line is x, y, x, y, … on a map of {W} by {H}. The marker is in the middle.\n"
            f"export default {json.dumps(out, ensure_ascii=False, separators=(',', ':'))};\n")
    with open(os.path.join(HERE, "..", "src", "map.js"), "w") as f:
        f.write(text)
    print("src/map.js", len(text), "bytes", {k: len(v) for k, v in out["roads"].items()}, {k: len(v) for k, v in out["areas"].items()})


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(sys.argv[1], *map(float, sys.argv[2:]))
