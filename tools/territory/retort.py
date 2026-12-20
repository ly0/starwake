"""Physical input and output balances for the three refinery services.

Generate using a local CCP SDE (3857798). The runtime takes only local
product numbers, skill thresholds, times and quantities. No network needed.
"""

import argparse
import json
from pathlib import Path

import dewglass
import gantry
import keels
import tooling

DATA = Path(__file__).with_suffix(".json")
COURSES = [
    (45748, "批量反应", 2, [[116, 3]]),
    (45749, "高级批量反应", 8, [[294, 5]]),
    (45750, "远程反应", 3, [[116, 4]]),
    (26224, "增效剂制造", 2, []),
]
START = [
    (41, "有机废液", 15),
    (3773, "酸洗原液", 61),
    (9850, "精馏醇", 130),
    (57443, "双轴分子接合器", 7400),
    (57445, "冷凝匣 · 双弧", 8100),
    (57446, "冷凝匣 · 蜂巢", 7650),
    (57447, "冷凝匣 · 长波", 7850),
    (57448, "冷凝匣 · 矩阵", 8550),
    (57452, "等相沉积导板", 19720),
]
INTERMEDIATE = dict(
    zip(
        [*range(16654, 16670), 17769, 17959, 17960, 33336, 33337, 57453, 57454, 57455],
        [
            "暮钛铬膜",
            "透镜合金",
            "青灰锻料",
            "迭层钨箔",
            "海硅双盐",
            "螺链碳聚物",
            "烧结瓷粉",
            "硫酸母液",
            "织金复料",
            "蓝霜合金",
            "日灼合金",
            "六方金属",
            "雾氟晶",
            "汞钕浆",
            "镧汞晶",
            "磁流介质",
            "凝相熔剂",
            "双光钒片",
            "灰虹锭",
            "星砾复材",
            "汞铱复材",
            "碳素丝",
            "富氧溶剂",
            "热凝树脂",
        ],
        strict=True,
    )
)
BLOOM = dict(
    zip(
        [*range(29659, 29665), *range(32821, 32830), 33338, 33339],
        [
            17769,
            16668,
            16667,
            17960,
            16669,
            16666,
            17959,
            16662,
            16664,
            16663,
            16665,
            16657,
            16654,
            16656,
            16655,
            33337,
            33336,
        ],
        strict=True,
    )
)
# Each row feeds one group of consumables. Their clinical effects are
# already attached to those Starwake items rather than to the concentrates.
DISTILLATES = [
    (28686, 25237, 25241, 25283),
    (28687, 25242, 25335, 25342),
    (28688, 25330, 25336, 25343),
    (28689, 25331, 25337, 25344),
    (28690, 25252, 25339, 25346),
    (28691, 25332, 25338, 25345),
    (28692, 25334, 25341, 25348),
    (28693, 25333, 25340, 25347),
]
DOSES = [
    (6538, 6537, 6540, 6541),
    (6452, 6451, 6453, 6454),
    (6447, 6446, 6449, 6450),
    (6521, 6520, 6523, 6524),
    (6508, 6506, 6510, 6512),
    (6461, 6460, 6463, 6464),
    (6509, 6507, 6511, 6513),
    (6553, 6552, 6554, 6555),
]
EXTRACT = {
    key: (f"{scent} · {stage}浓缩液", i, j)
    for i, (scent, series) in enumerate(
        zip(
            ("蓝潮", "折光", "星轨", "赤愈", "远眺", "汐池", "秋雁", "雾隐"),
            DISTILLATES,
            strict=True,
        )
    )
    for j, (stage, key) in enumerate(
        zip(("合成", "标准", "精制", "强效"), series, strict=True)
    )
}
CAGES = {57463: "等相碳笼 · 甲三", 57464: "等相碳笼 · 乙六", 57465: "等相碳笼 · 丙九"}
NEW = (
    INTERMEDIATE
    | {k: INTERMEDIATE[q] + " · 炉坯" for k, q in BLOOM.items()}
    | {k: n for k, (n, _, _) in EXTRACT.items()}
    | CAGES
)
REAGENTS = {n: 8519 + i for i, (n, *_) in enumerate(START)}
OUTPUTS = {n: 8528 + i for i, n in enumerate(NEW)}
ORE = {
    k: 7146 + i
    for i, k in enumerate([90283, 90284, 90286, 90289, 90292, 90294, 90296, 90298])
}
CLASS = {1888: "alloy", 1889: "polymer", 1890: "serum", 4097: "serum"}


def source(folder):
    def rows(name):
        with (folder / (name + ".jsonl")).open("rb") as src:
            for line in src:
                yield json.loads(line)

    pieces = {
        key: n
        for n, (key, _, _) in enumerate(
            json.loads(keels.SOURCE.read_bytes())["pieces"], 7390
        )
    }
    transfer = (
        gantry.feedstock()
        | dewglass.LOOKUP
        | pieces
        | REAGENTS
        | OUTPUTS
        | ORE
        | {90307: 7136, 3645: 6960, 3683: 6961}
    )
    base = [*range(45490, 45505), 45506, 45510, 45511, 45512, 45513]
    regular = json.loads((DATA.parent / "crescent.json").read_bytes())["materials"]
    gross = {}
    ores = set()
    for item in rows("typeMaterials"):
        k = item["typeID"]
        if k in base:
            got = {
                transfer[v["materialTypeID"]]: v["quantity"] for v in item["materials"]
            }
            assert got == dict(regular[base.index(k) * 3]), (k, got)
            ores.add(k)
        if k in BLOOM:
            q = sorted(
                [transfer[v["materialTypeID"]], v["quantity"]]
                for v in item["materials"]
            )
            assert OUTPUTS[BLOOM[k]] in dict(q)
            gross[OUTPUTS[k]] = q
    assert len(gross) == 17 and len(ores) == 20
    published = {}
    volumes = {}
    for item in rows("types"):
        if item.get("published"):
            k = item["typeID"]
            published[k] = item["groupID"]
            if k in REAGENTS or k in OUTPUTS:
                volumes[transfer[k]] = round(item["volume"] * 1000)
            if item["groupID"] in CLASS:
                assert round(item["volume"] * 1000) == 10
    assert sorted(volumes) == list(range(8519, 8604))
    jobs = {}
    doses = {}
    sources = {
        key: 116 + i if i == 0 else 293 + i
        for i, key in enumerate([45746, *[s[0] for s in COURSES]])
    }
    checked = set()
    for item in rows("typeDogma"):
        if item["typeID"] in sources and sources[item["typeID"]] != 116:
            i = sources[item["typeID"]] - 294
            stats = {d["attributeID"]: int(d["value"]) for d in item["dogmaAttributes"]}
            assert [stats[k] for k in (275, 180, 181)] == [COURSES[i][2], 166, 165]
            req = [[sources[stats[182]], stats[277]]] if stats.get(182, 0) else []
            assert req == COURSES[i][3] and not stats.get(183, 0)
            checked.add(item["typeID"])
    assert checked == set(sources) - {45746}
    for row in rows("blueprints"):
        card = row["blueprintTypeID"]
        if card not in published:
            continue
        limit = row["maxProductionLimit"]
        if spec := row["activities"].get("reaction"):
            (product,) = spec["products"]
            k = product["typeID"]
            assert k in published and k in transfer and transfer[k] not in jobs
            assert [{"level": spec["skills"][0]["level"], "typeID": 45746}] == spec[
                "skills"
            ]
            inputs = sorted(
                [transfer[t["typeID"]], t["quantity"]] for t in spec["materials"]
            )
            jobs[transfer[k]] = [
                CLASS[published[card]],
                spec["time"],
                product["quantity"],
                limit,
                inputs,
                [[116, spec["skills"][0]["level"]]],
            ]
        if spec := row["activities"].get("manufacturing"):
            # Separate learning accelerators and the two-concentrate blend.
            if card in {33088, 33112, 59678}:
                continue
            inputs = {v["typeID"]: v["quantity"] for v in spec.get("materials", [])}
            for k in inputs.keys() & EXTRACT.keys():
                _, i, j = EXTRACT[k]
                n = DOSES[i][j]
                assert len(spec["products"]) == 1 and n not in doses
                assert published[spec["products"][0]["typeID"]] == 303
                assert spec["skills"] == [
                    {"level": spec["skills"][0]["level"], "typeID": 26224}
                ]
                doses[n] = [
                    spec["time"],
                    spec["products"][0]["quantity"],
                    limit,
                    sorted([transfer[t], v] for t, v in inputs.items()),
                    [[297, spec["skills"][0]["level"]]],
                ]
    assert len(jobs) == 119 and len(doses) == 32
    return {
        "volume": [volumes[k] for k in sorted(volumes)],
        "reactions": [[k, *v] for k, v in sorted(jobs.items())],
        "alchemy": [[k, v] for k, v in sorted(gross.items())],
        "doses": [[k, *v] for k, v in sorted(doses.items())],
    }


def install(offer, courses, goods):
    data = json.loads(DATA.read_bytes())
    for i, (_, label, rank, req) in enumerate(COURSES, 294):
        book = offer(
            "教材 · " + label, "fab", "manual", rank * 3500, 10, stats={"course": i}
        )
        assert book == 8515 + i - 294 and len(courses) == i
        goods[-1]["art"] = 6838
        courses.append(
            {
                "name": label,
                "factor": rank,
                "primary": 2,
                "secondary": 1,
                "need": req,
                "item": book,
            }
        )
    for n, label, price in START:
        k = REAGENTS[n]
        assert k == offer(
            label, "reactant", "precursor", price, data["volume"][k - 8519], npc=k < 8522
        )
        goods[-1]["art"] = k
    for n, label in NEW.items():
        k = OUTPUTS[n]
        if n in EXTRACT:
            _, _, stage = EXTRACT[n]
            role = "concentrate"
            price = (2200, 6200, 19200, 42900)[stage]
        elif n in BLOOM:
            role = "bloom"
            price = 5100
        elif n in CAGES:
            role = "isocage"
            price = 82000
        else:
            role = "intermediate"
            price = 74
        assert k == offer(
            label, "reactant", role, price, data["volume"][k - 8519], npc=False
        )
        goods[-1]["art"] = k
    for k, inputs in data["alchemy"]:
        goods[k - 5000]["reclaim"] = dict(inputs)
    for n, service, *recipe in data["reactions"]:
        row = goods[n - 5000]
        if n in ORE.values():
            formula = n + 8
            assert row["batch"][:3] == [recipe[0], recipe[1], 2]
            assert (
                row["stats"]["gasBill"] == dict(recipe[3])[7137]
                and dict(recipe[3])[7136] == 100
            )
        else:
            level = recipe[-1][0][1]
            formula = offer(
                "配方 · " + row["name"],
                "recipe",
                "retortSheet",
                3600 * level * level + 11700,
                10,
                need=recipe[-1],
                npc=not 8569 <= n <= 8600,
            )
            goods[-1]["art"] = formula
        goods[formula - 5000].setdefault("stats", {})["reaction"] = n
        tooling.assign(row, *recipe)
        row["fabrication"].update(service=service, formula=formula)
    # All four grades of a regional formula follow the same local mist.
    for first in range(8569, 8601, 4):
        inputs = goods[first - 5000]["fabrication"]["inputs"]
        mist, = (k for k in inputs if 8465 <= k <= 8472)
        for item in range(first, first + 4):
            sheet = goods[item - 5000]["fabrication"]["formula"]
            goods[sheet - 5000]["stats"]["labGas"] = mist
    for n, *recipe in data["doses"]:
        row = goods[n - 5000]
        assert row["branch"] == "dose"
        tooling.assign(row, *recipe)
        row["fabrication"]["service"] = "forge"
        row["process"] = "equipment"
        # These final products are made by players. A formula goes back to
        # the reactor owner. The final print has its own serial and wears out.
        feed, = (k for k, _ in recipe[-2] if 8569 <= k < 8601)
        line, grade = divmod(feed - 8569, 4)
        assert n == DOSES[line][grade]
        row["field"] = True
        spec = dict(feed=feed, grade=grade, runs=[1000, 50, 20, 10][grade])
        if grade == 0:
            spec.update(issuer=[4, 4, 3, 3, 2, 6, 5, 5][line], lp=250, cost=750_000)
        row["dossier"] = spec
    assert goods[-1]["id"] == 8714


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
    print(
        "Verified",
        len(data["reactions"]),
        "reactions,",
        len(data["alchemy"]),
        "recovery tables,",
        len(data["doses"]),
        "doses",
    )
