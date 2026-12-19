"""Compare gate populations, without transferring any reference positions.

Run from the project directory. The optional --sde argument points to
public JSONL tables. All read-only aggregates use the same function and
thresholds of one million km and 0.01 AU. No coordinates are exported.
"""
import argparse
import json
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from math import asin, degrees, dist
from pathlib import Path
from statistics import median

AU_KM = 149_597_870.7
NEAR_KM = AU_KM * 0.01


@dataclass
class System:
    region: int
    group: int
    planets: list = field(default_factory=list)
    ends: list = field(default_factory=list)
    stations: list = field(default_factory=list)


def native(path):
    def point(w):
        return w[0], w[1], w[6]

    systems = {}
    for s in json.loads(path.read_text(encoding="utf-8"))["stars"]:
        a = systems[s["id"]] = System(s["region"], s["group"])
        a.planets = [(p[:3], p[3]) for p in s["bodies"][:s["planets"]]]
        a.ends = [(point(s["ways"][i]), j) for i, j in zip(s["gates"], s["links"])]
        a.stations = [point(w) for w in s["ways"] if w[5]]
    return systems


def reference(folder):
    def rows(table):
        with (folder / (table + ".jsonl")).open(encoding="utf-8") as source:
            for line in source:
                row = json.loads(line)
                sid = row["solarSystemID"]
                if 30_000_000 <= sid < 31_000_000:
                    yield sid, row

    def point(r):
        return tuple(r["position"][k] / 1000 for k in "xyz")

    systems = {i: System(r["regionID"], r["constellationID"])
               for i, r in rows("mapSolarSystems") if r["stargateIDs"]}
    for i, r in rows("mapPlanets"):
        if i in systems:
            systems[i].planets.append((point(r), r["radius"] / 1000))
    for i, r in rows("mapStargates"):
        if i in systems:
            systems[i].ends.append((point(r), r["destination"]["solarSystemID"]))
    for i, r in rows("npcStations"):
        if i in systems:
            systems[i].stations.append(point(r))
    return systems


def summarize(systems):
    total, near, inner = Counter(), Counter(), Counter()
    centre = defaultdict(list)
    excluded = same = occupied = 0
    values = defaultdict(list)
    for a in systems.values():
        for i, (point, dest) in enumerate(a.ends):
            b = systems.get(dest)
            if b is None or not a.planets:
                excluded += 1
                continue
            group = ("different region" if b.region != a.region else
                     "different constellation, same region" if b.group != a.group else
                     "same constellation")
            at, radius = min(a.planets, key=lambda p: dist(p[0], point))
            d = dist(at, point)
            total[group] += 1
            centre[group].append(d)
            if d < 1_000_000:
                inner[group] += 1
            if d > NEAR_KM:
                continue
            near[group] += 1
            values["near, centre km"].append(d)
            values["near, surface km"].append(d - radius)
            values["near, planet radii"].append(d / radius)
            values["near, angular diameter deg"].append(degrees(2 * asin(min(1, radius / d))))
            same += any(i != j and dist(at, q) <= NEAR_KM
                        for j, (q, _) in enumerate(a.ends))
            occupied += any(dist(at, q) <= NEAR_KM for q in a.stations)

    count = sum(near.values())
    print("excluded endpoints without a planet or destination", excluded, sep="\t")
    print("population\tcount\tbase\tpercent")
    def row(label, n, size):
        print(label, n, size, f"{100*n/size:.2f}" if size else "—", sep="\t")
    for group in sorted(total):
        row("closer than 1 million km, " + group, inner[group], total[group])
        row("near, " + group, near[group], total[group])
    row("near, all", count, sum(total.values()))
    row("second gate near same planet", same, count)
    row("station near same planet", occupied, count)
    print("population\tmedian")
    for group in sorted(centre):
        print("all, centre km, " + group, f"{median(centre[group]):.6f}", sep="\t")
    for label, data in values.items():
        print(label, f"{median(data):.6f}", sep="\t")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sde", type=Path)
    parser.add_argument("--catalog", type=Path, default=Path("internal/sim/galaxy.json"))
    args = parser.parse_args()
    if args.sde:
        print("reference")
        summarize(reference(args.sde))
    print("starwake")
    summarize(native(args.catalog))

