"""Import the static numeric ranges and compatibility edges for pulse modifications.

The data table has one row per reagent. Fields are source type, result type,
intensity grade, package size in litres, exact compatible source types, then
the lower and upper multiplier in basis points for each of the six rolls.
Pass a directory containing the public reference records and a sibling
pulse directory containing types for the device group.
"""
from pathlib import Path
import argparse
import json

HERE = Path(__file__).resolve().parent
TABLE = HERE / 'refraction.json'
BANDS = ['电磁', '热能', '动能', '爆炸']
SIZES = ['大型', '中型', '小型']
STRENGTH = ['衰变', '富集', '不稳定']
CHANNELS = ['EMP', 'Plasma', 'Graviton', 'Proton']


def survey(folder):
    def read(p):
        return json.loads(p.read_bytes())
    rows = []
    known = set()
    for size in range(3):
        market = read(folder / ('grp%d.json' % (3670-size)))
        assert len(market['type_ids']) == 12
        for source in market['type_ids']:
            reagent = read(folder / ('%d.json' % source))
            recipe = read(folder / ('roll%d.json' % source))
            assert reagent['published'] and reagent['is_mutaplasmid'] and reagent['volume'] == 1
            assert recipe['type_id'] == source == reagent['type_id']
            mapping, = recipe['type_mappings'].values()
            result = mapping['resulting_type_id']
            spec = read(folder.parent / 'pulse' / ('%d.json' % result))
            assert source in spec['creating_mutaplasmid_type_ids']
            assert spec['volume'] == [50, 10, 5][size] and spec['required_skills'] == {'3421':1}
            assert {int(k):v['quantity'] for k,v in spec['type_materials'].items()} == {34:46,35:36,38:3,39:4,40:2}
            grade = ['Decayed', 'Gravid', 'Unstable'].index(reagent['name']['en'].split()[0])
            band = (result-84434) % 4
            assert CHANNELS[band] in reagent['name']['en'] and (result-84434)//4 == size
            attributes = recipe['dogma_modifications']
            ids = [50, 30, 6, 73, 99, [114,118,117,116][band]]
            assert sorted(int(k) for k in attributes) == sorted(ids)
            limits = []
            for k in ids:
                scale = [attributes[str(k)][label]*10000 for label in ('min','max')]
                assert all(abs(round(n)-n)<.001 for n in scale)
                limits.append([round(x) for x in scale])
            applies = sorted(mapping['applicable_type_ids'])
            known.update(applies)
            rows.append([source, result, grade, int(spec['volume'] * 1000), applies, limits])
    assert len(rows)==36 and len(known)==101 and sum(len(r[4]) for r in rows)==303
    return sorted(rows)


def install(offer, folio, courses):
    base = json.loads((HERE / 'radial_pulse.json').read_bytes())
    ids = {x[0]:8133+i for i,x in enumerate(base)}
    for i,row in enumerate(json.loads(TABLE.read_bytes())):
        reagent, result, grade, package, applies, bounds = row
        sz, wave = divmod(result-84434, 4)
        name = STRENGTH[grade]+'型 · '+SIZES[sz]+BANDS[wave]+'震波重构剂'
        accepted = sorted(ids[n] for n in applies)
        for n in accepted:
            a = folio[n-5000]
            assert a['role']=='ringPulse' and a['stats']['pulseSize']==4-sz
            f = a['flight']['flags']
            powers = [f[k] for k in ('emDamage','thermalDamage','kineticDamage','explosiveDamage')]
            assert powers[wave]>0 and sum(powers)==powers[wave]
        stats = dict(pulseSize=4-sz, waveType=wave, phaseRank=grade, weather=[0,2,1,4][wave])
        price = [28000,122000,860000][grade]*[9,3,1][sz]
        key = offer(name,'refraction','prismDose',price,1000,tier=grade+1,stats=stats,npc=False)
        assert key==8258+i and reagent==84398+i
        folio[-1].update(art=key, pattern=dict(output=result,source=reagent,litres=package,
                                               accepted=accepted,bounds=bounds))
    for name,tag,price,factor,first,second,need,art in [
        ('废料精炼','fab',500000,5,2,1,[[112,5],[113,5]],7130),
        ('合同管理','piloting',175000,1,0,4,[[47,1]],8110),
        ('高阶合同管理','piloting',250000000,10,0,4,[[280,5]],8110),
        ('财务会计','piloting',5000000,3,0,2,[[70,4]],6880),
    ]:
        i=len(courses)
        key=offer('教材 · '+name,tag,'manual',price,10,need=need,stats=dict(course=i))
        folio[-1]['art']=folio[art-5000]['art']
        courses.append(dict(name=name,factor=factor,primary=first,secondary=second,need=need,item=key))
    assert len(courses)==283


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('folder',type=Path)
    cli.add_argument('--check', action='store_true')
    args=cli.parse_args()
    rows=survey(args.folder)
    text='[\n'+',\n'.join(json.dumps(d,separators=(',',':')) for d in rows)+'\n]\n'
    if args.check:
        assert TABLE.read_text()==text
    else:
        TABLE.write_text(text)
    print(len(rows),'pulse reagents and',sum(len(row[4]) for row in rows),'compatibility edges')
