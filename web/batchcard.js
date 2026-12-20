import { esc, grade, dots, credit, cubic, caption, pair, num, tab } from './chartkit.js'
import { ring, ringStat, ringFacts } from './projectors.js'
import { moduleMarks, waveUnit } from './waves.js'
import { waveNames,phaseNames,sizeNames } from './prismatic.js'
import { panelTip, panelUnit } from './stationpower.js'
import {workcellTags, workcellFacts, workcellAttribute} from './workcell.js'
import { adjustmentNames, isProcessor, rigTags } from './stationoptics.js'
import { originOf } from './provenance.js'
import { installationRadius } from './stationgauge.js'
const slugs = {
  base: 'structure',
  module: 'service',
  rig: 'stationrig',
  neural: 'medicine',
  drone: 'wing',
  planet: 'colony',
  study: 'manual',
  supply: 'supplies',
  capital: 'shipSystem',
  electronic: 'electronic',
  rift: 'rift',
}
export const groupKey = (a) => slugs[a.group]
const common = {
  base: '星港设施 锚定 建筑 移动',
  module: '设备 建筑装备 模块',
  rig: '改装件 建筑改装 校准',
  neural: '克隆 生物',
  drone: '无人机 无人机舱 舰载机',
  planet: '行星 海关 PI 基础设施',
  study: '技能书 教材 注入',
  supply: '工业 生产 原料 物资',
  capital: '舰载系统 旗舰装备 会战 后勤 火控 脉冲 旗舰模块',
  electronic: '舰载电子战 中槽装备 电子对抗 电子设备 EWAR',
  rift: '探针 扫描 深空 探索 冒险',
}
const categories = new WeakMap()
export function entries(s) {
  const product = s.products
  if (!product) return []
  if (!categories.has(product)) {
    categories.set(
      product,
      product.articles.map((a) => {
        const cat = caption(s, a),
          flag = a.tier > 1 ? ' · ' + (a.group==='electronic'&&a.tier===3?'势力':grade[a.tier]) : ''
        const tags = [
          a.name,
          cat,
          a.maker,
          a.id,
          common[a.group],
          rigTags(a),workcellTags(a),
          a.branch==='salvageParts'?'打捞与装配件 残骸拆检 '+({worn:'受损件 打捞残件',restored:'修复件 完好件',tool:'装配机械臂',cipher:'校验片'}[a.role]||''):'',
          a.fabrication?'生产工艺 '+(a.fabrication.service==='drydock'?'巨构船台':'制造中心'):'',
          panelTip(a)?.tags,
          a.id>=5363&&a.id<=5369?'涟波 范围投射 建筑电子战 建筑中槽 驻港火控 空域投射 burst projector '+['能量中和 毁电 capacitor','跃迁封锁 干扰场 泡泡 bubble','信号放大 标记 painter','停滞 减速 网子 web','武器扰断 炮台 导弹 disrupt','锁定距离 遥感 dampener','频谱 干扰 ECM jammer'][a.id-5363]:
          (a.id>=5350&&a.id<=5362||a.id>=8335&&a.id<=8340)?'港防电子战 建筑电子战 驻港火控 建筑电子系统 ECM EWAR '+(a.stats?.family===1549?'定频 干扰器':a.stats?.family===1551?'跃迁扰频':''):
          [5399,5468,5485,8334].includes(a.id)?'天弧 末日武器 协同改装 驻港火控 旗舰武器 终极武器 建筑毁灭武器操控 跳弧 doomsday arc projector':
          a.branch==='flak'||a.id>=5374&&a.id<=5388?'近防工程 建筑工程系统 '+(a.role==='repel'||a.branch==='flak'?'点防御 防空 近防炮 破片 弹药 flak pds point defense':a.role==='drain'?'能量中和 毁电 capacitor warfare neutralizer':a.role==='cell'||a.role==='feed'?'电容 capacitor battery recharge':a.role==='grid'?'能量栅格 反应堆':'装甲'):
          a.branch==='siegeStock'||a.id>=5393&&a.id<=5398?'城防 驻港火控 建筑高槽 武器 弹药 '+({1546:'反旗舰 鱼雷 巡航 anti capital',1547:'多用途 missile multirole',1548:'制导炸弹 guided bomb'})[a.stats.family]:
          a.role==='prismDose'?'深渊 重构剂 突变质 抗性 震波器 mutaplasmid '+weatherShort[a.stats.weather]:
          a.role==='ringPulse'?'震波器 智能炸弹 炸弹 范围武器 范围杀伤 反导 弹幕 smartbomb smart bomb '+ringStat(a,'pulseOrigin',a.stats.pulseOrigin):
          a.role==='movingField'?'重拦 重型拦截巡洋舰 泡泡 发生器 聚焦 反跳 HIC warp disruption generator':
          a.role==='massCoil'?'重拦 减质 虫洞 质量 缠绕 z p m e zpme mass entangler':
          a.branch==='focusScript'?'重拦 聚焦脚本 反跳 无限点 '+(a.role==='focusBrake'?'短反 scram':'长反 point disrupt'):
          tube(a)||payload(a)?guard(a)?'防御导弹 反炸弹 驱逐舰 拦截 defender missile':'炸弹 潜袭舰 轰炸 bomb bomber 远程范围':
          a.role==='sphereBay'?'拦截驱逐舰 拦截探针发射器 泡泡弹 interdiction sphere launcher':
            a.branch==='sphereRound'?'拦截驱逐舰 拦截探针 泡泡弹 '+(a.role==='webSeed'?'网子 减速波 webification':'牵滞场 warp disrupt probe'):'',
          a.group==='electronic'?(({interdict:'反跳 长点 折跃干扰 disruptor',shackle:'短反 短点 反跳 scrambler scram',web:'减速 网 webifier',illuminate:'目标标记 涂装 painter',jammer:'ECM 干扰',resolve:'锁定 感应增强 ECCM',surge:'微型跃迁 MWD',shear:'炮台扰乱 TD',decoy:'导弹扰乱 GD',dampen:'压锁 抑制 damper'})[a.role]+' '+(a.tier===3?'势力':'')):'',
          a.field ? '玩家供应' : 'NPC',
          a.field ? originOf(product, a).headline : '',
          a.group === 'neural' ? '槽位 ' + a.slot : '',
        ]
          .join(' ')
          .toLowerCase()
        return { a, cat: cat + flag, tags }
      }),
    )
  }
  return categories.get(product)
}
export function plate(a, cls = '', lazy = true) {
  if (!a) return ''
  return `<img src="/art/mill/${a.art}.webp" alt="" class="ct-art ${cls}" width="46" height="46" decoding="async" ${lazy ? 'loading="lazy"' : ''}>`
}
export function badge(s, a, large = false) {
  return `<div class="ct-pack ${large ? 'big' : ''}">${plate(a, '', false)}<div><small>${esc(caption(s, a))}　·　${esc(a.maker || '远港学院')}</small><strong>${esc(a.name)}</strong><small>${cubic(a.volume)}　·　${a.field ? (ring(a) || a.role==='prismDose' || (a.id >= 5335 && a.id <= 5340) ? originOf(s.products,a).headline : '勘探与生产') : '供货价 ' + credit(a.price)}　·　#${a.id}</small></div></div>`
}
export const preflight = (s, b, a) =>
  a?.need?.length
    ? `<div class="ct-request">${a.need.map(([id, n]) => tab('jump', esc(s.products.courses[id].name) + ' ' + grade[n], { desk: 'course', course: id }, 'small ' + ((b.ranks?.[id] || 0) >= n ? 'ct-pass' : 'ct-fail'))).join('')}</div>`
    : '无技能要求'

export const statNames = {
  block:'专用燃料',
  reserveGJ:'基础电容',refillMS:'电容回充时间',cellTime:'回充时间修正',filterM:'信号半径基准',salvoUnits:'每轮弹耗',flakPct:'破片伤害倍率',
  fieldBonus:'制导炸弹周期缩短',radarRes:'建筑扫描分辨率',reloadMS:'装填时间',family:'匹配机架',exponent:'伤害衰减指数',expansion:'爆炸速度',band:'每类伤害',
  neutralGJ:'最大毁电量',signatureM:'信号半径增加',explosionRadius:'爆炸半径',
  scanPenalty: '扫描分辨率修正',
  rangePenalty: '锁定距离修正',
  dronePenalty: '无人机带宽修正',
  glassBand:'适用矿石',glassForm:'晶体切型',cutGain:'产量倍率',cutTime:'周期倍率',cutDraw:'额外电容',
  fragility:'磨损概率',fracture:'每次损耗',residueOdds:'残渣概率加值',residueMass:'残渣倍率加值',wasteBase:'基础残渣概率',wasteMass:'基础残渣倍率',
  fieldOrigin:'主要货源',signaturePct:'信号半径惩罚',rangePct:'作用距离修正',fieldGrade:'衍生等级',phaseRank:'重构强度',waveType:'损伤频段',pulseSize:'规格尺寸',pulseGrade:'衍生等级',pulseOrigin:'主要货源',pulseClass:'制造类别',
  primeMS:'蓄能时长',jumpCount:'最多命中',jumpM:'每跳搜索距离',retain:'每跳保留',
  jumpExtra:'额外命中',retainExtra:'每跳保留加值',lockExtra:'额外锁定',resolutionPct:'扫描分辨率',lockReachPct:'锁定距离',flakReachPct:'点防御范围',flakCostPct:'点防御耗电',
  cycleMS:'启用周期',recastMS:'重启间隔',drawGJ:'电容消耗',reachM:'最佳射程',lossM:'失准距离',
  fuelItem:'燃料',fuelCount:'每周期消耗',chargeType:'所需装药',
  body: '交付舰船',
  ...moduleMarks,
  moonGrade:'品相',composition:'分选记录',rarity:'月矿等级',oreBoost:'每级回收率',wellCap:'自动产物仓',purity:'自动采收率',wellCycle:'作业周期',gasUse:'熔核气消耗',autoFuel:'燃料块消耗',primeBlocks:'启动燃料块',
  rockYield:'矿带体积',crackTime:'自动碎裂延迟',beltSpan:'矿带保留时间',spreadCut:'散布半径',
  keys:'密存凭证',annals:'旧历星简',dies:'单批蓝图匣',lotSize:'单批产量',imprint:'制造产物',apprentice:'适用专精',
  scanSeconds:'取样耗时',moonRange:'取样范围',surveyGain:'取样加速',probeBay:'探针容量',reloadMs:'重新装载',
  absorb:'护盾与装甲抗性',rechargeMs:'护盾回充时间',
  consumption: '货运引擎消耗',
  reveal: '解除后重校准',
  repeat: '再次启动间隔',
  grace: '遮蔽稳定时长',
  drift: '最大速度系数',
  acuity: '扫描分辨率系数',
  concealed: '隐形跃迁',
  rack: '舰船槽位',
  mount: '武器挂点',
  magazine: '弹仓容积',
  radiusM: '作用半径',
  delayMS: '引爆延迟',
  durationMS: '作用时间',
  velocity: '最高航速修正',
  training: '主武器技能',
  specialistCourse: '专精技能',
  haw: '反常规舰武器',
  packet: '解析强度',
  integrity: '解析完整性',
  aids: '工具槽',
  draw: '所需电容',
  specialist: '折镜专用',
  sound: '探针强度修正',
  yieldGas: '每周期采气',
  residue: '损耗概率',
  discard: '损耗倍率',
  heavyGas: '重型采矿舰专用',
  impulse: '探针基础强度',
  flightMs:'探针寿命',
  warpRate:'探针转场速度',
  launchMs:'发射间隔',
  spread: '最小范围',
  deviation: '最大偏差',
  anchor: '锚定时间',
  armor: '装甲',
  cal: '校准值',
  cpu: 'CPU',
  cycle: '循环周期',
  discount: '燃料修正',
  fuel: '燃料需求',
  hard: '接口',
  heavy: '重型中队',
  high: '高槽',
  hp: '结构值',
  key: '核心规格',
  light: '轻型中队',
  limit: '限制',
  low: '低槽',
  mid: '中槽',
  ms: '周期',
  mw: '能量栅格',
  pull: '牵引速度',
  radius: '半径',
  rate: '承压上限',
  reach: '作用距离',
  rigs: '改装槽',
  scramble: '跃迁干扰',
  services: '服务槽',
  shield: '护盾',
  size: '尺寸',
  storage: '存储容量',
  support: '支援中队',
  tubes: '发射管',
  airStore: '城防机库',
  unanchor: '解锚时间',
  wild: '无安修正',
  amp: '放大系数',
  bulk: '装甲容量',
  cell: '电容容量',
  extra: '附加消耗',
  grid: '能量栅格',
  lock: '扫描分辨率',
  max: '最大安装量',
  quality: '产出比例',
  speed: '航速',
  startup: '启动燃料',
  target: '锁定范围',
  tech: '技术等级',
  bonus: '改装系数',
  cost: '费用',
  dark: '零安系数',
  domain: '工艺组',
  law: '高安系数',
  material: '材料',
  minor: '受限项目',
  rim: '低安系数',
  time: '时间',
  aim: '追踪',
  array: '探测强度',
  assist: '远程维护',
  charm: '魅力',
  cpuSave: 'CPU 节约',
  cutoff: '失效时间',
  decode: '解析强度',
  efficiency: '能量效率',
  evade: '规避',
  factory: '制造速度',
  grade: '声望增益',
  gridSave: '栅格节约',
  heat: '热能',
  hit: '输出',
  ice: '采冰',
  link: '套装编号',
  logic: '智力',
  mining: '采集',
  multiply: '套装系数',
  preserve: '解析缓冲',
  recall: '记忆力',
  recharge: '充能速度',
  recovery: '恢复',
  refine: '精炼',
  repair: '装甲维修',
  resist: '抗性',
  resolve: '意志力',
  restore: '护盾回充',
  risk: '单项副作用概率',
  salvage: '打捞',
  recoverChance: '每级打捞加成',
  assay: '鉴定等级',
  sense: '感知力',
  sensor: '传感强度',
  parcelSize:'提炼批量',looseLow:'随机产出下限',looseHigh:'随机产出上限',
  directionLow:'定向产出下限',directionHigh:'定向产出上限',gasBill:'反应气体用量',
  signature: '信号半径',
  stable: '稳定型',
  tolerance: '耐受',
  travels: '随分身保留',
  tuning: '改装副作用减免',
  turn: '机动',
  warp: '跃迁速度',
  waste: '损耗',
  wingReach: '指挥距离',
  wingRepair: '无人机维修',
  wingSpeed: '无人机速度',
  exclusive: '互斥组',
  powerUse: '电力需求',
  workerUse: '人力需求',
  powerYield: '提供电力',
  workerYield: '提供人力',
  upkeep: '每小时消耗',
  firstFill: '初始装填量',
  reagent: '所需试剂',
  arc: '电弧',
  bay: '停机位',
  bw: '带宽',
  count: '编队数量',
  cruise: '巡航速度',
  dim: '追踪干扰',
  drain: '电容干扰',
  falloff: '衰减距离',
  impact: '冲击',
  jam: '信号压制',
  mute: '感应抑制',
  optimal: '接战距离',
  resolution: '参考信号半径',
  switchAt: '切换巡航距离',
  pursuit: '追赶时长',
  scan: '响应时间',
  targetRange: '中队接战距离',
  effectRange: '辅助作用距离',
  effectMs: '辅助循环',
  effectFade: '辅助衰减距离',
  rushMs: '突进时长',
  rushGlow: '突进信号增幅',
  stride: '短跳距离',
  strideMs: '短跳预热',
  foldGlow: '预热信号增幅',
  veilGlow: '规避信号变化',
  veilSpeed: '规避速度增幅',
  veilFactor: '规避承压倍率',
  targetMark: '适用信号半径',
  flightPace: '适用航速',
  burstMs: '聚能循环',
  burstReach: '聚能范围',
  burstBase: '聚能强度',
  ringMs: '共振循环',
  holdMs: '牵制时长',
  holdReach: '牵制距离',
  tether: '牵制减速',
  point: '牵制强度',
  displace: '跃迁扰动',
  orbit: '环绕半径',
  paint: '信号放大',
  pulse: '脉冲',
  refit: '整备时间',
  rock: '采掘量',
  rush: '突进',
  scrap: '回收',
  snare: '减速',
  special: '特种能力',
  strength: '基础强度',
  tracking: '追踪速度',
  world: '行星类型',
  weather: '环境',
  level: '加工级别',
  course: '技能书',
  pressRange: '每级舰队压缩半径',
  flight: '飞行时间',
}
export const weatherShort = ['电暴', '霜雾', '星火', '暗潮', '引力']
import {tube,payload,guard,dropStat} from './dropdata.js'
import {fieldOrigin} from './limiter.js'
const pulseTerms={warningMS:'预警时间',effectMS:'作用时间',cycleMS:'启用周期',single:'同型上限',secMax:'上线空域',filterM:'全效信号半径',reach:'投射距离',jamPower:'各频段干扰强度'}
const shoreTerms={reach:'最佳作用距离',lossM:'失准距离',lock:'扫描分辨率',target:'锁定距离',optimalPct:'炮台最佳射程',falloffPct:'炮台失准距离',trackingPct:'炮台追踪速度',flightPct:'导弹飞行时间',velocityPct:'导弹飞行速度',blastSizePct:'导弹爆炸半径',blastSpeedPct:'导弹爆炸速度',jamPower:'基础干扰强度',speedPct:'最高速度',bloomPct:'信号半径',recastMS:'再次启动延迟',tune:'调谐频段',sidePct:'其他三频',channelPct:'调谐频段强度',scramReachPct:'作用距离',cutDrive:'近距扰频',family:'脚本类型',storage:'脚本仓',points:'跃迁扰断强度',cycleMS:'作用时间',drawGJ:'每轮耗电',reloadMS:'脚本更换'}
const shoreCode=a=>a.id>=5350&&a.id<=5369||a.role==='wallCode'
export function statValue(s, a, key, n) {
  const panel=panelUnit(a,key)
  if(panel)return panel[1]
  if(shoreCode(a)){
    if(key==='warningMS'||key==='effectMS')return n?dots(n/1000,1)+' 秒':'单次'
    if(key==='single')return num(n)+' 台'
    if(key==='secMax')return n?'低安、零安与虫洞':'零安与虫洞'
    if(key==='filterM')return num(n)+' m'
    if(key==='neutralGJ')return num(n)+' GJ'
    if(key==='radiusM')return num(n/1000)+' km'
    if(key.endsWith('Pct')||key==='lock'||key==='target')return (n>0?'+':'')+n+'%'
    if(key==='family')return n===1549?'定频':'近距扰频'
    if(key==='tune')return ['','引力','激光','磁力','雷达'][n]
    if(key==='cutDrive')return '切断微跃推进与微跳'
    if(key==='reach'||key==='lossM')return n?dots(n/1000,1)+' km':'无'
    if(key==='points'||key==='jamPower')return dots(n)
    if(key==='storage')return n+' m³'
    if(key==='reloadMS')return '下一次结算'
    if(key==='cycleMS'||key==='recastMS')return dots(n/1000,1)+' 秒'
  }
  if (a.id===5399){
    if(key==='primeMS')return dots(n/1000,2)+' 秒'
    if(key==='jumpM')return num(n/1000)+' km'
    if(key==='jumpCount')return n+' 艘'
    if(key==='retain')return dots(100*n,1)+'%'
    if(key==='band')return num(n)+' HP'
  }
  if(isProcessor(a)){
    if(key==='retainExtra')return '+'+dots(n*100,1)+' 个百分点'
    if(key==='jumpExtra'||key==='lockExtra')return '+'+n
    if(key.endsWith('Pct'))return (n>0?'+':'')+n+'%'
    if(['law','rim','dark'].includes(key))return '× '+n
  }
  if(key==='reserveGJ'||a.branch==='power'&&['cell','neutralGJ'].includes(key))return num(n)+' GJ'
  if(key==='refillMS')return num(n/1000)+' 秒'
  if(key==='cellTime')return dots(100*n-100,1)+'%'
  if(key==='salvoUnits')return num(n)+' 发'
  if(key==='filterM')return n?num(n)+' m':'不受信号大小影响'
  if(key==='flakPct')return dots(n/100,2)+' ×'
  if (key==='fieldBonus')return dots(n)+'%'
  if (key==='radarRes')return num(n)+' mm'
  if (a.branch==='siegeStock'||a.branch==='flak'||a.id>=5393&&a.id<=5398||a.branch==='power') {
    if(key==='family')return ({1546:'反旗舰',1547:'多用途',1548:'制导炸弹',4186:'点防御'})[n]
    if(key==='durationMS'||key==='reloadMS')return dots(n/1000)+' s'
    if(key==='band'||key==='hp')return num(n)+' HP'
    if(key==='explosionRadius'||key==='radiusM')return num(n)+' m'
    if(key==='expansion'||key==='velocity')return num(n)+' m/s'
    if(key==='exponent')return dots(n,3)
  }
  if(a.role==='prismDose'&&['phaseRank','waveType','pulseSize'].includes(key))return ({phaseRank:phaseNames,waveType:waveNames,pulseSize:sizeNames})[key][n]
  if((tube(a)||payload(a))&&dropStat(a,key,n))return dropStat(a,key,n)
  if(ring(a)&&ringStat(a,key,n))return ringStat(a,key,n)
  if (key==='signaturePct'||key==='rangePct')return (n>0?'+':'')+dots(n)+'%'
  if (key==='fieldOrigin')return fieldOrigin(a)
  if (a.role==='movingField'&&key==='radiusM')return dots(n/1000,2)+' km'
  if (key === 'scramble' && a.role === 'snare') return dots(n / 1000, 2) + ' km'
  if (key === 'mount') return n === 1 ? '炮塔' : '发射器'
  if (a.branch==='sphereRound'){
    if(key==='radiusM')return dots(n/1000,2)+' km'
    if(key==='signature')return dots(n)+' m'
    if(key==='durationMS'||key==='delayMS')return n?dots(n/1000)+' 秒':'即时'
    if(key==='velocity')return n?dots(n)+'%':'无'
    if(key==='hp')return num(n)+' HP'
  }
  if (key === 'magazine') return cubic(n)
  if (key === 'haw') return n ? '是' : '否'
  if (key === 'training' || key === 'specialistCourse') return esc(s.products.courses[n].name)
  if (key === 'glassBand') return ['星砂矿','钛辉石','夜铱','R4 月矿','R8 月矿','R16 月矿','R32 月矿','R64 月矿'][n]
  if (key === 'glassForm') return 'ABC'[n]+' 型'
  if (key === 'cutDraw' || key === 'wasteBase') return dots(n)+'%'
  if (key === 'residueOdds') return dots(n)+' 个百分点'
  if (key === 'fragility' || key === 'fracture') return dots(n*100)+'%'
  if (['cutGain','cutTime','residueMass','wasteMass'].includes(key)) return dots(n)+'×'
  if (key === 'body') {
    const ship = s.catalog?.hulls?.[n]
    return ship ? esc(ship.code + ' · ' + ship.name) : esc(a.name.replace(/^船台图匣 · /, ''))
  }
  if(a.group==='electronic'){ const v=waveUnit(key,n); if(v)return v }
  if(key==='composition')return 'LM-'+String(n+1).padStart(2,'0')
  if(key==='moonGrade')return ['','常规','富集','辉耀'][n]
  if(key==='rarity')return 'R'+n
  if(key==='airStore')return num(n)+' m³'
  if(key==='wellCap')return num(n)+' m³'
  if(key==='moonRange')return num(n)+' km'
  if(key==='scanSeconds'||key==='wellCycle')return num(n)+' 秒'
  if(key==='reloadMs'||key==='launchMs'||key==='flightMs')return dots(n/1000)+' 秒'
  if(key==='warpRate')return dots(n,1)+' AU/s'
  if(key==='probeBay')return cubic(n)
  if(key==='gasUse'||key==='autoFuel')return num(n)+' / h'
  if(['rockYield','crackTime','beltSpan','spreadCut','oreBoost','purity','surveyGain'].includes(key))return dots(n)+'%'
  if(['absorb','scanPenalty','rangePenalty','dronePenalty'].includes(key))return n+'%'
  if(key==='rechargeMs')return dots(n/3600000,1)+' 小时'
  const bio = a.group === 'neural'
  if (key === 'consumption') return num(n) + ' 单位/光年'
  if (a.role === 'shade') {
    if (key === 'reveal' || key === 'repeat') return dots(n * 0.001, 2) + ' 秒'
    if (key === 'grace') return num(n / 60) + ' 分钟'
    if (key === 'drift' || key === 'acuity') return dots(n * 100, 3) + '%'
    if (key === 'concealed') return n ? '支持' : '不支持'
  }
  if (a.group === 'drone') {
    if (
      [
        'switchAt',
        'targetRange',
        'resolution',
        'effectRange',
        'effectFade',
        'stride',
        'targetMark',
        'burstReach',
        'holdReach',
      ].includes(key)
    )
      return dots(n, 2) + ' m'
    if (key.endsWith('Ms') || ['pursuit', 'scan', 'evade', 'lock'].includes(key))
      return dots(n / 1000, 3) + ' 秒'
    if (
      [
        'rushGlow',
        'foldGlow',
        'veilGlow',
        'veilSpeed',
        'rush',
        'paint',
        'mute',
        'dim',
        'snare',
        'tether',
      ].includes(key)
    )
      return dots(n) + '%'
    if (key === 'flightPace') return dots(n) + ' m/s'
    if (key === 'veilFactor') return '× ' + dots(n)
    if (key === 'bay') return n === 1 ? '建筑' : '舰船'
    if (key === 'special') return ['', '截击', '轻型', '支援', '重型', '纵深'][n] || String(n)
  }
  if (key === 'rack') return ['', '高槽', '中槽','低槽'][n]
  if (key === 'drawGJ') return num(n) + ' GJ'
  if (key === 'cycleMS' || key === 'recastMS') return dots(n/1000) + ' 秒'
  if (key === 'pressRange') return '+' + dots(n) + '%'
  if (key === 'reachM' || key === 'lossM') return dots(n/1000, 2) + ' km'
  if (key === 'fuelItem' || key==='block') return esc(s.products?.articles[n-5000]?.name || String(n))
  if (key === 'fuelCount') return num(n)+' 单位'
  if (key === 'chargeType') return ({1774:'装甲脉冲',1773:'信息脉冲',1771:'采矿脉冲',1769:'护盾脉冲',1772:'机动脉冲'})[n] || String(n)
  if (key === 'draw') return n + ' GJ'
  if (key === 'specialist' || key === 'heavyGas') return n ? '是' : '否'
  if (key === 'residue' || key === 'sound') return n + '%'
  if (key === 'yieldGas') return n + ' m³'
  if (key === 'spread' || key === 'deviation') return dots(n / 1000, 3) + ' AU'
  if (a.branch === 'kit' || a.group==='electronic') {
    if (key === 'rack') return ['', '高槽', '中槽'][n]
    if (key === 'spread' || key === 'deviation') return dots(n / 1000, 3) + ' AU'
    if (key === 'sound' || key === 'residue' || key === 'recoverChance') return dots(n) + '%'
    if (key === 'draw') return dots(n) + ' GJ'
    if (key === 'yieldGas') return dots(n) + ' m³'
    if (key === 'specialist' || key === 'heavyGas') return n ? '是' : '否'
    if (key === 'discard') return '× ' + dots(n)
  }
  if (key === 'reagent') return esc(s.products.articles[n - 5000]?.name)
  if (key === 'world') return esc(s.products.worlds[n - 1] || '通用')
  if(key==='dies'||key==='imprint')return esc(s.products.articles[n-5000]?.name)
  if (key === 'course' || key === 'apprentice') return esc(s.products.courses[n].name)
  if (key === 'level') return 'P' + n
  if (key === 'weather') return weatherShort[n]
  if (key === 'grade' && a.branch === 'filament') return 'T' + n
  if (key === 'cutoff') return new Date(n * 1000).toLocaleString('zh-CN', { hour12: false })
  if (key === 'risk' || key === 'quality') return dots(n * 100) + '%'
  if (key === 'size') return ['—', '小型', '中型', '大型', '超大型'][n] || n
  if (['ms', 'anchor', 'unanchor', 'cycle', 'refit'].includes(key))
    return n >= 60000 ? dots(n / 60000) + ' 分钟' : dots(n / 1000, 3) + ' 秒'
  if (
    [
      'link',
      'decode',
      'preserve',
      'charm',
      'sense',
      'recall',
      'resolve',
      'logic',
      'travels',
      'stable',
    ].includes(key)
  )
    return num(n)
  if (key === 'multiply') return '× ' + dots(n, 4)
  if (bio || ['discount', 'cost', 'time', 'material'].includes(key))
    return (n > 0 ? '+' : '') + dots(n, 4) + '%'
  const unit = {
    pull: 'm/s',
    speed: 'm/s',
    cruise: 'm/s',
    radius: 'm',
    optimal: 'm',
    orbit: 'm',
    falloff: 'm',
    reach: 'm',
    bw: 'Mbit/s',
    storage: 'm³',
    cpu: 'tf',
    mw: 'MW',
    rock: 'm³',
  }[key]
  return dots(n, 5) + (unit ? ' ' + unit : '')
}
export function detectorEffect(a) {
  if (a?.role !== 'finder') return ''
  const rank = ((a.id - 5080) % 3) + 1
  const group = a.stats?.exclusive
  if (group === 7) return '本地至 5 跳内 · 数据与遗迹各 ' + rank + ' 处'
  if (group === 8 || group === 9)
    return (group === 8 ? '常规' : '高危') + '异常 2 处 · 清空后 ' + [10, 6, 3][rank - 1] + ' 分钟补充'
  return (
    ['星砂矿', '钛辉石', '夜铱', '蓝冰', '星砂矿与钛辉石', '蓝冰与夜铱', '钛辉石与夜铱'][group - 10] +
    ' · ' +
    num(1200 * (5 + rank * 2)) +
    ' 单位'
  )
}
export function serviceWindow(a) {
  const v = a.placement
  if (!v) return ''
  if (v.station)
    return (
      pair('组装位置', '空间站内') + pair('重新包装', '最后一条记录满 21 天') + pair('入库设置', '默认锁定')
    )
  if(a.role==='proxy')return pair('启动时间',v.wait/60+' 分钟')+pair('锚定位置','零安温带行星 · 吊港 10 km 内')+pair('经营上限','栖舱管理每级 1 座')+pair('强化时长','21 至 27 小时')
  if (!v.life) return pair('部署状态', '已退役', 'ct-gold')
  const span = (n) =>
    n % 86400 === 0
      ? n / 86400 + ' 天'
      : n % 3600 === 0
        ? n / 3600 + ' 小时'
        : n % 60 === 0
          ? n / 60 + ' 分钟'
          : n + ' 秒'
  return (
    pair('启动时间', span(v.wait)) +
    pair('有效期', span(v.life)) +
    pair('最小间隔 · 站或星门', v.gate + ' km') +
    pair('同类间隔', v.gap + ' km') +
    (v.sensor ? pair('传感强度', v.sensor) : '') +
    pair('回收', v.spent ? '一次性' : '允许')
  )
}
export function dataSheet(s, a) {
  const stats = a.stats || {}
  const manual = a.id===5348||a.id===5349
  const physical = installationRadius(a.id) || ({5129:45000,5346:11000,5347:7000,5348:25000,5349:7000,6833:650,6834:650})[a.id] ||
    (a.role==='tower' ? stats.rim : a.branch==='mobile' ? 50 : a.branch==='frontier' && a.role==='claim' ? 650 : 0)
  const defences=manual ? pair('满功率护盾',num(4*stats.shield)+' HP')+pair('满功率装甲',num(4*stats.armor)+' HP')+pair('护盾与装甲抗性','75%')+pair('战损恢复','现场远修') : ''
  const attribute = Object.entries(stats)
    .filter(([k]) => k!=='reaction' && !workcellAttribute(a,k) && !(isProcessor(a)&&['bonus','minor','domain'].includes(k)) && !(k==='ms'&&a.stats.cycleMS) && (!payload(a)&&!tube(a)||stats[k]!==0) && k !== 'aux' && !(a.role==='tower'&&k==='rim') && (!manual || k!=='rate'))
    .map(([k, n]) =>
      pair(
        panelUnit(a,k)?.[0] ? panelUnit(a,k)[0] :
        isProcessor(a)&&adjustmentNames[k]?adjustmentNames[k]:
        a.id>=5363&&a.id<=5369&&pulseTerms[k]?pulseTerms[k]:
        shoreCode(a)&&shoreTerms[k]?shoreTerms[k]:
        a.id===5399&&k==='band'?'首击每种伤害':
        a.branch==='siegeStock'&&['velocity','durationMS','radiusM','hp'].includes(k)?({velocity:'飞行速度',durationMS:'最长飞行时间',radiusM:'波及半径',hp:'结构值'})[k]:
        a.stats?.radarRes&&k==='locks'?'锁定通道':
        a.stats?.radarRes&&k==='reach'?'锁定距离':
        (a.branch==='guard'||a.role==='repel')&&a.stats?.family&&k==='storage'?'弹仓容积':
        a.branch==='power'&&a.role==='drain'&&k==='reach'?'最佳射程':
        a.branch==='power'&&a.role==='repel'&&k==='radiusM'?'自外缘延伸':
        k==='radius' && (a.group==='base'||a.branch==='orbit'||a.group==='drone') ? '信号半径' : a.branch==='millHead' && k==='reachM' ? '基础服务半径' : a.group==='electronic' && moduleMarks[k] ? moduleMarks[k] : a.group === 'drone' && k === 'reach'
          ? a.role === 'support' || (a.branch === 'fighter' && !stats.strength)
            ? '感应上限'
            : '最佳作用距离'
          : a.group === 'drone' && k === 'lock'
            ? '干扰时长'
            : a.group === 'neural' && k === 'heat'
              ? '热损减免'
              : a.group === 'neural' && k === 'ms'
                ? '持续时间'
                : a.group === 'neural' && k === 'rate'
                  ? '循环效率'
                  : a.branch === 'filament' && k === 'grade'
                    ? '深渊级别'
                    : a.role==='snare' && k==='scramble' ? '牵滞场半径'
                    : payload(a)&&k==='velocity'?'飞行速度':payload(a)&&k==='durationMS'?'飞行时间':payload(a)&&k==='jam'?'破锁强度':payload(a)&&k==='hp'?'结构值':statNames[k] || esc(k),
        statValue(s, a, k, n),
      ),
    )
    .join('')
  const risks = Object.entries(a.risk || {})
    .map(([k, n]) => pair(statNames[k], dots(n) + '%', 'ct-bad'))
    .join('')
  const slot =
    a.group === 'module'||a.group === 'rig'
      ? ['', '低槽', '中槽', '高槽', '服务槽', '改装槽', '核心'][a.slot]
      : a.group === 'neural'
        ? '槽位 ' + a.slot
        : ''
  return `<div class="ct-facts">${slot ? pair('安装位置', slot) : ''}${pair('单位体积', cubic(a.volume))}${pair('规格',ring(a)?ringStat(a,'pulseClass',a.stats.pulseClass):a.group==='electronic'&&a.tier===3?'势力':grade[a.tier] || a.tier)}${physical ? pair('设施外缘半径',num(physical)+' m'):''}${attribute}${ringFacts(a)}${defences}${serviceWindow(a)}${detectorEffect(a) ? pair('辖区效果', detectorEffect(a)) : ''}</div>${workcellFacts(a)}${a.placement ? `<p class="ct-note">${esc(a.placement.text)}</p>` : ''}${risks ? `<h4>潜在副作用</h4><div class="ct-facts">${risks}</div>` : ''}`
}
