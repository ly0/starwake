"""Build the Far Harbours registry. Python 3, no network, no artwork downloads.
Manufacturers, names, cultures and regional rules are authored for Starwake.
The recovery desk uses published numeric base prices for exchange. Never reassign an issued stock number when adding later series.
"""
import argparse
import collections
import hashlib
import json
import grading
import fleet_course
from pathlib import Path

here = Path(__file__).resolve().parent
sim = here.parent.parent / 'internal' / 'sim'
meter = json.loads((here/'measures.json').read_bytes())
folio = []
branch = {}
names = set()
series = collections.Counter()
lines = {
    'capital': '舰载系统 xlGun/超大型炮台 xlRack/重型发射器 xlStock/配套弹药 furnace/旗舰核心 foldKit/机动与投送 capitalRepair/旗舰后勤 pike/干扰长矛 solar/末日武器 realmField/天象发生器 remotePulse/脉冲投射器 commandHead/指挥脉冲 millHead/舰载压缩 reservoir/旗舰燃料 orderAmmo/脉冲装药 mandate/主权接管链 nullifier/反拦截器 stabilizer/跃迁核心稳定器 sphereBay/拦截探针发射器 sphereRound/拦截探针 radialPulse/范围震波器 limiter/拦截场发生器 focusScript/聚焦脚本 massCoil/零点减质器 bombBay/炸弹与防卫发射器 bombRound/炸弹与防卫导弹',
    'base': '太空建筑 mobile/可部署设施 frontier/主权与拓境 moon/卫星基地 haven/驻港城塞 works/造船复合体 foundry/精炼环厂 relay/快速部署站',
    'module': '建筑装备 control/电子压制 sensors/感应与运算 power/工程阵列 guard/驻防系统 service/服务舱段 heart/中枢核心',
    'rig': '建筑改装 yield/提炼改装 shield/驻防改装 labor/工程改装',
    'neural': '植入体与增效剂 implant/神经植入体 dose/增效剂 accelerator/学习加速剂',
    'drone': '无人机与舰载机 harvest/采掘无人机 patrol/战术无人机 spectrum/电子无人机 tender/后勤无人机 tug/截能无人机 scrap/打捞无人机 fighter/舰载机 mixed/复合无人机',
    'planet': '行星基础设施 center/行星指挥中心 orbit/轨道设施',
    'study': '进阶技能书 piloting/航行与指挥 fab/工业与工程 biology/生体与克隆 flying/无人机控制 cosmos/深空勘探 geology/行星开发',
    'supply': '行星物资与燃料 raw/原生物质 primary/一次加工 compound/复合材料 advanced/精制部件 system/高阶设施 stores/站务物料 siegeStock/城防弹药 flak/城防破片弹 relayCode/城防脚本 isotopes/跳跃燃料 phaseOre/裂隙原料 drillGlass/采矿晶体 crystal/基础矿物 partial/定向粗矿 recipe/反应配方 dispatch/边卫情报 lunarFeed/月矿原料 lunarPress/压缩月矿 salts/月矿产物 wellParts/月井组件 keelMaterials/船台材料 keelPieces/旗舰部件 keelPatterns/船台图匣 salvageParts/打捞与装配件 districtParts/空港分段与补给 partsShop/精密机件与回收材料 cloudGas/工业气云与压缩气 reactant/反应物与炉坯',
    'electronic': '舰载电子战 restraint/推进干扰 exposure/感应与标记 scramble/火控干扰 counter/反制与推进',
    'rift': '深空勘探 refraction/深渊重构剂 filament/深渊引线 kit/探测与分析 prize/深空产物 seal/单批蓝图匣',
}
families = []
for group, text in lines.items():
    title, *sub = text.split()
    data = dict(x.split('/') for x in sub)
    families.append(dict(key=group, name=title, branches=data))
    for key in data:
        assert key not in branch
        branch[key] = group

def words(d):
    return dict(w.split('/') for w in d.split())

base = words("""
bin/轻装货箱 vault/装甲保管柜 snare/牵滞界标 log/双签存证柜 hold/集装舱 depot/移动补给坞 tractor/残骸收集架
quiet/静流帷幕 siphon/转输浮标 observer/执勤记录站 veil/消隐灯塔 leap/折跃转接台 flare/引光信标 lens/巡察镜
assay/远场分析台 radio/远播信号塔 ear/长夜监听站 proxy/边卫栖舱 pin/相位锚
link/航路接入栅 garrison/驻防枢件 extract/采集枢件 claim/主权标志塔 hub/辖区中枢 grid/配电集群 finder/勘测枢件 civic/资源调配部 weather/环境调节器
tower/轨月控制塔 dock/船坞挂架 refine/提纯台 press/压缩台 assemble/装配臂架 silo/储罐 labs/研究舱 drill/月壤井
bastion/城墙哨所 rim/外环哨所 light/光棱哨所 picket/前卫哨所 react/反应舱 static/静电围场
snarepost/减速阵 shroud/遮蔽阵 halt/封锁阵 shell/外壳增幅台 store/公共机库 drain/偏流台 guide/导航标
mute/静默台 lookout/监听阵 bridge/跃桥阵列 suite/独立机库
haven/驻港城塞 works/轨道造船坞 foundry/精炼环厂 beacon/星灯引导塔 passage/中继跃桥 barrier/静默防线 derrick/潮涌月井
customs/海关桁架 anchor/轨道吊港 center/指挥中心
""")
modules = words("""
static/静电矩阵 dazzle/眩光阵列 slow/牵引干涉 wall/脉冲屏障 halt/相位阻断 grid/协处理板 radar/长距索引阵列
drain/偏流栅 repel/近场排斥器 cell/电容列阵 feed/回充导轨 shell/复合装甲
rampart/穹顶守卫 bastion/泊位防线 picket/近域哨戒 star/恒星卫队 amp/驻防调谐板
drydock/巨构船台 forge/制造中心 yard/重载船台 invent/原型工坊 library/科研中心 exchange/区域交易所 clones/克隆中心
refine/提炼中心 beacon/航标广播 passage/桥接服务 barrier/禁航帷幕 drill/月岩开采 polymer/混合反应炉 alloy/复合反应炉 serum/生化反应炉 heart/中枢核心
""")
rigs = words("ore/矿物回收 lunar/月矿生产 react/反应效率 aegis/防护协调 materials/材料节约 tools/流水线提速 fee/作业成本")
bio = words("""
learn/认知 weave/合律 cpu/并算 cpuSave/集成 grid/配电 gridSave/降载 cell/蓄能 efficiency/节流 recharge/回充
mining/采掘 ice/凝华 salvage/拣选 refine/净化 factory/装配 tuning/校准 shield/屏障 repair/修复 restore/回灌 bulk/增韧
assist/驰援 turn/姿态 speed/极速 warp/曲航 signature/敛影 lock/聚焦 target/视距 array/测绘 decode/解码 grade/交涉
reach/延伸 aim/预判 hit/穿透 rate/速率 resist/韧性 sensor/抗扰 heat/散热 evade/隐匿 tolerance/耐受 recovery/代谢
wingSpeed/驭翼 wingReach/翼展 wingRepair/协疗 waste/精选 preserve/印记
""")
drone = words("""
mine/采矿 ice/采冰 patrol/巡弋 sentry/哨戒 scrap/打捞 jam/干扰 drain/截能 paint/标记 dim/扰动 snare/牵滞 mute/压制
aegis/护盾维护 patch/装甲修复 hull/船体修复 light/轻型支队 support/支援支队 heavy/重型支队
""")
worlds = "温带 荒原 海洋 冰封 气态 熔岩 风暴 等离子".split()
cores = '内垒 环冶 初锚 高垒 深冶 高锚 天垒 天锚'.split()
makers = '白沙 白芒 远歌 滨湾 鹤川 栖浦 三相 闻笛 礁塔 溯流 循光 棱脊 碧海 出云 南泉 雪舟 星髓 淞原'.split()
med = '束风 碎金 蓝曲 雪幕 树轮 青霰 胡桃 星湖 潜像 鸢尾 合鸣 初霜 折光 山峦 海鸥 远涛 鸣沙 裂叶 珊瑚 游隼 清泉 昼白 泊松 蜃景 沙漏 溪谷 熏衣'.split()
fleet = '雪鸢 鳞雀 飞萤 青螯 白冠 暮鹭 织梭 王蝶 纸鸥 雨蝶 窃火 水黾 穿云 斑斓 逆戟 珠蚌 凤尾 雀羽'.split()
attrib = '魅力 智力 记忆 感知 意志'.split()
columns = ['charm','logic','recall','sense','resolve']
roman = ['','I','II','III','IV','V']
links = {24:17,28:6,70:11,71:2,72:14,73:15,74:3,75:0,77:7}
base_known = {9:1,12:1,13:1,34:1,40:3,41:4,51:1,76:2,78:3,81:3,94:3,95:1,96:1,98:1,100:1,106:3}
titles = """
远程蜂群指令 烛塔无人机专精 烛塔舰载机专精 轨道锚定 装甲编队专精 生体代谢 衡枢无人机专精 衡枢舰载机专精 电容转移 神经接口
航标理论 蜂群导航 无人机操控 电子对抗 勘探编队专精 舰载机指挥 翡港无人机专精 翡港舰载机专精 重型无人机 重型舰载机
冰体开采 采冰无人机 采冰无人机专精 感应编队专精 改装件研究 轻型无人机 轻型舰载机 中型无人机 晶簇分选 矿区总调度
采矿无人机 采矿无人机专精 游弋无人机专精 游弋舰载机专精 推进干涉 遥距装甲维护 遥距结构维护 维修无人机 打捞无人机 打捞无人机专精
残骸打捞 基础科学 感应协同 哨戒无人机 护盾编队专精 远程护盾维护 机动编队专精 公共关系 支援舰载机 目标标记
锁相扰动 无人机航电 神经代谢恢复 神经副作用控制 指挥中心扩容 跨行星统筹 行星学 高级行星学 行星遥感 关务实务
蜂群协作 蜂群定位 蜂群防护 舰载机库调度 旗舰驾驶 意识转存 克隆同步 城塞极限功率 卫星基地指挥 供应链管理
星港经纪 力场工程 CPU管理学 能量栅格管理学 损管 航行学 船体改良 装配工艺 资源测量 采掘设备升级
组织管理 舰船指挥 先进制造 光学遮蔽 统御 装甲编队 勘探编队 感应编队 采矿调度 维修工程
护盾编队 机动编队 高级舰船指挥 批量制造 天体定位 遗物勘察 数据解析 云气采集 探针测距 探针精校
探针加速 移动克隆设施 矿物提纯 多重意识转存 工业重构 编队信号专精 电子学升级 高级批量制造
""".split()
assert len(titles)==len(meter['training']) == 108
courses = []
def offer(name, tag, role, price, litres, *, tier=1, slot=0, need=None, stats=None, risk=None, maker='', npc=True):
    assert name not in names and 0<price<=999_999_999 and isinstance(price,int) and litres>0,(name,price,litres)
    names.add(name)
    i = 5000+len(folio)
    obj=dict(id=i,name=name,group=branch[tag],branch=tag,role=role,price=price,volume=litres,tier=tier)
    if slot: obj['slot']=slot
    if need: obj['need']=need
    if stats: obj['stats']=stats
    if risk: obj['risk']=risk
    if maker: obj['maker']=maker
    if not npc: obj['field']=True
    folio.append(obj)
    return i


def course_branch(i):
    if i in (5,9,41,52,53,65,66,101,103):return 'biology'
    if i in (0,1,2,6,7,11,12,15,16,17,18,19,21,22,25,26,27,30,31,32,33,37,38,39,43,48,51,60,61,62,63):return 'flying'
    if i in (54,55,56,57,58,59):return 'geology'
    if i in (40,78,83,94,95,96,97,98,99,100):return 'cosmos'
    if i in (3,8,20,24,28,29,35,36,45,67,68,69,72,73,74,76,77,79,82,89,93,102,104,106,107):return 'fab'
    return 'piloting'

def issue(tag,r,t,slot,volume,need,p,risk):
    group = branch[tag]
    sig = (tag, r)
    serial = series[sig]
    series[sig]+=1
    size = p.get('size',0)
    force = max((level for _,level in need),default=0)
    j = len(folio)
    manufacturer = makers[(j*7+j//11)%len(makers)]
    sign = f'{serial+1:02}'
    if group=='base':
        model = base[r]
        if tag in ('haven','works','foundry'):
            model=cores[p['key']-1]+' · '+model
            price = [0,0,3400000,23400000,150000000][size]
            if tag=='haven' and serial>=3:price*=2
        elif tag=='relay':
            price=2200000+volume//5
        elif tag=='mobile':
            price=800+volume//100+p.get('storage',0)//10
        elif tag=='moon':
            price=(350000*size if r=='tower' else 18000+volume//300)
        else:price=420000+volume//80
        if tag=='moon'and r=='tower':model=['','小型','中型','大型'][size]+model
        name=f'{manufacturer} {model} {sign}'
    elif group=='module':
        model = modules[r]
        price = 12000+1800*t+320*force+volume//75+p.get('fuel',0)*12000
        if tag=='heart':
            model=cores[p['key']-1]+' · '+model
            price=[0,480000,610000,415000,3600000,4200000,3450000,20500000,17500000][p['key']]
        if tag=='sensors' and r=='grid':model='算力调配板'
        if tag=='power' and r=='grid':model='主栅重分配器'
        name=f'{manufacturer} {model} {sign}'
    elif group=='rig':
        code={'yield':'R','shield':'D','labor':'F'}[tag]
        model = rigs[r]
        if tag == 'yield' and r == 'ore':
            model, t = grading.label(5000+j, p)
        name=f'{manufacturer} {"--中大超"[size]}型{model}改装 {code}{p["domain"]:02} {roman[t]}'
        price=3500*size*size*t+int(volume/5)
    elif group=='neural':
        score=max([p.get(a,0) for a in columns]+[0])
        a=next((label for key,label in zip(columns,attrib) if p.get(key)), '')
        if tag=='implant':
            label=med[p['link']-1] if 'link' in p else manufacturer
            desc=bio[r]
            if a:desc=f'{a}+{score} '+('增幅' if r=='learn'else desc)
            elif r!='weave':desc+=f' {p.get(r,0):g}%'
            name=f'{label} · {desc} 植入体 {slot:02}-{sign}'
            price=700*(force+1)**2+score*450+int(max(p.get(r,0),0)*55)
        elif tag=='accelerator':
            name=f'{manufacturer} 五维学习加速剂 +{p["logic"]} {sign}'
            price=14000*p['logic']*max(1,p['ms']//86400000)
        else:
            name=f'{manufacturer} · {bio[r]}增效剂 {slot:02}-{sign}'
            price=480*(force+1)+max(1,p['ms']//60000)*13
    elif group=='drone':
        bird = fleet[(j+2*serial)%len(fleet)]
        if tag=='fighter':
            label='城防' if p['bay']==1 else '舰用'
            name=f'{bird} {label}{drone[r]} {sign}'
            price=13000+1200*force+p.get('shield',0)*2+volume//100
        else:
            label='复合' if tag=='mixed' else ''
            name=f'{bird} {label}{drone[r]}无人机 {sign}'
            price=135+volume//30+force*70+int(p.get('strength',0)*6)
    elif group=='planet':
        price=9000 if tag=='center' else 260000
        name=(worlds[p['world']-1] if tag=='center' else '')+base[r]
    else:raise KeyError(group)
    # Numbers with a common envelope still have distinct foundries, acquisition
    # prices, input bills and a home region. No random number generator here.
    price = max(1,(int(price)*(97+(j*37)%11)*[0,100,142,185,205][t]+5000)//10000)
    offer(name,tag,r,price,volume,tier=t,slot=slot,need=need,stats=p,risk=risk,maker=manufacturer)

for category, entries in meter['assays'].items():
    for count,*sample in entries:
        for _ in range(count):issue(category,*sample)
assert len(folio)==1835
# Supplement operational envelopes by existing cohort. Preserve every issued
# number, tier, assembly plate and price when a new statistic becomes visible.
profiles=json.loads((here/'controls.json').read_bytes())
wing_registry=[x for x in folio if x['group']=='drone']
assert len(profiles)==len(wing_registry)==239
for row,profile in zip(wing_registry,profiles):
    stats=row['stats']
    assert not stats.keys() & profile.keys()
    row['stats']={**stats,**profile}
for i,(factor,first,second,req) in enumerate(meter['training']):
    course=dict(name=titles[i],factor=factor,primary=first,secondary=second,need=req)
    if i in links:
        course['bridge']=links[i]+1
    else:
        course['item']=offer('教材 · '+titles[i],course_branch(i),'manual',480+factor*190,10,need=req,stats={'course':i})
    if i in base_known:course['initial']=base_known[i]
    courses.append(course)

minerals = [
"光藻簇 地幔铁 盐水 镜银矿 沉金砂 漂浮微群 伞菌毯 黑碳酯 绿核苔 隐形晶粒 硅酸岩浆 带电尘埃 氢氦液 灰氪气 游离氧",
"蕴能树脂 湿法铁锭 软水 反照膜 耐蚀金属 空腔纤维 复杂菌素 多孔碳 藻浆 偏振晶 超净硅 熔盐核 离子媒介 绝缘气 活性气",
"白钢毡 代谢酶 透明覆膜 气动刷 电容丝 荧粉电极 井管 植焊带 微型阀 晶化氨 传热基材 裂隙信标 负压仓 记忆材 涡轮芯 高纯团簇 中转胶囊 震荡谐片 密封箱 透气织物 有机油 积热板 旋流阀片 耐压涂层",
"浸渍预制件 万向执行器 逆流补偿器 晶格覆层 生物泵 自持孢仓 空域警示仪 量子中断器 精炼压模 环流隔离阀 主控陀螺 复相馈源 热沉槽 定向栅栏 火山热管 生态集成架 姿态跟踪器 复合骨干 伺服稳压器 微型冷井 记忆回路",
"深空装配平台 谐振继电库 脉冲供能阵列 大气平衡器 轨道捕捉臂 量子门阵 核心自动机 多相基因库",
]
assert [len(row.split())for row in minerals]==[15,15,24,21,8]
goods=len(folio)+5000
for level, row in enumerate(minerals):
    for name in row.split():
        offer(name,['raw','primary','compound','advanced','system'][level],'product',[1,32,600,4500,85000][level],[5,190,750,3000,50000][level],stats=dict(level=level),npc=False)
recipes=[dict(item=goods+item,seconds=clock,units=n,need=[[goods+k,v]for k,v in req]) for item,clock,n,req in meter['plant']]
assert len(recipes)==68
# Associate the first processing step with its real input. Names follow authored resources.
for r in recipes[:15]:
    folio[r['item']-5000]['name']=minerals[1].split()[r['need'][0][0]-goods]

for name,role,price,vol in [
 ('封装燃料块','fuel',24,5000),('月壤精华','moon',76,250),('石墨泡沫','foam',36,500),('澄明合金','ingot',52,1200),
 ('培养原液','gel',44,380),('相位衬底','wafer',68,200),('机械陶瓷','ceramic',82,380),('定向导体','wire',119,580),
 ('作业许可证','permit',880,100),('轨道推进剂','drive',135,800),('格栅晶种','seed',180,90),('微型稳定剂','stabiliser',240,250),
 ('星门测距锚','pin',8500,10000)]:
    offer(name,'stores',role,price,vol,npc=role!='moon')

for wave,theme in enumerate('电暴 霜雾 星火 暗潮 引力'.split()):
    for grade,label in enumerate('平静 浅波 乱流 风暴 咆哮 裂界 沸海'.split()):
        offer(f'{label} · {theme}深渊引线','filament','line',350*2**grade,100,stats=dict(weather=wave,grade=grade),npc=grade<=1)
for name,role,price,vol,req in [
 ('八联阵列 · 核心探针','probe',125,100,[[94,1]]),('深度定位 · 远场探针','tracker',390,200,[[94,3]]),
 ('星迹勘探仪','scanner',800,5000,[[94,1]]),('遗迹分析仪','relic',675,5000,[[95,1]]),('档案分析仪','data',695,5000,[[96,1]]),
 ('云气采集器','gas',2900,5000,[[97,1]]),('星屑谱仪','hybrid',8600,5000,[[95,3],[96,3]]),
 ('织影探测阵','deep',29800,10000,[[94,4],[98,3]])]:
    offer(name,'kit',role,price,vol,need=req)
for key,doc,price,vol in [
 ('dust','云海凝尘',112,1000),('vapour','深层氖雾',285,2000),('plate','废都结构片',1080,100),
 ('index','遗留数据卷',1440,100),('shell','折光外壳',2140,250),('alpha','熵流采样',1630,100),
 ('rune','失落方尖碑',6870,250),('glass','深渊璃片',2390,250),('blue','寂静磁芯',4820,100),('permit','监察通行码',240,10)]:
    offer(doc,'prize',key,price,vol,npc=False)

# Our two physical skyhook products use the measured package volumes.
assert offer('熔核气','stores','magma',9,10,npc=False)==7083
assert offer('极离冰','stores','frost',530,1500,npc=False)==7084
# Equipment groups measured in the same release as measures.json. A profile
# gives a fitting envelope, not the name, icon or price of a foreign item.
# The restricted data specialist fits our dedicated survey hull only.
def instrument(name,role,price,need,profile):
    return offer(name,'kit',role,price,10000 if role=='deep' else 5000,
                 tier=2 if max(x[-1] for x in need)==5 else 1,need=need,stats=profile)
def head(cpu,distance,power,buffer,slots,flag=0):
    return dict(rack=2,cpu=cpu,mw=1 if cpu else 0,reach=distance,packet=power,integrity=buffer,
                aids=slots,draw=20,cycle=8000 if flag else 10000,specialist=flag)
def antenna(cpu,plus):
    return dict(rack=1,cpu=cpu,mw=1,sound=plus,cycle=10000)
def collector(cpu,mw,cycle,volume,draw,chance,ratio,barge=0):
    return dict(rack=1,cpu=cpu,mw=mw,reach=1500,cycle=cycle*1000,yieldGas=volume,draw=draw,
                residue=chance,discard=ratio,heavyGas=barge)
def probe(sense,far=False):
    return dict(impulse=sense,spread=500 if far else 250,deviation=250 if far else 125)
for i,p in {
 7065:probe(40),7066:probe(20,True),7067:antenna(15,0),7068:head(20,5000,20,40,3),
 7069:head(20,5000,20,40,3),7070:collector(60,2,30,10,10,0,0),
 7071:head(25,6000,26,26,2),7072:antenna(220,0)
}.items():
    assert folio[i-5000]['branch']=='kit'
    folio[i-5000]['stats']=p
folio[7066-5000]['need']=[[94,2]]
folio[7072-5000]['need']=[[94,2]]
for label,role,grade,price,attrs in [
 ('遗迹分析仪 II','relic',5,6800,head(25,6000,30,60,3)),
 ('档案分析仪 II','data',5,7400,head(25,6000,30,60,3)),
 ('巡海 · 双频分析仪','hybrid',1,4600,head(25,5000,20,20,1)),
 ('转轮 · 双频分析仪','hybrid',5,22700,head(30,6000,30,30,1)),
 ('苔岩 · 遗迹分析仪','relic',5,41200,head(20,6000,35,50,3)),
 ('汛日 · 双频谱仪','hybrid',5,86500,head(25,6000,30,40,2)),
 ('折镜专用 · 远距分析仪','data',1,34500,head(0,10000,40,80,3,1))]:
    need={'data':[[96,grade]],'relic':[[95,grade]],'hybrid':[[95,grade],[96,grade]]}
    instrument(label,role,price,need[role],attrs)
for label,role,grade,price,cpu,plus in [
 ('星迹勘探仪 II','scanner',5,7200,20,5),('织影探测阵 II','deep',5,34800,242,5),
 ('星检司 · 星迹勘探仪','scanner',1,21600,10,10),('星检司 · 织影探测阵','deep',2,56700,210,10),
 ('鱼鹰 · 远场探测阵','deep',2,129000,220,15)]:
    instrument(label,role,price,[[94,grade]],antenna(cpu,plus))
for label,grade,price,attrs in [
 ('短帆 · 云气采集器',1,3100,collector(48,2,40,20,10,100,2)),
 ('排涌 · 云气采集器',1,3450,collector(60,2,40,20,15,100,4)),
 ('云气采集器 II',5,13800,collector(70,5,40,20,15,34,1)),
 ('深航局 · 云气采集器',1,75900,collector(26,2,30,20,10,0,0)),
 ('重型采气机 I',1,17000,collector(60,10,100,50,7,0,0,1)),
 ('重型采气机 II',5,41600,collector(66,10,80,100,10,34,1,1)),
 ('远岫矿联 · 重型采气机',5,125000,collector(50,10,80,100,7,0,0,1))]:
    instrument(label,'gas',price,[[97,grade]],attrs)
for label,price,sense,far in [('星检司 · 核心探针',330,44,False),('霁光 · 核心探针',790,45,False),
                              ('星检司 · 远场探针',860,22,True),('鱼鹰 · 远场探针',1920,24,True)]:
    offer(label,'kit','tracker' if far else 'probe',price,200 if far else 100,
          need=[[94,2 if far else 1]],stats=probe(sense,far))
assert len(folio)==2108
# The same launcher and charge envelopes apply to exchange-built descendants.
# Capacity and stowed volume are litres. Keep cycle (sample time), launch
# cadence, reload and service life separate even where two happen to agree.
arrays = json.loads((here/'arrays.json').read_bytes())
assert arrays['source'] == meter['v']
for k, row in zip([7067,7072,7092,7093,7094,7095,7096], arrays['mounts'], strict=True):
    part = folio[k-5000]
    vol,bay,cpu,mw,cycle,fire,reload,bonus,level = row
    assert part['stats'] == antenna(cpu,bonus) and part['need'] == [[94,level]]
    assert part['role'] == ('scanner' if bay == 800 else 'deep')
    part['volume'] = vol
    part['stats'].update(probeBay=bay,cycle=cycle,mw=mw,launchMs=fire,reloadMs=reload)
for k, row in zip([7065,7066,7104,7105,7106,7107], arrays['bodies'], strict=True):
    part = folio[k-5000]
    vol,power,spread,dev,life,warp,far,level = row
    assert part['stats'] == probe(power,far) and part['need'] == [[94,level]]
    assert part['role'] == ('tracker' if far else 'probe')
    part['volume'] = vol
    part['stats'].update(spread=spread,deviation=dev,flightMs=life,warpRate=warp)

# Extension ids are appended after published editions. Their indices are also
# array offsets in a saved hangar. A sort or an insertion would re-label stock.
wells=json.loads((here/'wells.json').read_bytes())
for j,(label,req) in enumerate([
    ('折航电容控制',[[75,1]]),
    ('跳跃引擎操作',[[75,5],[108,5],[41,5]]),
    ('跳跃燃料管理',[[109,3]]),
    ('跳跃引擎校准',[[109,5]])]):
    i=len(courses)
    factor=int(wells['factors'][j])
    k=offer('教材 · '+label,'piloting','manual',480+factor*190,10,need=req,stats={'course':i})
    courses.append(dict(name=label,factor=factor,primary=1,secondary=3,need=req,item=k))
for j,base in enumerate('赤氢 灰氦 天氧 蓝氮'.split()):
    offer(base+'同位素','isotopes','isotope',2,wells['isotopeML']//1000,stats={'consumption':wells['drives'][j+1][1]})
for i,(grade,cpu,speed,scan,recover,restart) in enumerate(wells['shawls']):
    fleet=1 if speed==1 else 0
    desc='潜行帷幕' if fleet else '光隐装置'
    offer(makers[(i+4)%len(makers)]+' · '+desc+f' {i+1:02}','kit','shade',14200+2150*i+fleet*64200,100000,
          need=[[83,grade]],tier=2 if grade>=3 else 1,
          stats=dict(rack=1,cpu=cpu,mw=1,reveal=recover,repeat=restart,grace=900,drift=speed,acuity=scan,concealed=fleet))
assert len(folio)==2130
# Separate training tracks and two distinct randomized yield tables. All names
# and applications are local. Intervals are integer quantities per full batch.
veins=json.loads((here/'veins.json').read_bytes())
for label,factor,req,primary in [
    ('提纯效率',3,[[102,4]],2),('晶格冶金',3,[[41,4]],1),
    ('变相晶矿处理',11,[[112,5],[113,4]],2),('粗矿分离',11,[[112,5],[113,4]],2),
    ('复合反应',1,[],2)]:
    i=len(courses)
    k=offer('教材 · '+label,'fab','manual',480+factor*190,10,need=req,stats={'course':i})
    courses.append(dict(name=label,factor=factor,primary=primary,secondary=3-primary,need=req,item=k))
rawml,denseml,cloudml,stoneml=veins['volume']
assert offer('虹析岩','phaseOre','phaseStone',4700,rawml,stats={'parcelSize':veins['batch']},npc=False)==7135
offer('压缩虹析岩','phaseOre','phaseCake',4700,denseml,stats={'parcelSize':veins['batch']},npc=False)
offer('天穹气团','phaseOre','airFeed',11,cloudml,npc=False)
stones='纤铁 朱锌 澜锡 熔辉盐 灰金 靛锶 微澄晶 脉石髓'.split()
for n,(label,spec)in enumerate(zip(stones,veins['intervals'])):
    offer(label,'crystal','crystal',[1,5,12,19,150,370,720,1120][n],stoneml,
          stats={'looseLow':spec[0],'looseHigh':spec[1]},npc=False)
for label,spec in zip(stones,veins['intervals']):
    offer(label+' · 粗矿','partial','matrix',4780,rawml,need=[[116,2]],
          stats={'directionLow':spec[2],'directionHigh':spec[3],'gasBill':spec[4],'parcelSize':veins['batch']},npc=False)
    folio[-1]['batch']=[veins['time'],veins['batch'],2,100]
for label in stones:
    offer('配方 · '+label+'粗矿','recipe','matrixSheet',15300,10,need=[[116,2]])
assert len(folio)==2162
# Personal stewards may contract independent of the sovereignty owner.
pier=json.loads((here/'pier.json').read_bytes())
for (label,req),(factor,primary,secondary,price) in zip([
    ('灰域联络',[[47,3]]),('边卫栖舱管理',[[3,3],[117,3]])],pier['subjects']):
    i=len(courses)
    k=offer('教材 · '+label,'piloting','manual',price,10,need=req,stats={'course':i})
    courses.append(dict(name=label,factor=factor,primary=primary,secondary=secondary,need=req,item=k))
assert offer('密存凭证','dispatch','archiveKey',*pier['trade'],npc=False)==7164
for k,resist in enumerate(pier['absorb']):
    den=folio[34+k]
    assert den['role']=='proxy'
    den['need']=[[118,1]]
    den['stats'].update(absorb=resist,rechargeMs=86400000)
assert len(folio)==2165
# Distinct ore families share their bulk and assay after volume compression.
# Older records keep their stock numbers. Atmospheric condensate (7137)
# has a second source alongside the separation of cloud vapor.
crescent = json.loads((here/'crescent.json').read_bytes())
radii=(4,8,16,32,64)
for r,(factor,price,n,p,pct) in zip(radii,crescent['skill']):
    label=f'R{r} 月矿分选'
    i=len(courses)
    need=[[112,n],[113,p]]
    k=offer('教材 · '+label,'fab','manual',price,10,need=need,stats={'course':i,'oreBoost':pct})
    courses.append(dict(name=label,factor=factor,primary=2,secondary=1,need=need,item=k))
for i,(cpu,mw,level,cycle,reload,hold,gain) in enumerate(crescent['rack']):
    tray=dict(rack=1,cpu=cpu,mw=mw,cycle=cycle,reloadMs=reload,probeBay=hold,surveyGain=gain)
    instrument('逐月测样台 '+roman[i+1],'lunarRack',[6000,25600][i],[[94,level]],tray)
for i,(vol,wait,level,reach) in enumerate(crescent['probes']):
    offer(['折桂','悬镜','白昼'][i]+' · 月面取样探针','kit','lunarProbe',[88,140,350][i],vol,
          need=[[78,level],[94,level]],stats={'scanSeconds':wait,'moonRange':reach})
assert offer('独立月井 · 预装支架','wellParts','brace',*crescent['core'])==7175
for key,v in crescent['drill'].items():
    code={'reagent':'gasUse','fuel':'autoFuel','hour':'wellCycle','startup':'primeBlocks','store':'wellCap'}.get(key,key)
    folio[348]['stats'][code]=v
assert folio[348]['role']=='derrick'
# The armature in the automatic well is pre-fitted and guaranteed to drop.
# Include its actual cost so buying then recycling wells creates no credit.
folio[348]['price'] += folio[2175]['price']
folio[348]['stats'].pop('rate',None)
for n,j in enumerate([5425,5424,5429,5430,5431,5435]):
    k=[1,3,5,0,2,4][n]
    piece=folio[j-5000]['stats']
    piece.pop('bonus',None)
    piece.update({k:v for k,v in zip(['rockYield','crackTime','beltSpan','spreadCut'],crescent['rigs'][k]) if v})
    folio[j-5000]['tier']=2 if k%2 else 1
    new=makers[j%len(makers)]+' · '+['引潮','稳场','聚月'][k//2]+'月井改装 '+roman[1+k%2]
    names.remove(folio[j-5000]['name'])
    names.add(new)
    folio[j-5000]['name']=new
materials='稠烃凝液 海隙盐 瓷硅砂 蒸白钛 乌檀铁 银影钴 淡紫钒 铬星砂 白炽锰 镀云锌 光榄金 浮银 钴蓝碱 沉霞石 金镀砂 尘河镧 晚光钕 灰虹铱 液辰钇'.split()
for j,label in enumerate(materials):
    n=j+(j>0)
    offer(label,'salts','lunarSalt',[100,225,530,1300,4500][n//4]+n*2,50,stats={'rarity':radii[n//4]},npc=False)
veins='水湾岩 白蒿岩 风蚀页岩 琴礁石 琥珀砂岩 岛弧岩 锈纹岩 镜磁石 裂霜石 闪脉岩 极夜岩 海芒榴石 灯心石 飞焰石 羽铜岩 乌霰石 虹梭矿 金雾石 墨日矿 帘星岩'.split()
assert len(materials)==19 and len(veins)==20 and len(folio)==2195
for press in range(2):
    for family,label in enumerate(veins):
        for grade in range(3):
            k=family*3+grade
            assay=crescent['materials'][k]
            value=sum(folio[j-5000]['price']*v for j,v in assay)//100
            attrs=dict(rarity=radii[family//4],moonGrade=grade+1,parcelSize=100,composition=k)
            offer(('压缩 · ' if press else '')+['','富集','辉耀'][grade]+label,
                  ['lunarFeed','lunarPress'][press],'lunarOre',value,[10000,100][press],
                  stats=attrs,npc=False)
assert len(folio)==2315 and len(courses)==124
# The consulate issues sealed production batches for original survey gear.
# Only unopened single-use packages and the finished instruments are fungible.
# Dual exchange amounts are observations. Either tender pays a complete lot.
assert offer('旧历星简','dispatch','annals',500000,100,npc=False)==7315
runs=[
 ('回声 · 核心探针',7105,20,360,15,900,[[94,3],[124,1]]),
 ('风候 · 远场探针',7107,20,720,25,1350,[[94,3],[124,2]]),
 ('寻海 · 远场探测阵',7096,1,2400,85,3600,[[94,4],[124,3]]),
 ('晨星 · 双频分析仪',7090,1,4080,145,4200,[[95,4],[96,4],[125,1]]),
 ('望朔 · 月面测样台',7171,1,25200,895,10800,[[94,4],[126,1]]),
 ('离雾 · 重型采气机',7103,1,67200,2390,21600,[[97,4],[127,1]])]
for j,(label,source,count,price,second,cycle,skill) in enumerate(runs):
    offer('蓝图匣 · '+label,'seal','imprint',price*3550,1000,
          stats=dict(keys=price,annals=second,imprint=7322+j,lotSize=count),npc=False)
for j,(label,source,count,price,second,cycle,skill) in enumerate(runs):
    base=folio[source-5000]
    k=offer(label,'kit',base['role'],(price*3550+250000)//count,base['volume'],tier=3,need=skill,
         stats={**base['stats'],'dies':7316+j,'apprentice':skill[-1][0]},maker='云海交换所',npc=False)
    assert k==7322+j
    folio[-1]['batch']=[cycle,count,4,1]
for label,price,second,factor,req in [
 ('回波分辨专精',6480,230,3,[[94,3]]),
 ('异构解析专精',10800,385,5,[[95,3],[96,3]]),
 ('月面反射专精',10800,385,5,[[94,3],[78,3]]),
 ('气流层析专精',14400,510,7,[[97,3]])]:
    i=len(courses)
    k=offer('教材 · '+label,'cosmos','manual',price*3550,10,need=req,
            stats={'course':i,'keys':price,'annals':second},npc=False)
    courses.append(dict(name=label,factor=factor,primary=1,secondary=2,need=req,item=k))
assert len(folio)==2332 and len(courses)==128
# New series append to the original kit and prize departments. The first
# number is the base price, second is packaged litres. Reference arrays
# contain public figures only. Every visual and in-game label is original.
recovery=json.loads((here/'recovery.json').read_bytes())
assert recovery['release']==meter['v']
for j,name in enumerate(['返声晶胞','潮汐记忆结','远地时标芯','深阈思维网']):
    price,vol=recovery['base'][j]
    offer(name,'prize','blue',price,vol,tier=j+1,npc=False,stats=dict(assay=j+1))
for j,name in enumerate(['析金打捞器 I','析金打捞器 II','远行署 · 牵星打捞器','夜航长 · 深针打捞器']):
    price,vol,cpu,mw,reach,draw,cycle,level,bonus=recovery['tools'][j]
    offer(name,'kit','reclaimer',price,vol,tier=j+1,need=[[40,level]],npc=j<2,
          stats=dict(rack=1,cpu=cpu,mw=mw,reach=reach,draw=draw,cycle=cycle,recoverChance=bonus))
assert len(folio)==2340

# Pulse strengths, capacitor points and prices are local Starwake values.
# Keep the identifiers append-only, including the three independent grades.
# reach and falloff use metres, cycle uses milliseconds. A short lock holds
# two points and collapses a phase drive, without disabling an afterburner.
def flight_set(label,patron,tag,role,skill,cycle,price,*,cpu,power,charge,opt,tail=(0,0,0),**profile):
    for j in range(3):
        data=dict(rack=2,cpu=cpu[j],mw=power[j],draw=charge[j],cycle=cycle)
        if opt[j]: data['reach']=opt[j]
        if tail[j]: data['falloff']=tail[j]
        for key,values in profile.items():
            data[key]=values[j]
        name=label+(' I' if not j else ' II') if j<2 else patron+' · '+label
        gate=[[skill,(1,4,3)[j]]]
        if j==2 and skill!=106:gate.append([106,2])
        offer(name,tag,role,price*(1,6,22)[j],5000,tier=j+1,need=gate,stats=data,maker=patron if j==2 else '')

one=(1,1,1)
flight_set('远弧折航扰断器','白帆','restraint','interdict',34,5000,7800,
           cpu=(36,42,30),power=one,charge=(7,8,6),opt=(20000,24000,28000),points=one)
flight_set('截流折航扰频器','砧星','restraint','shackle',34,5000,6800,
           cpu=(24,30,23),power=one,charge=(4,5,4),opt=(7500,9000,10500),points=(2,2,3))
flight_set('潮汐停滞缠绕光束','鹞风','restraint','web',34,5000,5800,
           cpu=(22,28,24),power=one,charge=(4,5,4),opt=(10000,10000,14000),web=(50,60,55))
flight_set('照影目标标记器','烛塔','exposure','illuminate',49,5000,5100,
           cpu=(20,26,18),power=one,charge=(3,4,3),opt=(24000,32000,36000),tail=(34000,40000,44000),illuminate=(25,30,32))
flight_set('暗潮远程感应抑制器','回声','exposure','dampen',42,10000,9800,
           cpu=(32,40,32),power=one,charge=(8,10,8),opt=(22000,26000,30000),tail=(33000,39000,43000),dampen=(26,32,34))
flight_set('偏光炮台扰乱器','远岫','scramble','shear',50,10000,7900,
           cpu=(27,34,22),power=one,charge=(6,7,5),opt=(32000,40000,44000),tail=(16000,20000,24000),shear=(22,29,31))
flight_set('镜湖制导扰乱器','衡枢','scramble','decoy',50,10000,7900,
           cpu=(26,34,23),power=one,charge=(6,7,5),opt=(32000,40000,44000),tail=(16000,20000,24000),decoy=(18,24,27))
flight_set('鸣砂多频干扰器','翡港','scramble','jammer',13,20000,12000,
           cpu=(36,42,32),power=one,charge=(12,15,12),opt=(16000,20000,24000),tail=(14000,17000,20000),jammer=(3.1,3.8,4.1))
flight_set('澄空感应增强器','回声','counter','resolve',106,10000,6100,
           cpu=(18,24,16),power=one,charge=(5,6,5),opt=(0,0,0),resolve=(24,30,33),reject=(50,70,80))
flight_set('弧光微型折跃推进器','鹞风','counter','surge',75,10000,11200,
           cpu=(22,30,24),power=(11,15,12),charge=(20,23,18),opt=(0,0,0),surge=(430,470,480),bloom=(500,500,430))
assert len(folio)==2370

# Public operating curves for eligible sovereignty upgrades, allocated by
# family to the local engineering catalogue, without any foreign identifiers.
rations=json.loads((here/'rations.json').read_bytes())
families_of_power='导航网 反跃迁网 物流网 重工网 资源转换 环境工程 深空勘探 警戒阵列 巡防阵列 矿区甲 矿区乙 矿区丙 矿区丁 矿区戊 矿区己 矿区庚'.split()
lines=collections.Counter()
for x in folio:
    if x['branch']!='frontier' or x['role'] not in rations:continue
    row=rations[x['role']].pop(0)
    code=row[0]
    keys='exclusive powerUse workerUse powerYield workerYield reagent upkeep firstFill'.split()
    x['stats']={**x.get('stats',{}),**{k:n for k,n in zip(keys,row) if n}}
    series=families_of_power[code-1]
    if code==5: series='电力调配' if row[3] else '劳动力调配'
    lines[series]+=1
    x['name']=x['maker']+' '+series+' '+str(lines[series])
assert not any(rations.values())
# Batch duration, output size, material variety and production limits are
# assigned using volume and tier cohorts, without importing any item mapping.
batches = {}
for tag,tier,litres,histogram in json.loads((here/'machining.json').read_bytes()):
    batches[tag,tier,litres] = [pt[:-1] for pt in histogram for _ in range(pt[-1])]
cursor = collections.Counter()
for x in folio:
    key=(x['branch'],x['tier'],x['volume'])
    if key in batches:
        examples=batches[key]
        x['batch']=examples[cursor[key]%len(examples)]
        cursor[key]+=1
# The five archived conversions and the singular XL citadel circulate
# outside the port dealer. Keep stock numbers and existing items intact.
for old in folio[335:341]:
    assert old['branch']=='haven' and 5335 <= old['id'] <= 5340
    old['field']=True
    assert ('batch' in old)==(old['id']==5340)
# Physical models are shared within a tooling family. The id is the
# original stock number of the first casting, never an array index in UI.
molds = {}
for item in folio:
    group, tag, stats = item['group'], item['branch'], item.get('stats',{})
    variation = None
    if item['id']>=7315 and group!='study':
        variation = item['id']
    elif group == 'drone':
        if tag == 'fighter':
            variation = (stats.get('bay'), next((k for k in ['arc','impact','heat','pulse'] if k in stats), ''))
        else:
            variation = stats.get('bw')
    elif tag == 'moon' and item['role'] == 'tower':
        # Keep the extant large hull's envelope, scaling smaller plans by
        # cubic volume. The signature radius remains a targeting statistic.
        stats['rim'] = round(1250 * (item['volume'] / 8000000) ** (1/3))
        variation = item['id']
    elif tag in ('haven', 'mobile'):
        variation = item['id']
    elif tag in ('works','foundry','heart'):
        variation = stats.get('key')
    elif tag == 'implant' and item['role'] == 'learn':
        variation = item.get('slot')
    elif tag == 'center':
        variation = stats.get('world')
    elif tag == 'filament':
        variation = stats['weather']
    elif item['role']=='shade':
        variation=stats['concealed']
    elif tag in ('lunarFeed','lunarPress'):
        variation = stats['composition']//3
    elif tag=='salts':
        variation=stats['rarity']
    elif item['role']=='lunarProbe':
        variation=item['id']
    elif tag in ('crystal','partial','recipe'):
        variation=(item['id']-7138)%8
    elif group == 'supply' and tag != 'stores':
        variation = item['id'] % 6
    elif group == 'rig':
        variation = stats.get('size')
    item['art'] = molds.setdefault((tag, item['role'], variation), item['id'])
# Index into raw products, in the order of the eight playable climates.
raw_set=[[0,2,6,7,8],[0,1,2,3,7],[0,2,5,6,7],[0,2,4,5,13],
         [1,2,12,13,14],[1,4,9,10,11],[1,2,11,12,13],[1,3,4,9,11]]
assert set().union(*map(set,raw_set)) == set(range(15))
# Personal services in Starwake. Keep operation windows separate from
# blueprint duration, and local service rules separate from the SDE values.
field_rules=json.loads((here/'field.json').read_bytes())
signals = {5005:250,5006:50,5007:400,5053:50,5054:300,5055:150,5056:50}
for item in folio:
    if item['branch']!='mobile':
        continue
    service=field_rules[item['role']].copy()
    k=item['id']
    if k in signals:service['sensor']=signals[k]
    if k==5012:service['life']=1800
    if item['role']=='proxy':service.update(life=0,gap=0,text='仅可在零安温带行星的轨道吊港 10 km 内部署。每座吊港限一座，技能每级管理一座。每小时产出密存凭证。')
    if k in (5024,5025,5027):service.update(station=True,text='仅限站内组装。支持授权取用、物资锁定与出入存证，最后一条记录满 21 天方可重新包装。')
    if k==5001:service['text']='机群专用型，焚星接入。完成 16 分钟无干扰扫描，回收研究品。'
    if k==5000:service['text']='通用型，焚星接入。完成 10 分钟无干扰扫描，回收研究品。'
    if item['role'] in ('radio','ear'):service['text']='低安争夺区，保护信标完成 10 分钟有效计时。'+ ('本方影响力 +1%。' if item['role']=='radio' else '对手影响力 −1%。')
    if item.get('stats',{}).get('anchor'):service['wait']=item['stats']['anchor']//1000
    item['placement']=service
import keels
keel_jobs = keels.install(offer, courses, folio, json.loads((sim/'catalog.json').read_bytes())['hulls'])
import shipgear
systems = shipgear.install(offer, courses, folio)
# Player-made freight, expressed in the same litres as the ordinary hold.
# No NPC supplies the concentrated form or buys it back at a premium.
for j,(name,price,size) in enumerate((("星砂矿",128,10),("钛辉石",248,10),("蓝冰",325,100),
                                       ("夜铱",675,10),("天穹气团",11,5))):
    k=offer('压缩'+name,'phaseOre','denseGoods',price,size,npc=False)
    assert k==7708+j
    folio[-1]['art']=k
import drillglass
drillglass.install(offer,courses,folio)
import batteries
batteries.install(offer,courses,folio,systems)
import auxiliaries
auxiliaries.install(offer,courses,folio,systems)
import pressrange
pressrange.install(offer,courses,folio,systems)
# Append so older education records retain the same course and manual IDs.
for level,(label,factor,price,seats,prior) in enumerate([
    ('多部制管理',3,400_000,100,80),
    ('跨域统筹',5,10_000_000,400,276),
    ('星域治理',8,500_000_000,2000,277),
]):
    index=len(courses)
    assert index==276+level
    req=[[prior,5]]
    manual=offer('教材 · '+label,'piloting','manual',price,10,need=req,
                 stats={'course':index,'seats':seats,**({'federation':5} if index==277 else {})})
    assert manual==8108+level
    folio[-1]['art']=6839
    courses.append(dict(name=label,factor=factor,primary=2,secondary=0,need=req,item=manual))
import mandate
mandate.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import countermeasures
countermeasures.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import stability
stability.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()), systems)
import sphere_bay
sphere_bay.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import radial_pulse
radial_pulse.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import refraction
refraction.install(offer, folio, courses)
import limiter
limiter.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import bombard
bombard.install(offer, folio, courses, json.loads((sim / "catalog.json").read_bytes()))
import bulwark
bulwark.install(offer, folio, courses)
import gridpower
import thunder
import signalhouse
import ripple
import director
gridpower.install(offer, folio, courses)
thunder.install(offer, folio, courses)
sensors=signalhouse.install(offer,folio,courses)
ripple.install(folio)
director.install(folio)
import garrison
garrison.install(folio)
import powertrain
powertrain.install(folio)
import workcell
workcell.install(folio)
import tooling
tooling.install(offer,courses,folio,keel_jobs)
import gantry
gantry.install(offer,courses,folio)
import component_lab
component_lab.install(offer,folio)
import dewglass
dewglass.install(offer,folio)
import retort
retort.install(offer,courses,folio)
grading.install(offer,courses,folio)
fleet_course.install(offer,courses,folio)
edition = dict(version=150,sensors=sensors,systems=systems,keels=keel_jobs,lunar=crescent['materials'],dispatch=pier["impacts"],rawSet=raw_set,drives=wells['drives'],source=meter['v'],build=meter['build'],groups=families,articles=folio,courses=courses,worlds=worlds,recipes=recipes,passages=meter['passages'],links=med)
doc=(json.dumps(edition,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8')
target=sim/'territory.json'
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    if parser.parse_args().check:
        if target.read_bytes()!=doc: raise SystemExit('Mismatched registry')
    else:
        target.write_bytes(doc)
    print('registry',len(folio),collections.Counter(a['group']for a in folio))
    print('study',len(courses),'cycles',len(recipes),'passages',len(edition['passages']))
    print(len(doc),hashlib.sha256(doc).hexdigest())
