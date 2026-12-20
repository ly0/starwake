"""Engineering equipment for inhabited installations. Verify the numbers
against a local public reference snapshot without retaining source artwork.
"""

from pathlib import Path
import json
import argparse
from bulwark import BASES

POWER = [
    (200000, 3600),
    (400000, 5760),
    (600000, 7200),
    (425000, 5760),
    (425000, 5760),
    (425000, 5760),
    (430000, 5760),
    (450000, 5760),
    (800000, 7200),
    (100000, 3600),
    (200000, 5760),
    (400000, 7200),
    (100000, 3600),
    (300000, 5760),
]
DRAIN = [
    # reference / product / reach / falloff / neutralisation / activation / signature
    (47332, 5376, 120, 120, 1800, 1000, 0),
    (47330, 5377, 180, 120, 12000, 6000, 15000),
    (35925, 5378, 100, 100, 1500, 1000, 0),
    (35924, 5379, 150, 100, 10000, 6000, 15000),
    (46575, 5380, 150, 150, 1900, 1000, 0),
]
FLAK = [(47327, 5385, 3000, 1800, 125), (35926, 5386, 2500, 1500, 100)]
PASSIVE = [
    (47353, 5374, 67, "cell", 62500),
    (47352, 5375, 67, "cell", 50000),
    (47358, 5381, 144, "cellTime", 0.88),
    (47356, 5382, 144, "cellTime", 0.90),
    (47347, 5383, 145, "grid", 1.15),
    (35965, 5384, 145, "grid", 1.1),
    (47362, 5387, 335, "bulk", 15),
    (47360, 5388, 335, "bulk", 10),
]


def install(offer, rows, courses):
    for i, (energy, t) in enumerate(POWER, 332):
        rows[i]["stats"].update(reserveGJ=energy, refillMS=t * 1000)
    for _, k, reach, fall, drain, draw, sig in DRAIN:
        a = rows[k - 5000]
        assert a["role"] == "drain" and a["stats"]["reach"] == reach * 1000
        a["name"] += " · " + (
            "深潮重型能量中和器"
            if k == 5380
            else ("超大型" if sig else "重型")
            + "能量中和器 "
            + ("II" if k < 5378 else "I")
        )
        a["art"] = k
        a["stats"].update(
            lossM=fall * 1000,
            neutralGJ=drain,
            drawGJ=draw,
            filterM=sig,
            cycleMS=a["stats"]["ms"],
        )
    for _, k, attr, name, n in PASSIVE:
        a = rows[k - 5000]
        if attr == 144:
            a["stats"][name] = n
        assert a["stats"][name] == n
        if k in (5374, 5375, 5381, 5382):
            a["art"] = k
    for _, k, r, draw, power in FLAK:
        a = rows[k - 5000]
        assert a["role"] == "repel"
        a["name"] += " · 点防御炮 " + ("II" if k == 5385 else "I")
        a["art"] = k
        a["stats"].update(
            radiusM=r,
            drawGJ=draw,
            cycleMS=12000,
            reloadMS=180000,
            family=4186,
            salvoUnits=200,
            flakPct=power,
        )
    k = offer(
        "布雨 · 点防御破片弹",
        "flak",
        "flakShot",
        1750,
        1000,
        stats=dict(band=250, family=4186),
        maker="布雨",
    )
    assert k == 8332
    rows[-1]["art"] = k
    assert len(courses) == 288 and courses[73]["name"] == "能量栅格管理学"
    need = [[3, 1], [73, 1]]
    book = offer(
        "教材 · 建筑工程系统",
        "piloting",
        "manual",
        1050000,
        10,
        need=need,
        stats=dict(course=288),
    )
    assert book == 8333
    rows[-1]["art"] = 6839
    courses.append(
        dict(
            name="建筑工程系统", factor=2, primary=3, secondary=4, need=need, item=book
        )
    )


def validate(source, rows):
    def read(i):
        return json.loads((source / f"{i}.json").read_bytes())

    def get(i):
        return {int(k): v["value"] for k, v in read(i)["dogma_attributes"].items()}

    ids = {r[0] for group in (FLAK, DRAIN, PASSIVE) for r in group}
    assert set(read("market_groups-2208")["child_market_group_ids"]) == {
        2220,
        2221,
        2222,
        2223,
        2224,
        2414,
    }
    assert ids == {
        i
        for k in read("market_groups-2208")["child_market_group_ids"]
        for i in read(f"market_groups-{k}")["type_ids"]
        if read(i)["published"]
    }
    for model, row in zip(BASES, rows[332:346], strict=True):
        a = get(model[0])
        b = row["stats"]
        assert (a[482], a[55]) == (b["reserveGJ"], b["refillMS"])
    for i, k, *_ in PASSIVE + DRAIN + FLAK:
        a = get(i)
        b = rows[k - 5000]["stats"]
        assert (
            a.get(30, 0) == b.get("mw", 0)
            and a[50] == b["cpu"]
            and a.get(422, 1) == b.get("tech", 1)
        )
        if a.get(73):
            assert b["ms"] == b["cycleMS"] == a[73] and b["drawGJ"] == a[6]
    for i, k, attribute, name, n in PASSIVE:
        assert rows[k - 5000]["stats"][name] == get(i)[attribute] == n
    for i, k, *_ in DRAIN:
        a = get(i)
        b = rows[k - 5000]["stats"]
        assert (a[54], a[2044], a[97], a.get(2451, 0)) == (
            b["reach"],
            b["lossM"],
            b["neutralGJ"],
            b["filterM"],
        )
    for i, k, *_ in FLAK:
        a = get(i)
        b = rows[k - 5000]["stats"]
        assert (a[99], a[56], a[604], a[1795], a[38], a[64] * 100) == (
            b["radiusM"],
            b["salvoUnits"],
            b["family"],
            b["reloadMS"],
            b["storage"],
            b["flakPct"],
        )
        assert b["max"] == a[1544] == a[978] == a[763] == a[1970] == 1
        assert {r[0] for r in BASES if r[3]} == {
            n for n in a.values() if n in {r[0] for r in BASES}
        }
    assert read("groups-4186")["type_ids"] == [63195] and read(63195)["volume"] == 1
    assert all(
        get(63195)[i] == rows[3332]["stats"]["band"] for i in [114, 116, 117, 118]
    )
    assert (
        read(37799)["required_skills"] == {"3413": 1, "11584": 1}
        and get(37799)[317] == -2
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--check", type=Path, required=True)
    validate(
        p.parse_args().check,
        json.loads(
            (
                Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
            ).read_bytes()
        )["articles"],
    )
    print(
        "Verified 14 capacitor banks, all 15 engineering devices, ammunition and course."
    )
