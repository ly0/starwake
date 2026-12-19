"""Build Starwake's original fleet. Only numeric SDE measurements are used.

Inputs are kept here so that server and browser share a single stable
catalogue, including in an air-gapped build. Player IDs 0..7, recipe indices
and the first eight warp coefficients are historical save identifiers.
"""
import argparse
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
SIM = HERE.parents[2] / 'internal/sim'
TOTAL = 214

# The capsule occupies art number 214. Preserve that URL for older pilots,
# independent of where the isolation slot sits in the simulation.
def model_id(i):
 return i + (15 if i >= 200 else 14)

FLAG = {'旗舰', '超级旗舰'}
YARDS = ['烛塔王朝','游弋诸部','翡港联邦','衡枢协约']
COLORS = ['#edc787','#e58e62','#73d9ba','#8eb9e7']
YARD_LINE = [
 '烛塔的长弧龙骨将装甲分层悬挂在中央脊柱上。',
 '游弋船匠把发动机固定在外露桁架上，便于途中整段更换。',
 '翡港的铸造池用弯曲舱壁围住一条贯穿首尾的检修廊。',
 '衡枢的方形舷舱成对编号，受损的一段可以独立隔离。'
]
SPECIAL = {
 'MB':[0,1,2], 'EX':[0,1,2], 'IT':[1,3], 'FX':[0,3], 'XC':[1,2], 'HF':[2], 'AR':[3],
}
BASE = dict(RK=5, SH=6, BR=263, HF=2028, AR=2814, KF=20, KR=23, PF=27, IN=51, AF=54, LF=44, WF=63, FB=72,
 DS=62, TS=98, CD=112, ID=111, CL=120, CA=138, LL=169, HX=212, RE=185,
 MX=349, IC=245, BC=247, BA=289, CO=342, BN=361,
 BS=450, BL=478, BH=524, NV=719, MR=980, BO=1140, PX=1370,
 HA=69, DT=224, FT=1390, JF=5460, MB=83, EX=219, IT=740,
 CI=7100, DN=3920, ND=5960, XD=8130, LC=9020, CV=4420, CC=6970,
 FA=3800, FX=5850, SC=20400, XC=32800, TT=68800, XT=94600)
# The modular cruiser is delivered assembled with a field configuration.
# Bare reference frames have no sockets before the subsystems are selected.
MX = [([6,4,7,3],5,2,50,40),([7,5,5,3],6,2,40,25),
      ([6,5,6,3],4,2,150,100),([6,7,4,3],2,6,40,25)]

def read_table():
 anchors=json.loads((HERE/'anchors.json').read_text())
 for line in (HERE/'lines.txt').read_text().splitlines():
  if not line or line.startswith('#'):continue
  p,group,family,role,effect,ref,length,*names=line.split()
  ref=ref.split(',')
  length=[int(x) for x in length.split(',')]
  yards=SPECIAL.get(p,list(range(4)))
  assert len(yards)==len(names)==len(ref)==len(length)
  for j,(key,L,name,yard) in enumerate(zip(ref,length,names,yards)):
   yield p,group,family,role,effect,j,yard,L,name,anchors[key]

def profile(row):
 p,group,family,role,effect,j,yard,L,name,src=row
 a=lambda key:round(src.get(key,0))
 grade=a('rigSize') or 1
 n=a('techLevel')
 flag=group in FLAG
 haul=p in ('FT','JF','HF','AR')
 slots=[a(k)for k in ('hiSlots','medSlots','lowSlots','rigSlots')]
 tur,launch=a('turretSlotsLeft'),a('launcherSlotsLeft')
 bay,band=a('droneCapacity'),a('droneBandwidth')
 if p=='MX':
  slots,tur,launch,bay,band=MX[yard]
 if p=='CI':
  # The four industrial yards share one displacement class, with
  # different internal partitions for ore, auxiliaries and support.
  bay=[8100,8600,10400,8800][yard]
 frame=dict(size=grade,slots=slots,cpu=a('cpuOutput'),turrets=tur,launchers=launch,bay=bay,
  bandwidth=band,calibration=a('upgradeCapacity'),role=effect,bonus=(12 if n==1 else 18)+[0,2,4,1][j])
 mass=src['mass']
 scale={1:500000,2:5000000,3:50000000,4:500000000}[grade]
 drive=dict(mass=mass,inertia=src['agility'],addition=scale,thrust=scale*3+scale//10,bonus=1.12)
 rx=dict(signature=a('signatureRadius'),range=max(1,round(a('maxTargetRange')/1000)),
         resolution=max(1,a('scanResolution')))
 jump=src.get('jumpDriveRange',0)
 # Prices, HP unit conversion, recipes and hull lengths are Starwake rules.
 # Published signatures, lock resolution, inertia and power are independent
 # from the size of the mesh and the contact envelope derived from it.
 price=int(BASE[p]*(1000+21*j+((L//4)%29)))
 bits=a('armorHP')+a('hp')
 armor=max(28,round(1.05*bits**.733))
 shield=max(25,round(1.54*a('shieldCapacity')**.748))
 if p=='CI':
  armor=round(armor*[1.27,.95,1,.97][yard])
  shield=round(shield*[.94,.95,1,1.32][yard])
  drive['inertia']=round(drive['inertia']*[1,.82,.98,1.02][yard],5)
 # Rigid extent is measured along the hull. Grid coordinates use kilometres.
 size=max(1,round(src.get('packagedVolume',10000)/24))
 cargo=round(src.get('capacity',0))
 cap=2 if group=='超级旗舰' else 1 if flag else 0
 roleBonus={'armor':'分舱防护','velocity':'航行速度','shield':'护盾容量','range':'投射距离',
  'wing':'舰载机作业','resolution':'锁定精度','hold':'货舱容量','strength':'聚焦强度',
  'mine':'矿石产出','support':'远程回充'}[effect]
 tech='外环' if p in ('XT','XC','FX','XD','PX') else '舰队' if p in ('BN','NV','ND') else '专精' if n>1 else '常规'
 roleline=YARD_LINE[yard]+name+'号选择了'+role+'配置，'+roleBonus+'提高 '+str(frame['bonus'])+'%。'
 if p in ('FT','JF'):roleline+='仅设三个低槽，货舱扩容桁架直接接入货运母线。'
 if p=='RK':roleline+='配备双高槽与轻型无人机舱，可承担近站采掘和护卫。'
 if p=='SH':roleline+='无装配槽位，可穿过范围跃迁干扰场，仍受单体干扰器影响。'
 if p=='BR':roleline+='货舱屏蔽探测。隐蔽航行期间可启动折航。'
 if p=='HF':roleline+='舰船维护舱接收已装配舰船，独立于日用货舱。'
 if p=='AR':roleline+='配备六座导弹发射挂点与独立的基础设施货舱。'
 if p=='MX':roleline+='已装配独立任务舱段。'
 if p in ('CV','SC','XC','CC'):roleline+='机库配备 '+str(a('fighterTubes'))+' 条独立弹射轨。'
 if cap==2:roleline+='船坞需具备超级旗舰泊位。'
 # Scaled ship mechanics keep the existing economy, near-grid combat
 # pacing and resource types. Base transit speed is the unboosted m/s.
 hull=dict(name=name,family=family,code=p+'-'+str(11+yard*20+j),role=role,
  group=group,line=p,yard=yard+1,grade=tech,capital=cap,
  speed=a('maxVelocity'),receiver=rx,drive=drive,price=price,
  armor=armor,shield=shield,hold=cargo,power=a('powerOutput'),
  damage=max(1,round(7+L**.55*1.48)),range=round(5+math.sqrt(L)*.42,1),
  mine=(9+grade*5+j if effect=='mine' else 4+grade),
  scan=(4+j if effect=='resolution' else 1),sockets=min(6,max(1,sum(slots[:3]))),
  length=L,palette=COLORS[yard],lore=roleline,pack=size,volume=a('volume'),
  warp=src['warpSpeedMultiplier'],massGroup=grade,freighter=haul,
  jump=jump,jumpCost=a('jumpDriveConsumptionAmount'),fuel=a('specialFuelBayCapacity'),
  tubes=a('fighterTubes'),fighterBay=a('fighterCapacity'),fighterTypes=[a('fighter'+k+'Slots')for k in ('Light','Support','Heavy')],
  cargoAux=a('fleetHangarCapacity'),hangar=a('shipMaintenanceBayCapacity'))
 if p in ('FT','JF','SH'):hull['noLock']=True
 if a('generalMiningHoldCapacity'):hull['miningHold']=a('generalMiningHoldCapacity')
 if a('allowedInCapIndustrialMaintenanceBay'):hull['industrialPayload']=True
 if a('warpBubbleImmune'):hull['bubbleImmune']=True
 if p=='AR':hull['infrastructure']=a('specialColonyResourcesHoldCapacity')
 if p=='SH':
  hull.update(sockets=0,damage=0,mine=0,scan=0)
  frame.update(calibration=0)
 return hull,frame

def recipe(i,h):
 scale=1+(h['length']**.58)/7
 # One run fits into a standard materials ledger, with all ingredients
 # obtainable from the starting industry chains.
 base={7:3,6:2,9:1}
 if h['massGroup']>=2:base.update({8:2,10:2})
 if h['massGroup']>=3:base[11]=2
 if h['capital']:base.update({14:5,15:4,17:1})
 key=h['yard']+5
 base[key]=base.get(key,0)+1
 return dict(kind='ship',product=i,units=1,cost=round(h['price']*.205),
  seconds=round(12+scale*7+h['price']**.49*.15),
  inputs={str(k):max(1,round(scale*m)) for k,m in sorted(base.items())})

def emit(p,body,check):
 if check:
  if body!=p.read_text():raise ValueError('Not generated from current data: '+p.name)
 elif not p.exists() or p.read_bytes()!=body.encode():p.write_text(body)

def build(check=False):
 path=SIM/'catalog.json'
 c=json.loads(path.read_text())
 for k,n in [('hulls',8),('frames',8),('recipes',19),('hardware',125),('pressPlans',125)]:
  c[k]=c[k][:n]
 for key,start in [(31,[2]),(38,[0,1,3,4]),(44,[6])]:
  c['hardware'][key]['hulls']=start
 limits=json.loads((HERE/'limits.json').read_text())
 for row in read_table():
  h,f=profile(row)
  i=len(c['hulls'])
  h.update({k:limits[str(i)][k] for k in ('radiusMM','beam','height')})
  c['hulls'].append(h)
  c['frames'].append(f)
  c['recipes'].append(recipe(i,h))
  if h['line'] in ('MB','EX','CI','IT'):c['hardware'][31]['hulls'].append(i)
  if f['size']==1 and h['line']!='SH':c['hardware'][38]['hulls'].append(i)
  if h['line'] in ('LL','LF','FA','FX','CV','CC','SC','XC'):c['hardware'][44]['hulls'].append(i)
 for ix,(name,art,effect) in enumerate([
    ('旗舰舱段加固框',70,{'hullPct':18}),
    ('旗舰脉冲回流器',74,{'energy':3}),
    ('旗舰场效应矩阵',69,{'shieldPct':18})]):
  c['hardware'].append(dict(name=name,position=3,category='改装件',cpu=0,pg=0,cost=52000+ix*1600,
   icon=c['hardware'][art]['icon'],calibration=100,size=4,effect=effect,volume=40,art=art))
  c['pressPlans'].append(dict(source='original',lines=[[0,96],[1,40],[2,60],[4,50+ix*4],[6,32]],
    fee=3300+ix*100,seconds=140+10*ix,skill=4,price=150000+ix*15000))
 assert len(c['hulls'])==len(c['frames'])==TOTAL
 for k in ('code','name'):
  assert len({h[k] for h in c['hulls']})==TOTAL
 for j,h in enumerate(c['hulls'][8:]):
  f=c['frames'][j+8]
  assert h['drive']['mass']>0 and h['length']>0 and h['power']>0 and h['speed']>0 and h['hold']>0,(j,h)
  assert f['cpu']>0 and max(f['turrets'],f['launchers'])<=f['slots'][0]
  assert 0<h['price']<999999999
  assert all(x<10000 for x in c['recipes'][19+j]['inputs'].values())
 emit(path,json.dumps(c,ensure_ascii=False,indent=2)+'\n',check)
 p=HERE.parents[2]/'web/foldspeed.js'
 data=p.read_text()
 start=data.index('[',data.index('export const referenceCruise'))
 end=data.index(']',start)+1
 base=[str(h['speed']) for h in c['hulls']]+['150']
 speeds='[\n'+''.join('  '+', '.join(base[n:n+16])+',\n' for n in range(0,len(base),16))+']'
 emit(p,data[:start]+speeds+data[end:],check)
 p=SIM/'galaxy.json'
 data=p.read_text()
 start=data.index('[',data.index('"warpSpeed"'))
 end=data.index(']',start)+1
 rates=json.loads(data[start:end])[:8]+[h['warp'] for h in c['hulls'][8:]]
 emit(p,data[:start]+'[\n'+',\n'.join(map(str,rates))+'\n]'+data[end:],check)
 print('Checked' if check else 'Built',TOTAL,'hulls with',len(c['hardware'])-1,'parts and',len(c['recipes']),'recipes')
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('--check',action='store_true')
 build(parser.parse_args().check)
