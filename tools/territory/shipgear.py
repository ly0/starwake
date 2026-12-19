"""Published numerical requirements for Starwake's ship systems.

    python3 tools/territory/shipgear.py /path/to/expanded-sde [--check]

The checked-in numeric subset is sufficient for offline design.py. No game
images, model data, descriptions or item names are imported. The mapping of
course equivalents and the CR prices are local game rules.
"""
import argparse
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'shipgear.json'
ROOT = HERE.parents[1]
# The original book collection has separate ship piloting certificates.
# Its bridge to the harbour curriculum is retained for existing characters.
KNOWN = {
    3327:81, 3348:84, 3349:91, 3350:90, 3354:105, 3392:76, 3393:89,
    3402:41, 3412:94, 3413:73, 3422:45, 3423:8, 3426:72, 3427:13, 3449:75,
    3455:108, 3456:109, 11433:131, 11446:137, 16069:35, 20494:85, 20495:87,
    20533:64, 21611:111, 22536:88, 23069:15, 24606:101, 24613:63,
    24625:107, 58956:104,
}
TOPICS = {
    3300:'炮术基础', 3318:'武器升级', 11207:'高级武器升级', 3416:'护盾运转', 3419:'护盾管理',
    3420:'战术护盾控制', 3421:'能量脉冲', 3394:'装甲加固', 3431:'信号分析', 3428:'远距锁定',
    12096:'后勤巡洋舰', 11574:'联队指挥', 24764:'舰队指挥', 4385:'微跳引擎操作',
    21802:'旗舰护盾运转', 21803:'旗舰维修系统', 22043:'战术武器重构', 24562:'跳跃通道生成',
    24563:'末日武器操作', 24568:'旗舰远程装甲维修', 24571:'旗舰护盾投送', 24572:'旗舰电容投送',
    27906:'战术后勤重构', 27911:'脉冲投射', 28585:'旗舰工业重构', 43728:'空间效应发生',
    44067:'应急防御核心', 77738:'枪骑无畏专精', 77739:'干扰长矛操作', 83464:'旗舰微跳引擎',
    83094:'旗舰跳跃通道', 41537:'末日速射', 62450:'舰载压缩技术', 62451:'旗舰压缩技术',
}
# All variants in a row share one function. The number is the module rack,
# starting at 1 for high, then medium and low. Zero denotes consumable stock.
LINES = [
 ('furnace',1,'fortify', [(20280,'沉锚 · 会战模块 I'),(4292,'沉锚 · 会战模块 II')]),
 ('furnace',1,'triage', [(27951,'织潮 · 分诊模块 I'),(4294,'织潮 · 分诊模块 II')]),
 ('furnace',1,'core', [(62590,'潮床 · 中型工业核心 I'),(62591,'潮床 · 中型工业核心 II'),(58945,'脉井 · 大型工业核心 I'),(58950,'脉井 · 大型工业核心 II'),(28583,'黑曜 · 旗舰工业核心 I'),(42890,'黑曜 · 旗舰工业核心 II')]),
 ('furnace',1,'integrated', [(90475,'天篷 · 集成感应阵列')]),
 ('furnace',1,'networked', [(41411,'远见 · 网络感应阵列')]),
 ('furnace',1,'shelter', [(42522,'合围 · 应急无敌核心')]),
 ('foldKit',2,'leapDrive', [(83465,'疾风 · 旗舰微跳引擎')]),
 ('foldKit',2,'leapField', [(83485,'合流 · 旗舰微跳力场发生器')]),
 ('foldKit',1,'bridge', [(23953,'昼弧 · 跳跃通道发生器 I')]),
 ('foldKit',1,'industryBridge', [(63140,'深渠 · 工业跳跃通道发生器 I')]),
 ('foldKit',1,'cloneLine', [(23735,'长明 · 移动克隆舱 I')]),
 ('capitalRepair',2,'bulkShield', [(20703,'川流 · 旗舰护盾回充器 I')]),
 ('capitalRepair',3,'bulkPlate', [(20701,'焊霜 · 旗舰装甲维修器 I')]),
 ('capitalRepair',1,'shieldRelay', [(3616,'流光 · 旗舰远程护盾回充器 I')]),
 ('capitalRepair',1,'armorRelay', [(24569,'缝月 · 旗舰远程装甲维修器 I')]),
 ('capitalRepair',1,'hullRelay', [(27934,'绳结 · 旗舰远程结构维修器 I')]),
 ('capitalRepair',1,'powerRelay', [(12219,'络脉 · 旗舰远程电容传输器 I')]),
 ('capitalRepair',1,'towLine', [(24644,'牵潮 · 旗舰牵引光束 I')]),
 ('pike',1,'pike',[(77399,'白烬 · 电磁干扰长矛'),(77398,'风眼 · 爆炸干扰长矛'),(77401,'熔冰 · 热能干扰长矛'),(77400,'破冰 · 动能干扰长矛')]),
 ('solar',1,'daystar',[(24550,'灼冠 · 电磁末日武器'),(23674,'逆流 · 爆炸末日武器'),(24554,'红移 · 热能末日武器'),(24552,'坠星 · 动能末日武器')]),
 ('solar',1,'sunbeam',[(40631,'星棘 · 电磁长矛'),(41441,'裂岩 · 爆炸长矛'),(41440,'蚀日 · 热能长矛'),(41439,'沉锋 · 动能长矛')]),
 ('solar',1,'sweep',[(40632,'寒芒 · 电磁扫掠器'),(41444,'千片 · 爆炸扫掠器'),(41443,'蒸海 · 热能扫掠器'),(41442,'玄铁 · 动能扫掠器')]),
 ('solar',1,'cone',[(40633,'奇点 · 锥形场发生器')]),
 ('realmField',1,'weather',[(43658,'烛塔 · 天象发生器'),(43664,'游弋 · 天象发生器'),(43662,'翡港 · 天象发生器'),(43660,'衡枢 · 天象发生器')]),
 ('remotePulse',1,'castWeb',[(40635,'流沙 · 停滞脉冲投射器')]),
 ('remotePulse',1,'castDrain',[(40636,'夜漏 · 截能脉冲投射器')]),
 ('remotePulse',1,'castHold',[(40696,'潮汐 · 跃迁干扰投射器')]),
 ('remotePulse',1,'castDamp',[(40697,'缄声 · 感应抑阻投射器')]),
 ('remotePulse',1,'castPaint',[(40698,'显影 · 目标标记投射器')]),
 ('remotePulse',1,'castDisrupt',[(40699,'乱弦 · 武器干扰投射器')]),
 ('remotePulse',1,'castBlind',[(27678,'瞬夜 · 电子干扰投射器')]),
 ('commandHead',1,'armorOrder',[(42526,'盾墙 · 装甲指挥脉冲 I')]),
 ('commandHead',1,'scanOrder',[(42527,'长望 · 信息指挥脉冲 I')]),
 ('commandHead',1,'mineOrder',[(42528,'采星 · 采矿指挥脉冲 I')]),
 ('commandHead',1,'shieldOrder',[(42529,'潮汛 · 护盾指挥脉冲 I')]),
 ('commandHead',1,'speedOrder',[(42530,'飞鳐 · 机动指挥脉冲 I')]),
 ('millHead',1,'pressRock',[(62622,'中型矿石压缩机 I'),(62625,'大型矿石压缩机 I'),(62632,'旗舰矿石压缩机 I')]),
 ('millHead',1,'pressGas',[(62624,'中型气云压缩机 I'),(62626,'大型气云压缩机 I'),(62634,'旗舰气云压缩机 I')]),
 ('millHead',1,'pressIce',[(62628,'大型冰体压缩机 I'),(62633,'旗舰冰体压缩机 I')]),
 ('millHead',1,'pressLunar',[(62631,'大型月矿压缩机 I'),(62636,'旗舰月矿压缩机 I')]),
 ('reservoir',0,'fleetStock',[(16272,'重水'),(16273,'液态臭氧'),(16275,'锶包合物')]),
 ('orderAmmo',0,'armorCharge',[(42832,'装甲脉冲装药 · 电容节约'),(42833,'装甲脉冲装药 · 快速维修'),(42834,'装甲脉冲装药 · 加固')]),
 ('orderAmmo',0,'scanCharge',[(42835,'信息脉冲装药 · 感应优化'),(42836,'信息脉冲装药 · 电子优势'),(42837,'信息脉冲装药 · 电子加固')]),
 ('orderAmmo',0,'mineCharge',[(42829,'采矿脉冲装药 · 范围增强'),(42830,'采矿脉冲装药 · 周期优化'),(42831,'采矿脉冲装药 · 晶体养护'),(90733,'采矿脉冲装药 · 激光效率')]),
 ('orderAmmo',0,'shieldCharge',[(42694,'护盾脉冲装药 · 主动回充'),(42695,'护盾脉冲装药 · 抗性'),(42696,'护盾脉冲装药 · 扩展')]),
 ('orderAmmo',0,'speedCharge',[(42838,'机动脉冲装药 · 规避'),(42839,'机动脉冲装药 · 拦截'),(42840,'机动脉冲装药 · 推进')]),
 ('millHead',1,'pressRare',[(62630,'大型虹析岩压缩机 I'),(62635,'旗舰虹析岩压缩机 I')]),
]

KNOWN[27902] = 36
TOPICS[27936] = '旗舰远程结构维修'
for service, keys in [
 ('烛塔', [3331,33091,3335,33095,3339,3347]),
 ('游弋', [3329,33094,3333,33098,3337,3345]),
 ('翡港', [3328,33093,3332,33097,3336,3344]),
 ('衡枢', [3330,33092,3334,33096,3338,3346]),
]:
    for k, title in zip(keys, ['护卫舰','驱逐舰','巡洋舰','战列巡洋舰','战列舰','泰坦'], strict=True):
        TOPICS[k]=service+title+'操控'
LINKED = {3318:19, 11207:20}
FUEL = {17889:7112,16274:7113,17887:7114,17888:7115}
SCHOOL = KNOWN | {k:i for i,k in enumerate(TOPICS,148)}
MODULES = {k:name for br,rack,role,parts in LINES for k,name in parts}
CURRENT = {k:i for i,k in enumerate(MODULES,7562+len(TOPICS)-len(LINKED))}
TIMES = {
    'cycleMS':'duration','recastMS':'moduleReactivationDelay','drawGJ':'capacitorNeed',
    'reachM':'maxRange','lossM':'falloffEffectiveness','cpu':'cpu','mw':'power',
    'fuelCount':'consumptionQuantity', 'chargeType':'chargeGroup1',
}
def extract(directory):
    def rows(name):
        with (directory/(name+'.jsonl')).open() as src:
            yield from map(json.loads,src)
    version=json.loads((directory/'tables.json').read_bytes())
    lines=(HERE.parent/'ship/pioneer/lines.txt').read_text().splitlines()
    ids=[int(k)for line in lines if line and not line.startswith('#') for k in line.split()[5].split(',')]
    hulls=json.loads((ROOT/'internal/sim/catalog.json').read_bytes())['hulls']
    assert len(ids)+8==len(hulls)
    wanted=set(ids)|set(TOPICS)|set(MODULES)
    data={r['typeID']:r for r in rows('types') if r['typeID']in wanted and r.get('published')}
    assert set(data)==wanted, wanted-set(data)
    attrs={r['attributeID']:r['name']for r in rows('dogmaAttributes') if r.get('name')}
    raw={r['typeID']:r for r in rows('typeDogma') if r['typeID'] in wanted}
    dogma={k:{attrs.get(x['attributeID']):x['value']for x in r.get('dogmaAttributes',[])}for k,r in raw.items()}
    # The bonus is applied to the *module*. shipBonusRole1 is unrelated on
    # many other hulls, so only read it for effects which modify skill 3348.
    add={}
    for fx in rows('dogmaEffects'):
        for m in fx.get('modifierInfo',[]):
            if m.get('modifiedAttributeID')==978 and m.get('skillTypeID')==3348:
                assert m['operation']==2
                add[fx['effectID']]=attrs[m['modifyingAttributeID']]
    assert {2251,6613,6619,6640,6681} <= set(add)
    def training(k):
        v=dogma.get(k,{})
        out=[]
        for slot in range(1,7):
            key='requiredSkill'+str(slot)
            if v.get(key):
                need=int(v[key])
                if need not in SCHOOL: raise KeyError((k,need))
                out.append([SCHOOL[need],int(v[key+'Level'])])
        return out
    courses=[]
    for k in TOPICS:
        row=dogma[k]
        def stat(name):
            order=['charisma','intelligence','memory','perception','willpower']
            return order.index(attrs[int(row[name])].lower())
        courses.append([int(row['skillTimeConstant']),stat('primaryAttribute'),stat('secondaryAttribute'),training(k)])
    numbers={}
    for branch,rack,role,parts in LINES:
        for k,_ in parts:
            v=dogma.get(k,{})
            record=data[k]
            specs={x:int(v[y]) for x,y in TIMES.items() if v.get(y)}
            if rack:
                specs['rack']=rack
                if k==42522:specs['cycleMS']=v['panicDuration']
                if 'cycleMS' not in specs and branch=='remotePulse':
                    cycle,=[x for n,x in v.items()if n and n.startswith('duration') and n.endswith('BurstProjector')]
                    specs['cycleMS']=int(cycle)
                if v.get('consumptionType'):
                    specs['fuelItem']=(FUEL|CURRENT)[int(v['consumptionType'])]
            def types(prefix):
                return {int(n)for x,n in v.items() if x and x.startswith(prefix)and n}
            allow,groups=types('canFitShipType'),types('canFitShipGroup')
            eligible=[]
            if rack:
                for n,b in enumerate(ids,8):
                    if b in allow or data[b]['groupID']in groups or not allow and not groups and hulls[n].get('capital'):
                        eligible.append(n)
                assert eligible and specs.get('cycleMS') and specs['cpu']>0 and specs['mw']>0,(k,eligible,specs)
            numbers[str(k)]=dict(group=record['groupID'],tier=min(2,int(v.get('techLevel',1))),volume=round(record['volume']*1000),
                        need=training(k),stats=specs,ships=eligible,flags={a:b for a,b in v.items() if a and b and
                       a not in set(TIMES.values())|{'consumptionType','hp','techLevel','metaLevelOld','typeColorScheme','mainColor'} and
                       not re.match('^requiredSkill|^canFitShip|^overload|^heat',a)})
    vessel=[]
    attrs_passenger=('isTitanJumpPortalPassenger','isIndustrialJumpPortalPassenger',
                     'isCarrierJumpConduitPassenger','isIndustrialJumpConduitPassenger',
                     'isBlackOpsJumpConduitPassenger','isBlackOpsJumpPortalPassenger')
    defaults={v['name']:v['defaultValue'] for v in rows('dogmaAttributes')
              if v.get('name') in attrs_passenger}
    assert len(defaults)==len(attrs_passenger)
    for n,k in enumerate(ids,8):
        v=dogma[k]
        bursts=0
        if n in numbers['42526']['ships']:
            bursts=int(dogma[42526]['maxGroupOnline'])
            for fx in raw[k].get('dogmaEffects',[]):
                if fx['effectID'] in add: bursts+=int(v[add[fx['effectID']]])
            assert 1<=bursts<=3,(n,k,bursts)
        vessel.append([int(v.get('capacitorCapacity',0)),int(v.get('rechargeRate',0)),
                       int(v.get('maxLockedTargets',0)),bursts,
                       int(v.get('armorHP',0)),int(v.get('shieldCapacity',0)),int(v.get('hp',0)),
                       int(v.get('roleBonusCommandBurstAoERange',0)),
                       sum(1<<i for i,name in enumerate(attrs_passenger)
                           if v.get(name,defaults[name])),
                       int(v.get('conduitJumpPassengerCount',0)),
                       int(v.get('conduitJumpDriveConsumptionAmount',0)),
                       int(v.get('maxJumpClones',0)),
                       FUEL.get(v.get('jumpDriveConsumptionType'),0)])
    return dict(build=version['buildNumber'],release=version['release'],skills=courses,records=numbers,vessel=vessel)

def install(offer,courses,folio):
    assert len(courses)==148 and len(folio)==2562
    data=json.loads(SOURCE.read_bytes())
    for j,(k,title)in enumerate(TOPICS.items()):
        weight,first,second,need=data['skills'][j]
        i=len(courses)
        row=dict(name=title,factor=weight,primary=first,secondary=second,need=need)
        if k in LINKED:
            row['bridge']=LINKED[k]
        else:
            key=offer('教材 · '+title,'fab','manual',4500*weight**2,10,need=need,stats={'course':i})
            row['item']=key
            folio[-1]['art']=folio[2370+min(19,j//3)]['art']
        courses.append(row)
        assert i==SCHOOL[k]
    for branch,rack,role,parts in LINES:
        for k,title in parts:
            rec=data['records'][str(k)]
            stats=rec['stats']
            value=({'pike':380000,'solar':805000,'commandHead':12000,'remotePulse':310000,
                    'realmField':620000,'millHead':47000,'foldKit':184000,
                    'capitalRepair':42000,'furnace':113000}.get(branch,46))*rec['tier']
            if branch=='reservoir':value={16272:4,16273:7,16275:23}[k]
            key=offer(title,branch,role,value,rec['volume'],need=rec['need'],stats=stats,tier=rec['tier'])
            assert key==CURRENT[k]
            folio[-1]['art']=key
            folio[-1]['flight']=dict(family=rec['group'],ships=rec['ships'],flags=rec['flags'])
    return dict(build=data['build'],cells=data['vessel'])

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('directory',type=Path)
    cli.add_argument('--check',action='store_true')
    args=cli.parse_args()
    data=extract(args.directory)
    raw=(json.dumps(data,separators=(',',':'))+'\n').encode()
    if args.check:
        if raw!=SOURCE.read_bytes(): raise SystemExit('ship systems are not current')
    else:SOURCE.write_bytes(raw)
    print('Verified',len(TOPICS),'courses',len(MODULES),'items',len(data['vessel']),'cells',min(CURRENT.values()),max(CURRENT.values()))

