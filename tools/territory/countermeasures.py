"""Starwake high-slot field bypass devices. Offline numeric fitting inputs.

--check DIR accepts individual JSON type records from ref-data.everef.net/types/
and effect8120.json from ref-data.everef.net/dogma_effects/8120. No names,
prose, sounds, materials or images are read from these records.
"""
import argparse
import json
from pathlib import Path

# Reference, skill level, CPU, MW, charge in GJ, active ms, lockout ms.
MEASURES = (
    (58919, 4, 38, 1, 50, 10000, 100000),
    (58966, 4, 32, 1, 50, 12000, 130000),
    (58971, 4, 38, 1, 35, 12000, 130000),
    (58972, 5, 46, 1, 50, 15000, 150000),
)
LINE = (
    ('旅灯', '反拦截器 I', 64000),
    ('墨汀', '紧凑型反拦截器', 94000),
    ('星羽', '节能型反拦截器', 106000),
    ('旅灯', '反拦截器 II', 198000),
)


def verify(folder):
    for row in MEASURES:
        data = json.loads((folder/f'{row[0]}.json').read_bytes())
        assert data['group_id'] == 4117 and data['type_id'] == row[0] and data['published']
        assert data['required_skills'] == {'3455': row[1]} and data['volume'] == 5
        att = {int(k): v['value'] for k, v in data['dogma_attributes'].items()}
        assert tuple(att[k] for k in (50, 30, 6, 3115, 669)) == row[2:]
        assert tuple(att[k] for k in (1544, 309, 565, 3124)) == (1, -50, .5, -50)
        assert all(str(k) in data['dogma_effects'] for k in (12, 16, 2645, 2646, 8117, 8123))
    fleet = json.loads((folder/'11176.json').read_bytes())
    assert '8120' in fleet['dogma_effects']
    assert [fleet['dogma_attributes'][str(k)]['value'] for k in (2298, 2299, 2300)] == [-80, 100, 80]
    mods = json.loads((folder/'effect8120.json').read_bytes())['modifiers']
    assert {(q['modified_attribute_id'],q['modifying_attribute_id']) for q in mods} == {
        (309,2298),(669,2298),(3115,2299),(565,2300)}
    for ref in [11184, 11196, 11200]:
        assert '8120' not in json.loads((folder/f'{ref}.json').read_bytes())['dogma_effects']


def install(offer, folio, courses, catalog):
    assert courses[108]['name'] == '折航电容控制'
    # Rain swift, Fold mirror and Far cape are the original interceptor,
    # covert surveyor and general hauler. No bomber or freighter.
    allowed = [i for i, h in enumerate(catalog['hulls'])
               if i in (1, 3, 5) or h.get('line') in ('IN', 'WF', 'MX', 'HA', 'DT', 'BR')]
    assert len(allowed) == 27 and catalog['hulls'][23]['name']=='折线'
    for j, (_,level,cpu,mw,draw,active,cool) in enumerate(MEASURES):
        maker, title, price = LINE[j]
        stats = dict(rack=1, cpu=cpu, mw=mw, drawGJ=draw, cycleMS=active,
                     recastMS=cool, rangePenalty=-50, scanPenalty=-50, dronePenalty=-50)
        key = offer(maker+' · '+title, 'nullifier', 'nullifier', price, 5000,
                    need=[[108, level]], stats=stats, tier=2 if j==3 else 1, maker=maker)
        assert key == 8117+j
        flags=dict(maxGroupFitted=1, disallowEarlyDeactivation=1, disallowRepeatingActivation=1,
                   disallowActivateOnWarp=1, fleetFrame=23, fleetSeconds=100, fleetRelief=80)
        folio[-1].update(art=key, flight=dict(family=4117, ships=allowed, flags=flags))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', type=Path, required=True)
    verify(parser.parse_args().check)
    print('Verified four field bypass devices and hull-specific effects.')
