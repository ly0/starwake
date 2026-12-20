"""Material & tooling records for station workshops.

Generate the compact numeric specification with --extract SDE_DIR. The
generated table is enough for offline builds. The two layers intentionally
keep our stock, recipes for reclaimed materials and artwork independent of
upstream names, graphics and lore. Only published numeric parameters enter.
"""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import director
import workcell

HERE = Path(__file__).resolve().parent
DATA = HERE / "tooling.json"
RIGS = range(5424, 5599)
TOOLS = {
    11475: 8379,
    11476: 8380,
    11478: 7438,
    11481: 8381,
    11482: 8382,
    11483: 8383,
    11486: 8384,
}
SKILLS = {
    3380: 77,
    11433: 131,
    11446: 137,
    11447: 291,
    11448: 138,
    11449: 292,
    11451: 140,
    11453: 142,
    11455: 144,
}
# The pick face of the reclamation hall. Both grades of a part use
# the same number in the bin and the same assembly diagram.
PARTS = [
    ("寻迹基片", "烧蚀", 1),
    ("偏场发射环", "失准", 2),
    ("自愈微囊", "污染", 3),
    ("微磁流体", "沉淀", 3),
    ("涡流泵", "停转", 4),
    ("起爆梭芯", "断针", 5),
    ("干线汇流排", "熔断", 4),
    ("梁间拉筋", "弯折", 6),
    ("蜂群收发桅", "失联", 1),
    ("仿生纹路板", "断路", 3),
    ("供电整流片", "过载", 4),
    ("微蚀刻片", "焦化", 1),
    ("逻辑栈片", "坏道", 1),
    ("桥接排针", "脱焊", 1),
    ("矢量舵机", "卡滞", 5),
    ("储能簧阵", "击穿", 4),
    ("导电纤维卷", "老化", 2),
    ("复合甲片", "开裂", 6),
    ("防护控制台", "受损", 2),
]
NAMES = [
    "甲壳铆合臂组",
    "弹体封口臂组",
    "精密伺服臂组",
    "能束校正臂组",
    "电路贴装臂组",
    "武器定位臂组",
]
# Station reconditioning includes the corresponding salvaged core and
# fresh materials. These are local workshop recipes, one run per sleeve.
FINISH = [
    7139,
    7140,
    7138,
    7141,
    7140,
    7141,
    7138,
    7140,
    7141,
    7140,
    7139,
    7138,
    7139,
    7139,
    7141,
    7140,
    7139,
    7138,
    7141,
]


def reference_numbers(root, rows):
    def load(tag, n):
        return json.loads((root / f"{tag}-{n}.json").read_bytes())

    def attrs(n):
        return {
            v["attributeID"]: v["value"]
            for v in load("typeDogma", n)["dogmaAttributes"]
        }

    groups = defaultdict(list)
    for f in root.glob("types-*.json"):
        v = json.loads(f.read_bytes())
        if v.get("published"):
            groups[v["groupID"]].append(v["typeID"])
    kinds = dict(TOOLS)
    for k in RIGS:
        a = rows[k - 5000]
        d = a["stats"]["domain"]
        cal = a["stats"]["cal"]
        if a["branch"] == "shield":
            _, base, first, second, _ = director.series[d - 1]
            assert k in (first, second)
            source = base + int(k == second)
        else:
            if a["branch"] == "labor":
                group = 1816 if d == 1 else 1817 + d
            elif a["role"] == "lunar":
                group = 1911 + d
            else:
                group = (1929 if d < 11 else 1930) + d
            matches = [
                n
                for n in groups[group]
                if attrs(n)[1153] == cal
                and (2653 in attrs(n)) == (k in workcell.SPECIAL)
            ]
            assert len(matches) == 1, (k, group, matches)
            source = matches[0]
        assert source not in kinds and attrs(source)[1153] == cal
        kinds[source] = k
    assert len(kinds) == 182
    return kinds


def extract(root, rows):
    kinds = reference_numbers(root, rows)
    feed = {
        **kinds,
        33577: 8385,
        **{25588 + j: 8341 + j for j in range(38)},
        **{34 + j: 7138 + j for j in range(5)},
    }
    found = {}
    with (root / "blueprints.jsonl").open() as f:
        for line in f:
            row = json.loads(line)
            stage = row["activities"].get("manufacturing")
            if not stage:
                continue
            for product in stage.get("products", []):
                n = product["typeID"]
                if n not in kinds:
                    continue
                # A retired drawing still lists an active product. Never
                # choose a source according to its place in the jsonl file.
                bid = row["blueprintTypeID"]
                if not json.loads((root / f"types-{bid}.json").read_bytes()).get(
                    "published"
                ):
                    continue
                key = kinds[n]
                assert key not in found
                inputs = sorted(
                    [feed[v["typeID"]], v["quantity"]] for v in stage["materials"]
                )
                skills = sorted(
                    [SKILLS[v["typeID"]], v["level"]] for v in stage.get("skills", [])
                )
                found[key] = [
                    stage["time"],
                    product["quantity"],
                    row["maxProductionLimit"],
                    inputs,
                    skills,
                ]
    assert len(found) == len(kinds)
    assert all(found[k] == found[7438] for k in TOOLS.values())
    for n, key in [(11447, 291), (11449, 292)]:
        props = {
            s["attributeID"]: s["value"]
            for s in json.loads((root / f"typeDogma-{n}.json").read_bytes())[
                "dogmaAttributes"
            ]
        }
        assert [props[i] for i in [180, 181, 182, 183, 275, 277, 278]] == [
            165,
            166,
            3402,
            3413 if key == 291 else 3392,
            5,
            5,
            5,
        ]
    return [[id, *found[id]] for id in sorted(found)]


def assign(row, secs, qty, limit, inputs, skills):
    assert 0 < secs and 0 < qty and 0 < limit <= 20_000
    assert len(dict(inputs)) == len(inputs) > 0 and all(
        0 < x <= (200_000_000 if 7138 <= id <= 7145 else 10_000_000)
        and x * limit <= (200_000_000 if 7138 <= id <= 7145 else 20_000_000)
        and id != row["id"]
        for id, x in inputs
    )
    row["batch"] = [secs, qty, len(inputs), limit]
    row["fabrication"] = {"inputs": dict(inputs), "skills": skills}


def install(offer, courses, rows, keels):
    def supply(key, name, role, price, volume, tier, stats=None):
        assert (
            offer(
                name,
                "salvageParts",
                role,
                price,
                volume,
                tier=tier,
                stats=stats,
                npc=False,
            )
            == key
        )
        rows[-1]["art"] = key
        return rows[-1]

    assert len(rows) == 3341
    for i, (name, scar, shop) in enumerate(PARTS):
        supply(8341 + i, scar + " · " + name, "worn", 6, 10, 1, {"shop": shop})
    for i, (name, _, shop) in enumerate(PARTS):
        row = supply(8360 + i, "复原 · " + name, "restored", 66, 10, 2, {"shop": shop})
        row["process"] = "advancedPart"
        assign(
            row,
            480,
            10,
            500,
            [[8341 + i, 80], [FINISH[i], 3], [7023 if shop in (2, 5, 6) else 7022, 1]],
            [[40, 3], [77, 2]],
        )
    for j, name in enumerate(NAMES):
        row = supply(8379 + j, name, "tool", 232, 40, 1)
        row["process"] = "advancedPart"
    row = supply(8385, "暗舱校验簧片", "cipher", 880, 100, 3)
    row["process"] = "advancedPart"
    assign(row, 720, 10, 100, [[7076, 2], [7080, 1], [7024, 8]], [[77, 3], [96, 2]])
    for i, (name, base) in enumerate([("光束物理", 73), ("推进科学", 76)], 291):
        assert len(courses) == i
        need = [[41, 5], [base, 5]]
        book = offer(
            "教材 · " + name,
            "fab",
            "manual",
            112500,
            10,
            need=need,
            stats={"course": i},
        )
        rows[-1]["art"] = 7370
        courses.append(
            {
                "name": name,
                "factor": 5,
                "primary": 1,
                "secondary": 2,
                "need": need,
                "item": book,
            }
        )
    numbers = json.loads(DATA.read_bytes())
    assert {v[0] for v in numbers} == set(RIGS) | set(TOOLS.values())
    for key, secs, qty, limit, inputs, skills in numbers:
        if key == 7438:
            base = keels[key]
            assert (
                base["inputs"] == {str(i): n for i, n in inputs}
                and base["seconds"] == secs
                and base["units"] == qty
                and base["skills"] == skills
            )
            continue
        assign(rows[key - 5000], secs, qty, limit, inputs, skills)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--verify", type=Path)
    action.add_argument("--extract", type=Path)
    opt = parser.parse_args()
    rows = json.loads((HERE.parents[1] / "internal/sim/territory.json").read_bytes())[
        "articles"
    ]
    numbers = extract(opt.verify or opt.extract, rows)
    if opt.extract:
        DATA.write_text(
            "[\n"
            + ",\n".join(json.dumps(v, separators=(",", ":")) for v in numbers)
            + "\n]\n"
        )
    else:
        assert numbers == json.loads(DATA.read_bytes())
        for key, secs, qty, limit, inputs, skills in numbers:
            if key == 7438:
                continue
            a = rows[key - 5000]
            assert a["batch"] == [secs, qty, len(inputs), limit]
            assert a["fabrication"] == {
                "inputs": {str(i): n for i, n in inputs},
                "skills": skills,
            }
    print("Matched all", len(numbers), "industrial blueprints and two skill profiles.")
