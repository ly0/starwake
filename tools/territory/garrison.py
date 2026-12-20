"""Capacity in m³ and independent launch restrictions for stationary wings."""

import json
from pathlib import Path
import sys

from bulwark import BASES

# Original station family order. Only numeric attributes enter the registry.
CAPACITY = (
    200000,
    300000,
    400000,
    350000,
    375000,
    350000,
    400000,
    400000,
    500000,
    0,
    300000,
    400000,
    0,
    300000,
)
FIELDS = {
    "airStore": (2055, "fighterCapacity"),
    "tubes": (2216, "fighterTubes"),
    "light": (2737, "fighterStandupLightSlots"),
    "support": (2738, "fighterStandupSupportSlots"),
    "heavy": (2739, "fighterStandupHeavySlots"),
}


def facilities(rows):
    for i, ((number, *_), volume) in enumerate(zip(BASES, CAPACITY, strict=True)):
        item = rows[332 + i]
        assert item["id"] == 5332 + i
        stats = item["stats"]
        assert bool(stats.get("tubes")) == bool(volume)
        yield number, volume, stats


def install(rows):
    for _, volume, stats in facilities(rows):
        if volume:
            stats["airStore"] = volume


def verify(base, rows):
    def source(key, n):
        return json.loads((base / f"{key}-{n}.json").read_bytes())

    assert json.loads((base / "release.json").read_bytes())["buildNumber"] == 3857798
    for n, word in FIELDS.values():
        assert source("dogmaAttributes", n)["name"] == word
    for number, _, stats in facilities(rows):
        data = {
            a["attributeID"]: a["value"]
            for a in source("typeDogma", number)["dogmaAttributes"]
        }
        for key, (n, _) in FIELDS.items():
            assert stats.get(key, 0) == data.get(n, 0), (number, key)
    wings = [a for a in rows if a["branch"] == "fighter" and a["stats"].get("bay") == 1]
    assert len(wings) == 41 and {a["role"] for a in wings} == {
        "heavy",
        "light",
        "support",
    }
    print("14 facilities, 5 attributes per facility, 41 station fighter models")


if __name__ == "__main__":
    assert sys.argv[1] == "--verify"
    registry = Path(__file__).resolve().parents[2] / "internal/sim/territory.json"
    verify(Path(sys.argv[2]), json.loads(registry.read_bytes())["articles"])
