"""Numerical fleet compression audit for the same edition as shipgear.

    python3 tools/territory/pressrange.py --check
    python3 tools/territory/pressrange.py --verify-source

The second form checks the applicable attributes, skill scaling, and skills
affected by the two source effects. No art, lore or localization is copied.
"""

import argparse
from pathlib import Path
import json

DIRECTORY = Path(__file__).resolve().parent
SOURCE = DIRECTORY / "pressrange.json"
RELEASE = "20261217T111834Z"
BUILD = 3857798
SUBJECT = 275
BOOK = 8107
CORES = (62590, 62591, 58945, 58950, 28583, 42890)
MODULES = (62622, 62625, 62632, 62624, 62626, 62634, 62628, 62633, 62631, 62636, 62630, 62635)

LOCAL = (*range(7623, 7629), *range(7677, 7687), 7706, 7707)
TRAINING = {58956: 104, 28585: 172, 62450: 180, 62451: 181}
KIND = {334: "pressRock", 332: "pressGas", 331: "pressIce", 330: "pressLunar", 333: "pressRare"}


def equipment(read):
    # Keep a compact numeric extract to allow exact, offline comparison
    # of every module, not only one ore compressor from each size class.
    assert read("dogmaAttributes", 422)["name"] == "techLevel"
    assert read("dogmaEffects", 12)["name"] == "hiPower"
    modules = []
    for key, item in zip(CORES + MODULES, LOCAL, strict=True):
        row = read("typeDogma", key)
        assert row["typeID"] == key
        stats = {x["attributeID"]: x["value"] for x in row["dogmaAttributes"]}
        assert 12 in {effect["effectID"] for effect in row["dogmaEffects"]}
        base = dict(cpu=stats[50], mw=stats[30], cycleMS=stats[73], rack=1)
        if key in CORES:
            assert stats[713] == 16272
            base.update(fuelItem=7687, fuelCount=stats[714])
        else:
            assert stats[3265] == 1
            base.update(reachM=stats[54], drawGJ=stats[6])
        modules.append(
            dict(
                source=key,
                item=item,
                stats=base,
                tier=stats[422],
                skill=stats[182],
                level=stats[277],
                material=stats.get(3255),
            )
        )
    return modules


def verify_equipment(table, source, actual):
    assert [x["source"] for x in table] == list(CORES + MODULES)
    assert [x["item"] for x in table] == list(LOCAL)
    for ref in table:
        key = ref["source"]
        design = source["records"][str(key)]
        item = actual[ref["item"] - 5000]
        assert item["id"] == ref["item"]
        need = [[TRAINING[ref["skill"]], ref["level"]]]
        assert design["stats"] == item["stats"] == ref["stats"], key
        assert design["need"] == item["need"] == need, key
        assert design["tier"] == item["tier"] == ref["tier"], key
        assert design["ships"] == item["flight"]["ships"]
        if key in CORES:
            assert item["role"] == "core"
        else:
            assert item["role"] == KIND[ref["material"]], key
            flags = item["flight"]["flags"]
            assert flags["activationRequiresActiveIndustrialCore"] == 1
            assert flags["compressibleItemsTypeList"] == ref["material"]


def numerical(read):
    def stats(key):
        row = read("typeDogma", key)
        assert row["typeID"] == key
        return {v["attributeID"]: v["value"] for v in row["dogmaAttributes"]}

    factors = stats(62453)
    assert factors[183] == 22552 and factors[278] == 3
    labels = ("charisma", "intelligence", "memory", "perception", "willpower")
    primary, secondary = [labels.index(read("dogmaAttributes", factors[key])["name"]) for key in [180, 181]]
    for ident, name in [
        (54, "maxRange"),
        (275, "skillTimeConstant"),
        (278, "requiredSkill2Level"),
        (3263, "fleetCompressionLogisticsRangeBonus"),
    ]:
        assert read("dogmaAttributes", ident)["name"] == name
    assert {v["effectID"] for v in read("typeDogma", 62453)["dogmaEffects"]} >= {8372, 8373}
    skills = set()
    for mod in read("dogmaEffects", 8372)["modifierInfo"]:
        assert mod["domain"] == "shipID" and mod["func"] == "LocationRequiredSkillModifier"
        assert mod["modifiedAttributeID"] == 54 and mod["modifyingAttributeID"] == 3263 and mod["operation"] == 6
        skills.add(mod["skillTypeID"])
    assert skills == {62450, 62451}
    (level,) = read("dogmaEffects", 8373)["modifierInfo"]
    assert level["domain"] == "itemID" and level["modifiedAttributeID"] == 3263
    assert level["modifyingAttributeID"] == 280 and level["operation"] == 0
    radii = []
    for module in MODULES[:3]:
        values = stats(module)
        assert values[182] in skills
        radii.append(values[54])
    return dict(
        build=BUILD,
        release=RELEASE,
        source=62453,
        effects=[8372, 8373],
        primary=primary,
        secondary=secondary,
        factor=factors[275],
        prerequisite=[factors[183], factors[278]],
        rangePerLevel=factors[3263],
        metres=radii,
        modules=equipment(read),
    )


def install(offer, courses, folio, systems):
    data = json.loads(SOURCE.read_bytes())
    assert systems["build"] == data["build"] == BUILD and data["release"] == RELEASE
    assert len(courses) == SUBJECT and len(folio) == BOOK - 5000
    assert data["prerequisite"] == [22552, 3] and courses[29]["name"] == "矿区总调度"
    assert data["rangePerLevel"] == 10 and data["factor"] == 4
    heads = [item for item in folio if item["branch"] == "millHead"]
    assert len(heads) == len(MODULES)
    for item in heads:
        ships = item["flight"]["ships"]
        size = {151: 0, 150: 1, 152: 2}[ships[0]]
        assert item["stats"]["reachM"] == data["metres"][size]
        assert item["need"][0][0] == (181 if size == 2 else 180)
    # The local market and library use the existing formula for technical
    # manuals. Append the record without renumbering any previous item.
    factor = data["factor"]
    need = [[29, data["prerequisite"][1]]]
    title = "舰队压缩后勤"
    book = offer(
        "教材 · " + title,
        "fab",
        "manual",
        4500 * factor**2,
        10,
        need=need,
        stats={"course": SUBJECT, "pressRange": data["rangePerLevel"]},
    )
    assert book == BOOK
    folio[-1]["art"] = folio[2592]["art"]
    courses.append(
        dict(name=title, factor=factor, primary=data["primary"], secondary=data["secondary"], need=need, item=book)
    )


def read_official(table, key):
    from urllib.request import urlopen
    import gzip

    url = f"https://sde.evetech.net/tranquility/{RELEASE}/{table}/{key}.json"
    with urlopen(url, timeout=40) as resp:
        if resp.geturl() != url and not resp.geturl().startswith("https://sde.evetech.net/blobs/"):
            raise RuntimeError("unexpected source")
        raw = resp.read()
        return json.loads(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify-source", action="store_true")
    options = parser.parse_args()
    row = json.loads(SOURCE.read_bytes())
    if options.verify_source:
        assert row == numerical(read_official)
    baseline = json.loads((DIRECTORY / "shipgear.json").read_bytes())
    assert (row["release"], row["build"]) == (baseline["release"], baseline["build"])
    assert row["metres"] == [44000, 83000, 144000] and row["rangePerLevel"] == 10
    current = json.loads((DIRECTORY.parents[1] / "internal/sim/territory.json").read_bytes())
    verify_equipment(row["modules"], baseline, current["articles"])
    assert current["courses"][SUBJECT]["item"] == BOOK
    assert current["articles"][BOOK - 5000]["stats"] == dict(course=SUBJECT, pressRange=row["rangePerLevel"])
    print("PASS", len(CORES), "cores,", len(MODULES), "compressors, statistics, fuel, materials and skill gates")
    print(
        "PASS",
        row["release"],
        len(MODULES),
        "compressors, base to V",
        [(r, r * (100 + 5 * row["rangePerLevel"]) // 100) for r in row["metres"]],
    )
