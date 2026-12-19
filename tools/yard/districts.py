"""Distribute independent local designs over the actual gate network.

A byte per star carries the ordinal for each berth. Offices never change
their function, numeric reference radius, waypoint, or compact allocation.
The ordinal of a main port uses the top two bits, even for a second forge
in a system whose regional capital class would otherwise duplicate it.
"""
from collections import Counter

# Base profile used for the gauge only, in the order of new models 18..24.
GAUGES = [2, 2, 9, 9, 8, 10, 7]
SHIFTS = {1: 6, 2: 0, 3: 2, 4: 4, 5: 5}
COMPACT = {2: 4, 3: 8, 4: 16}
FAMILIES = {2: 2, 3: 9, 4: 8, 5: 7}


def primary(star, chart, sectors):
    i = star["id"]
    regional = sectors[i % len(sectors)]["portClass"]
    if i == chart["regions"][star["region"]]["capital"]:
        return regional
    if star["star"] in (5, 6):
        return 12
    if len(star["links"]) == 1:
        return 11
    if len(star["links"]) >= 4:
        return 5
    return 10 if star["security"] < .5 else regional


def districts(chart, sectors, compact):
    stars = chart["stars"]
    blueprints = {f: [f] + [18 + j for j, k in enumerate(GAUGES) if k == f]
                  for f in sorted(set(FAMILIES.values()) | {10})}
    groups = {k: [] for k in blueprints}
    result = [0] * len(stars)
    for s in stars:
        i = s["id"]
        for way in s["ways"]:
            role = way[5]
            if role == 1:
                f = primary(s, chart, sectors)
            else:
                if role not in FAMILIES or compact[i] & COMPACT.get(role, 0):
                    continue
                f = FAMILIES[role]
            if f in groups:
                groups[f].append((i, role))

    for f, sites in groups.items():
        choices = range(len(blueprints[f]))
        assigned, count = {}, Counter()
        # Lay out junctions first. Minimise repetitions at both ends of
        # a gate, then distribute the remaining work between the yards.
        sites.sort(key=lambda p: (p[0] > 1, -len(stars[p[0]]["links"]), p))
        for _ in range(5):
            for i, role in sites:
                here = assigned.setdefault(i, {})
                if role in here:
                    count[here.pop(role)] -= 1
                adjacent = Counter(c for j in stars[i]["links"] for c in assigned.get(j, {}).values())
                def score(c):
                    return (c in here.values(), i <= 1 and c != 0,
                            adjacent[c] * len(sites) + 4 * count[c], c)
                selected = min(choices, key=score)
                here[role] = selected
                count[selected] += 1
        for i, roles in assigned.items():
            assert len(set(roles.values())) == len(roles)
            for role, ordinal in roles.items():
                result[i] |= ordinal << SHIFTS[role]
        print("port designs", {blueprints[f][c]: count[c] for c in choices})
        assert max(count.values()) < .09 * 15206
    assert all(0 <= code < 256 for code in result) and result[:2] == [0, 0]
    return result
