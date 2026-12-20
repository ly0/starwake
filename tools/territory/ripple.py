"""Seven aimed deck projectors. Numeric records from build 3857798."""

import sys
import json
from pathlib import Path
from signalhouse import profile

ROWS = [
    [
        35944,
        5363,
        "drain",
        "电容溃流",
        19000,
        90,
        0,
        {"neutralGJ": 4000, "filterM": 500},
    ],
    [47073, 5364, "bubble", "跃迁封锁", 30000, 150, 60, {}],
    [47072, 5365, "illuminate", "信号辉映", 12000, 90, 60, {"bloomPct": 50}],
    [47071, 5366, "web", "停滞网幕", 18000, 120, 40, {"speedPct": -55}],
    [
        47074,
        5367,
        "distort",
        "复合扰断",
        13000,
        90,
        60,
        {
            "optimalPct": -40,
            "trackingPct": -40,
            "falloffPct": -40,
            "velocityPct": -22,
            "flightPct": -22,
            "blastSizePct": 28,
            "blastSpeedPct": -28,
        },
    ],
    [47070, 5368, "dampen", "遥感压制", 13500, 90, 60, {"target": -36, "lock": -36}],
    [47069, 5369, "jammer", "全频阻塞", 15000, 90, 40, {"jamPower": 10}],
]


def install(folio):
    for _, k, kind, label, cost, cycle, duration, stats in ROWS:
        a = folio[k - 5000]
        b = a["stats"]
        assert a["branch"] == "control" and a["slot"] == 2 and b["reach"] == 300000
        a.update(
            name=a["maker"] + " · 涟波投射器 · " + label,
            role="ripple" + kind.title(),
            art=k,
        )
        b.update(
            drawGJ=cost,
            cycleMS=cycle * 1000,
            warningMS=20000,
            effectMS=duration * 1000,
            radiusM=10000,
            secMax=int(kind != "bubble"),
            single=1,
            **stats,
        )
        b.pop("ms", None)


def verify(read):
    data = json.loads(
        (
            Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
        ).read_bytes()
    )
    for i, k, mode, _, _, _, _, _ in ROWS:
        a = read(i)
        b = data["articles"][k - 5000]["stats"]
        assert b["cycleMS"] == next(
            a[key] for key in (73, 2397, 2398, 2399, 2400) if key in a
        )
        for key, index in dict(
            drawGJ=6,
            hp=9,
            mw=30,
            cpu=50,
            reach=54,
            radiusM=2279,
            warningMS=2262,
            effectMS=2280,
            secMax=2581,
            single=2431,
            filterM=2281,
            neutralGJ=97,
            optimalPct=351,
            trackingPct=767,
            falloffPct=349,
            velocityPct=547,
            flightPct=596,
            blastSizePct=848,
            blastSpeedPct=847,
            bloomPct=554,
            speedPct=20,
            lock=566,
            target=309,
            wild=1074,
            jamPower=238,
        ).items():
            assert b.get(key, 0) == a.get(index, 0), (k, key, index)
        assert a[1014] == a[2269] == 1 and a[2429] == 4 and a[2430] == 0
        assert {a[j] for j in (1298, 1299, 1300)} == {1404, 1406, 1657}
        if mode == "jammer":
            assert {a[n] for n in range(238, 242)} == {10}
    print("All seven aimed projector records verified")


if __name__ == "__main__":
    verify(profile(Path(sys.argv[1])))
