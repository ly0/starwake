"""Station engineering. Physical article numbers, production lots and pricing
survive a grade correction. Only numeric attributes and effect assignments
are compared with the Tranquility 3857798 tables, without distributing them.
"""

import json
import sys
from pathlib import Path

# title, issued item (I, II), source (I, II), effects, (key, source, I, II)
lines = (
    (
        "算力调配板",
        (5371, 5370),
        (35963, 47344),
        (536,),
        (("cpuFactor", 202, 1.08, 1.10),),
    ),
    (
        "长距索引阵列",
        (5373, 5372),
        (37532, 47348),
        (3657, 3659, 3660),
        (("extra", 235, 1, 2), ("lock", 566, 20, 25), ("target", 309, 12, 15)),
    ),
    ("电容列阵", (5375, 5374), (47352, 47353), (7027,), (("cell", 67, 50000, 62500),)),
    (
        "回充导轨",
        (5382, 5381),
        (47356, 47358),
        (7028,),
        (("cellTime", 144, 0.90, 0.88),),
    ),
    ("主栅重分配器", (5384, 5383), (35965, 47347), (56,), (("grid", 145, 1.10, 1.15),)),
    ("复合装甲", (5388, 5387), (47360, 47362), (7029,), (("bulk", 335, 10, 15),)),
    (
        "导弹弹道控制器",
        (5391, 5389),
        (35959, 47342),
        (6449,),
        (("amp", 213, 1.07, 1.10), ("speed", 204, 0.92, 0.895)),
    ),
    (
        "导弹制导增强器",
        (5392, 5390),
        (35962, 47340),
        (6448,),
        (
            ("flightSpeedPct", 547, 4.5, 6),
            ("flightTimePct", 596, 4.5, 6),
            ("applicationPct", 847, 4.4, 6),
            ("cloudPct", 848, -4.4, -6),
        ),
    ),
)


def install(rows):
    for title, ids, _, _, fields in lines:
        for grade, key in enumerate(ids, 1):
            row = rows[key - 5000]
            assert row["id"] == key and row["group"] == "module"
            row.update(
                name=f"{row['maker']} {title} " + grade * "I", tier=grade, art=key
            )
            stats = row["stats"]
            stats["tech"] = grade
            for name, _, lo, hi in fields:
                value = hi if grade == 2 else lo
                assert stats.get(name, value) == value
                stats[name] = value


def validate(root, rows):
    def read(kind, key):
        return json.loads((root / f"{kind}-{key}.json").read_bytes())

    found = set()
    for title, ids, source, effects, fields in lines:
        for grade, (key, reference) in enumerate(zip(ids, source), 1):
            row = rows[key - 5000]
            assert key == row["id"] == row["art"] and title in row["name"]
            assert row["volume"] == 1000 * read("types", reference)["volume"]
            raw = read("typeDogma", reference)
            attrs = {r["attributeID"]: r["value"] for r in raw["dogmaAttributes"]}
            assert row["tier"] == row["stats"]["tech"] == grade == attrs.get(422, 1)
            slot = {1: 11, 2: 13}[row["slot"]]
            assert {e["effectID"] for e in raw["dogmaEffects"]} == {16, slot, *effects}
            for name, att, *_ in (*fields, ("hp", 9), ("mw", 30), ("cpu", 50)):
                assert row["stats"].get(name, 0) == attrs.get(att, 0), (key, name)
            found.add(key)
        effectspec = [
            r for n in effects for r in read("dogmaEffects", n)["modifierInfo"]
        ]
        assert {r["modifyingAttributeID"] for r in effectspec} == {f[1] for f in fields}
        for r in effectspec:
            n = r["modifiedAttributeID"]
            assert read("dogmaAttributes", n)["stackable"] == (
                n in (11, 48, 55, 192, 482)
            )
            if r["modifyingAttributeID"] == 204:
                assert {
                    u["groupID"] for u in effectspec if u["modifyingAttributeID"] == 204
                } == {1327, 1562}
            if 6448 in effects:
                assert {
                    u["groupID"] for u in effectspec if u["modifiedAttributeID"] == n
                } == {1546, 1547}
    assert len(found) == 16
    print(
        "Verified 16 modules, eight lines, slot, resources, grades and stacking rules"
    )


if __name__ == "__main__":
    assert sys.argv[1] == "--verify"
    path = Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
    validate(Path(sys.argv[2]), json.loads(path.read_bytes())["articles"])
