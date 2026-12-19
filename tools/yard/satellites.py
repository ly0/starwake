"""Derive the fixed, small satellite terminals used by both clients and simulation.

The sector chart, its service codes and the 13 original piers stay intact.
A site key is the local role within a star. Neither the order in which sectors
wake up nor changes to the save file affect the assigned building.
"""
from collections import defaultdict, deque


# Office number, base artwork, (type in the numeric reference, number in
# the service sample) and total in that service sample.  Only the smaller
# sizes in each distribution are new.  Other sites keep the local design.
# Sample by operation in the NPC station table, release 20261217T111834Z.
PROFILES = [
    (6, 6, [(2502, 17), (1932, 21)], 70),
    (2, 2, [(1928, 27)], 106),
    (3, 9, [(3868, 6)], 43),
    (4, 8, [(2501, 88)], 450),
]


def allocations(total, weights):
    """Largest remainders, with deterministic ties and exact total."""
    count = sum(weights)
    shares = [divmod(total * w, count) for w in weights]
    answer = [q for q, _ in shares]
    for i in sorted(range(len(weights)), key=lambda i: -shares[i][1])[:total - sum(answer)]:
        answer[i] += 1
    return answer


def satellite_layout(chart):
    stars = chart["stars"]
    capitals = [region["capital"] for region in chart["regions"]]
    # Shortest route from any regional capital on the immutable gate graph.
    distance = {i: 0 for i in capitals}
    queue = deque(capitals)
    while queue:
        i = queue.popleft()
        for j in stars[i]["links"]:
            if j not in distance:
                distance[j] = distance[i] + 1
                queue.append(j)
    assert len(distance) == len(stars) == 4096
    ids, families, offices = [], [], []
    layout = [0] * len(stars)
    for office, family, samples, reference in PROFILES:
        groups = defaultdict(list)
        for star in stars:
            sites = [w for w in star["ways"][1:] if w[5] == office]
            assert len(sites) <= 1
            if not sites:
                continue
            # Small campuses are common in safer districts. Low-throughput
            # ore and storage depots prefer short feeder routes away from
            # trunk lanes. Smaller repair facilities serve outer planets.
            i = star["id"]
            secondary = len(star["links"]) - min(4, distance[i]) * .25
            orbit = sum(sites[0][j] ** 2 for j in (0, 1, 6))
            priority = {
                6: (-star["security"], secondary, orbit),
                2: (len(star["belts"]), secondary, orbit),
                3: (secondary, -orbit),
                4: (secondary, len(star["belts"]), -orbit),
            }[office]
            groups[star["region"]].append((priority, i))
        regions = sorted(groups)
        counts = [len(groups[r]) for r in regions]
        weights = [n for _, n in samples]
        quota = (sum(counts) * sum(weights) + reference // 2) // reference
        # The training system has four small examples by design. Its
        # regional capital and its energy plant retain their original size.
        selected = []
        for region, n in zip(regions, allocations(quota, counts)):
            order = sorted(groups[region], key=lambda entry: (entry[1] != 0, entry))
            selected.extend(i for _, i in order[:n])
        assert len(selected) == quota and 0 in selected
        first = len(ids)
        subcounts = allocations(quota, weights)
        for model, _ in samples:
            ids.append(model)
            families.append(family)
            offices.append(office)
        # Interleave campus sizes across districts, including the 15,733 m
        # radius training example. All other services have one smaller type.
        for rank, i in enumerate(selected):
            alt = int(rank * subcounts[0] // quota == (rank - 1) * subcounts[0] // quota)
            layout[i] |= 1 << (first + alt)
        for j, n in enumerate(subcounts):
            assert sum(bool(b & (1 << (first + j))) for b in layout) == n
    assert len(ids) == 5 and offices == [6, 6, 2, 3, 4]
    return ids, families, layout
