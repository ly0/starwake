"""Civic shipyards: structural sections, inhabited decks and fuel grades.

Only compact numeric bills are retained. Regenerate or verify using the
published JSONL files for build 3857798 in the supplied directory.
"""

import argparse
import json
from pathlib import Path

from tooling import assign

DATA = Path(__file__).with_suffix(".json")
PLATFORMS = {
    35832: 5332,
    35833: 5333,
    35834: 5334,
    40340: 5340,
    35825: 5341,
    35826: 5342,
    35827: 5343,
    35835: 5344,
    35836: 5345,
    37534: 5346,
    35840: 5347,
    81826: 5348,
    35841: 5349,
}
DECKS = [
    (21947, "承力龙骨段"),
    (21949, "联排机库段"),
    (21951, "恒温仓储段"),
    (21953, "实验室段"),
    (21955, "长线装配段"),
    (21957, "维修浮坞段"),
    (21959, "熔炼厂段"),
    (21961, "主航道船闸段"),
    (21963, "市场清算段"),
    (21965, "医疗舱段"),
    (21967, "行政塔段"),
    (21969, "调度中枢段"),
    (36956, "远场感应基阵"),
    (36957, "引航加速环"),
    (36958, "航道播报段"),
    (49720, "跃桥耦合段"),
]
STORES = [
    (33017, "停用的内港通行卡", "oldPass", 3500000),
    (33019, "旧港领航员的黑匣", "flightLog", 16000000),
    (3715, "冷藏轮班餐", "rations", 42),
    (42, "霜花果酿", "cask", 108),
    (3647, "穹幕光影带", "tape", 80),
    (3810, "港区守备聘书", "guards", 1800),
    (13267, "舱务班组聘书", "workers", 960),
    (9844, "卫队勤务箱", "gear", 352),
    (27274, "沉井校准轮", "flywheel", 1650000),
    (30252, "热电促剂", "catalyst", 740),
]
LINES = [(4246, "赤氢"), (4247, "灰氦"), (4312, "天氧"), (4051, "蓝氮")]
PARTS = {n: 8388 + i for i, (n, *_) in enumerate(DECKS + STORES + LINES)}
DRAWINGS = {**PLATFORMS, **{n: PARTS[n] for n, _ in DECKS + LINES}, 33017: 8404}
SKILLS = {3380: 77, 3400: 293}


# Moon refinery inventory follows the output table of the twenty base ores.
MOON_SALTS = dict(
    zip(
        [*range(16633, 16645), *range(16646, 16654)],
        [7176, 7137, *range(7177, 7195)],
        strict=True,
    )
)


def feedstock():
    return {
        **PARTS,
        **{34 + i: 7138 + i for i in range(7)},
        11399: 7145,
        16272: 7687,
        16273: 7688,
        16275: 7689,
        81920: 7175,
        33577: 8385,
        47975: 7414,
        48112: 7415,
        17889: 7112,
        16274: 7113,
        17887: 7114,
        17888: 7115,
        **MOON_SALTS,
    }


def source(root):
    def read(table):
        with (root / (table + ".jsonl")).open("rb") as fd:
            for x in fd:
                yield json.loads(x)

    published = set()
    volumes = {}
    for x in read("types"):
        n = x["typeID"]
        if x.get("published"):
            published.add(n)
        if n in PARTS:
            volumes[PARTS[n]] = round(1000 * x["volume"])
    assert len(volumes) == 30
    # Plant output order is by production stage, then ascending resource key.
    outputs = {}
    for recipe in read("planetSchematics"):
        (end,) = [v for v in recipe["types"] if not v["isInput"]]
        outputs[end["typeID"]] = (
            recipe["cycleTime"],
            end["quantity"],
            {v["typeID"]: v["quantity"] for v in recipe["types"] if v["isInput"]},
        )
    ores = sorted(set().union(*(set(v[2]) for v in outputs.values())) - set(outputs))
    stages = ores + [
        i for u in (20, 5, 3, 1) for i in sorted(outputs) if outputs[i][1] == u
    ]
    assert len(ores) == 15 and len(stages) == 83
    items = feedstock() | {i: 6934 + j for j, i in enumerate(stages)}
    catalog = json.loads((DATA.parents[2] / "internal/sim/territory.json").read_bytes())
    for n, plan in zip(stages[15:], catalog["recipes"], strict=True):
        seconds, units, inputs = outputs[n]
        assert (seconds, units, items[n]) == (
            plan["seconds"],
            plan["units"],
            plan["item"],
        )
        assert {items[k]: v for k, v in inputs.items()} == dict(plan["need"])
    found = {}
    for row in read("blueprints"):
        spec = row["activities"].get("manufacturing")
        if row["blueprintTypeID"] not in published or not spec:
            continue
        for dest in spec.get("products", []):
            n = dest["typeID"]
            if n not in DRAWINGS:
                continue
            k = DRAWINGS[n]
            assert n in published and k not in found
            found[k] = [
                k,
                spec["time"],
                dest["quantity"],
                row["maxProductionLimit"],
                sorted([items[r["typeID"]], r["quantity"]] for r in spec["materials"]),
                sorted(
                    [SKILLS[r["typeID"]], r["level"]] for r in spec.get("skills", [])
                ),
            ]
    assert set(found) == set(DRAWINGS.values())
    (skill,) = [x for x in read("typeDogma") if x["typeID"] == 3400]
    q = {v["attributeID"]: v["value"] for v in skill["dogmaAttributes"]}
    assert [q[i] for i in (180, 181, 275, 182, 183, 184, 277, 278, 279)] == [
        165,
        166,
        16,
        3392,
        3380,
        11584,
        5,
        5,
        5,
    ]
    # Some naval variants share a chassis. The fuel and hourly burn
    # must be unambiguous even when more than one hull matches.
    cores = {}
    for entry in read("controlTowerResources"):
        if entry["typeID"] not in published:
            continue
        for resource in entry["resources"]:
            grade = resource["resourceTypeID"]
            if grade in dict(LINES):
                cores[entry["typeID"]] = (PARTS[grade], resource["quantity"])
    matches = {}
    for tower in read("typeDogma"):
        if tower["typeID"] not in cores:
            continue
        fuel, burn = cores[tower["typeID"]]
        stats = {v["attributeID"]: v["value"] for v in tower["dogmaAttributes"]}
        code = tuple(stats.get(i) for i in (48, 11, 263)) + (burn,)
        matches.setdefault(code, set()).add(fuel)
    towers = []
    for item in catalog["articles"]:
        if item["role"] != "tower":
            continue
        spec = item["stats"]
        (fuel,) = matches[tuple(spec[k] for k in ("cpu", "mw", "shield", "fuel"))]
        towers.append([item["id"], fuel])
    assert len(towers) == 42
    return {
        "towers": towers,
        "bills": [found[k] for k in sorted(found)],
        "volume": [volumes[k] for k in sorted(volumes)],
    }


def install(offer, courses, goods):
    source = json.loads(DATA.read_bytes())
    assert len(goods) == 3388
    for key, grade in source["towers"]:
        tower = goods[key - 5000]
        assert tower["role"] == "tower"
        tower["stats"]["block"] = grade

    def product(n, name, kind, price, dealer=False, tier=1):
        key = PARTS[n]
        assert key == offer(
            name,
            "districtParts",
            kind,
            price,
            source["volume"][key - 8388],
            npc=dealer,
            tier=tier,
        )
        goods[-1]["art"] = key

    for n, label in DECKS:
        product(n, "站体 · " + label, "section", 2950000 if n != 49720 else 6100000)
    for n, label, kind, cost in STORES:
        product(n, label, kind, cost, n not in (33017, 33019))
    for n, tag in LINES:
        product(n, tag + "燃料块", "cell", 148)
    baseline = [[3, 5], [76, 5], [77, 5]]
    book = offer(
        "教材 · 空港建造",
        "fab",
        "manual",
        360000,
        10,
        need=baseline,
        stats={"course": 293},
    )
    assert book == 8418 and len(courses) == 293
    goods[-1]["art"] = 7370
    courses.append(
        {
            "name": "空港建造",
            "factor": 16,
            "primary": 1,
            "secondary": 2,
            "need": baseline,
            "item": book,
        }
    )
    assert len(source["bills"]) == 34
    for key, seconds, units, limit, needs, skills in source["bills"]:
        row = goods[key - 5000]
        row["process"] = "structure"
        assign(row, seconds, units, limit, needs, skills)
        row["fabrication"]["service"] = (
            "drydock" if key in (5334, 5340, 5343) else "forge"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--verify", type=Path)
    mode.add_argument("--extract", type=Path)
    args = parser.parse_args()
    result = source(args.verify or args.extract)
    if args.extract:
        DATA.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    else:
        assert result == json.loads(DATA.read_bytes())
    print(len(result["bills"]), "bills and 68 planetary recipes checked")
