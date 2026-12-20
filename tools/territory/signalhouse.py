"""Original harbour signal suites. Audit the public numeric effects using
the individual typeDogma files for Tranquility build 3857798.
"""

import sys
from pathlib import Path
import json

BASE = Path(__file__).resolve().parent
SENSES = BASE / "signalhouse.json"
# Source, local id, response, name, capacitor, falloff, response properties.
SYSTEMS = [
    [47368, 5350, "dampen", "遥感抑制器 II", 480, 180000, -61],
    [47366, 5351, "illuminate", "目标标记器 II", 1200, 180000, 72],
    [47364, 5352, "distort", "复合武器扰断器 II", 480, 90000, -66, -41, -33, 55],
    [35941, 5353, "dampen", "遥感抑制器 I", 400, 150000, -55],
    [35947, 5354, "illuminate", "目标标记器 I", 1000, 150000, 65],
    [35945, 5355, "distort", "复合武器扰断器 I", 400, 75000, -60, -37, -30, 50],
    [47334, 5356, "interdict", "聚焦跃迁扰断器 II", 4800, 0, 100],
    [35949, 5357, "interdict", "聚焦跃迁扰断器 I", 4000, 0, 100],
    [47351, 5358, "web", "停滞缠绕网 II", 3600, 0, -75],
    [35943, 5359, "web", "停滞缠绕网 I", 3000, 0, -70],
    [47338, 5360, "jammer", "可调频谱干扰器 II", 3600, 90000, 36],
    [35940, 5361, "jammer", "可调频谱干扰器 I", 3000, 75000, 30],
    [46577, 5362, "jammer", "可调频谱干扰器 · 深潮", 3000, 97500, 39],
]
SCRIPTS = (
    (37821, "引力", 1),
    (37822, "激光", 2),
    (37823, "磁力", 3),
    (37824, "雷达", 4),
    (47336, "近距扰频", 0),
)
BANDS = (211, 209, 210, 208)


def install(offer, rows, courses):
    for _, k, mode, label, energy, falloff, amount, *terms in SYSTEMS:
        a = rows[k - 5000]
        assert a["branch"] == "control" and a["slot"] == 2
        b = a["stats"]
        a.update(
            name=a["maker"] + " · " + label,
            art=k,
            role=mode,
            tier=4 if k == 5362 else b.get("tech", 1),
        )
        b.update(drawGJ=energy, cycleMS=b["ms"], lossM=falloff)
        if mode == "distort":
            velocity, duration, size = terms
            b.update(
                optimalPct=amount,
                falloffPct=amount,
                trackingPct=amount,
                flightPct=duration,
                velocityPct=velocity,
                blastSizePct=size,
                blastSpeedPct=-size,
            )
        elif mode == "jammer":
            b.update(jamPower=amount, family=1549, reloadMS=0.01)
        elif mode == "interdict":
            b.update(points=amount, family=1551, reloadMS=0.01, recastMS=60000)
        elif mode == "web":
            b.update(speedPct=amount, recastMS=60000)
        elif mode == "illuminate":
            b.update(bloomPct=amount)
        else:
            assert mode == "dampen" and b["target"] == b["lock"] == amount
    for n, (_, label, channel) in enumerate(SCRIPTS):
        stats = (
            dict(family=1549, tune=channel, channelPct=100, sidePct=-50)
            if channel
            else dict(family=1551, scramReachPct=-70, cutDrive=1)
        )
        k = offer(
            "城防脚本 · " + label + ("定频" if channel else ""),
            "relayCode",
            "wallCode",
            4000 if channel else 18000,
            1000,
            stats=stats,
            maker="觅潮",
        )
        assert k == 8335 + n
        rows[-1]["art"] = k
    need = [[3, 1], [72, 1]]
    assert len(courses) == 290 and courses[72]["name"] == "CPU管理学"
    book = offer(
        "教材 · 建筑电子系统",
        "piloting",
        "manual",
        5000000,
        10,
        need=need,
        stats=dict(course=290),
    )
    assert book == 8340
    rows[-1]["art"] = 6839
    courses.append(
        dict(
            name="建筑电子系统", factor=2, primary=3, secondary=4, need=need, item=book
        )
    )
    spec = json.loads(SENSES.read_bytes())
    assert len(spec) == 206 and all(1 <= k <= 4 and 1 <= n <= 512 for k, n in spec)
    return spec


def profile(root):
    def attr(i):
        blob = json.loads((root / f"typeDogma-{i}.json").read_bytes())
        return {a["attributeID"]: a["value"] for a in blob["dogmaAttributes"]}

    return attr


def hulls(src):
    lines = (BASE.parent / "ship/pioneer/lines.txt").read_text().splitlines()
    result = []
    for line in lines:
        if not line or line.startswith("#"):
            continue
        for i in map(int, line.split()[5].split(",")):
            a = src(i)
            [(band, power)] = [
                (b, a[k]) for b, k in enumerate(BANDS, 1) if a.get(k, 0) > 0
            ]
            assert int(power) == power
            result.append([band, int(power)])
    assert len(result) == 206
    return result


def verify(src, db):
    rows = db["articles"]
    assert hulls(src) == db["sensors"]
    for i, k, mode, *_ in SYSTEMS:
        a = src(i)
        b = rows[k - 5000]["stats"]
        assert all(
            a[n] == b[j]
            for n, j in [
                (9, "hp"),
                (30, "mw"),
                (50, "cpu"),
                (54, "reach"),
                (73, "cycleMS"),
                (6, "drawGJ"),
            ]
        )
        assert all(
            a.get(n, 0) == b.get(j, 0)
            for n, j in [
                (2044, "lossM"),
                (669, "recastMS"),
                (604, "family"),
                (1795, "reloadMS"),
                (1544, "max"),
            ]
        )
        assert a.get(422, 1) == b.get("tech", 1)
        if mode == "distort":
            for n, name in [
                (349, "falloff"),
                (351, "optimal"),
                (547, "velocity"),
                (596, "flight"),
                (767, "tracking"),
                (847, "blastSpeed"),
                (848, "blastSize"),
            ]:
                assert a[n] == b[name + "Pct"]
        if mode == "jammer":
            assert all(a[n] == b["jamPower"] for n in range(238, 242))
        if mode == "interdict":
            assert a[105] == b["points"] and a[1350] == 0
        if mode == "web":
            assert a[20] == b["speedPct"]
        if mode == "illuminate":
            assert a[554] == b["bloomPct"]
        if mode == "dampen":
            assert a[566] == b["lock"] and a[309] == b["target"]
        assert {a[n] for n in [1298, 1299, 1300]} == {1657, 1404, 1406}
    for n, (i, _, kind) in enumerate(SCRIPTS):
        a = src(i)
        b = rows[3335 + n]["stats"]
        if kind:
            assert [a[j] for j in range(2072, 2076)] == [
                b["channelPct"] if j == kind else b["sidePct"] for j in range(1, 5)
            ]
        else:
            assert a[1327] == b["scramReachPct"] and a[1350] == b["cutDrive"]
    c = src(37798)
    assert (
        c[317] == -3
        and c[275] == 2
        and {c[182]: c[277], c[183]: c[278]} == {3426: 1, 11584: 1}
    )
    print(
        "13 control mounts, 5 reusable scripts, 206 receiver profiles and skill verified"
    )


if __name__ == "__main__":
    action, source = sys.argv[1:]
    read = profile(Path(source))
    if action == "--import":
        SENSES.write_text(json.dumps(hulls(read), separators=(",", ":")) + "\n")
    else:
        assert action == "--verify"
        effect = json.loads((Path(source) / "dogmaEffects-6400.json").read_bytes())
        assert {
            row["groupID"]
            for row in effect["modifierInfo"]
            if row["modifiedAttributeID"] == 6 and row["modifyingAttributeID"] == 317
        } == {1332, 1441, 1442}
        verify(
            read,
            json.loads((BASE.parents[1] / "internal/sim/territory.json").read_bytes()),
        )
