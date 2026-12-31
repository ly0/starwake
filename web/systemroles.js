import {tube,payload,dropTip,tubeInfo} from './dropdata.js'
import { generator,coil,script,fieldTip,fieldInfo } from './limiter.js'
import { ringDescription,ringInfo } from './projectors.js'
import { fieldSettings } from './fieldguard.js'
import { dots, num } from './chartkit.js'
import { battery, missile, chamberTypes } from './gunstock.js'
import { reach } from './shipdevices.js'

const modifiers={
  10:'护盾所受伤害',11:'护盾回充周期与耗电',12:'护盾强度',
  13:'装甲所受伤害',14:'装甲维修周期与耗电',15:'装甲强度',
  16:'扫描分辨率',17:'电子战距离',18:'感应强度',19:'受感应与武器干扰',
  20:'信号半径',21:'拦截距离',22:'推进器增速',23:'采矿距离',24:'采矿周期与耗电',
  25:'晶体磨损概率',26:'锁定距离',39:'电容回充时间',40:'动能伤害',41:'电磁伤害',42:'装甲强度',
  43:'爆炸伤害',44:'热能伤害',45:'信号半径',46:'热能伤害',47:'爆炸伤害',48:'护盾强度',49:'电磁伤害',50:'动能伤害',
  51:'航速',52:'远程护盾回充',53:'远程装甲维修',54:'混合炮与能量炮射程',60:'惯性',
  2474:'增强测矿',2516:'采矿暴击概率',2517:'残渣概率',
}
export function effectList(a,scale=1){
  const f=a?.flight?.flags
  if(!f)return []
  return [1,2,3,4].flatMap(i=>{
    const k='warfareBuff'+i, id=f[k+'ID']
    if(!id||!modifiers[id])return []
    if(id===2474)return ['矿带余量与总估值']
    const x=((f[k+'Value']||0)+(f[k+'Multiplier']||0))*scale
    return [modifiers[id]+' '+(x>0?'+':'')+dots(x)+'%']
  })
}
const topic={
  fortify:'会战切断推进并阻止远程维修与供电。已有速度会保留，舰船将继续滑行。',
  triage:'切断推进并强化本舰与远程维修，舰船仍可滑行。分诊期间无法接受外部支援或发起电子干扰。',
  core:'切断推进并展开工业设施，舰船仍可滑行。开启后才能启动压缩机，采矿无人机和指挥脉冲获得强化。',
  integrated:'普通航母专用。提高锁定距离、扫描分辨率与舰载机火力应用。运转时无法跃迁。',
  networked:'提高感应能力。启动后不能跃迁或施加电子战效果。',
  shelter:'先启动工业核心并锁定可采小行星。接收应急保护的同舰队采矿船会受到操作限制。',
  leapDrive:'蓄能结束时沿舰首朝向微跳。期间可以转向，若遭扰频或落点受阻，跳跃中断。',
  leapField:'蓄能结束时投送 10 km 内的舰船。基础上限为 50 艘常规舰与 4 艘旗舰。指挥航母可多带 10 艘常规舰，超级旗舰不受影响。落点有 5 秒扰频。',
  bridge:'向舰队开放跳跃通道，本舰留在出发点。成员需靠近 2,500 m 内主动通过，消耗母舰同位素。',
  industryBridge:'为工业舰队架设跳跃通道。本舰可另行选择集群跳跃，携带明确同意同行的成员。',
  cloneLine:'驻留期间开放移动克隆舱。舰队成员可在 5 km 内登记，之后从普通空间站的太空舱转移。',
  bulkShield:'回充本舰护盾，周期开始时生效。护盾满值时自动停止。',
  bulkPlate:'维修本舰装甲，周期结束时生效。装甲完好时停止。',
  shieldRelay:'先锁定另一艘舰船，周期开始时回充护盾。超出最佳距离后回充量衰减。',
  armorRelay:'先锁定另一艘舰船，周期完成时修复装甲。请保持锁定并留在有效距离内。',
  hullRelay:'先锁定另一艘舰船，周期完成时焊补结构损伤。',
  powerRelay:'周期开始时向已锁定的另一艘舰船输送电容。目标满电时停止。',
  towLine:'牵引已锁定且获准回收的残骸。航线受阻、目标脱锁或进入回收范围后停止。',
  pike:'需要会战。15 秒预警后沿固定轴连续照射。命中将干扰跃迁、跳跃和停靠，削弱远程维修。',
  daystar:'目标须为旗舰、旗舰级货舰或已投运的敌方 XL 驻港城塞。蓄能期间失锁会中断攻击，燃料不退。',
  sunbeam:'沿启动时选定的方向照射。命中范围以预警后的实际位置为准，锁定的船也能脱离射界。',
  sweep:'以两个目标为方向参照，沿短弧从第一点扫向第二点。参照物移动不会改变扫掠轨迹。',
  cone:'舰首方向释放扩张火力，锥体半角为 30°。射界内的位置决定命中。',
  weather:'改变当前航区中舰船的作战条件，影响敌我双方。同类天象不会叠加。',
  castWeb:'降低作用区内舰船的航速。',castDrain:'抽离作用区内舰船的电容。',castHold:'阻断作用区内舰船的跃迁。',
  castDamp:'降低锁定距离与扫描分辨率。',castPaint:'放大目标的信号半径，使其更易受到攻击。',
  castDisrupt:'干扰武器射程和导弹推进。',castBlind:'按感应强度判定干扰，成功时打断目标现有锁定。',
  pressRock:'星砂矿、钛辉石和夜铱',pressIce:'蓝冰',pressRare:'虹析岩',pressLunar:'全部 60 种原月矿',pressGas:'天穹气团与 25 种工业气云',
}
export function useText(a,u){
  if(tube(a)||payload(a))return dropTip(a)
  if(generator(a)||coil(a)||script(a))return fieldTip(a,u)
  if(a?.role==='ringPulse')return ringDescription(a)
  if(!a)return ''
  if(battery(a)){
    if(a.role==='tideGun')return '持续射击同一目标会逐轮增伤。脱锁或超出最佳射程会中断增幅。'
    if(missile(a))return '导弹会飞向已锁定的目标。弹体有飞行时限，命中时依据目标的信号半径与速度结算。'
    const aim='跟踪速度、目标角速度、信号半径与距离都会影响命中。'
    return (a.stats.haw?'反舰型，适合拦截常规舰船。':a.flight.family===53?'使用聚焦晶体，可按射程和能耗选择晶体。':'')+aim
  }
  if(a.role==='sphereBay')return '仅拦截驱逐舰可用。零安或虫洞航区单次发射，位置固定在本舰发射点。本舰与友军也受影响。'
  if(a.role==='stabilizer')return '起跳前或对准中开启。单体干扰不超过核心稳定值时可抵消。扰频对推进器的压制和区域牵滞仍在。过门隐匿期间可用。'
  if(a.role==='nullifier')return '先启动，再下达滑跃或折航指令。起跳时已受保护的航线会保留原落点。可在过门隐匿时开启，单体干扰仍生效。'
  if(a.role==='mandate'){
    const steps=u?.steps||a.stats.cycleMS/200
    const duration=steps/5
    const capital=steps===a.stats.cycleMS/40
    return '首次校准耗时 '+duration+' 秒，续燃后开始接管。'+(capital?'本舰周期已乘 5，运行期间无法接受远程支援。':'')+'维持锁定并留在有效距离内。失锁立即断开，本轮结束前仍不能跃迁、隐形、过门、停靠或离舰。'
  }
  if(a.role==='leapField'&&a.flight?.family===1533)return '蓄能结束时沿舰首前进 100 km，可带走 6 km 内最多 24 艘常规舰。货舰、旗舰、工业指挥舰和受扰频舰船不会随行。蓄能期间锁定航向及推力，高安禁用。'
  if(a.role==='leapField'&&u?.riders)return `蓄能结束时投送 10 km 内最多 ${u.riders} 艘常规舰和 ${u.capitals} 艘旗舰。超级旗舰不受影响，落点有 5 秒扰频。`
  if(a.branch==='millHead')return '需启动工业核心。可为本舰及同舰队成员压缩'+topic[a.role]+'，结算后留在原舱。'
  if(a.branch==='commandHead')return '每次消耗一枚匹配装药，对范围内的本舰及舰队成员施加增益。触发交战计时。'
  if(a.branch==='remotePulse')return '投射点在启动时固定。'+topic[a.role]
  return topic[a.role]||''
}
export function highlights(a,h){
  if(tube(a))return tubeInfo(a)
  if(generator(a)||coil(a)||script(a))return fieldInfo(a)
  const f=a.flight?.flags||{}
  const pct=x=>(x>0?'+':'')+dots(x)+'%'
  if(a.role==='ringPulse')return ringInfo(a)
  const facts=[]
  if(a.role==='nullifier'||a.role==='stabilizer'){
    const view=fieldSettings(a,h)
    if(a.role==='stabilizer')facts.push('低槽限装 1 件','启动后稳定 +'+a.stats.stability+' 点','单次启动')
    else facts.push('高槽限装 1 件')
    facts.push('上线后锁距 '+pct(view.range),'扫描分辨率 '+pct(view.scan),'无人机带宽 '+pct(view.band))
    if(view.enhanced)facts.push('折线 · 有效期 × 2','冷却 −80%')
  }
  if(a.role==='sphereBay')facts.push('高槽限装 1 件','无需武器挂点','弹仓 '+a.stats.magazine/1000+' m³','装填 '+f.reloadTime/1000+' 秒','单次发射')
  if(a.role==='mandate')facts.push('高槽限装 1 件','限速 '+dots(f.speedLimit,0)+' m/s','需要联盟资格','截击舰无法启动','旗舰周期 × 5')
  if(battery(a)){
    facts.push(chamberTypes[a.role],a.stats.mount===1?'炮塔挂点 × 1':'发射器挂点 × 1')
    if(f.reloadTime)facts.push('装填 '+dots(f.reloadTime/1000,2)+' s')
    if(f.trackingSpeed)facts.push('基础跟踪 '+dots(f.trackingSpeed,4))
    if(f.damageMultiplier)facts.push('伤害倍率 ×'+dots(f.damageMultiplier,3))
    if(f.damageMultiplierBonusMax)facts.push('增幅上限 +'+dots(f.damageMultiplierBonusMax*100)+'%')
  }
  if(f.siegeMassMultiplier>1)facts.push('运行质量 ×'+dots(f.siegeMassMultiplier))
  if(f.siegeTurretDamageBonus)facts.push('炮塔伤害 '+pct(f.siegeTurretDamageBonus),'导弹伤害 '+pct(f.siegeMissileDamageBonus))
  if(f.siegeRemoteLogisticsAmountBonus)facts.push('远程维修量 '+pct(f.siegeRemoteLogisticsAmountBonus),'额外锁定 +'+f.maxLockedTargetsBonus)
  if(f.industrialCoreBonusDroneMining)facts.push('无人机产量 '+pct(f.industrialCoreBonusDroneMining))
  if(f.scanResolutionBonus)facts.push('扫描分辨率 '+pct(f.scanResolutionBonus))
  if(f.maxTargetRangeMultiplier)facts.push('锁定距离 ×'+f.maxTargetRangeMultiplier)
  if(f.maxTractorVelocity)facts.push('牵引 '+num(f.maxTractorVelocity)+' m/s')
  if(f.mjdJumpRange)facts.push('位移 '+reach(f.mjdJumpRange))
  if(f.doomsdayDamageRadius)facts.push('束半径 '+reach(f.doomsdayDamageRadius))
  if(f.doomsdayDamageDuration)facts.push('持续 '+dots(f.doomsdayDamageDuration/1000)+' s')
  if(f.doomsdayAOERange)facts.push('半径 '+reach(f.doomsdayAOERange))
  if(f.doomsdayAOEDuration)facts.push('效果 '+dots(f.doomsdayAOEDuration/1000)+' s')
  if(f.doomsdayImmobilityDuration)facts.push('定身 '+dots(f.doomsdayImmobilityDuration/1000)+' s')
  if(f.disallowInEmpireSpace)facts.push('零安限定')
  else if(f.disallowInHighSec)facts.push('高安禁用')
  return facts.concat(effectList(a))
}
