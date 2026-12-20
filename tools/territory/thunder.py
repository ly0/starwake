"""XL chain projector and its integrated fire-control rig. Numeric cross-check
against individual type records from Tranquility build 3857798.
"""

import json
import sys
from pathlib import Path

GUN = {
    6: "drawGJ",
    9: "hp",
    30: "mw",
    50: "cpu",
    73: "cycleMS",
    114: "band",
    1544: "max",
    1839: "primeMS",
    2104: "jumpCount",
    2105: "jumpM",
    2106: "retain",
}
RIG = {
    9: "hp",
    1153: "cal",
    1544: "max",
    1547: "size",
    2277: "jumpExtra",
    2278: "retainExtra",
    2355: "law",
    2356: "rim",
    2357: "dark",
    2434: "lockExtra",
    2435: "resolutionPct",
    2436: "flakReachPct",
    2437: "flakCostPct",
    2748: "lockReachPct",
}


def install(offer, rows, courses):
    a = rows[399]
    assert a["id"] == 5399 and a["role"] == "star"
    a["name"] = "滨湾 天弧 · 城塞末日投射器"
    a["stats"].update(
        drawGJ=160000,
        cycleMS=600000,
        band=1000000,
        primeMS=13750,
        jumpCount=5,
        jumpM=20000,
        retain=0.85,
    )
    # The legacy label followed enumeration order. Preserve calibration,
    # economy and fitting identities, including deployed instances.
    for k, tier, n, loss, cap, res, reach, cost, lock in (
        (5485, 1, 3, 0.02, 2, 100, 500, -30, 10),
        (5468, 2, 5, 0.05, 5, 150, 600, -35, 15),
    ):
        a = rows[k - 5000]
        assert a["stats"]["domain"] == 17 and a["stats"]["cal"] == (tier + 1) * 50
        a["name"] = a["maker"] + " 超大型末日武器协同改装 " + "I" * tier
        a.update(art=k, tier=tier)
        a["stats"].update(
            jumpExtra=n,
            retainExtra=loss,
            lockExtra=cap,
            resolutionPct=res,
            flakReachPct=reach,
            flakCostPct=cost,
            lockReachPct=lock,
        )
    assert courses[41]["name"] == "基础科学" and courses[3]["name"] == "轨道锚定"
    need = [[3, 1], [41, 1]]
    book = offer(
        "教材 · 建筑毁灭武器操控",
        "piloting",
        "manual",
        5000000,
        10,
        need=need,
        stats=dict(course=289),
    )
    assert book == 8334 and len(courses) == 289
    rows[-1]["art"] = 6839
    courses.append(
        dict(
            name="建筑毁灭武器操控",
            factor=2,
            primary=3,
            secondary=4,
            need=need,
            item=book,
        )
    )


def validate(folder, rows):
    def fetch(group, number):
        return json.loads((folder / f"{group}-{number}.json").read_bytes())

    def values(number):
        return {
            x["attributeID"]: x["value"]
            for x in fetch("typeDogma", number)["dogmaAttributes"]
        }

    for i, k, fields in ((35928, 5399, GUN), (37274, 5485, RIG), (37275, 5468, RIG)):
        src = values(i)
        a = rows[k - 5000]
        assert fetch("types", i)["published"]
        for key, name in fields.items():
            assert a["stats"][name] == src[key], (i, key, name)
        if fields == RIG:
            assert a["tier"] == src.get(422, 1)
        else:
            assert a["stats"]["ms"] == src[73]
            assert src[114] == src[116] == src[117] == src[118]
            assert {src[1302], src[1303]} == {35834, 40340}
            assert src[189] == 77 and src[1970] == 1
    allowed = fetch("typeLists", 77)
    assert set(allowed["includedGroupIDs"]) == {
        30,
        659,
        547,
        485,
        1538,
        883,
        4594,
        5120,
    }
    assert not any(
        allowed[k] for k in allowed if k.endswith("IDs") and k != "includedGroupIDs"
    )
    book = rows[3334]
    s = values(37797)
    assert s[66] == -2 and s[275] == 2
    assert {s[182]: s[277], s[183]: s[278]} == {3402: 1, 11584: 1}
    t = fetch("types", 37797)
    assert book["price"] == t["basePrice"] and book["volume"] == t["volume"] * 1000
    print("XL projector / 8 target groups / 2 rigs / course verified")


if __name__ == "__main__":
    assert sys.argv[1] == "--verify"
    path = Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
    validate(Path(sys.argv[2]), json.loads(path.read_bytes())["articles"])
