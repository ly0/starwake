"""Pairs of industrial gases and their tenfold fleet compression grades."""

import argparse
import json
from pathlib import Path

# In chamber color order, then cage size. IDs are numeric SDE lookup keys.
MYCO = [*range(28694, 28702)]
CYTO = [25268, 25279, 25275, 25273, 25277, 25276, 25278, 25274]
CAGES = list(range(30370, 30379))
RAW = MYCO + CYTO + CAGES
PACKED = [
    62377,
    *range(62379, 62386),
    62396,
    62386,
    62387,
    62390,
    62391,
    62392,
    62393,
    62394,
    62399,
    62397,
    62398,
    62403,
    62400,
    62402,
    62404,
    62406,
    62405,
]
LITRES = [10000] * 16 + [1000, 1000, 1000, 2000, 2000, 2000, 5000, 5000, 10000]
LOOKUP = {k: 8465 + i for i, k in enumerate(RAW + PACKED)}
COLORS = ["琥珀", "晴蓝", "粉青", "赤金", "青柠", "孔雀", "丹朱", "碧海"]
SIZE = [50, 60, 70, 72, 84, 28, 32, 320, 540]


def verify(folder):
    table = {}
    with (folder / "types.jsonl").open("rb") as f:
        for line in f:
            row = json.loads(line)
            if row["typeID"] in LOOKUP:
                assert row["published"]
                table[row["typeID"]] = row
    assert len(table) == len(LOOKUP) == 50 and len(LITRES) == len(RAW) == len(PACKED)
    for k, w, q in zip(RAW, PACKED, LITRES):
        raw, packed = table[k], table[w]
        assert round(raw["volume"] * 1000) == q
        assert round(packed["volume"] * 1000) * 10 == q
        assert packed["name"]["en"] == "Compressed " + raw["name"]["en"]
    print(len(RAW), "collector grades,", len(PACKED), "compressed grades")


def install(offer, goods):
    names = [shade + tail for tail in ("绒雾", "焰雾") for shade in COLORS]
    names.extend(f"笼状碳气 · {n}" for n in SIZE)
    prices = [1100 + 21 * k for k in range(8)] + [3650 + 85 * k for k in range(8)]
    prices += [570, 662, 800, 1482, 996, 1020, 2250, 6630, 9590]
    for compressed in (False, True):
        for j, (label, price, litres) in enumerate(zip(names, prices, LITRES)):
            kind = 1 if j < 8 else 2 if j < 16 else 3
            tone = j % 8 if kind < 3 else SIZE[j - 16]
            pair = 8465 + j if compressed else 8490 + j
            idx = offer(
                ("压缩 · " if compressed else "") + label,
                "cloudGas",
                "compactCloud" if compressed else "naturalCloud",
                price,
                litres // 10 if compressed else litres,
                stats={"atmosphere": kind, "spectrum": tone, "twin": pair},
                npc=False,
            )
            assert idx == 8465 + j + 25 * compressed
            goods[-1]["art"] = idx


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--verify", required=True, type=Path)
    verify(p.parse_args().verify)
