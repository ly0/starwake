"""CCP published numeric crystal data, for the ores present in Starwake.

The three asteroid strata are local correspondences. The five lunar
bands use the pre-existing mineral and training tables. No external names
or art are stored in the game data. To verify the subset, run this script
with an expanded SDE directory followed by --check.
"""
import argparse
import json
from pathlib import Path

SOURCE = Path(__file__).with_suffix('.json')
PREREQ = {3385:102, 3402:41, 3389:112, 3409:113, 3386:28,
          46152:119, 46153:120, 46154:121, 46155:122, 46156:123,
          60377:207, 60378:208, 60379:209}
KIND = ['星砂矿','钛辉石','夜铱','R4 月矿','R8 月矿','R16 月矿','R32 月矿','R64 月矿']
SPEC = [60377,60378,60379,46152,46153,46154,46155,46156]
COLS = {
    'cutGain':'specializationAsteroidYieldMultiplier',
    'cutTime':'specializationAsteroidDurationMultiplier',
    'cutDraw':'capNeedBonus',
    'fragility':'crystalVolatilityChance',
    'fracture':'crystalVolatilityDamage',
    'residueOdds':'specializationCrystalMiningWasteProbabilityBonus',
    'residueMass':'specializationCrystalMiningWastedVolumeMultiplierBonus'
}

def collect(directory):
    def values(filename):
        with (directory/(filename+'.jsonl')).open() as src:
            yield from map(json.loads,src)
    version=json.loads((directory/'tables.json').read_bytes())
    items={r['typeID']:r for r in values('types') if r['groupID']==482 and r.get('published')}
    attrs={r['attributeID']:r['name'] for r in values('dogmaAttributes') if r.get('name')}
    dogma={r['typeID']:{attrs.get(t['attributeID']):t['value'] for t in r.get('dogmaAttributes',[])}
           for r in values('typeDogma') if r['typeID'] in items or r['typeID'] in SPEC or r['typeID'] in (17912,62452,35835,35836,35899)}
    def skills(d):
        keys=('requiredSkill'+str(j) for j in range(1,7))
        return [[PREREQ[d[k]],d[k+'Level']] for k in keys if d.get(k)]
    course=[]
    for key in SPEC[:3]:
        d=dogma[key]
        def attr(k):
            return ['charisma','intelligence','memory','perception','willpower'].index(attrs[d[k]].lower())
        course.append([int(d['skillTimeConstant']),attr('primaryAttribute'),attr('secondaryAttribute'),skills(d)])
    matter=[]
    for key,item in items.items():
        d=dogma[key]
        if d.get('requiredSkill1') not in SPEC: continue
        group=SPEC.index(d['requiredSkill1'])
        letter='ABC'.index(item['name']['en'].split(' Type ')[1][0])
        tier=int(d['techLevel'])
        stats={k:d[v] for k,v in COLS.items()}
        assert d['hp']==1 and d['crystalsGetDamaged']==1
        matter.append([group,letter,tier,key,int(item['volume']*1000),skills(d),stats])
    assert len(matter)==len(KIND)*6==len({tuple(a[:3]) for a in matter})
    d=dogma[62452]
    assert d['requiredSkill2']==62450 and d['requiredSkill2Level']==3 and d['skillTimeConstant']==2
    assert attrs[d['primaryAttribute']].lower()=='memory' and attrs[d['secondaryAttribute']].lower()=='intelligence'
    assert [d['GasDecompressionEfficiencyBonus'], dogma[35899]['gasDecompressionBaseEfficiency'],
            dogma[35835]['structureGasDecompressionEfficiencyBonus'], dogma[35836]['structureGasDecompressionEfficiencyBonus']]==[1,.8,.04,.1]
    return dict(build=version['buildNumber'],courses=course,rows=sorted(matter),
                waste=dogma[17912]['miningWasteProbability'],
                volume=dogma[17912]['miningWastedVolumeMultiplier'])

def install(offer,courses,folio):
    assert len(courses)==207 and len(folio)==2713
    data=json.loads(SOURCE.read_bytes())
    for j,(weight,first,second,need) in enumerate(data['courses']):
        topic=KIND[j]+'精炼'
        k=offer('教材 · '+topic,'fab','manual',4500*weight**2,10,need=need,stats={'course':len(courses)})
        folio[-1]['art']=folio[2370+j]['art']
        courses.append(dict(name=topic,factor=weight,primary=first,secondary=second,need=need,item=k))
    for band,variant,tier,key,volume,need,stats in data['rows']:
        title=KIND[band]+' · '+'ABC'[variant]+' 型采矿晶体 '+'I'*tier
        stats.update(glassBand=band,glassForm=variant,wasteBase=data['waste'],wasteMass=data['volume'])
        item=offer(title,'drillGlass','glass',tier*(480+band*140+variant*120),volume,need=need,stats=stats,tier=tier)
        assert item==7716+band*6+2*variant+tier-1
        folio[-1]['art']=item
    title='气云解压效率'
    need=[[180,3]]
    key=offer('教材 · '+title,'fab','manual',18000,10,need=need,stats={'course':210})
    assert key==7764
    courses.append(dict(name=title,item=key,need=need,factor=2,primary=2,secondary=1))
    folio[-1]['art']=folio[2375]['art']

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    extracted=collect(args.directory)
    encoded=(json.dumps(extracted,separators=(',',':'))+'\n').encode()
    if args.check:
        if SOURCE.read_bytes()!=encoded: raise SystemExit("outdated cutting crystals")
    else: SOURCE.write_bytes(encoded)
    print('Verified',len(extracted['rows']),'crystals',len(extracted['courses']),'courses',extracted['build'])

