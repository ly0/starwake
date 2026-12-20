"""Numerical source checks for eight low-slot instruments and hull traits.
Download /groups/315 and /types/{id} JSON from ref-data.everef.net into
an external directory. Only the manually reviewed quantities below ship.
"""
import argparse
import json
from pathlib import Path

# Type, level, CPU, seconds, targeting and scan loss as percent.
VALUES = [
    (10998, 1, 30, 10, 50),
    (16297, 1, 29, 12, 48),
    (16299, 1, 27, 12, 46),
    (16301, 1, 26, 12, 44),
    (16303, 1, 24, 12, 42),
    (11640, 4, 35, 15, 40),
    (22875, 1, 22, 18, 44),
    (22877, 1, 20, 18, 40),
]
LINES = [
    ('葵仓', '稳芯器 I', 46000),
    ('璇海', '均流稳芯器', 71000),
    ('绸湾', '缓冲稳芯器', 108000),
    ('凉星', '层流稳芯器', 164000),
    ('深璃', '紧凑稳芯器', 283000),
    ('葵仓', '稳芯器 II', 354000),
    ('苍渡', '远航稳芯器', 1380000),
    ('泊雪', '勘界稳芯器', 2490000),
]

# Fleet keel order. Two independent schools for a dual-qualified hull.
COURSES = {24311: 270, 24314: 271, 24313: 272, 24312: 273,
           3347: 188, 3345: 194, 3344: 200, 3346: 206}
HULLS = [
    (23919, 5, 270), (22852, 5, 271), (23913, 5, 272), (23917, 5, 273),
    (3514, 3, 270, 273), (42125, 3, 271, 272),
    (11567, 10, 188), (23773, 10, 194), (671, 10, 200), (3764, 10, 206),
    (42241, 6, 188, 194), (78576, 6, 194, 200),
    (42126, 6, 194, 200), (45649, 6, 200, 206),
]


def verify(folder):
    group = json.loads((folder/'group315.json').read_bytes())
    assert set(group['type_ids']) == {x[0] for x in VALUES}
    for type_id, level, cpu, seconds, loss in VALUES:
        d = json.loads((folder/f'{type_id}.json').read_bytes())
        assert d['published'] and d['type_id'] == type_id and d['group_id'] == 315
        assert d['required_skills'] == {'3455': level} and d['volume'] == 5
        a = {int(k): v['value'] for k, v in d['dogma_attributes'].items()}
        assert (a[50], a[30], a[6], a[73], a[669]) == (cpu, 1, 80, seconds*1000, 150000)
        assert (a[105], a[1544], a[309], a[3124]) == (-2, 1, -loss, -50)
        assert abs(100*a[565] - (100-loss)) < 1e-6
        assert all(str(k) in d['dogma_effects'] for k in (11, 16, 2645, 2646, 8121, 8123))
    for type_id, amount, *subjects in HULLS:
        d = json.loads((folder/f'{type_id}.json').read_bytes())
        modifiers = d['traits']['types']
        actual = {COURSES[int(k)]: m['bonus'] for k, group in modifiers.items()
                  for m in group.values() if 'warp core strength' in m['bonus_text']['en'].lower()}
        assert actual == {sub: amount for sub in subjects}, (type_id, actual)


def install(offer, folio, courses, catalog, systems):
    assert courses[108]['name'] == '折航电容控制'
    assert [h.get('line') for h in catalog['hulls'][186:200]] == ['SC']*4+['XC']*2+['TT']*4+['XT']*4
    allowed = [i for i, f in enumerate(catalog['frames']) if f['slots'][2]]
    assert len(allowed) == 210
    bonuses = {i: [[0, 2]] for i, h in enumerate(catalog['hulls']) if h.get('line') == 'DT'}
    for i, (_, points, *subjects) in enumerate(HULLS):
        bonuses[186+i] = [[c, points] for c in subjects]
    assert len(bonuses) == 18
    systems['stability'] = bonuses
    for j, (_, level, cpu, duration, loss) in enumerate(VALUES):
        maker, model, price = LINES[j]
        stats = dict(rack=3, cpu=cpu, mw=1, drawGJ=80, cycleMS=duration*1000, recastMS=150000,
                     rangePenalty=-loss, scanPenalty=-loss, dronePenalty=-50, stability=2)
        key = offer(maker+' · '+model, 'stabilizer', 'stabilizer', price, 5000,
                    need=[[108, level]], stats=stats, tier=2 if j==5 else 1, maker=maker)
        assert key == 8121+j
        flags = dict(maxGroupFitted=1, disallowEarlyDeactivation=1, disallowRepeatingActivation=1,
                     disallowActivateOnWarp=1)
        folio[-1].update(art=key, flight=dict(family=315, ships=allowed, flags=flags))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', type=Path, required=True)
    verify(parser.parse_args().check)
    print('Eight low slot stabilizers and fourteen ship bonuses confirmed.')
