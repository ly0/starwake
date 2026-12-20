"""Installed assay hardware and polar fractions. Verify from CCP JSONL with --check DIR.

Stock numbers and material quantities here belong to our universe. Existing
hardware keeps its calibration, recipe, art and yield when renamed. Ice sold
by volume joins the same processing line as blocks by using larger lots.
"""

import argparse
import json
from pathlib import Path

MODELS = {5344: (35835, 200), 5345: (35836, 550)}
COVER = {11: "小行星矿", 12: "冰矿", 13: "月矿", 14: "综合", 15: "综合"}
# Production plates, original local calibration and feed rate agree. A
# historical import had assigned the opposite grade in the display column.
GRADES = {100: (1, 0.51), 150: (2, 0.53)}
ICE = {16272: 7687, 16273: 7688, 16275: 7689, 17889: 7112, 16274: 7113, 17887: 7114, 17888: 7115}
BLUE = {7687: 69, 7688: 35, 7689: 1, 7114: 414}


def label(pos, stats):
    domain, cal = stats["domain"], stats["cal"]
    assert 5436 <= pos <= 5445 and domain == 11 + (pos - 5436) % 5
    grade, rate = GRADES[cal]
    assert stats["quality"] == rate and stats["size"] == max(2, domain - 11)
    return COVER[domain] + "分选", grade


def install(offer, courses, rows):
    for key, (_, bonus) in MODELS.items():
        a = rows[key - 5000]
        assert a["branch"] == "foundry"
        a["stats"]["millFrame"] = bonus
    assert len(courses) == 298 and len(rows) == 3715
    needs = [[112, 5], [134, 4]]
    name = "冰矿加工"
    manual = offer("教材 · " + name, "fab", "manual", 500000, 10, need=needs, stats={"course": 298})
    assert manual == 8715
    rows[-1]["art"] = 6838
    courses.append(dict(name=name, factor=5, primary=2, secondary=1, need=needs, item=manual))
    a = rows[7710 - 5000]
    assert a["role"] == "denseGoods" and a["volume"] == 100
    a["distill"] = BLUE
    a["stats"] = dict(parcelSize=1000)


def verify(path):
    def rows(table, keys):
        result = {}
        with (path / (table + ".jsonl")).open("rb") as stream:
            for line in stream:
                v = json.loads(line)
                if v["typeID"] in keys:
                    result[v["typeID"]] = v
        assert result.keys() == keys
        return result

    data = json.loads((Path(__file__).resolve().parents[2] / "internal/sim/territory.json").read_bytes())
    shelf = {a["id"]: a for a in data["articles"]}
    ids = set(range(46633, 46643)) | {35835, 35836, 18025}
    dogma = {
        k: {d["attributeID"]: d["value"] for d in v["dogmaAttributes"]}
        for k, v in rows("typeDogma", ids).items()
    }
    art = rows("types", ids | {28433, 16264})
    for k, (n, b) in MODELS.items():
        assert dogma[n][2722] * 100 == b == shelf[k]["stats"]["millFrame"]
    for k in range(5436, 5446):
        a = shelf[k]
        s = a["stats"]
        n = 46633 + 2 * (s["domain"] - 11) + (a["tier"] - 1)
        assert art[n]["groupID"] == 1930 + s["domain"]
        assert [dogma[n][i] for i in (422, 717, 1153, 1547, 2355, 2356, 2357)] == [
            a["tier"], s["quality"], s["cal"], s["size"], s["law"], s["rim"], s["dark"]
        ]
    assert [dogma[18025][i] for i in (180, 181, 182, 183, 275, 277, 278, 379)] == [
        166, 165, 3389, 11443, 5, 5, 4, 2
    ]
    assert art[18025]["basePrice"] == shelf[8715]["price"]
    raw = rows("typeMaterials", {28433, 16264})
    for sample in raw.values():
        assert {ICE[x["materialTypeID"]]: x["quantity"] for x in sample["materials"]} == BLUE
    assert shelf[7710]["volume"] * shelf[7710]["stats"]["parcelSize"] == art[28433]["volume"] * 1000
    print("10 installed processors, two hull bonuses, polar processing course and blue ice checked")


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument("--check", required=True, type=Path)
    verify(arg.parse_args().check)
