"""Station weapon rigs. Keep deployed identities and calibration unchanged.
The two grades in each row are identified by calibration, not file order.
Numeric fields are checked against the Tranquility 3857798 tables.
"""

import json
import sys
from pathlib import Path

# Domain → series, source pair, issued IDs (grade I then II), effects.
series = [
    ("导弹精度", 37216, 5473, 5455, (6402,)),
    ("导弹增程", 37220, 5474, 5456, (6403,)),
    ("电容中和增程", 37218, 5475, 5457, (6404,)),
    ("电容中和节能", 37222, 5477, 5460, (6405,)),
    ("电子战增程", 37228, 5476, 5458, (6406,)),
    ("电子战节能", 37230, 5478, 5461, (6407,)),
    ("多目标跟踪", 37232, 5472, 5459, (6408,)),
    ("增强锁定", 37234, 5471, 5454, (6409, 7021)),
    ("导弹制导", 37248, 5483, 5466, (6402, 6403)),
    ("电容中和反馈", 37250, 5480, 5463, (6404, 6405)),
    ("电子战指挥", 37254, 5481, 5464, (6406, 6407)),
    ("炸弹瞄准", 37256, 5482, 5465, (6410, 6411)),
    ("点防御控制", 37258, 5484, 5467, (6412, 6413)),
    ("目标捕获", 37260, 5479, 5462, (6408, 6409, 7021)),
    ("导弹火控", 37268, 5486, 5469, (6402, 6403, 6410, 6411)),
    ("电子战与中和协同", 37272, 5487, 5470, (6404, 6405, 6406, 6407)),
    ("末日武器协同", 37274, 5485, 5468, (6408, 6409, 6412, 6413, 6417, 6475, 7021)),
]
# Output field, numeric attribute, I and II values. The electronic warfare
# and neutralizer actions use the same input attributes on different groups.
effects = {
    6402: (("blastSpeedPct", 2438, 30, 35),),
    6403: (("missileSpeedPct", 2439, 30, 35),),
    6404: (("drainReachPct", 2440, 30, 35), ("drainFallPct", 2441, 30, 35)),
    6405: (("drainCostPct", 2442, -30, -35),),
    6406: (("signalReachPct", 2440, 30, 35), ("signalFallPct", 2441, 30, 35)),
    6407: (("signalCostPct", 2442, -30, -35),),
    6408: (("lockExtra", 2434, 2, 5),),
    6409: (("resolutionPct", 2435, 100, 150),),
    6410: (("bombRadiusPct", 2449, -20, -25),),
    6411: (("bombSpeedPct", 2439, 30, 35),),
    6412: (("flakReachPct", 2436, 500, 600),),
    6413: (("flakCostPct", 2437, -30, -35),),
    6417: (("retainExtra", 2278, 0.02, 0.05),),
    6475: (("jumpExtra", 2277, 3, 5),),
    7021: (("lockReachPct", 2748, 10, 15),),
}


def install(rows):
    for domain, (name, _, a, b, keys) in enumerate(series, 1):
        for grade, slot in enumerate((a, b), 1):
            item = rows[slot - 5000]
            data = item["stats"]
            size = data["size"]
            assert item["id"] == slot and item["branch"] == "shield"
            assert data["domain"] == domain and data["cal"] == 50 + grade * 50
            kind = {2: "中型", 3: "大型", 4: "超大型"}[size]
            item.update(
                name=f"{item['maker']} {kind}{name}改装 " + grade * "I",
                tier=grade,
                art=slot,
            )
            for key in keys:
                for field, _, v1, v2 in effects[key]:
                    # The larger grade II feedback controller improves its
                    # energy cost but not its projection (30 in both grades).
                    data[field] = (
                        v1 if grade == 1 or domain == 10 and key == 6404 else v2
                    )


def validate(folder, rows):
    def source(group, number):
        return json.loads((folder / f"{group}-{number}.json").read_bytes())

    checked = set()
    for domain, (_, code, a, b, keys) in enumerate(series, 1):
        for grade, slot in enumerate((a, b), 1):
            num = code + grade - 1
            item = rows[slot - 5000]
            s = item["stats"]
            record = source("types", num)
            dogma = source("typeDogma", num)
            attrs = {p["attributeID"]: p["value"] for p in dogma["dogmaAttributes"]}
            assert record["published"] and record["volume"] * 1000 == item["volume"]
            assert attrs.get(422, 1) == item["tier"] == grade and item["art"] == slot
            assert item["need"] == [[24, 1]] and attrs[182] == 26252 and attrs[277] == 1
            assert {p["effectID"] for p in dogma["dogmaEffects"]} == set(keys) | {
                2663
            } | ({6672} if domain != 7 else set())
            for key in keys:
                for field, attr, *_ in effects[key]:
                    assert s[field] == attrs[attr], (slot, field, attr)
            for attr, field in (
                (9, "hp"),
                (1153, "cal"),
                (1544, "max"),
                (1547, "size"),
                (2355, "law"),
                (2356, "rim"),
                (2357, "dark"),
            ):
                assert s.get(field) == attrs.get(attr), (
                    slot,
                    field,
                    s.get(field),
                    attrs.get(attr),
                )
            checked.add(slot)
    assert checked == set(range(5454, 5488))
    expected = {
        6402: {1546, 1547},
        6403: {1546, 1547},
        6404: {1329},
        6405: {1329},
        6406: {1332, 1719},
        6407: {1332, 1719},
        6410: {1548},
        6411: {1548},
        6412: {1330},
        6413: {1330},
        6417: {1333},
        6475: {1333},
    }
    for key, fields in effects.items():
        table = source("dogmaEffects", key)["modifierInfo"]
        assert {r["groupID"] for r in table if "groupID" in r} == expected.get(
            key, set()
        ), key
        assert {r["modifyingAttributeID"] for r in table} == {f[1] for f in fields}
    scaled = source("dogmaEffects", 6672)["modifierInfo"]
    assert {q["modifiedAttributeID"] for q in scaled} == {
        x[1] for fields in effects.values() for x in fields
    } - {2434, 2277}
    print("34 station rigs / 17 lines / 16 modification tables verified")


if __name__ == "__main__":
    assert sys.argv[1] == "--verify"
    path = Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
    validate(Path(sys.argv[2]), json.loads(path.read_bytes())["articles"])
