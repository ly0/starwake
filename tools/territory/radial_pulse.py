"""Survey of ship-centred pulse projectors. No external art or prose.
The checked-in table contains only measured numeric values from public records.
Regenerate or audit against local EVE Ref types, market groups 380–383,
parent group 141 and inventory group 72. Example audit:
python3 tools/territory/radial_pulse.py --check reference_directory
"""
from pathlib import Path
from collections import Counter
import argparse
import json

TABLE = Path(__file__).with_name("radial_pulse.json")
SIZES = [380, 382, 383, 381]
SPECTRA = ['电磁', '热能', '动能', '爆炸', '全谱']
DAMAGE = ['emDamage', 'thermalDamage', 'kineticDamage', 'explosiveDamage']
YARDS = {
    '红渡': [14196, 14200, 14192, 14188],
    '白轨': [14198, 14202, 14194, 14190],
    '渔火': [14212, 14214, 14210, 14204],
    '流沙': [14218, 14228, 14220, 14206],
    '汐冠': [14224, 14226, 14222, 14208],
    '寻北': [15927, 15925, 15929, 15931],
    '承光': [15933, 15935, 15937, 15939],
    '云台': [15943, 15941, 15945, 15947],
    '端辰': [15951, 15949, 15953, 15955],
    '山海': [15959, 15957, 15961, 15963],
    '归星': [28557, 28550, 28545],
}
OWNERS = dict(zip(
    [14544,14546,14548,14550,14692,14694,14696,14698,14784,14786,14788,
     14790,14792,14794,14796,14798,15152,15154,15156,15158,84740],
    '绮深 寒峰 橘砚 元凌 弦歌 云容 宁砾 昆吾 青野 银杏 瀚海 庭舟 洛桥 朱鹭 澹台 连璧 星渡 秋横 容与 严冬 荼蘼'.split()
))
SOURCE = [0, 1, 0, 2, 3, 4]

def survey(folder):
    def fetch(key):
        return json.loads((folder/f'{key}.json').read_bytes())
    assert set(fetch('grp141')['child_market_group_ids']) == set(SIZES)
    q = fetch('grp72')
    products = [fetch(i) for i in q['type_ids'] if fetch(i)['published']]
    ordinary = [p for p in products if p.get('market_group_id')]
    variable = [p for p in products if not p.get('market_group_id')]
    assert len(variable) == 12 and all(p.get("meta_group_id")==15 for p in variable)
    assert len(ordinary)==125
    assert fetch(3421)['required_skills'] == {'3413':2, '3402':2}
    expected = []
    for k, count in zip(SIZES, [23,27,28,47]):
        ids = fetch(f'grp{k}')['type_ids']
        assert len(ids)==count
        expected.extend(ids)
    assert sorted(expected)==sorted(p['type_id'] for p in ordinary)
    rows = []
    for d in ordinary:
        a = {int(k): v['value'] for k,v in d['dogma_attributes'].items()}
        assert d['group_id']==72 and d['required_skills']=={'3421':a[277]}
        assert (a[38],a[1206],a[1211],a[1212])==(0,-15,6.7,1)
        assert {12,16,38,3002} <= set(map(int,d['dogma_effects']))
        assert not {40,42}&set(map(int,d['dogma_effects']))
        spectrum = [int(a.get(i,0)) for i in (114,118,117,116)]
        assert sum(spectrum)>0
        group, grade = d['meta_group_id'], int(a.get(633,0))
        size = SIZES.index(d['market_group_id'])
        tier = {1:int(grade>0), 2:2, 3:3, 4:4, 5:5}[group]
        rig = [i for i in list(range(6312,6316))+list(range(6372,6377)) if a.get(i)]
        assert len(rig)<=1
        rows.append([d['type_id'],size,tier,grade,int(a[277]),a[50],int(a[30]),a[6],int(a[73]),
                     int(a[99]),int(d['volume']*1000),int(a.get(1692,0)),int(100*a[1180]),
                     rig[0] if rig else 0,*spectrum])
    return sorted(rows,key=lambda r:(r[1],r[2],r[0]))

def identity(type_id,tier):
    if tier==5:
        return OWNERS[type_id]
    if tier==4:
        return next(maker for maker, keys in YARDS.items() if type_id in keys)
    return ['霁原','微澜','砺石','和弦'][tier]

def install(offer,folio,courses,catalog):
    rows = json.loads(TABLE.read_bytes())
    assert len(folio)==3133 and courses[154]['name']=='能量脉冲'
    assert courses[154]['need']==[[73,2],[41,2]]
    hulls = [i for i,v in enumerate(catalog['frames']) if v['slots'][0]]
    assert len(hulls)==201
    assert Counter(r[1] for r in rows) == {0:23,1:27,2:28,3:47}
    assert len(set(r[0] for r in rows)) == 125
    for i,row in enumerate(rows):
        type_id,size,tier,grade,rank,cpu,mw,cap,cycle,radius,volume,meta,heat,rig,*spectrum = row
        band = next(j for j,x in enumerate(spectrum) if x) if sum(bool(y) for y in spectrum)==1 else 4
        maker = identity(type_id,tier)
        family = ['微型','小型','中型','大型'][size] + SPECTRA[band]
        name = maker+' · '+family+'震波器'+[' I',' 紧凑型',' II',' 特制型',' 舰队型',' 改良型'][tier]
        # Original economy. Only standard and advanced full-production models
        # are supplied at public stations. Field lots have real drop paths.
        source = 5 if not size else SOURCE[tier]
        base = [518000,47000,167000,695000][size]
        price = min(996000000,int(base*[1,2,7,25,81,356][tier]*(1+(grade+.06*band)/36))//100*100)
        stats = dict(rack=1,cpu=cpu,mw=mw,drawGJ=cap,cycleMS=cycle,radiusM=radius,
                     pulseSize=size+1,pulseGrade=grade,pulseClass=tier+1,pulseOrigin=source)
        key = offer(name, 'radialPulse', 'ringPulse', price, volume,
                    tier=2 if tier==2 else 1, need=[[154,rank]], stats=stats, maker=maker,npc=source==0)
        assert key==8133+i
        flags=dict(zip(DAMAGE,spectrum))
        flags.update(heatAbsorptionRate=heat*.01,heatDamage=6.7,overloadSelfDurationBonus=-15)
        if rig:
            flags['rigAffinity']=rig
        if meta:
            flags['metaGroup']=meta
        folio[-1].update(art=key,flight=dict(family=72,ships=hulls,flags=flags))

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    mode=arg.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', type=Path)
    mode.add_argument('--measure', type=Path)
    cli=arg.parse_args()
    values=survey(cli.check or cli.measure)
    if cli.check:
        assert json.loads(TABLE.read_bytes())==values
    else:
        TABLE.write_text('[\n'+',\n'.join(json.dumps(r,separators=(',',':'))for r in values)+'\n]\n')
    print(len(values),'published market entries verified by size and class',Counter(r[2]for r in values))
