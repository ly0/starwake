"""Calibration records for Starwake interception systems. Verify the numbers
against locally cached public type/group records before constructing the folio.
No remote requests or external game resources are needed by the game."""
import argparse
import json
from pathlib import Path

# Source type, CPU, grid, draw, radius, signature %, meta, source of supply,
# local workshop and variant, local quote. Prices and drops are local.
COILS = [
    (28654, 50, 80, 150, 16000, 50, 0, 0, '晷桥', '拦截场发生器 I', 4630000),
    (37608, 45, 76, 150, 18000, 50, 1, 1, '苍砧', '紧凑拦截场发生器', 7420000),
    (37610, 50, 80, 150, 18000, 40, 1, 1, '鸣弦', '低迹拦截场发生器', 7590000),
    (37611, 50, 80, 100, 18000, 50, 1, 1, '璇海', '节能拦截场发生器', 7740000),
    (4248, 55, 84, 150, 20000, 50, 5, 0, '晷桥', '拦截场发生器 II', 11980000),
    (37612, 50, 84, 150, 21000, 50, 8, 2, '白庭', '卫戍拦截场发生器', 84900000),
    (37613, 50, 84, 150, 21000, 50, 8, 3, '平潮理事会', '执法拦截场发生器', 98800000),
    (85035, 55, 88, 150, 22000, 50, 15, 4, '初晴', '特装拦截场发生器', 673000000),
]
SCRIPTS = [(29003, 50, '聚焦跃迁干扰脚本', 'focusPoint'),
           (45010, -20, '聚焦跃迁扰断脚本', 'focusBrake')]


def verify(folder):
    def read(num):
        return json.loads((folder / f'{num}.json').read_bytes())

    def attrs(num):
        assert read(num)['published']
        return {int(k): v['value'] for k,v in read(num)['dogma_attributes'].items()}

    def check(row, expected):
        for key, value in expected.items():
            assert row[key] == value, (key, row[key], value)

    for group, rows in ((899, COILS), (908, SCRIPTS), (2008, [(49099,)])):
        assert set(read(f'grp{group}')['type_ids']) == set(r[0] for r in rows)
        for r in rows:
            assert read(r[0])['group_id'] == group
    for num, cpu, grid, draw, radius, penalty, grade, *_ in COILS:
        check(attrs(num), {50:cpu, 30:grid, 6:draw, 103:radius, 554:penalty, 105:100,
                           161:50, 73:30000, 854:1, 1074:1, 5561:1, 5599:1, 38:1, 604:908,
                           633:grade, 1298:894, 1302:97904, 1211:3, 1212:1, 1206:-33.3,
                           1795:.01, 1180:.02 if grade == 5 else .01})
        assert read(num)['required_skills'] == {'3435':5, '11446':5 if grade == 5 else 4}
        assert {12, 16, 3380, 3002}.issubset(map(int, read(num)['dogma_effects']))
    for num, bonus, *_ in SCRIPTS:
        check(attrs(num), {161:1, 66:-80, 317:-60, 1227:-100, 1327:bonus, 137:899,
                           1074:0, 5561:0})
    check(attrs(49099), {50:80, 30:80, 6:100, 73:30000, 105:100, 1131:-80, 1164:-90,
                         1270:-90, 1470:.05, 2603:-95, 1298:894, 1302:89607, 161:50})
    assert read(49099)['required_skills'] == {'11446':4}
    assert read(28609)['required_skills'] == {'3435':5, '11446':4, '3327':5}
    check(attrs(28609), {275:6, 180:168, 181:167})
    for num in (11995, 12013, 12017, 12021):
        assert read(num)['group_id'] == 894
        assert read(num)['required_skills']['28609'] == 1
        assert any(x.get('bonus') == 5 and 'Field Generator' in x['bonus_text']['en']
                   for x in read(num)['traits']['types']['28609'].values())


def install(offer, folio, courses, catalog):
    ships = [i for i, v in enumerate(catalog['hulls']) if v.get('line') == 'IC']
    assert ships == [80, 81, 82, 83]
    assert [courses[i]['name'] for i in (34, 81, 137)] == ['推进干涉', '舰船指挥', '引力工程']
    assert len(courses) == 283
    for i, (_, cpu, grid, draw, radius, penalty, grade, origin, yard, label, price) in enumerate(COILS):
        stats = dict(rack=1, cpu=cpu, mw=grid, drawGJ=draw, cycleMS=30000, radiusM=radius,
                     magazine=1000, signaturePct=penalty, fieldOrigin=origin, fieldGrade=grade)
        flags = dict(chargeGroup1=908, reloadTime=.01, disallowAssistance=1,
                     disallowInEmpireSpace=1, disallowInHazardSystem=1, allowInFullyCorruptedLowSec=1,
                     warpScrambleStrength=100, rangePerRank=5, heatDamage=3,
                     heatAbsorptionRate=.02 if grade==5 else .01, overloadSelfDurationBonus=-33.3)
        n=offer(yard+' · '+label,'limiter','movingField',price,50000, maker=yard, npc=origin==0,
                need=[[137,5 if grade==5 else 4],[34,5],[283,1]], stats=stats)
        assert n == 8298+i
        folio[-1].update(art=n,flight=dict(family=899,ships=ships,flags=flags))
    for _,bonus,label,role in SCRIPTS:
        flags = dict(warpScrambleRangeBonus=bonus,durationBonus=-80,capNeedBonus=-60,
                     signatureRadiusBonusBonus=-100)
        n=offer(label,'focusScript',role,48000,1000, maker='长灯', stats=dict(rangePct=bonus))
        folio[-1].update(art=n,flight=dict(family=908,ships=[],flags=flags))
    n=offer('微澜 · 零点减质器','massCoil','massCoil',3800000,50000,maker='微澜',
            stats=dict(rack=1,cpu=80,mw=80,cycleMS=30000,drawGJ=100), need=[[137,4],[283,1]])
    flags = dict(massBonusPercentage=-80,maxVelocityBonus=-95,speedFactorBonus=-90,
                 speedBoostFactorBonus=-90,warpScrambleStrength=100)
    folio[-1].update(art=n,flight=dict(family=2008,ships=ships,flags=flags))
    prior=[[34,5],[137,4],[81,5]]
    name='重型拦截巡洋舰'
    n=offer('教材 · '+name,'piloting','manual',32500000,10,need=prior,stats=dict(course=283))
    assert n == 8309
    folio[-1]['art']=6839
    courses.append(dict(name=name,factor=6,primary=4,secondary=3,need=prior,item=n))


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',type=Path,required=True)
    verify(parser.parse_args().check)
    print('Checked eight generators, two scripts, mass coil, four cruiser bonuses and course.')
