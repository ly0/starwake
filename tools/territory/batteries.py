"""Starwake's heavy batteries and their magazine stores.

Generate the offline numerical subset with
  python3 tools/territory/batteries.py /path/to/expanded-sde [--check]
The external references are type numbers, prerequisites, effects and physical
measurements. Prices, unit names and item numbers belong to this game.
"""
import argparse
from collections import defaultdict
import json
import re
from pathlib import Path

from shipgear import SCHOOL, ROOT

SOURCE = Path(__file__).with_suffix('.json')
TOPICS = {
    37615:'指挥驱逐舰',
    3301:'小型混合炮', 3302:'小型射弹炮', 3303:'小型能量炮',
    3304:'中型混合炮', 3305:'中型射弹炮', 3306:'中型能量炮',
    3307:'大型混合炮', 3308:'大型射弹炮', 3309:'大型能量炮',
    3310:'速射', 3311:'精确射击', 3312:'运动预判', 3315:'外科打击', 3316:'受控点射', 3317:'弹道分析',
    3319:'导弹发射器操作', 3321:'轻型导弹', 3324:'重型导弹', 3325:'鱼雷', 3326:'巡航导弹',
    12441:'导弹轰炸', 12442:'导弹投射', 20312:'制导精度', 20314:'目标航向预测',
    20315:'弹头升级', 21071:'快速发射', 20213:'鱼雷专精',
    20327:'旗舰能量炮', 21666:'旗舰混合炮', 21667:'旗舰射弹炮',
    21668:'超大型鱼雷', 32435:'超大型巡航导弹',
    41403:'旗舰自动炮专精', 41404:'旗舰火炮专精', 41405:'旗舰疾速炮专精',
    41406:'旗舰磁轨炮专精', 41407:'旗舰脉冲激光专精', 41408:'旗舰集束激光专精',
    41409:'超大型鱼雷专精', 41410:'超大型巡航导弹专精',
    47870:'小型递增炮', 47871:'中型递增炮', 47872:'大型递增炮', 52998:'旗舰递增炮', 92541:'旗舰递增炮专精',
    47867:'无界护卫舰', 49742:'无界驱逐舰', 47868:'无界巡洋舰', 49743:'无界战列巡洋舰', 47869:'无界战列舰',
    20525:'烛塔无畏舰', 20532:'游弋无畏舰', 20531:'翡港无畏舰', 20530:'衡枢无畏舰', 52997:'无界无畏舰',
}
assert not set(TOPICS).intersection(SCHOOL)
INDEX = SCHOOL | {k:i for i,k in enumerate(TOPICS,211)}
# Order is persistent. Each row holds variants of one distinct instrument.
# Columns: role, original display name, reference IDs, local variant labels.
BATTERY = [
    ('lasPulse','双联烈日脉冲炮',[20444,37298,41099,41100,41101,41102,3559,41103,41104],'I II 紧凑 持久 远距 精密 巡防 赤晕 银礼'),
    ('lasBeam','双联耀斑集束炮',[20446,37299,41114,41115,41116,41117,3561,41118,41119],'I II 紧凑 持久 远距 精密 巡防 赤晕 银礼'),
    ('lasQuad','四联反舰脉冲炮',[37290,37296,37297,41063,41064,41065,41066,41067],'I II 紧凑 持久 远距 精密 赤晕 银礼'),
    ('gunAuto','六联 2500 mm 自动炮',[20452,37306,41150,41151,41152,41153,3573,41154],'I II 紧凑 扩容 远距 精密 巡防 风鳞'),
    ('gunArty','四联 3500 mm 重型火炮',[20454,37307,41156,41157,41158,41159,3571,41160],'I II 紧凑 扩容 远距 精密 巡防 风鳞'),
    ('gunQuad','四联 800 mm 反舰自动炮',[37289,37304,37305,41080,41081,41082,41083],'I II 紧凑 扩容 远距 精密 风鳞'),
    ('ionClose','潮涌离子疾速炮',[20450,37302,41126,41127,41128,41129,3546,41130],'I II 紧凑 持久 远距 精密 巡防 影航'),
    ('ionRail','双联 1000 mm 磁轨炮',[20448,37303,41138,41139,41140,41141,3550,41142],'I II 紧凑 持久 远距 精密 巡防 影航'),
    ('ionTri','三联反舰疾速炮',[37291,37300,37301,41076,41077,41078,41079],'I II 紧凑 持久 远距 精密 影航'),
    ('tideGun','相变递增炮',[52915,92514,97712],'I II 恒潮'),
    ('torpXL','超大型鱼雷发射器',[20539,37294,41180,41181,3565,41182],'I II 紧凑 扩容 巡防 鸦群'),
    ('cruiseXL','超大型巡航发射器',[32444,37295,41175,41176,3563,41174],'I II 紧凑 扩容 巡防 鸦群'),
    ('torpRapid','快速鱼雷发射器',[37288,37292,41223,41224,37293],'I II 紧凑 扩容 鸦群'),
]
HAW = {'torpRapid','ionTri','gunQuad','lasQuad'}
WING = {37479:'弦月 · 驱逐舰微跳力场发生器'}
GUNS = {k:(role, title+' '+variant) for role,title,types,options in BATTERY
        for k,variant in zip(types,options.split(),strict=True)}
GUN_GROUPS = {53,55,74,1986}
RACK_GROUPS = {524,1673,1674}
SHELL_GROUPS = {83,85,86,372,373,374,375,376,377,1987,1989}
ROCKET_GROUPS = {476,1019,1677,1678,89,657}
AMPLIFIERS = {'shipBonusDreadnought'+x:k for x,k in [('A',20525),('M',20532),('G',20531),('C',20530),('PC',52997)]}
AMPLIFIERS.update({'shipBonusTitan'+x:k for x,k in [('A',3347),('M',3345),('G',3344),('C',3346)]})
DEFENSES = {'armorOrder':20494,'speedOrder':3349,'shieldOrder':3350,'scanOrder':20495}
DAMAGE = ('emDamage','thermalDamage','kineticDamage','explosiveDamage')
MAGAZINE = {53:'laserCell',55:'gunRound',74:'ionRound',1986:'tidePellet',524:'torpedoXL',1674:'cruiseFish',508:'torpedo'}


SHELLS = {
    267:'动能标准鱼雷',
    2178:'折鸦 · 爆炸超大型巡航导弹',
    2180:'折鸦 · 动能超大型巡航导弹',
    2182:'折鸦 · 热能超大型巡航导弹',
    2188:'折鸦 · 电磁超大型巡航导弹',
    2506:'电磁标准鱼雷',
    2508:'爆炸标准鱼雷',
    2510:'热能标准鱼雷',
    2801:'长矛 · 爆炸标准鱼雷',
    2811:'重创 · 热能标准鱼雷',
    17648:'XL 反物质混合弹',
    17650:'XL 铱混合弹',
    17652:'XL 铁混合弹',
    17654:'XL 铅混合弹',
    17656:'XL 钚混合弹',
    17658:'XL 钍混合弹',
    17660:'XL 钨混合弹',
    17662:'XL 铀混合弹',
    17664:'XL 碳化铅射弹',
    17666:'XL 贫铀射弹',
    17668:'XL 电磁脉冲射弹',
    17670:'XL 聚变射弹',
    17672:'XL 裂变射弹',
    17674:'XL 相位等离子射弹',
    17676:'XL 质子射弹',
    17678:'XL 钛芯射弹',
    17680:'XL 伽马聚焦晶体',
    17682:'XL 红外聚焦晶体',
    17684:'XL 微波聚焦晶体',
    17686:'XL 多频聚焦晶体',
    17688:'XL 无线电聚焦晶体',
    17690:'XL 标准聚焦晶体',
    17692:'XL 紫外聚焦晶体',
    17694:'XL X射线聚焦晶体',
    17857:'电磁超大型鱼雷',
    17859:'动能超大型鱼雷',
    17861:'热能超大型鱼雷',
    17863:'爆炸超大型鱼雷',
    20026:'圣约 · XL 无线电聚焦晶体',
    20028:'圣约 · XL 微波聚焦晶体',
    20030:'圣约 · XL 红外聚焦晶体',
    20032:'圣约 · XL 标准聚焦晶体',
    20737:'弯刀 · XL 碳化铅射弹',
    20739:'弯刀 · XL 贫铀射弹',
    20741:'弯刀 · XL 电磁脉冲射弹',
    20743:'弯刀 · XL 聚变射弹',
    20745:'弯刀 · XL 裂变射弹',
    20747:'弯刀 · XL 相位等离子射弹',
    20749:'弯刀 · XL 质子射弹',
    20751:'弯刀 · XL 钛芯射弹',
    20801:'风鳞 · XL 碳化铅射弹',
    20803:'风鳞 · XL 贫铀射弹',
    20805:'风鳞 · XL 电磁脉冲射弹',
    20807:'风鳞 · XL 聚变射弹',
    20809:'风鳞 · XL 裂变射弹',
    20811:'风鳞 · XL 相位等离子射弹',
    20813:'风鳞 · XL 质子射弹',
    20815:'风鳞 · XL 钛芯射弹',
    20841:'圣约 · XL 紫外聚焦晶体',
    20843:'圣约 · XL X射线聚焦晶体',
    20845:'圣约 · XL 伽马聚焦晶体',
    20847:'圣约 · XL 多频聚焦晶体',
    20897:'银礼 · XL 无线电聚焦晶体',
    20899:'银礼 · XL 微波聚焦晶体',
    20901:'银礼 · XL 红外聚焦晶体',
    20903:'银礼 · XL 标准聚焦晶体',
    20905:'银礼 · XL 紫外聚焦晶体',
    20907:'银礼 · XL X射线聚焦晶体',
    20909:'银礼 · XL 伽马聚焦晶体',
    20911:'银礼 · XL 多频聚焦晶体',
    20929:'影航 · XL 反物质混合弹',
    20931:'影航 · XL 铱混合弹',
    20933:'影航 · XL 铁混合弹',
    20935:'影航 · XL 铅混合弹',
    20937:'影航 · XL 钚混合弹',
    20939:'影航 · XL 钍混合弹',
    20941:'影航 · XL 钨混合弹',
    20943:'影航 · XL 铀混合弹',
    20993:'栖鳞 · XL 反物质混合弹',
    20995:'栖鳞 · XL 铱混合弹',
    20997:'栖鳞 · XL 铁混合弹',
    20999:'栖鳞 · XL 铅混合弹',
    21001:'栖鳞 · XL 钚混合弹',
    21003:'栖鳞 · XL 钍混合弹',
    21005:'栖鳞 · XL 钨混合弹',
    21007:'栖鳞 · XL 铀混合弹',
    21240:'赤塔 · XL 无线电聚焦晶体',
    21242:'赤塔 · XL 微波聚焦晶体',
    21244:'赤塔 · XL 红外聚焦晶体',
    21246:'赤塔 · XL 标准聚焦晶体',
    21248:'赤塔 · XL 紫外聚焦晶体',
    21250:'赤塔 · XL X射线聚焦晶体',
    21252:'赤塔 · XL 伽马聚焦晶体',
    21254:'赤塔 · XL 多频聚焦晶体',
    21304:'赤晕 · XL 无线电聚焦晶体',
    21306:'赤晕 · XL 微波聚焦晶体',
    21308:'赤晕 · XL 红外聚焦晶体',
    21310:'赤晕 · XL 标准聚焦晶体',
    21312:'赤晕 · XL 紫外聚焦晶体',
    21314:'赤晕 · XL X射线聚焦晶体',
    21316:'赤晕 · XL 伽马聚焦晶体',
    21318:'赤晕 · XL 多频聚焦晶体',
    21368:'折鸦 · XL 反物质混合弹',
    21370:'折鸦 · XL 铱混合弹',
    21372:'折鸦 · XL 铁混合弹',
    21374:'折鸦 · XL 铅混合弹',
    21376:'折鸦 · XL 钚混合弹',
    21378:'折鸦 · XL 钍混合弹',
    21380:'折鸦 · XL 钨混合弹',
    21382:'折鸦 · XL 铀混合弹',
    21432:'鸦群 · XL 反物质混合弹',
    21434:'鸦群 · XL 铱混合弹',
    21436:'鸦群 · XL 铁混合弹',
    21438:'鸦群 · XL 铅混合弹',
    21440:'鸦群 · XL 钚混合弹',
    21442:'鸦群 · XL 钍混合弹',
    21444:'鸦群 · XL 钨混合弹',
    21446:'鸦群 · XL 铀混合弹',
    21900:'游弋 · XL 电磁脉冲射弹',
    21908:'游弋 · XL 聚变射弹',
    21916:'游弋 · XL 裂变射弹',
    21920:'游弋 · XL 相位等离子射弹',
    21933:'游弋 · XL 质子射弹',
    21941:'游弋 · XL 钛芯射弹',
    24519:'重创 · 爆炸标准鱼雷',
    24521:'重创 · 动能标准鱼雷',
    24523:'重创 · 电磁标准鱼雷',
    24525:'长矛 · 热能标准鱼雷',
    24527:'长矛 · 电磁标准鱼雷',
    24529:'长矛 · 动能标准鱼雷',
    27337:'折鸦 · 电磁标准鱼雷',
    27339:'衡枢 · 电磁标准鱼雷',
    27341:'鸦群 · 电磁标准鱼雷',
    27343:'折鸦 · 动能标准鱼雷',
    27345:'衡枢 · 动能标准鱼雷',
    27347:'鸦群 · 动能标准鱼雷',
    27349:'折鸦 · 热能标准鱼雷',
    27351:'衡枢 · 热能标准鱼雷',
    27355:'鸦群 · 热能标准鱼雷',
    27357:'折鸦 · 爆炸标准鱼雷',
    27359:'衡枢 · 爆炸标准鱼雷',
    27363:'鸦群 · 爆炸标准鱼雷',
    28330:'游弋 · XL 碳化铅射弹',
    28338:'游弋 · XL 贫铀射弹',
    29616:'折鸦 · 爆炸超大型鱼雷',
    29618:'折鸦 · 热能超大型鱼雷',
    29620:'折鸦 · 动能超大型鱼雷',
    29622:'折鸦 · 电磁超大型鱼雷',
    32436:'动能超大型巡航导弹',
    32438:'爆炸超大型巡航导弹',
    32440:'热能超大型巡航导弹',
    32442:'电磁超大型巡航导弹',
    41270:'长矛 · 动能超大型鱼雷',
    41271:'重创 · 动能超大型鱼雷',
    41272:'长矛 · 爆炸超大型鱼雷',
    41273:'重创 · 爆炸超大型鱼雷',
    41274:'长矛 · 电磁超大型鱼雷',
    41275:'重创 · 电磁超大型鱼雷',
    41276:'长矛 · 热能超大型鱼雷',
    41277:'重创 · 热能超大型鱼雷',
    41286:'精密 · 热能超大型巡航导弹',
    41287:'烈怒 · 热能超大型巡航导弹',
    41290:'精密 · 动能超大型巡航导弹',
    41291:'烈怒 · 动能超大型巡航导弹',
    41294:'烈怒 · 爆炸超大型巡航导弹',
    41295:'精密 · 爆炸超大型巡航导弹',
    41298:'精密 · 电磁超大型巡航导弹',
    41299:'烈怒 · 电磁超大型巡航导弹',
    41314:'XL 冰雹自动炮弹',
    41316:'XL 弹幕自动炮弹',
    41318:'XL 震波重型火炮弹',
    41320:'XL 地裂重型火炮弹',
    41322:'XL 虚空疾速炮弹',
    41324:'XL 归零疾速炮弹',
    41326:'XL 穿刺磁轨弹',
    41328:'XL 长钉磁轨弹',
    41330:'XL 焦灼脉冲晶体',
    41332:'XL 爆燃脉冲晶体',
    41334:'XL 灼光集束晶体',
    41336:'XL 极光集束晶体',
    52916:'XL 重子等离子弹',
    53301:'XL 奇点等离子弹',
    53302:'XL 介子等离子弹',
    92952:'XL 玄雾等离子弹',
    92954:'XL 蚀刻等离子弹',
}

PRIMARY = {53:20327,55:21667,74:21666,1986:52998,524:21668,1673:3325,1674:32435}
EXPERT = {20213,41403,41404,41405,41406,41407,41408,41409,41410,92541}
BOOST_KEYS = {'damageMultiplier','speed','capacitorNeed','falloff','trackingSpeed',
              'reloadTime','maxRange','aoeCloudSize',*DAMAGE}
AMMO_KEYS = {'weaponRangeMultiplier','fallofMultiplier','trackingSpeedMultiplier','capNeedBonus',
             'maxVelocity','explosionDelay','aoeVelocity','aoeCloudSize','aoeDamageReductionFactor',
             'crystalVolatilityChance','crystalVolatilityDamage','crystalsGetDamaged','hp','agility',
             'detonationRange',*DAMAGE}
GUN_KEYS = {'damageMultiplier','damageMultiplierBonusPerCycle','damageMultiplierBonusMax',
            'chargeRate','chargeSize','chargeGroup1','chargeGroup2','reloadTime',
            'trackingSpeed','optimalSigRadius','falloff'}
WING_KEYS = {'maxGroupActive','maxGroupFitted','signatureRadiusBonusPercent','mjdJumpRange',
             'disallowEarlyDeactivation','disallowRepeatingActivation','disallowInHighSec',
             'mjfgRadius','disallowTethering','mjdShipJumpCap'}

def extract(path):
    def rows(name):
        with (path/(name+'.jsonl')).open()as file:
            yield from map(json.loads,file)
    stamp=json.loads((path/'tables.json').read_bytes())
    groups={r['groupID']:r['categoryID']for r in rows('groups')}
    lines=(ROOT/'tools/ship/pioneer/lines.txt').read_text().splitlines()
    hulls=[0]*8+[int(k)for line in lines if line and not line.startswith('#')for k in line.split()[5].split(',')]
    assert len(hulls)==214
    types={r['typeID']:r for r in rows('types')if r.get('published')}
    attrs={r['attributeID']:r.get('name')for r in rows('dogmaAttributes')}
    effects={r['effectID']:r.get('modifierInfo',[])for r in rows('dogmaEffects')}
    tags={k:r['groupID']for k,r in types.items()}
    wanted=set(TOPICS)|set(hulls[8:])|set(WING)|set(GUNS)|set(SHELLS)
    assert wanted<=set(types)
    dogma={}
    fx={}
    guns=set()
    shells=set()
    for rec in rows('typeDogma'):
        k=rec['typeID']
        family=tags.get(k)
        if k not in wanted and family not in GUN_GROUPS|RACK_GROUPS|SHELL_GROUPS|ROCKET_GROUPS:
            continue
        data={attrs[x['attributeID']]:x['value']for x in rec.get('dogmaAttributes',[])if x['value']}
        xlarge=data.get('chargeSize')==4
        if groups[family]==7 and (family in RACK_GROUPS or family in GUN_GROUPS and xlarge):guns.add(k)
        if groups[family]==8 and (family in ROCKET_GROUPS or family in SHELL_GROUPS and xlarge):shells.add(k)
        if k in wanted:
            dogma[k]=data
            fx[k]=[x['effectID'] for x in rec.get('dogmaEffects',[])]
    assert set(GUNS)==guns,set(GUNS)^guns
    assert set(SHELLS)==shells,set(SHELLS)^shells
    def training(k):
        requirements=[]
        for i in range(1,7):
            name='requiredSkill'+str(i)
            row=dogma[k]
            if name in row:requirements.append([INDEX[row[name]],int(row[name+'Level'])])
        return requirements
    def aptitude(skill):
        row=dogma[skill]
        values=['charisma','intelligence','memory','perception','willpower']
        def rank(key):return values.index(attrs[row[key]].lower())
        return [int(row['skillTimeConstant']),rank('primaryAttribute'),rank('secondaryAttribute'),training(skill)]
    records={}
    for k in [*WING,*GUNS,*SHELLS]:
        d=dogma[k]
        t=types[k]
        tag=tags[k]
        allowed=[]
        stats={}
        if k not in SHELLS:
            spec={'cpu':'cpu','mw':'power','cycleMS':'speed' if k in GUNS else 'duration',
                  'drawGJ':'capacitorNeed','recastMS':'moduleReactivationDelay','reachM':'maxRange'}
            stats={n:d[key]for n,key in spec.items() if key in d}
            stats['rack']=1 if k in GUNS else 2
            allowedTypes={v for a,v in d.items() if a and a.startswith('canFitShipType')}
            allowedGroups={v for a,v in d.items() if a and a.startswith('canFitShipGroup')}
            for i,ref in enumerate(hulls[8:],8):
                if (allowedTypes or allowedGroups) and ref not in allowedTypes and tags[ref] not in allowedGroups:continue
                if k in GUNS:
                    # True capital turret / launcher hardpoints. The armed
                    # freighter uses its own non-XL missile fittings.
                    hard='turretSlotsLeft' if tag in GUN_GROUPS else 'launcherSlotsLeft'
                    if tags[ref] not in {485,4594,30} or not dogma[ref].get(hard):continue
                allowed.append(i)
            assert allowed and stats['cycleMS']>0 and stats['mw']>0 and stats['cpu']>0
            if k in GUNS:
                role=GUNS[k][0]
                assert (role in HAW)==bool(allowedGroups) and (role=='tideGun')==bool(allowedTypes)
                stats.update(mount=2 if tag in RACK_GROUPS else 1,
                             magazine=round(t['capacity']*1000),training=INDEX[PRIMARY[tag]])
                if role in HAW:stats['haw']=1
                special=[j for j,_ in training(k)if j in {INDEX[ref]for ref in EXPERT}]
                if special:stats['specialistCourse'],=special
        keep=GUN_KEYS if k in GUNS else AMMO_KEYS if k in SHELLS else WING_KEYS
        row=dict(volume=round(t['volume']*1000),family=tag,tech=int(d.get('techLevel',1)),
                 need=training(k),flags={name:v for name,v in d.items() if name in keep})
        if k in SHELLS:
            row['role']=MAGAZINE[d['launcherGroup']]
            assert sum(d.get(a,0)for a in DAMAGE)>0
        else:
            row.update(meta=int(t.get('metaLevel',0)),stats=stats,ships=allowed)
        records[str(k)]=row
    effectsByHull={}
    wing={}
    for i,k in enumerate(hulls[8:],8):
        d=dogma[k]
        if tags[k] in (485,4594,30):
            modifiers=[]
            for effect in fx[k]:
                for m in effects[effect]:
                    tag=m.get('groupID')
                    if tag not in GUN_GROUPS|RACK_GROUPS:
                        tag=next((j for j,skill in PRIMARY.items()if skill==m.get('skillTypeID')),None)
                    if tag is None:continue
                    name=attrs[m['modifyingAttributeID']]
                    target=attrs[m['modifiedAttributeID']]
                    assert target in BOOST_KEYS and m['operation']==6 and d[name]
                    topic=AMPLIFIERS.get(name[:-1])
                    if topic is None:assert 'BonusRole' in name or name=='angelCartelProjectileReloadingSpeed'
                    modifiers.append(dict(family=tag,course=INDEX[topic] if topic else 0,stat=target,percent=d[name]))
            assert modifiers
            effectsByHull[str(i)]=modifiers
        if i in records['37479']['ships']:
            powers={}
            for effect in fx[k]:
                for m in effects[effect]:
                    if m.get('modifiedAttributeID') is None:continue
                    attr=attrs[m['modifiedAttributeID']]
                    name=attrs[m['modifyingAttributeID']]
                    if name=='roleBonusCD' and attr=='power':powers['power']=d[name]
                    if name=='eliteBonusCommandDestroyer2' and attr=='duration':powers['spool']=d[name]
                    if name=='eliteBonusCommandDestroyer1' and attr=='buffDuration':
                        key=next(j for j,skill in DEFENSES.items() if skill==m['skillTypeID'])
                        powers[key]=d[name]
            assert len(powers)==4 and powers['power']==-95 and powers['spool']==-5
            wing[str(i)]=powers
    return dict(build=stamp['buildNumber'],release=stamp['release'],
                skills=[aptitude(k)for k in TOPICS],records=records,
                bonuses=effectsByHull,wing=wing)


def install(offer,courses,folio,systems):
    assert len(courses)==211 and len(folio)==2765
    src=json.loads(SOURCE.read_bytes())
    assert src['build']==systems['build']
    systems.update(bonuses=src['bonuses'],wing=src['wing'])
    basket=src['records']
    for k in [*WING,*GUNS,*SHELLS]:
        rec=basket[str(k)]
        tier=rec['tech']
        if k in WING:
            branch,role,title,value='foldKit','leapField',WING[k],10300
        elif k in GUNS:
            role,title=GUNS[k]
            branch='xlRack' if rec['family']in RACK_GROUPS else 'xlGun'
            value=(188000 if role in HAW else 249000)*(10+rec['meta']*3)//10
        else:
            role,title=basket[str(k)]['role'],SHELLS[k]
            branch='xlStock'
            value={'ionRound':14,'gunRound':15,'laserCell':4650,'tidePellet':76,
                   'torpedoXL':95,'cruiseFish':88,'torpedo':22}[role]
            value*=4 if tier==2 else 2 if '·' in title else 1
        j=offer(title,branch,role,value,rec['volume'],tier=tier,need=rec['need'],stats=rec.get('stats'))
        folio[-1].update(art=j,flight={a:rec[a]for a in ('family','ships','flags')if a in rec})
    assert len(folio)==3043
    for j,(k,title)in enumerate(TOPICS.items()):
        idx=len(courses)
        weight,first,second,need=src['skills'][j]
        key=offer('教材 · '+title,'fab','manual',4500*weight**2,10,need=need,stats={'course':idx})
        folio[-1]['art']=folio[2370+j%20]['art']
        courses.append(dict(name=title,factor=weight,primary=first,secondary=second,need=need,item=key))
        assert idx==INDEX[k]
    assert (len(courses),len(folio))==(267,3099)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('sde',type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    snap=extract(args.sde)
    body=(json.dumps(snap,separators=(',',':'))+'\n').encode()
    if args.check: assert SOURCE.read_bytes()==body,'heavy systems are stale'
    else: SOURCE.write_bytes(body)
    print(snap['build'],len(GUNS),'batteries',len(SHELLS),'charges',len(snap['bonuses']),'gunships',
          len(TOPICS),'topics',len(snap['wing']),'command destroyers')

