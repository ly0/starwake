"""Published launchers, round geometry, targeting and siege clocks.
Only the numeric fittings are sourced. Do not renumber existing physical items.
"""

import argparse
import json
from pathlib import Path

# Reference, local ID, role, cycle, reload, stock group, capacity (cubic metres).
RACKS = [
    (47298, 5393, "bastion", 2400, 10000, 1547, 33),
    (35922, 5394, "bastion", 3000, 10000, 1547, 25),
    (47325, 5395, "picket", 48000, 60000, 1548, 400),
    (35923, 5396, "picket", 60000, 60000, 1548, 300),
    (47323, 5397, "rampart", 12000, 10000, 1546, 20),
    (35921, 5398, "rampart", 15000, 10000, 1546, 15),
]

# Reference, family, velocity, duration, signature, expansion, damage per band.
SHELLS = [
    (37848, 1547, 15000, 95000, 100, 200, 100, 2180, "燕梭 · 轻型城防导弹"),
    (37847, 1547, 10500, 105000, 200, 100, 300, 5640, "海隼 · 重型城防导弹"),
    (37846, 1547, 9000, 115000, 500, 60, 600, 8300, "天鸢 · 城防巡航导弹"),
    (37844, 1546, 9000, 100000, 15000, 70, 6000, 30600, "白鲸 · 超大型城防巡航导弹"),
    (37843, 1546, 6000, 140000, 25000, 50, 12600, 57800, "玄鲸 · 超重型城防鱼雷"),
    (37850, 1548, 3000, 400000, 100, 100, 700, 1350000, "轻岚 · 轻型制导炸弹"),
    (37849, 1548, 2500, 400000, 500, 100, 2400, 2640000, "暮岚 · 重型制导炸弹"),
]

# Current IDs, matching existing Starwake profiles by hull fittings.
BASES = [
    (35832, 40, 7, 0),
    (35833, 40, 7, 20),
    (35834, 40, 7, 30),
    (47514, 40, 7, 20),
    (47515, 40, 7, 20),
    (47516, 40, 7, 20),
    (47513, 40, 7, 20),
    (47512, 40, 7, 20),
    (40340, 40, 7, 35),
    (35825, 65, 8, 0),
    (35826, 55, 8, 20),
    (35827, 45, 8, 30),
    (35835, 40, 8, 0),
    (35836, 40, 8, 20),
]


def check(source, rows):
    def load(i):
        return json.loads((source / f"{i}.json").read_bytes())

    def attrs(i):
        return {int(k): v["value"] for k, v in load(i)["dogma_attributes"].items()}

    for i, (num, res, locks, bonus) in enumerate(BASES, 332):
        a = attrs(num)
        b = rows[i]["stats"]
        assert (a[564], a[192], -a.get(2749, 0)) == (res, locks, bonus)
        assert (a[48], a[11], a[76], a[101]) == (
            b["cpu"],
            b["mw"],
            b["reach"],
            b["hard"],
        ), i
    for num, idx, role, period, reload, family, cap in RACKS:
        t, a = load(num), attrs(num)
        b = rows[idx - 5000]["stats"]
        assert t["published"] and t["capacity"] == cap == b["storage"]
        assert (a[50], a[30], a[51], a[1795], a[604]) == (
            b["cpu"],
            b["mw"],
            period,
            reload,
            family,
        )
        assert bool(a.get(1970)) == (role == "picket")
        assert b.get("tech", 1) == a.get(422, 1)
        if role == "picket":
            assert a[1544] == a[763] == a[2581] == b["max"] == 1
            assert {r[0] for r in BASES if r[3]} == {
                int(k) for k in a.values() if k in {r[0] for r in BASES}
            }
    for num, family, speed, life, cloud, expansion, band, _, _ in SHELLS:
        t, a = load(num), attrs(num)
        assert t["published"] and t["group_id"] == family
        assert (a[37], a[281], a[654], a[653], a[1353], a[9]) == (
            speed,
            life,
            cloud,
            expansion,
            0.944,
            4000000,
        )
        assert all(a[i] == band for i in (114, 116, 117, 118))
        assert (t["volume"], a.get(99, 0)) == (
            (100, 20000) if family == 1548 else (0.5, 0)
        )
    groups = {1546, 1547, 1548}
    ids = [i for g in groups for i in load("groups-" + str(g))["type_ids"]]
    assert sorted(t[0] for t in SHELLS) == sorted(
        n for n in ids if load(n)["published"]
    )
    assert load(37796)["required_skills"] == {"3319": 1, "11584": 1}
    assert [attrs(37796)[i] for i in (275, 292, 180, 181)] == [2, 2, 166, 168]


def install(offer, rows, courses):
    for i, (_, res, locks, bonus) in enumerate(BASES, 332):
        rows[i]["stats"].update(radarRes=res, locks=locks, fieldBonus=bonus)
    names = {
        "picket": "制导炸弹发射器",
        "bastion": "多用途导弹发射器",
        "rampart": "反旗舰导弹发射器",
    }
    for _, idx, role, cycle, reload, family, cap in RACKS:
        m = rows[idx - 5000]
        assert m["role"] == role and m["stats"]["storage"] == cap
        m["art"] = idx
        m["stats"].update(cycleMS=cycle, reloadMS=reload, family=family)
        # Keep the old part name searchable for saved fits.
        m["name"] += (
            " · " + names[role] + (" II" if m["stats"].get("tech") == 2 else " I")
        )
    for i, (_, family, speed, life, cloud, expansion, band, price, name) in enumerate(
        SHELLS, 8324
    ):
        stats = dict(
            velocity=speed,
            durationMS=life,
            explosionRadius=cloud,
            expansion=expansion,
            exponent=0.944,
            hp=4000000,
            family=family,
            band=band,
        )
        bomb = family == 1548
        if bomb:
            stats.update(radiusM=20000)
        k = offer(
            name,
            "siegeStock",
            {1546: "siegeXL", 1547: "siegeMissile", 1548: "siegeBomb"}[family],
            price,
            100000 if bomb else 500,
            stats=stats,
            maker=name.split(" · ")[0],
        )
        assert k == i
        rows[-1]["art"] = k
    assert courses[3]["name"] == "轨道锚定" and courses[227]["name"] == "导弹发射器操作"
    assert len(courses) == 287
    prior = [[3, 1], [227, 1]]
    book = offer(
        "教材 · 建筑导弹系统",
        "piloting",
        "manual",
        1050000,
        10,
        need=prior,
        stats=dict(course=287),
    )
    assert book == 8331
    rows[-1]["art"] = 6839
    courses.append(
        dict(
            name="建筑导弹系统", factor=2, primary=3, secondary=4, need=prior, item=book
        )
    )


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--check", type=Path, required=True)
    rows = json.loads(
        (
            Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
        ).read_bytes()
    )["articles"]
    check(args.parse_args().check, rows)
    print(
        "Verified 14 installations, six launcher models, seven published munitions and one skill."
    )
