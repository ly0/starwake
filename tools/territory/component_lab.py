"""Machine components and installable service modules for Starwake.

Only numeric measurements are retained from a local SDE export. The
compact table can be verified against build 3857798 without a network.
"""

import argparse
import json
from pathlib import Path

import gantry
import keels
import tooling

DATA = Path(__file__).with_suffix(".json")
# Indexed by the installed assembly, including the three integrated
# relay services, for which there is no separate production order.
MACHINES = [
    47368,
    47366,
    47364,
    35941,
    35947,
    35945,
    47334,
    35949,
    47351,
    35943,
    47338,
    35940,
    46577,
    35944,
    47073,
    47072,
    47071,
    47074,
    47070,
    47069,
    47344,
    35963,
    47348,
    37532,
    47353,
    47352,
    47332,
    47330,
    35925,
    35924,
    46575,
    47358,
    47356,
    47347,
    35965,
    47327,
    35926,
    47362,
    47360,
    47342,
    47340,
    35959,
    35962,
    47298,
    35922,
    47325,
    35923,
    47323,
    35921,
    35928,
    45537,
    35914,
    35912,
    35894,
    45009,
    35877,
    35892,
    35878,
    35886,
    35891,
    45550,
    35913,
    45538,
    35899,
    45539,
    35881,
]

INTEGRATED = {35912, 35913, 35914}
GEAR = {value: n for n, value in enumerate(MACHINES, 5350)}
PARTS = [*range(11530, 11546), *range(11547, 11559), *range(11688, 11696)]
SALVAGE = [41266, 41267, 41268, 41269, 41302, 41303, 41310, 41311, 41312]
LOCAL = {item: n for n, item in enumerate([*PARTS, *SALVAGE, 12243], 8419)}
SKILLS = (
    gantry.SKILLS
    | tooling.SKILLS
    | {11441: 132, 11442: 133, 11443: 134, 11452: 141, 11529: 145}
)

# Starwake's designation and maker lines. The four products in each
# family have independently authored fittings and workshop renders.
FAMILIES = [
    ("impeller", ["紫焰喷管", "静电栅喷管", "束流喷管", "脉冲磁喷管"]),
    ("array", ["重力感应阵", "磁矩感应阵", "光距感应阵", "回波感应阵"]),
    ("die", ["微机械运算片", "微电极运算片", "纠缠运算片", "光栅运算片"]),
    ("skin", ["灰钢装甲板", "钨系装甲板", "钛系装甲板", "澄晶装甲板"]),
    ("core", ["轻核热芯", "重核热芯", "反荷热芯", "引力阱热芯"]),
    ("bank", ["液态电容组", "标量电容组", "振荡电容组", "四维电容组"]),
    ("screen", ["偏折盾极", "脉冲盾极", "线阵盾极", "恒流盾极"]),
    ("barrel", ["束粒加速管", "聚光透镜组", "超导炮轨", "聚变点火针"]),
    ("oscillator", ["核脉冲振源", "重力振源", "电磁振源", "等离子振源"]),
]


# Rank, technology and scope are distinct properties.
def grade(n):
    if n in (5362, 5380, 5410):
        return 4
    if n in (5376, 5377, 5385, 5393, 5395, 5397):
        return 2
    if n in (5378, 5379, 5386, 5394, 5396, 5398):
        return 1
    return 0


def source(root):
    def read(table):
        with (root / (table + ".jsonl")).open("rb") as stream:
            for row in stream:
                yield json.loads(row)

    published = set()
    volume = {}
    for v in read("types"):
        n = v["typeID"]
        if v.get("published"):
            published.add(n)
        if n in LOCAL:
            volume[LOCAL[n]] = round(1000 * v["volume"])
    assert len(volume) == len(LOCAL) == 46
    # Planetary recipes use the same operating sequence as the gantry.
    stages = {}
    for row in read("planetSchematics"):
        (end,) = [i for i in row["types"] if not i["isInput"]]
        stages[end["typeID"]] = end["quantity"]
    planets = {
        p: 6949 + j
        for j, p in enumerate(
            i for c in (20, 5, 3, 1) for i in sorted(stages) if stages[i] == c
        )
    }
    assert len(planets) == 68
    pieces = {
        key: n
        for n, (key, _, _) in enumerate(
            json.loads(keels.SOURCE.read_text())["pieces"], 7390
        )
    }
    links = gantry.feedstock() | tooling.TOOLS | planets | pieces | LOCAL | GEAR
    wants = set(PARTS) | (set(GEAR) - INTEGRATED)
    found = {}
    for row in read("blueprints"):
        act = row["activities"].get("manufacturing")
        if not act or row["blueprintTypeID"] not in published:
            continue
        for out in act.get("products", []):
            n = out["typeID"]
            assert n not in INTEGRATED
            if n not in wants:
                continue
            assert n in published and n not in found
            inputs = sorted(
                [links[r["typeID"]], r["quantity"]] for r in act["materials"]
            )
            subjects = sorted([SKILLS[r["typeID"]], r["level"]] for r in act["skills"])
            assert len(dict(inputs)) == len(inputs)
            found[n] = [
                links[n],
                act["time"],
                out["quantity"],
                row["maxProductionLimit"],
                inputs,
                subjects,
            ]
    assert set(found) == wants and len(wants) == 99
    return {
        "volume": [volume[i] for i in sorted(volume)],
        "bills": sorted(found.values()),
    }


def install(offer, goods):
    data = json.loads(DATA.read_bytes())

    def add(n, label, role, price, merchant=False):
        assert n == offer(
            label,
            "partsShop",
            role,
            price,
            data["volume"][n - 8419],
            tier=1 if merchant else 2,
            npc=merchant,
        )
        goods[-1]["art"] = n

    for i, (role, series) in enumerate(FAMILIES):
        for j, label in enumerate(series):
            n = 8419 + i * 4 + j
            add(n, label, role, (740, 800, 628, 580, 1510, 961, 993, 1040, 943)[i])
            goods[-1]["process"] = "advancedPart"
    for i, kind in enumerate(["嵌装", "耐久", "长程"]):
        for j, part in enumerate(["芯片", "复材", "导缆"]):
            n = 8455 + i * 3 + j
            add(n, kind + " · 回收" + part, "recovered", 430)
            goods[-1]["stats"] = {"sort": i + 1, "braid": j + 1}
    add(8464, "科研研修合同", "faculty", 5200, True)
    for k, *fields in data["bills"]:
        row = goods[k - 5000]
        assert row["id"] == k
        if grade(k):
            row["tier"] = grade(k)
        tooling.assign(row, *fields)
        row["fabrication"]["service"] = "forge"
    for n in INTEGRATED:
        row = goods[GEAR[n] - 5000]
        assert row["branch"] == "service" and "fabrication" not in row


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    actions = parser.add_mutually_exclusive_group(required=True)
    actions.add_argument("--verify", type=Path)
    actions.add_argument("--generate", type=Path)
    args = parser.parse_args()
    data = source(args.generate or args.verify)
    raw = json.dumps(data, separators=(",", ":")) + "\n"
    if args.generate:
        DATA.write_text(raw)
    else:
        assert raw == DATA.read_text()
    print(len(data["volume"]), "parts", len(data["bills"]), "bills")
