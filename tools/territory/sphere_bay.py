"""Starwake field capsules. Checks read public numerical evidence kept
outside the work tree; no source graphics or game descriptions are used."""
from pathlib import Path
import argparse
import json

# type, family, volume, radius (m), life (ms), delay (ms), impulse (%)
MEASURES = [
    (22778, 548, 5, 20000, 120000, 0, 0),
    (34260, 548, 5, 10000, 180000, 0, 0),
    (56748, 4088, 3, 15000, 30000, 2000, -20),
]

def verify(root):
    def evidence(path):
        return json.loads((root/f'{path}.json').read_bytes())

    def attributes(d):
        return {int(k): a['value'] for k, a in d['dogma_attributes'].items()}

    group = evidence('grp1201')['type_ids']
    assert sorted(i for i in group if evidence(i)['published']) == sorted(m[0] for m in MEASURES)
    d = evidence(22782)
    a = attributes(d)
    assert d['published'] and d['group_id'] == 589 and d['volume'] == 50
    assert d['required_skills'] == {'11446': 1, '3435': 5}
    # Role restriction, magazine, cycle, reload, fitting limit, CPU, grid.
    assert (a[1298], a[38], a[51], a[1795], a[1544], a[50], a[30]) == (541, 15, 5000, 60000, 1, 100, 1)
    assert (a[604], a[605], a[633]) == (548, 4088, 0)
    assert 12 in map(int, d['dogma_effects']) and 40 not in map(int, d['dogma_effects'])
    for type_id, family, volume, radius, duration, delay, reduction in MEASURES:
        d = evidence(type_id)
        a = attributes(d)
        assert d['published'] and d['type_id'] == type_id and d['group_id'] == family
        assert d['required_skills'] == {'3412': 3}
        assert d['volume'] == volume and (a[137], a[9], a[552]) == (589, 1000, 90)
        assert (a.get(103, a.get(2279)), a.get(281, a.get(2280)),
                a.get(2262, 0), a.get(20, 0)) == (radius, duration, delay, reduction)
    for i in (22452, 22456, 22460, 22464):
        assert evidence(i)['group_id'] == 541

def install(offer, folio, courses, catalog):
    ships = [i for i, row in enumerate(catalog['hulls']) if row.get('line') == 'ID']
    assert ships == [52, 53, 54, 55]
    assert [courses[i]['name'] for i in (34, 94, 137)] == ['推进干涉', '天体定位', '引力工程']
    stats = dict(rack=1, cpu=100, mw=1, cycleMS=5000, magazine=15000)
    key = offer('晷桥 · 拦截探针发射器', 'sphereBay', 'sphereBay', 4120000, 50000,
                need=[[137,1], [34,5]], stats=stats, maker='晷桥')
    assert key == 8129
    flags = dict(maxGroupFitted=1, disallowEarlyDeactivation=1, disallowRepeatingActivation=1,
                 chargeGroup1=548, chargeGroup2=4088, reloadTime=60000, disallowInEmpireSpace=1)
    folio[-1].update(art=key, flight=dict(family=589, ships=ships, flags=flags))
    for index, (maker, model, price, role) in enumerate([
            ('秋潮', '牵滞探针', 29000, 'dragSeed'),
            ('望针', '精密牵滞探针', 39000, 'pinSeed'),
            ('浅湾', '减速探针', 43000, 'webSeed')]):
        _, family, volume, radius, duration, delay, reduction = MEASURES[index]
        stats = dict(radiusM=radius, durationMS=duration, delayMS=delay,
                     velocity=reduction, hp=1000, signature=90)
        key = offer(maker+' · '+model, 'sphereRound', role, price, volume*1000,
                    need=[[94,3]], stats=stats, maker=maker)
        assert key == 8130+index
        folio[-1].update(art=key, flight=dict(family=family, ships=[], flags={}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', type=Path, required=True)
    verify(parser.parse_args().check)
    print('One launcher class, four interdictor hulls, three published rounds verified.')
