"""Engineering and reaction modifications on the Starwake production floor.

The 60 families have permanent local stock numbers. Resolve the grade by
the installed calibration, retaining every physical item and manufacturing
lot. An optional offline check compares the 125 issued specifications with
the numeric attributes AND effect destinations on Tranquility 3857798.
"""

import json
import sys
from pathlib import Path

# Local service vocabulary in the order of the type groups.
SECTORS = (
    ("equipment", "舰装设备"),
    ("ammo", "弹药"),
    ("flight", "无人机与舰载机"),
    ("small", "基础小型舰"),
    ("medium", "基础中型舰"),
    ("large", "基础大型舰"),
    ("advancedSmall", "先进小型舰"),
    ("advancedMedium", "先进中型舰"),
    ("advancedLarge", "先进大型舰"),
    ("advancedPart", "先进组件"),
    ("capitalPart", "标准旗舰组件"),
    ("structure", "建筑与燃料"),
    ("invent", "发明"),
    ("researchMaterial", "材料研究"),
    ("researchTime", "时间研究"),
    ("copy", "蓝图复制"),
)
REACTIONS = ("composite", "hybrid", "biochemical")
EXPERIMENTS = tuple(k for k, _ in SECTORS[12:])
SHIPS = tuple(k for k, _ in SECTORS[3:9]) + ("capital",)
ELEMENTS = ("advancedPart", "advancedCapitalPart", "capitalPart", "structure")
SPECIAL = {5520, 5521, 5596, 5597, 5598}
LINES = range(5488, 5599)
VESSELS = (5426, 5427, 5428, 5432, 5433, 5434, *range(5446, 5454))
FOUNDRY = (5341, 5342, 5343)
RIGS = (*LINES, *VESSELS)


def coverage(domain):
    if domain == 50:
        return ("equipment", "ammo", "flight"), "设备与飞行器"
    if domain == 51:
        return SHIPS, "全舰级"
    if domain == 52:
        return ELEMENTS, "建筑与组件"
    if domain == 53:
        return EXPERIMENTS, "联合实验室"
    if domain == 42:
        return ("capital",), "旗舰"
    i = (domain - 1) // 2 if domain < 33 else domain - 33 - int(domain > 42)
    code, label = SECTORS[i]
    return (
        ("advancedPart", "advancedCapitalPart") if code == "advancedPart" else (code,)
    ), label


def reactions(domain):
    if domain == 10:
        return REACTIONS, "全流程反应"
    i = domain // 2 - 2
    return (REACTIONS[i],), ("复合反应", "混合反应", "生化反应")[i]


def install(rows):
    # Product families refer to the product of a blueprint. A blueprint's
    # own market group is not a reliable way to classify what it makes.
    data = json.loads(Path(__file__).with_name("keels.json").read_bytes())
    pieces = [a for a in rows if a["branch"] in ("keelMaterials", "keelPieces")]
    assert len(pieces) == len(data["pieces"])
    for i, (key, _, recipe) in enumerate(data["pieces"]):
        if not recipe:
            continue
        # The ordered range includes both feedstock and the output parts.
        if 21009 <= key <= 24560 or 53035 <= key <= 53037 or 57487 <= key <= 57489:
            kind = "capitalPart"
        elif 29039 <= key <= 29109 or 57474 <= key <= 57477:
            kind = "advancedCapitalPart"
        else:
            kind = "advancedPart"
        part = pieces[i]
        assert part["branch"] == "keelPieces"
        part["process"] = kind

    for i, key in enumerate(FOUNDRY):
        record = rows[key - 5000]
        assert record["branch"] == "works"
        record["stats"].update(
            shopMaterial=0.99,
            shopCost=(0.97, 0.96, 0.95)[i],
            shopTime=(0.85, 0.8, 0.7)[i],
        )
    rows[5345 - 5000]["stats"]["reactionTime"] = 0.75
    for key in RIGS:
        a = rows[key - 5000]
        assert a["group"] == "rig" and a["id"] == key and a["slot"] == 5
        stats = a["stats"]
        d, size = stats["domain"], stats["size"]
        vessel = key in VESSELS
        special = key in SPECIAL
        assert (stats["cal"] in (100, 150)) and (a["tier"] == 4) == special
        grade = 2 if stats["cal"] == 150 else 1
        tag = "洄湾" if special else "I" * grade
        stats["tech"] = grade
        for nom in ("minor", "bonus"):
            stats.pop(nom, None)
        if vessel:
            assert a["branch"] == "yield"
            scope, job = reactions(d)
            a["role"] = "react"
            stats.update(outsideLaw=1)
        else:
            assert a["branch"] == "labor"
            scope, job = coverage(d)
        has_mat = (
            d in (5, 7, 9, 10)
            if vessel
            else (d <= 24 and (d % 2 == 1 and d != 21 or d == 22))
            or 33 <= d <= 45
            or 50 <= d <= 52
        )
        has_cost = not vessel and (d in (25, 27, 29, 31, 53) or 46 <= d <= 49)
        has_time = (
            d in (4, 6, 8, 10)
            if vessel
            else (d <= 24 and not has_mat) or d in (26, 28, 30, 32) or d >= 33
        )
        if special:
            # This second destination is limited to capital components.
            stats["capitalSaving"] = -3.7
            if d in (22, 44):
                del stats["material"]
        if has_mat and not (special and d in (22, 44)):
            stats["material"] = (-2, -2.4)[grade - 1]
        if has_cost:
            stats["cost"] = (-10, -12)[grade - 1]
        if has_time:
            stats["time"] = (-20, -24)[grade - 1]
        assert ("time" in stats) == has_time and ("cost" in stats) == has_cost
        assert ("material" in stats or "capitalSaving" in stats) == has_mat
        name = (
            "统筹"
            if has_time and (has_mat or has_cost)
            else "增速"
            if has_time
            else "降费"
            if has_cost
            else "节材"
        )
        mark = f"{'R' if vessel else 'F'}{d:02}"
        a.update(
            name=f"{a['maker']} {('中型', '大型', '超大型')[size - 2]}{job}{name} {mark} {tag}",
            tier=4 if special else grade,
            applies=list(scope),
            art=key,
        )


def validate(root, rows):
    def read(table, n):
        return json.loads((root / f"{table}-{n}.json").read_bytes())

    def fields(n):
        return {
            e["attributeID"]: e["value"]
            for e in read("typeDogma", n)["dogmaAttributes"]
        }

    assert json.loads((root / "release.json").read_bytes())["buildNumber"] == 3857798
    data = json.loads(Path(__file__).with_name("keels.json").read_bytes())
    pieces = [a for a in rows if a["branch"] in ("keelMaterials", "keelPieces")]
    for row, (key, _, recipe) in zip(pieces, data["pieces"], strict=True):
        if recipe:
            assert (
                row["process"]
                == {
                    873: "capitalPart",
                    913: "advancedCapitalPart",
                    334: "advancedPart",
                    332: "advancedPart",
                }[read("types", key)["groupID"]]
            )
    by_group = {}
    for path in root.glob("types-*.json"):
        src = json.loads(path.read_bytes())
        group = src["groupID"]
        if group == 1816 or 1819 <= group <= 1870 or 1933 <= group <= 1939:
            by_group.setdefault(group, []).append(src)
    assert len(by_group) == 60
    for n, key in zip((35825, 35826, 35827), FOUNDRY, strict=True):
        info = rows[key - 5000]["stats"]
        for attr, label in (
            (2600, "shopMaterial"),
            (2601, "shopCost"),
            (2602, "shopTime"),
        ):
            assert fields(n)[attr] == info[label]
    assert fields(35836)[2721] == rows[5345 - 5000]["stats"]["reactionTime"]

    destinations = {
        6805: "equipment",
        6808: "ammo",
        6810: "flight",
        6812: "small",
        6814: "medium",
        6816: "large",
        6818: "advancedSmall",
        6820: "advancedMedium",
        6822: "advancedLarge",
        6824: "advancedPart",
        6826: "capitalPart",
        6828: "structure",
        6830: "invent",
        6832: "researchMaterial",
        6834: "researchTime",
        6836: "copy",
        6838: "capital",
        6888: "advancedCapitalPart",
    }
    directions = {
        effect + j: [kind] for effect, kind in destinations.items() for j in (0, 1)
    }
    directions.update(
        {
            6840: SHIPS,
            6841: SHIPS,
            6887: ["capitalPart"],
            6890: ["advancedCapitalPart"],
            6969: ["hybrid"],
            6970: ["hybrid"],
            6971: ["composite"],
            6973: ["composite"],
            6974: ["biochemical"],
            6975: ["biochemical"],
        }
    )
    seen = set()
    for key in RIGS:
        row = rows[key - 5000]
        a = row["stats"]
        d = a["domain"]
        vessel = key in VESSELS
        group = (1929 + d) if vessel else (1816 if d == 1 else 1817 + d)
        (src,) = [
            s
            for s in by_group[group]
            if fields(s["typeID"])[1153] == a["cal"]
            and (2653 in fields(s["typeID"])) == (key in SPECIAL)
        ]
        n = src["typeID"]
        assert n not in seen
        seen.add(n)
        assert src["volume"] * 1000 == row["volume"]
        data = fields(n)
        for name, attr in [
            ("tech", 422),
            ("hp", 9),
            ("max", 1544),
            ("size", 1547),
            ("cal", 1153),
            ("law", 2355),
            ("rim", 2356),
            ("dark", 2357),
            ("outsideLaw", 1970),
            ("capitalSaving", 2653),
            ("time", 2713 if vessel else 2593),
            ("material", 2714 if vessel else 2594),
            ("cost", 2595),
        ]:
            assert data.get(attr, 0) == a.get(name, 0), (
                key,
                n,
                name,
                a.get(name),
                data.get(attr),
            )
        effects = {e["effectID"] for e in read("typeDogma", n)["dogmaEffects"]} - {
            2663,
            6976 if vessel else 6842,
        }
        mods = set()
        for e in effects:
            changes = read("dogmaEffects", e)["modifierInfo"]
            (attr,) = {info["modifyingAttributeID"] for info in changes}
            for scope in directions[e]:
                mods.add((scope, attr))
        expect = set()
        for job in row["applies"]:
            if "time" in a:
                expect.add((job, 2713 if vessel else 2593))
            if "cost" in a:
                expect.add((job, 2595))
            if job in ("capitalPart", "advancedCapitalPart") and key in SPECIAL:
                expect.add((job, 2653))
            elif "material" in a:
                expect.add((job, 2714 if vessel else 2594))
        assert mods == expect, (key, n, expect ^ mods)
    assert len(seen) == 125
    print(
        "Verified all 125 workcell rigs, their effect destinations and four facility profiles. Checked 65 components."
    )


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] != "--verify":
        raise SystemExit("--verify DIRECTORY")
    validate(
        Path(sys.argv[2]),
        json.loads(
            (Path(__file__).parents[2] / "internal/sim/territory.json").read_bytes()
        )["articles"],
    )
