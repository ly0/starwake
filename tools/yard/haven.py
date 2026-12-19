"""Verify the numeric reference and generate the two flight gauges.

Example: python3 -B tools/yard/haven.py --check
         python3 -B tools/yard/haven.py --check --verify-source

The exterior designs use 13 regional and five smaller reference radii from the CCP export.
Our exterior mesh, common loading collar and its dimensions are local.
The data radius is not an undock distance or a docking permission.
"""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import subprocess
from urllib.request import urlopen
import gzip
from satellites import satellite_layout, PROFILES
from districts import GAUGES, districts

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DATA = json.loads((HERE / "haven.json").read_text())
RELEASE = "20261217T111834Z"
BASE = f"https://sde.evetech.net/tranquility/{RELEASE}/"

# Local engineering dimensions, metres. The lead point sits 700 metres
# outside the first ring. The throat is inside the reference sphere even
# on the smallest terminal. Short-stay traffic uses separate side piers.
GAUGE = dict(bore=6400, depth=8200, setback=1350, lead=700, margin=250)


def rows(key):
    with urlopen(BASE + key, timeout=180) as raw:
        if raw.geturl() != BASE + key and not raw.geturl().startswith("https://sde.evetech.net/blobs/"):
            raise ValueError("Unexpected data origin")
        fp = gzip.GzipFile(fileobj=raw) if raw.headers.get("Content-Encoding") == "gzip" else raw
        yield from fp


def verify():
    release = json.loads(b"".join(rows("")))
    assert release["release"] == DATA["release"] and release["buildNumber"] == DATA["build"]
    assert {k: release["tables"][k]["version"] for k in DATA["versions"]} == DATA["versions"]
    sites, operations = Counter(), defaultdict(Counter)
    for record in (json.loads(v) for v in rows("npcStations.jsonl")):
        sites[record["typeID"]] += 1
        operations[record["operationID"]][record["typeID"]] += 1
    for office, _, sample, total in PROFILES:
        operation = {6: 32, 2: 8, 3: 24, 4: 26}[office]
        group = operations[operation]
        assert sum(group.values()) == total, (office, group, total)
        for type_id, count in sample:
            assert group[type_id] == count, (office, type_id, count, group)
    print("PASS station populations for all four satellite services")
    wanted = set(sites) | {k for k, _ in DATA["vessels"]}
    wanted.update(t for t, _, _ in DATA["facilities"])
    attribute = json.loads(b"".join(rows("dogmaAttributes/552.json")))
    assert attribute["name"] == "signatureRadius" and attribute["attributeID"] == 552
    groups = defaultdict(list)
    sizes = {}
    for raw in rows("types.jsonl"):
        v = json.loads(raw)
        k = v["typeID"]
        if v.get("published") and v.get("radius"):
            groups[v["groupID"]].append(v["radius"])
        if k in wanted:
            if k in sites:
                assert v["groupID"] == 15
            sizes[k] = v["radius"]
    assert [[k, sizes[k], sites[k]] for k in sorted(sites)] == DATA["stations"]
    assert [[k, sizes[k]] for k, _ in DATA["vessels"]] == DATA["vessels"]
    for kind, radius, signature in DATA["facilities"]:
        assert sizes[kind] == radius, kind
        record = json.loads(b"".join(rows(f"typeDogma/{kind}.json")))
        assert record["typeID"] == kind
        values = [entry["value"] for entry in record["dogmaAttributes"] if entry["attributeID"] == 552]
        assert values == [signature], (kind, values)
    for family, group_ids, count, low, high in DATA["categories"]:
        population = [r for i in group_ids for r in groups[i]]
        assert (len(population), min(population), max(population)) == (count, low, high), family
    print("PASS type and station records", release["release"], len(sites), sum(sites.values()))
    print("PASS 14 geometry and signal pairs and", len(DATA["categories"]), "vessel groups")


def generate(check):
    assert DATA["release"] == RELEASE and DATA["build"] == 3857798
    lookup = {k: r for k, r, n in DATA["stations"]}
    assert len(lookup) == 44 and sum(n for k, r, n in DATA["stations"]) == 5211
    assert min(lookup.values()) == 13887 and max(lookup.values()) == 100000
    ids = DATA["profiles"]
    assert len(set(ids)) == 13 and ids[5] == 2500 and lookup[ids[5]] == 33481
    chart = json.loads((ROOT / "internal/sim/galaxy.json").read_text())
    sectors = json.loads((ROOT / "internal/sim/catalog.json").read_text())["sectors"]
    compact, parents, layout = satellite_layout(chart)
    variants = districts(chart, sectors, layout)
    families = list(range(len(ids))) + parents + GAUGES
    types = ids + compact + [ids[k] for k in GAUGES]
    radii = [lookup[k] for k in types]
    # Elevation of each local outbound lane above the orbital plane, in
    # degrees. The beacon bearing sets the azimuth at each installation.
    pitches = [0, -6, 8, 12, -8, 0, -3, 0, 6, -4, 9, -10, 0, 3, -5, 0, 9, -9, 4, -8, 0, 6, 2, -5, 11]
    assert len(pitches) == len(radii) and max(map(abs, pitches)) <= 15
    # One byte per system, one bit per satellite design. No position or
    # live market data is stored in the catalogue.
    def array(values):
        return "[\n" + "".join(
            "  " + ",".join(map(str, values[j:j+64])) + ",\n" for j in range(0, len(values), 64)
        ) + "]"
    flags = array(layout)
    sites = DATA["facilities"]
    assert len(sites) == len({k for k, _, _ in sites}) == 14
    yard_radii = [radius for _, radius, _ in sites]
    # The existing radius item stat comes from dogma 552 (signal). Retain it on the wire.
    # Use the type record for geometry. Indices correspond to local articles 5332 to 5345.
    inventory = json.loads((ROOT / "internal/sim/territory.json").read_text())["articles"]
    signatures = {r["id"]: r["stats"]["radius"] for r in inventory if 5332 <= r["id"] <= 5345}
    assert [signatures[i] for i in range(5332, 5346)] == [value for _, _, value in sites]
    banner = "// Generated by tools/yard/haven.py. Local dimensions in metres.\n"
    js = banner + "export const stationRadii = Object.freeze(" + json.dumps(radii) + ")\n"
    js += "export const stationTypes = Object.freeze(" + json.dumps(types) + ")\n"
    js += "export const stationFamilies = Object.freeze(" + json.dumps(families) + ")\n"
    js += "export const stationElevations = Object.freeze(" + json.dumps(pitches) + ")\n"
    js += "export const compactSites = Object.freeze(" + flags + ")\n"
    js += "export const stationDistricts = Object.freeze(" + array(variants) + ")\n"
    js += "export const installationRadii = Object.freeze(" + json.dumps(yard_radii) + ")\n"
    js += "export const installationRadius = (variant) => installationRadii[variant - 5332] || 0\n"
    js += "export const serviceBay = Object.freeze({\n"
    js += "".join(f"  {name}: {value},\n" for name, value in GAUGE.items()) + "})\n"
    go = banner + "package sim\n\nvar stationRadii = [...]int{" + ", ".join(map(str, radii)) + "}\n"
    go += "var stationElevations = [...]int{" + ", ".join(map(str, pitches)) + "}\n"
    go += "var compactSites = [...]uint8{" + flags[1:-1] + "}\n"
    go += "var stationDistricts = [...]uint8{" + array(variants)[1:-1] + "}\n"
    go += "var installationRadii = [14]int{" + ", ".join(map(str, yard_radii)) + "}\n"
    go += "const (\n" + "".join(f"station{name.title()}M = {v}\n" for name, v in GAUGE.items()) + ")\n"
    go = subprocess.run(["gofmt"], text=True, input=go, capture_output=True, check=True).stdout
    for out, text in [(ROOT / "web/stationgauge.js", js), (ROOT / "internal/sim/station_gauge.go", go)]:
        if check:
            assert out.read_text() == text, f"Regenerate {out.name}"
        else:
            out.write_text(text)
    print("PASS", len(radii), "station profiles", min(radii), "to", max(radii), "m")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify-source", action="store_true")
    args = parser.parse_args()
    if args.verify_source:
        verify()
    generate(args.check)

