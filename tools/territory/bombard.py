"""Starwake free-flight ammunition. Validate the physical and fitting data
against independently downloaded reference records, outside this tree."""

import argparse
import json
from pathlib import Path

# Source type, group, CPU, MW, magazine (litres), cycle, rearm, draw,
# signature increase, skill, level, yard, type, base price.
BAYS = [
    (27914, 862, 50, 10, 150000, 10000, 160000, 0, 10, 284, 1, "白垒", "炸弹发射器 I", 2720000),
    (4256, 862, 55, 10, 300000, 10000, 135000, 0, 12, 284, 5, "白垒", "炸弹发射器 II", 6550000),
    (44102, 512, 10, 2, 150, 5000, 120000, 5, 0, 285, 1, "西岬", "防卫导弹发射器 I", 1350000),
]

# Source type, group, speed, fuse, blast, cloud, armor, hull, drain, ECM,
# damage (EM, thermal, kinetic, explosive), skill level, role and price.
SHOTS = [
    (
        27920,
        90,
        2500,
        12000,
        15000,
        400,
        88,
        20,
        0,
        0,
        (5800, 0, 0, 0),
        1,
        "bombEM",
        "弧光 · 电磁炸弹",
        418000,
    ),
    (
        27916,
        90,
        2500,
        12000,
        15000,
        400,
        88,
        20,
        0,
        0,
        (0, 5800, 0, 0),
        1,
        "bombHeat",
        "赤星 · 热能炸弹",
        418000,
    ),
    (
        27912,
        90,
        2500,
        12000,
        15000,
        400,
        88,
        20,
        0,
        0,
        (0, 0, 5800, 0),
        1,
        "bombKinetic",
        "回山 · 动能炸弹",
        418000,
    ),
    (
        27918,
        90,
        2500,
        12000,
        15000,
        400,
        88,
        20,
        0,
        0,
        (0, 0, 0, 5800),
        1,
        "bombBlast",
        "岩溪 · 爆炸炸弹",
        418000,
    ),
    (
        27922,
        863,
        4000,
        7500,
        15000,
        400,
        240,
        50,
        0,
        12.5,
        (7, 7, 7, 7),
        3,
        "bombLock",
        "白噪 · 破锁炸弹",
        594000,
    ),
    (
        27924,
        864,
        2500,
        12000,
        15000,
        400,
        240,
        50,
        1800,
        0,
        (7, 7, 7, 7),
        4,
        "bombDrain",
        "电涌 · 毁电炸弹",
        664000,
    ),
    (
        34264,
        864,
        2000,
        15000,
        1,
        5000,
        600,
        50,
        15000,
        0,
        (7, 7, 7, 7),
        4,
        "bombFocus",
        "电涌 · 聚焦毁电炸弹",
        815000,
    ),
    (
        32782,
        88,
        10000,
        5000,
        0,
        10,
        0,
        5,
        0,
        0,
        (200, 200, 200, 200),
        1,
        "defender",
        "西岬 · 防卫导弹 I",
        3260,
    ),
]

BOOKS = [
    (28073, "炸弹投放", 4, 3, 4, [[232, 4]], 6500000),
    (3323, "防卫导弹", 2, 3, 4, [], 112000),
    (12093, "隐秘行动", 4, 4, 3, [[81, 3], [106, 5]], 4120000),
]


def verify(root):
    def ref(num):
        return json.loads((root / f"{num}.json").read_bytes())

    def attr(num):
        return {int(k): x["value"] for k, x in ref(num)["dogma_attributes"].items()}

    assert set(ref("grp1015")["type_ids"]) == {s[0] for s in SHOTS[:-1]}
    assert set(ref("grp862")["type_ids"]) == {27914, 4256}
    assert ref("grp512")["type_ids"] == [44102] and ref("grp88")["type_ids"] == [32782]
    for i, group, cpu, mw, cap, ms, delay, cost, sig, _, level, *_ in BAYS:
        b = ref(i)
        a = attr(i)
        assert b["group_id"] == group and b["published"] and b["volume"] == (5 if group == 512 else 50)
        assert b["required_skills"] == {str(3323 if group == 512 else 28073): level}
        assert 12 in map(int, b["dogma_effects"]) and 40 not in map(int, b["dogma_effects"])
        assert [a[k] for k in (50, 30, 51, 669, 1544, 1014, 1795)] == [cpu, mw, ms, delay, 1, 1, 10000]
        assert a[38] * 1000 == cap and a.get(6, 0) == cost and a.get(983, 0) == sig
        if group == 512:
            assert [a[k] for k in (1298, 1299, 1300, 1301, 604, 1920)] == [420, 541, 1534, 1305, 88, 1]
        else:
            assert [a[k] for k in (1298, 604, 605, 606, 1074, 2608)] == [834, 90, 863, 864, 1, 1]
    for i, group, speed, ms, radius, cloud, armor, hp, neut, ecm, bands, level, *_ in SHOTS:
        d = ref(i)
        a = attr(i)
        assert d["group_id"] == group and d["published"] and d["volume"] == (0.015 if group == 88 else 75)
        assert d["required_skills"] == {str(3323 if group == 88 else 28073): level}
        assert tuple(a[n] for n in (114, 118, 117, 116)) == bands
        assert (a[37], a[281], a.get(99, 0), a[654], a.get(265, 0), a[9]) == (
            speed,
            ms,
            radius,
            cloud,
            armor,
            hp,
        )
        assert a.get(97, 0) == neut and all(a.get(k, 0) == ecm for k in (238, 239, 240, 241))
        if group != 88:
            assert a[552] == 400 and a[107] == radius and speed * ms == 30000000
        if group == 90:
            assert a[(267, 270, 269, 268)[bands.index(5800)]] == 0.002
    for i, _, factor, first, second, *_ in BOOKS:
        a = attr(i)
        assert (a[275], a[180], a[181]) == (factor, 164 + first, 164 + second)
    assert attr(28073)[2807] == -10 and attr(3323)[547] == 10
    for i in [12038, 12034, 11377, 12032]:
        assert ref(i)["group_id"] == 834
        assert any(s["bonus"] == 5 for s in ref(i)["traits"]["types"]["12093"].values())


def install(offer, folio, courses, catalog):
    assert len(courses) == 284 and [courses[k]["name"] for k in (81, 106, 232)] == [
        "舰船指挥",
        "电子学升级",
        "导弹轰炸",
    ]
    for which, (
        _,
        group,
        cpu,
        mw,
        mag,
        cycle,
        cool,
        draw,
        sig,
        skill,
        level,
        yard,
        name,
        price,
    ) in enumerate(BAYS):
        defense = group == 512
        stats = dict(rack=1, cpu=cpu, mw=mw, drawGJ=draw, cycleMS=cycle, magazine=mag, signatureM=sig)
        flags = dict(
            maxGroupFitted=1,
            reloadTime=10000,
            disallowRepeatingActivation=1,
            moduleReactivationDelay=cool,
            disallowEarlyDeactivation=1,
        )
        if defense:
            flags.update(chargeGroup1=88, disallowActivateInForcefield=1)
            lines = ("DS", "TS", "CD", "ID")
        else:
            flags.update(
                chargeGroup1=90,
                chargeGroup2=863,
                chargeGroup3=864,
                minVelocityActivationLimit=1,
                disallowInEmpireSpace=1,
                allowInFullyCorruptedLowSec=1,
            )
            lines = ("FB",)
        ships = [i for i, x in enumerate(catalog["hulls"]) if x.get("line") in lines]
        assert len(ships) == (16 if defense else 4)
        n = offer(
            yard + " · " + name,
            "bombBay",
            "defenseBay" if defense else "bombBay",
            price,
            5000 if defense else 50000,
            tier=2 if which == 1 else 1,
            need=[[skill, level]],
            stats=stats,
            maker=yard,
        )
        assert n == 8310 + which
        folio[-1].update(art=n, flight=dict(family=group, ships=ships, flags=flags))
    for i, (
        _,
        group,
        speed,
        ms,
        radius,
        cloud,
        armor,
        hp,
        drain,
        jam,
        bands,
        lv,
        role,
        name,
        price,
    ) in enumerate(SHOTS):
        defense = group == 88
        stats = dict(
            velocity=speed,
            durationMS=ms,
            radiusM=radius,
            explosionRadius=cloud,
            armor=armor,
            hp=hp,
            neutralGJ=drain,
            jam=jam,
            signature=0 if defense else 400,
        )
        flags = dict(zip(("emDamage", "thermalDamage", "kineticDamage", "explosiveDamage"), bands))
        if group == 90:
            flags.update(armorResonance=0.002)
        n = offer(
            name,
            "bombRound",
            role,
            price,
            15 if defense else 75000,
            need=[[285 if defense else 284, lv]],
            stats=stats,
            maker=name.split(" · ")[0],
        )
        assert n == 8313 + i
        folio[-1].update(art=n, flight=dict(family=group, ships=[], flags=flags))
    for _, name, factor, primary, secondary, prior, price in BOOKS:
        n = offer(
            "教材 · " + name, "piloting", "manual", price, 10, need=prior, stats=dict(course=len(courses))
        )
        folio[-1]["art"] = 6839
        courses.append(
            dict(name=name, factor=factor, primary=primary, secondary=secondary, need=prior, item=n)
        )
    assert len(courses) == 287 and n == 8323


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", type=Path, required=True)
    verify(parser.parse_args().check)
    print("Checked two bomb racks, seven fuses, defender tube and missile, three skills and four bombers.")
