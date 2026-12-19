"""Compute summary statistics from an unpacked public SDE JSONL directory.

This optional research utility is separate from the game and its build.
It neither writes coordinates nor feeds any input to the chart compiler.
See docs/scale.md for release, units and population definitions.
"""

import argparse
from collections import defaultdict
from itertools import combinations, product
import json
from math import dist
from pathlib import Path
from statistics import median

AU = 149_597_870_700  # m
LY = 9_460_730_472_580_800  # m


def position(row):
    return tuple(row["position"][k] for k in "xyz")


def measure(folder):
    def rows(name):
        with (folder / (name + ".jsonl")).open(encoding="utf-8") as source:
            for raw in source:
                row = json.loads(raw)
                if 30_000_000 <= row.get("solarSystemID", 30_000_000) < 31_000_000:
                    yield row

    systems = {r["solarSystemID"]: r for r in rows("mapSolarSystems") if r["stargateIDs"]}
    bodies = {}
    stats = defaultdict(list)
    neighbours = defaultdict(list)
    planets, gates, ports = (defaultdict(list) for _ in range(3))
    for name, key in (("mapPlanets", "planetID"), ("mapMoons", "moonID")):
        for row in rows(name):
            sid = row["solarSystemID"]
            if sid in systems:
                kind = "planet" if key == "planetID" else "moon"
                bodies[row[key]] = (kind, position(row), row["radius"] / 1000)
                if kind == "planet":
                    planets[sid].append(position(row))
                elif row["orbitID"] in bodies:
                    _, center, _ = bodies[row["orbitID"]]
                    stats["moon to planet km"].append(dist(center, position(row)) / 1000)
    for row in rows("npcStations"):
        sid = row["solarSystemID"]
        if sid not in systems:
            continue
        point = position(row)
        ports[sid].append(point)
        if row["orbitID"] in bodies:
            kind, center, radius = bodies[row["orbitID"]]
            neighbours[(sid, row["orbitID"], kind)].append(point)
            km = dist(point, center) / 1000
            stats["station to parent km"].append(km)
            stats[f"station to {kind} km"].append(km)
            stats[f"station above {kind} km"].append(km - radius)
            stats[f"parent {kind} radius km"].append(radius)
            stats[f"station {kind} range in radii"].append(km / radius)

    for (_, _, kind), hosts in neighbours.items():
        for a, b in combinations(hosts, 2):
            stats[f"station shared {kind} km"].append(dist(a, b) / 1000)
    for row in rows("mapStargates"):
        sid = row["solarSystemID"]
        if sid not in systems:
            continue
        gates[sid].append(position(row))
        target = row["destination"]["solarSystemID"]
        if target not in systems:
            continue
        a, b = systems[sid], systems[target]
        kind = "regional"
        if a["constellationID"] == b["constellationID"]:
            kind = "internal"
        elif a["regionID"] != b["regionID"]:
            kind = "external"
        # Each endpoint has its own environment. Count both sides for
        # local comparisons, then count the stellar connection only once.
        point = position(row)
        if planets[sid]:
            stats[f"gate {kind} to planet km"].append(
                min(dist(point, q) for q in planets[sid]) / 1000
            )
        if ports[sid]:
            stats[f"gate {kind} to station AU"].append(
                min(dist(point, q) for q in ports[sid]) / AU
            )
        if target > sid:
            stats[f"linked stars {kind} ly"].append(dist(position(a), position(b)) / LY)

    for sid in systems:
        p, g, s = planets[sid], gates[sid], ports[sid]
        radii = [dist(a, (0, 0, 0)) / AU for a in p]
        if radii:
            stats["inner planet AU"].append(min(radii))
            stats["outer planet AU"].append(max(radii))
        for a, b in combinations(p, 2):
            stats["planet pairs AU"].append(dist(a, b) / AU)
        for a, b in combinations(s, 2):
            stats["station pairs AU"].append(dist(a, b) / AU)
        if len(s) > 1:
            for i, a in enumerate(s):
                stats["station to nearest station AU"].append(
                    min(dist(a, b) for j, b in enumerate(s) if i != j) / AU
                )
        for a, b in combinations(g, 2):
            stats["gate pairs AU"].append(dist(a, b) / AU)
        for a in g:
            stats["gate to star AU"].append(dist(a, (0, 0, 0)) / AU)
            if p:
                stats["gate to nearest planet km"].append(min(dist(a, b) for b in p) / 1000)
            if s:
                stats["gate to nearest station AU"].append(min(dist(a, b) for b in s) / AU)
        for a in s:
            stats["station to nearest gate AU"].append(min(dist(a, b) for b in g) / AU)
        for a, b in product(s, g):
            stats["station gate pairs AU"].append(dist(a, b) / AU)
    for group in rows("mapConstellations"):
        stars = [position(systems[i]) for i in group["solarSystemIDs"] if i in systems]
        if len(stars) > 1:
            span = max(dist(a, b) for a, b in combinations(stars, 2))
            stats["constellation spread ly"].append(span / LY)
    return stats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="path to the six .jsonl tables")
    data = measure(parser.parse_args().folder)
    print("metric\tn\tmin\tmedian\tmax")
    for name, values in sorted(data.items()):
        print(name, len(values), f"{min(values):.9g}", f"{median(values):.9g}",
              f"{max(values):.9g}", sep="\t")

