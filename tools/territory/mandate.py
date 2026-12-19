"""High-slot optical links. Equipment costs, titles and salvage are local.

Use --check DIR with six type records saved as <id>.json from the public
reference-data service. The offline catalogue keeps only numerical parameters.
"""
import argparse
import json
from pathlib import Path

# Reference type, level, seconds, metres, MW, tf, GJ, m3, speed ceiling (m/s).
NUMBERS = (
    (34593, 2, 300, 20000, 10, 1, 50, 20, 4000),
    (34595, 4, 120, 50000, 20, 5, 500, 20, 4000),
    (40307, 2, 300, 20000, 10, 1, 50, 10, 4200),
    (40308, 2, 300, 20000, 7, 1, 50, 10, 4000),
    (40309, 2, 300, 20000, 10, 1, 20, 10, 4000),
    (40310, 2, 300, 24000, 10, 1, 50, 10, 4000),
)
MARKS = ('顺潮', '顺潮', '墨汀', '汐草', '赤港', '望潮')


def verify(folder):
    for row in NUMBERS:
        ref = row[0]
        item = json.loads((folder/f'{ref}.json').read_bytes())
        assert item['type_id'] == ref and item['group_id'] == 1313
        assert item['required_skills'] == {'24242': row[1]}

        def value(n):
            return item['dogma_attributes'][str(n)]['value']

        assert (value(713), value(714), value(1544)) == (16275, 1, 1)
        assert row[2:] == (value(73)/1000, value(54), value(30), value(50),
                           value(6), item['volume'], value(2033)), ref


def install(offer, folio, courses, catalogue):
    assert courses[65]['name'] == '意识转存'
    assert folio[2689]['name'] == '锶包合物'
    ships = [i for i, frame in enumerate(catalogue['frames'])
             if i >= 8 and frame['slots'][0] and frame['cpu']]
    for j, (_, level, seconds, reach, grid, cpu, draw, size, ceiling) in enumerate(NUMBERS):
        flags = dict(disallowDocking=1, maxGroupFitted=1, disallowEarlyDeactivation=1,
                     speedLimit=ceiling, disallowActivateOnWarp=1)
        stats = dict(rack=1, cycleMS=seconds*1000, reachM=reach, drawGJ=draw,
                     cpu=cpu, mw=grid, fuelItem=7689, fuelCount=1)
        title = MARKS[j] + ' · ' + ('接管链 I', '接管链 II', '疾行接管链', '轻型接管链',
                                   '节能接管链', '远距接管链')[j]
        key = offer(title, 'mandate', 'mandate', [45000, 260000, 172000, 163000, 185000, 206000][j],
                    size*1000, need=[[65, level]], stats=stats, tier=2 if j == 1 else 1,
                    maker=MARKS[j], npc=j < 2)
        assert key == 8111+j
        folio[-1].update(art=key, flight=dict(family=1313, ships=ships, flags=flags))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', type=Path, required=True)
    verify(parser.parse_args().check)
    print('Verified six reference types, requirements and consumables.')
