"""Numeric hull modifiers for command, logistics and carrier operations.

Use a local unpacked SDE, e.g. python3 tools/territory/auxiliaries.py PATH --check.
Do not use names or descriptions as keys. Join a hull's active effect, the
specific source attribute it consumes, and the skill that scales that attribute.
The same effect can have a different magnitude on another hull.
"""
import argparse
import json
from pathlib import Path

from batteries import INDEX as EXISTING
from shipgear import ROOT

SOURCE = Path(__file__).with_suffix('.json')
TOPICS = {
    3184: '矿联运输舰', 29637: '工业指挥舰', 28374: '工业旗舰操控',
    24311: '烛塔航空母舰', 24314: '游弋航空母舰', 24313: '翡港航空母舰',
    24312: '衡枢航空母舰', 93983: '指挥航母专精',
}
INDEX = EXISTING | {3436: 12, 3442: 60, 22552: 29, 20342: 92, 21610: 110}
INDEX.update({k: i for i, k in enumerate(TOPICS, 267)})
HULLS = [*range(150, 156), *range(172, 192)]
BURSTS = {20494:'armorOrder', 20495:'scanOrder', 3349:'speedOrder',
          3350:'shieldOrder', 22536:'mineOrder'}

# The client and simulation share the following operations. An entry that
# targets several attribute channels grants one modifier, not one per channel.
CHANNELS = {
    'relayOptimal': [2134], 'droneDamage': [6789, 8261, 8470],
    'droneLife': [8311, 8309], 'oreYield': [8294, 8296], 'iceCycle': [8295, 8297],
    'coreFuel': [8263, 3267], 'mineRadius': [8264],
    'cargoHold': [8279], 'mineralHold': [8278],
    'burstPower': [6214], 'burstCPU': [6537],
    'aidOutput': [6580, 6987], 'aidLife': [6987],
    'armorRelayAmount': [6526], 'powerRelayAmount': [6526, 6545],
    'shieldRelayAmount': [6545, 6986], 'armorRelayPower': [6861],
    'armorRelayCycle': [6551, 6548, 6862], 'shieldRelayCycle': [6551, 6548],
    'bulkShieldAmount': [6552], 'bulkPlateAmount': [6549, 6883],
    'armorLoss': [6527, 6599, 6621], 'shieldLoss': [6546, 6600, 6622],
    'fighterDamage': [6601, 6602, 6603, 6604, 6605, 6606],
    'fighterSpeed': [6661, 6624], 'fighterShield': [6662, 6623],
    'fighterBlast': [6639], 'fighterExpansion': [6612],
    'supportShield': [12872, 12880, 12882, 12884], 'supportSpeed': [12890],
    'drainRange': [6625], 'jamRange': [6626], 'displaceRange': [6627], 'snareRange': [6628],
    'drainStrength': [12592], 'jamStrength': [12593], 'rushStrength': [12594], 'snareStrength': [12595],
    'conduit': [12873, 12881, 12883, 12885], 'microSpool': [12891], 'microRiders': [12894],
    'castDisruptCycle': [6615], 'castBlindCycle': [6616], 'castDampCycle': [6617],
    'castPaintCycle': [6618], 'castWebStrength': [6713],
}
ORDERS = {3744, 6786, 6793, 6794, *range(6533, 6537), *range(6595, 6599),
          *range(6607, 6611), *range(12875, 12879)}


def extract(path):
    def table(key):
        with (path / (key + '.jsonl')).open() as file:
            yield from map(json.loads, file)
    version = json.loads((path / 'tables.json').read_bytes())
    plan = (ROOT / 'tools/ship/pioneer/lines.txt').read_text().splitlines()
    ids = [0] * 8 + [int(k) for row in plan if row and not row.startswith('#')
                     for k in row.split()[5].split(',')]
    assert len(ids) == 214
    subjects = {ids[h] for h in HULLS} | set(TOPICS)
    assert subjects <= {x['typeID'] for x in table('types') if x.get('published')}
    name = {x['attributeID']: x.get('name') for x in table('dogmaAttributes')}
    fx = {x['effectID']: x.get('modifierInfo', []) for x in table('dogmaEffects')}
    attrs, effects = {}, {}
    for entry in table('typeDogma'):
        k = entry['typeID']
        if k not in subjects:
            continue
        attrs[k] = {name[x['attributeID']]: x['value'] for x in entry.get('dogmaAttributes', [])}
        effects[k] = [x['effectID'] for x in entry.get('dogmaEffects', [])]
    def training(k):
        a = attrs[k]
        needs = []
        for j in range(1, 7):
            x = 'requiredSkill' + str(j)
            if a.get(x):
                needs.append([INDEX[a[x]], int(a[x+'Level'])])
        types = ['charisma', 'intelligence', 'memory', 'perception', 'willpower']
        return [int(a['skillTimeConstant']), types.index(name[a['primaryAttribute']].lower()),
                types.index(name[a['secondaryAttribute']].lower()), needs]
    scaled = {}
    for k in TOPICS:
        for effect in effects[k]:
            for m in fx[effect]:
                if m.get('domain') != 'shipID' or name.get(m.get('modifyingAttributeID')) != 'skillLevel':
                    continue
                assert m['operation'] in (0, 4)
                source = name[m['modifiedAttributeID']]
                assert source not in scaled, source
                scaled[source] = INDEX[k]
    wanted = {e for ids_ in CHANNELS.values() for e in ids_} | ORDERS
    found = set()
    active = {}
    for h in HULLS:
        source = ids[h]
        out = []
        for effect in effects[source]:
            if effect not in wanted:
                continue
            found.add(effect)
            rows = fx[effect]
            keys = {name[row['modifyingAttributeID']] for row in rows}
            assert len(keys) == 1 and all(row['operation'] == 6 for row in rows), (effect, keys)
            key = next(iter(keys))
            val = attrs[source].get(key, 0)
            if not val:
                continue
            course = scaled.get(key, 0)
            operations = [op for op, group in CHANNELS.items() if effect in group]
            if effect in ORDERS:
                operations = sorted({BURSTS[row['skillTypeID']] for row in rows
                                     if name.get(row['modifiedAttributeID']) == 'buffDuration'})
                assert operations
            for op in operations:
                out.append(dict(stat=op, course=course, percent=val, effect=effect))
        assert out
        active[str(h)] = out
    assert found == wanted, wanted - found
    return dict(build=version['buildNumber'], release=version['release'],
                skills=[training(k) for k in TOPICS], traits=active)


def install(offer, courses, folio, systems):
    assert (len(courses),len(folio)) == (267, 3099)
    data = json.loads(SOURCE.read_bytes())
    assert data['build'] == systems['build']
    systems['traits'] = data['traits']
    for j, (k, title) in enumerate(TOPICS.items()):
        idx = len(courses)
        assert idx == INDEX[k]
        weight, primary, secondary, need = data['skills'][j]
        item = offer('教材 · '+title,'fab','manual',4500*weight**2,10,need=need,stats={'course':idx})
        folio[-1]['art'] = folio[2370+j]['art']
        courses.append(dict(name=title,factor=weight,primary=primary,secondary=secondary,need=need,item=item))


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('sde', type=Path)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    raw = extract(args.sde)
    body = (json.dumps(raw, ensure_ascii=False, sort_keys=True, separators=(',', ':'))+'\n').encode()
    if args.check:
        if SOURCE.read_bytes() != body:
            raise SystemExit('Hull trait mismatch')
    else:
        SOURCE.write_bytes(body)
    print('Verified', raw['build'], len(raw['skills']), 'courses,', len(raw['traits']), 'hulls,',
          sum(map(len, raw['traits'].values())), 'ship bonuses')
