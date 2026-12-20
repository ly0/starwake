import {num} from './chartkit.js'
import {reactorPath} from './retorts.js'
import {isProcessor, rigTip} from './stationoptics.js'
import {panelTip} from './stationpower.js'
import {projectionNote} from './signalchair.js'
import {tube,payload,dropTip,guard} from './dropdata.js'
import {generator,coil,script,fieldOrigin,fieldTip} from './limiter.js'
import {ringSource} from './projectors.js'
import {battery, probeDescription, ordnance, fitsCharge, crystal, stockTypes, chamberTypes} from './gunstock.js'
// Both the trading window and the offline guide read the public subset of the
// server catalogue. A route is an acquisition hint, never a live site location.
const sources = new WeakMap()
const factories = ['开采控制单元', '初级加工厂', '高级加工厂', '高级加工厂', '高精制造厂']
const fieldGuide = {
  dust: ['燃冰云海 · 常规星系', '找 1 至 5 级云气，锁定气团，接近至 1.5 km 内后启动采集。', [7070]],
  vapour: [
    '燃冰云海 · 深层云气',
    '前往虫洞星系，或寻找 6 级及以上的云气。清除警戒后在 1.5 km 内采集。',
    [7070],
  ],
  index: [
    '白银机房 · 数据站',
    '定位并锁定独立容器，破解后靠近至 2.5 km 内回收。静默实验场也有出产。',
    [7069],
  ],
  plate: ['沉没的回廊 · 遗迹', '逐个锁定遗迹容器并破解，靠近至 2.5 km 内回收。', [7068]],
  rune: ['余烬船坞 · 防卫秘库', '清除警戒后破解容器。每个容器只有一次机会。也可在静默实验场取得。', [7071]],
  shell: ['失守的灯塔 · 常规星系', '在常规星系清理前哨异常或死亡空间，靠近并回收现场补给。'],
  blue: [
    '虫洞星系 · 警戒区',
    '在渊海清理前哨异常，回收现场补给。这里没有警戒赏金，可运回常规星系卖给轨道学宫，或挂玩家委托。',
    [7067, 7065],
  ],
  permit: [
    '前哨异常 · 门禁补给',
    '从学区外的前哨异常、或受限加速门前的现场补给中回收。部分门会消耗通行码，同行者请分别携带。',
  ],
  glass: ['深渊 · 主储藏舱', '每层各有一处。击破主舱后靠近残体至 2.5 km 内回收，队员共享同一份物资。'],
  alpha: ['深渊 · 残体与节点', '取空储藏舱后回收残体。T1 以上的附加节点也可能产出。'],
  moon: [
    '月岩牵引 · 采集',
    '提炼月矿或提取自动月井产物后，经材料烧结合成为月壤精华。转输浮标可执行一小时采集。',
    [5404, 5348, 5041],
  ],
  magma: [
    '零安 · 熔岩行星',
    '由掌握主权的军团部署轨道吊港，建成后按小时积累。在轨道吊港的行星海关页提取。',
    [6833],
  ],
  frost: [
    '零安 · 冰封行星',
    '由掌握主权的军团部署轨道吊港，建成后按小时积累。在轨道吊港的行星海关页提取。',
    [6833],
  ],
}
function index(book) {
  if (sources.has(book)) return sources.get(book)
  const mines = new Map(),
    turns = new Map(),
    users = new Map(),
    sourcesByID = new Map()
  const raw = book.articles.filter((x) => x.branch === 'raw')
  for (const [i, row] of (book.rawSet || []).entries())
    for (const k of row) {
      const id = raw[k].id
      if (!mines.has(id)) mines.set(id, [])
      mines.get(id).push(book.worlds[i])
    }
  for (const r of book.recipes) {
    turns.set(r.item, r)
    for (const [id] of r.need) {
      if (!users.has(id)) users.set(id, [])
      users.get(id).push(r.item)
    }
  }
  const catalog = { mines, turns, users, sourcesByID }
  sources.set(book, catalog)
  return catalog
}
export const researchEffects = [
  '每级提高回声和风候探针强度 2%，为寻海探测阵增加 3 个百分点的强度加成。',
  '每级使晨星分析仪的解析强度增加 1 点、完整度增加 4 点。',
  '每级为望朔测样台额外缩短基础取样耗时的 2%。',
  '每级增加离雾重型采气机的单循环采集体积 4%。',
]
export function originOf(book, a) {
  const { mines, turns, users, sourcesByID } = index(book)
  if (sourcesByID.has(a.id)) return sourcesByID.get(a.id)
  const next = [...(users.get(a.id) || [])]
  let headline = '港务采购',
    hint = '停靠空间站后直接购买，也可查询玩家委托。',
    kit = [],
    cycle = turns.get(a.id)
  const flow=reactorPath(book,a)
  if(flow && a.branch!=='partial' && a.role!=='matrixSheet'){
    headline=flow.headline
    hint=flow.hint
    kit=flow.kit
    if(flow.next)next.push(...flow.next)
    if(a.reclaim)next.push(...Object.keys(a.reclaim).map(Number))
  }else if (a.branch==='cloudGas'){
    if(a.role==='compactCloud'){
      headline='工业气云 · 舰队压缩'
      hint='在太空启动气云压缩机，或靠近开着压缩机的舰队成员。同份数体积降至十分之一，停靠开放提炼服务的建筑才能解压。'
      kit=[a.stats.twin,...book.articles.filter(q=>q.role==='pressGas').map(q=>q.id),7764]
    }else{
      const kind=a.stats.atmosphere
      headline=['','常规星系 · 绒雾','低安与零安 · 焰雾','渊海 · 笼状碳气'][kind]
      hint='用探针扫出云气信号，锁定目标并接近到 1.5 km 内。按体积周期收取。'+(kind===3?'进入渊海前记好返程航标。到访会惊动警戒群。':kind===2?'零安焰雾可能闪燃，注意附近舰船。':'可在高安或低安云区采集。')
      kit=[7070,7099,7102]
      next.push(a.stats.twin)
    }
  }else if(a.branch==='partsShop'){
    if(a.fabrication){
      headline='制造中心 · 精密机件'
      hint='使用船台材料加工，每种机件都有独立的工程技能与批量上限。制造中心开工前可在市场核算原料。'
      kit=Object.keys(a.fabrication.inputs).map(Number)
    }else if(a.role==='recovered'){
      headline='残骸拆检 · 精选回收'
      hint='把打捞取得的残骸零件带回常规空间站。选择一项为主产物，另两类同组材料会一并入库。'
      kit=[7336,6710]
    }else{
      headline='港务采购 · 研修合同'
      hint='停靠空间站，购买合同或从玩家委托取得。每次科研中心升级消耗十份合同。'
    }
    for(const x of book.articles)if(x.fabrication?.inputs?.[a.id])next.push(x.id)
  }else if(a.branch==='districtParts'){
    const block=a.role==='cell'
    const found=a.role==='flightLog'
    if(found){
      headline='余烬船坞 · 防卫秘库'
      hint='在学区外扫描难度 3 级或以上的防卫秘库。清除守卫后破解容器，每个容器有 0.9% 的机会发现黑匣，重复扫描不改变结果。'
      kit=[7071]
    }else if(a.fabrication){
      headline=block?'制造中心 · 同位素燃料':a.role==='oldPass'?'制造中心 · 旧港通行卡':'制造中心 · 站体分段'
      hint=block?'可与其他品种混装于城塞、造船坞、精炼厂和快速部署站。控制塔需要匹配的品种。每批 40 块。':'按工业页工艺单生产，优先核对分段和上游行星原料。本站库存可在工艺单抵扣。'
      kit=Object.keys(a.fabrication.inputs).map(Number)
    }else{
      headline='港务采购 · 站务补给'
      hint='停靠常规空间站后购买，或从玩家委托取得。'
    }
    for(const x of book.articles)if(x.fabrication?.inputs?.[a.id]||x.stats?.block===a.id)next.push(x.id)
  }else if(a.branch==='salvageParts'){
    if(a.role==='worn'){
      headline='残骸拆检 · 受损件'
      hint='回收残骸零件后停靠常规空间站，打开拆检残骸。可用本站仓库或随舰货舱中的零件。'
      kit=[7336,6710]
    }else{
      headline=a.role==='restored'?'制造中心 · 修复件':a.role==='tool'?'制造中心 · 装配臂组':'制造中心 · 校验簧片'
      hint='查看生产工艺、用料与生产技能。把原料运到设施后，在已上线的制造中心开工。'
      kit=Object.keys(a.fabrication.inputs).map(Number)
    }
    for(const x of book.articles)if(x.fabrication?.inputs?.[a.id])next.push(x.id)
  }else if(a.branch==='fighter'&&a.stats?.bay===1){
    headline='港务采购 · 城防舰载机'
    const kind=({light:'轻型',support:'支援',heavy:'重型'})[a.role]
    hint='每管满编 '+a.stats.count+' 架。管理员在「远港设施 → 城防机库」调入备机，值班员在「驻港火控 → 中队」选择'+kind+'管位装载。使用建筑编制，不占驾驶员舰船的机库。'
    kit=book.articles.filter(m=>m.stats?.airStore&&m.stats[a.role]).map(m=>m.id)
  }else if(a.id>=5363&&a.id<=5369){
    const k=a.stats
    headline='建筑中槽 · 涟波投射'
    hint=(k.secMax?'低安、零安和虫洞可上线。':'限零安和虫洞上线。')+'同型限一台。无需锁定，标定距建筑外缘 '+k.reach/1000+' km 内的坐标，预警 '+k.warningMS/1000+' 秒后影响半径 '+k.radiusM/1000+' km 的空域。'+ripples[a.id][2]+' 每轮 '+num(k.drawGJ)+' GJ。目标可以提前飞离，友舰可能进入。'
    kit=[5334,5340]
    next.push(...Object.keys(ripples).map(Number).filter(id=>id!==a.id))
  }else if(a.id>=5350&&a.id<=5362){
    const b=a.stats
    headline='建筑中槽 · 港防电子战'
    hint=projectionNote(a)+' 每轮消耗 '+num(b.drawGJ)+' GJ，持续 '+b.cycleMS/1000+' 秒。'+(b.recastMS?'结束后等待 '+b.recastMS/1000+' 秒才可再次启动。':'')
    kit=[8340]
    if(b.family)next.push(...book.articles.filter(m=>m.role==='wallCode'&&m.stats.family===b.family).map(m=>m.id))
  }else if(a.role==='wallCode'){
    headline='驻港火控 · 可复用脚本'
    hint=(a.stats.tune?'选定频段强度加倍，另外三频减半。':'跃迁扰断器可切断微型跃迁推进器和微跳，作用距离缩短 70%。')+'放入建筑公共储罐，在火控席选中相容设备后装入。每个机架一枚，投射不消耗。'
    kit=book.articles.filter(m=>m.branch==='control'&&m.stats.family===a.stats.family).map(m=>m.id)
    next.push(8340)
  }else if(a.id===8340){
    headline='教材 · 建筑电子系统'
    hint='每级降低建筑减速网、聚焦跃迁扰断器和频谱干扰器耗电 3%，五级降低 15%。由当前值守炮手的技能决定。'
    next.push(5350,5351,5352,5356,5358,5360)
  }else if(a.id===5399){
    headline='城塞高槽 · 天弧投射'
    hint='仅限超大型驻港城塞，高安禁止上线。锁定旗舰后蓄能 13.75 秒，首击四类各 100 万 HP，每跳保留 85%，逐跳在 20 km 内寻找旗舰，含首舰最多 5 艘。每次消耗 160,000 GJ，基础周期 600 秒。'
    kit=[8334,5334,5340]
    next.push(5485,5468)
  } else if(a.id===5468||a.id===5485){
    const b=a.stats
    headline='超大型改装 · 火控与点防御'
    hint='校准 '+b.cal+'。天弧额外命中 '+b.jumpExtra+' 艘，每跳保留率增加 '+b.retainExtra*100+' 个百分点。锁定数 +'+b.lockExtra+'，扫描分辨率 +'+b.resolutionPct+'%，锁定距离 +'+b.lockReachPct+'%。点防御范围 +'+b.flakReachPct+'%，耗电 '+b.flakCostPct+'%。低安和零安的百分比加成乘以 '+b.rim+'。'
    kit=[5399,5385,5386]
  } else if (a.applies) {
    headline = a.role==='react'?'精炼环厂 · 反应改装':'工业与制造 · 工程改装'
    hint = (a.stats.capitalSaving?'洄湾系列在低安专门优化旗舰组件。':'') + '在属性页核对各航区的修正。按 Shift + O 进入远港设施，按尺寸选择建筑，在「装配」中选改装件。拆除会损毁设备。'
    kit = book.articles.filter(m => m.stats?.key && m.group==='base' && m.stats.size===a.stats.size && (a.role!=='react'||m.branch==='foundry')).map(m => m.id)
    next.push(...book.articles.filter(r => r.applies && r.branch===a.branch && r.stats.domain===a.stats.domain && r.id!==a.id).map(r=>r.id))
  } else if(isProcessor(a)){
    const rig=rigTip(a)
    headline=rig.headline
    hint=rig.hint
    kit=rig.kit
    next.push(...book.articles.filter(r=>isProcessor(r)&&r.stats.domain===a.stats.domain&&r.id!==a.id).map(r=>r.id))
  } else if(a.id===8334){
    headline='教材 · 建筑毁灭武器操控'
    hint='需要基础科学 I、轨道锚定 I。每级缩短天弧基础发射周期 2%。无需装弹，耗用建筑电容。'
    next.push(5399)
  } else if(a.branch==='flak'){
    headline='公共储罐 · 点防御破片弹'
    hint='交入公共储罐后由驻港值守员装填，每轮消耗 200 发。点防御会波及友舰。'
    kit=[5385,5386]
  } else if(a.branch==='power'&&a.role==='repel'){
    const b=a.stats
    headline='建筑高槽 · 全向点防御'
    hint='大型及超大型建筑限装一门，高安禁止上线。无需锁定，每轮消耗 '+b.salvoUnits+' 发，从建筑外缘延伸 '+b.radiusM/1000+' km。一次齐射造成 '+(10*b.flakPct)+' HP 混合伤害，可能命中友舰。'
    kit=[8333]
    next.push(8332,5485,5468)
  } else if(a.branch==='power'&&a.role==='drain'){
    headline='建筑高槽 · 能量中和'
    hint='由驻港值守员锁定目标，每轮开始时中和电容。超过最佳射程后衰减，超出三个失准距离就会停机。'+(a.stats.filterM?'小于信号基准时按比例折减。':'')+'建筑工程系统每级降低 2% 耗电。'
    kit=[8333]
  } else if(panelTip(a)){
    const info=panelTip(a)
    headline=info.headline
    hint=info.hint
    kit=info.kit
    next.push(info.next)
  } else if(a.branch==='siegeStock'){
    headline='港务采购 · 驻港火控'
    const b=a.stats
    const guided=b.radiusM?'落点周围 '+b.radiusM/1000+' km 内的舰船均可能被波及。':''
    hint='公共储罐供弹。基础齐射 '+b.band*4+' HP，理论航程 '+(b.velocity*b.durationMS/1e6)+' km。'+guided+'由值守员在建筑内装填。'
    kit=book.articles.filter(m=>m.branch==='guard'&&m.stats?.family===b.family).map(m=>m.id)
  } else if(a.id>=5393&&a.id<=5398){
    headline='建筑高槽 · 驻港火控'
    hint='把匹配弹药存入公共储罐。停靠后点驻港火控，在机架上选弹。'+(a.role==='picket'?'仅大型、超大型建筑可安装。高安禁止上线。':'')+'研习建筑导弹系统可提高伤害。'
    kit=[8331]
    next.push(...book.articles.filter(b=>b.branch==='siegeStock'&&b.stats.family===a.stats.family).map(m=>m.id))
  } else if (a.id >= 5335 && a.id <= 5339) {
    headline = '旧港改建 · 历史限量'
    hint = '在远港设施的「旧港档案」中查看原址和接管记录。取得当地控制权后，由军团执行官在中心港改建。每处限一次，解锚后可回收交易。没有生产配方。'
  } else if (a.id === 5340) {
    headline = '工业制造 · 全服同时限一座'
    hint = '从玩家取得成品，或在已上线巨构船台的设施内下达工业订单。锚定、运营和解锚期间均占用全服名额。'
    kit = [5343, 5405,8404,8405,8418]
  } else if (a.role==='denseGoods') {
    const gas=a.id===7712
    const press=gas?'pressGas':a.id===7710?'pressIce':'pressRock'
    const source=a.name.replace(/^压缩/,'')
    headline=gas?'气云 · 舰载压缩':'矿物 · 工业设施或舰载压缩'
    hint='将'+source+'放入货舱或采矿舱，在「舰载系统 → 采矿与压缩」使用同舰队已开启的压缩机。'+
      (gas?'只可在太空压缩。停靠有提炼服务的建筑后可解压。回收率为 80% 至 95%，确认前会列出损耗。':
       '也可在开放提炼服务的工业建筑内压缩。停靠后可等量拆包。')
    kit=book.articles.filter(x=>x.role===press).map(x=>x.id)
    if(gas)kit.push(7137,7764)
  } else if(a.branch==='drillGlass'){
    headline='港务采购 · 采矿晶体'
    hint='适用于'+a.name.split(' · ')[0]+'。购买后放入随舰货舱。在采矿与压缩页装入辉脉采集器 II 或其衍生型。已有磨损的晶体只能销毁。'
  } else if(a.role==='mandate'){
    headline=a.field?'稀有敌舰、领航舰残骸 · 玩家货源':'港务采购 · 高槽接管链'
    hint=(a.field?'在行动中回收稀有敌舰或领航舰的残骸，也可以购买玩家挂单。':'')+'装配一件，携带锶包合物。锁定零安辖区中枢，连续运转，首轮校准。需正式联盟成员。'
    kit=[7689,5129,6898]
  } else if(a.role==='prismDose'){
    const sky=['电暴','霜雾','星火','暗潮','引力'][a.stats.weather],tier=[0,2,4][a.stats.phaseRank]
    headline='深渊 · '+sky+' T'+tier+' 及以上'
    hint='回收对应环境的主储藏舱。与同尺寸、同频段的普通震波器一起使用，六项参数独立变化。成品按序号签发合同。'
    kit=[7030+a.stats.weather*7+tier]
    next.push(...a.pattern.accepted)
  } else if(a.role==='ringPulse'){
    const source=ringSource(a)
    headline=source[0]
    hint=source[1]
    kit=[7566]
  } else if(a.group==='capital'){
    const fuel=a.stats?.fuelItem
    const matching=fn=>book.articles.filter(fn).map(x=>x.id)
    if(tube(a)){
      headline=guard(a)?'港务采购 · 防卫发射器':'港务采购 · 炸弹发射器'
      hint=dropTip(a)
      kit=[book.courses[guard(a)?285:284].item]
      next.push(...matching(q=>fitsCharge(a,q)))
    }else if(payload(a)){
      headline=guard(a)?'港务采购 · 防卫导弹':'港务采购 · 自由飞行炸弹'
      hint=dropTip(a)
      kit=matching(x=>fitsCharge(x,a))
    }else if(generator(a)){
      headline=fieldOrigin(a)+(a.field?' · 终局战利品':' · 拦截场发生器')
      hint=(a.field?'通关后回收末室的战利品，或向其他玩家收购。':'')+fieldTip(a)
      kit=[book.courses[283].item]
      next.push(...matching(x=>fitsCharge(a,x)))
    }else if(script(a)){
      headline='港务采购 · 可重复使用'
      hint=fieldTip(a)+' 在舰载系统点选发生器，将脚本从随舰货舱装入。'
      kit=matching(x=>fitsCharge(x,a))
    }else if(coil(a)){
      headline='港务采购 · 过洞减质'
      hint=fieldTip(a)
      kit=[book.courses[283].item]
    }else if(a.branch==='sphereRound'){
      headline='港务采购 · 拦截探针'
      hint=probeDescription(a)+' 从随舰货舱装入发射器。'
      kit=matching(x=>fitsCharge(x,a))
    }else if(a.role==='sphereBay'){
      headline='港务采购 · 拦截探针发射器'
      hint='拦截驱逐舰高槽限装 1 件。发射点固定，本舰与友军同样受影响。'
      kit=matching(x=>fitsCharge(a,x))
    }else if(ordnance(a)){
      headline='港务采购 · '+stockTypes[a.role]
      hint='先将补给装入随舰货舱，再在舰载系统选择对应的武器槽位装填。'
      if(crystal(a)) hint+=a.flight.flags.crystalsGetDamaged?' 已磨损的晶体只能继续使用或销毁。':' 这种晶体可以重复使用。'
      kit=matching(x=>fitsCharge(x,a))
    }else if(battery(a)){
      headline='港务采购 · '+chamberTypes[a.role]
      hint='占用一个高槽和一个'+(a.stats.mount===1?'炮塔':'发射器')+'挂点。携带下方列出的适用弹药，在舰载系统中装填。'
      kit=matching(x=>fitsCharge(a,x))
    }else if(a.branch==='orderAmmo'){
      headline='港务采购 · 指挥装药'
      hint='采购并装船后，在对应指挥脉冲的操作页选择装药。每次启动消耗一件。'
      kit=matching(x=>x.branch==='commandHead'&&x.stats.chargeType===a.flight.family)
    }else if(a.branch==='reservoir'){
      headline='港务采购 · 随舰补给'
      hint='采购后将物资装船。可在舰载系统的操作与补给页查看当前技能下的消耗和剩余轮数。'
      next.push(...matching(x=>x.stats?.fuelItem===a.id))
    }else{
      headline='港务采购 · 舰载系统'
      hint='在「舰船整备 → 舰载系统」核对舰型、槽位、电网和技能。离港后才可启动。'
      if(fuel)kit.push(fuel)
      if(a.branch==='commandHead')kit.push(...matching(x=>x.branch==='orderAmmo'&&x.flight.family===a.stats.chargeType))
      if(a.branch==='millHead'){
        hint+=' 先启动同舰工业核心，舰队成员可在作用范围内使用。'
        kit.push(...matching(x=>x.branch==='furnace'&&x.role==='core'&&x.flight.ships.some(h=>a.flight.ships.includes(h))))
      }
    }
  } else if (a.stats?.assay) {
    const clue=['','渊海各类守卫','渊海各类守卫','重型守卫与守望者','C3 及更深处的守望者'][a.stats.assay]
    headline='残骸货物 · '+clue
    hint='靠近至 2.5 km 内即可提取。已打捞的残骸会留下货柜。可在轨道学宫按鉴定价出售，或通过市场交易。'
    kit=[7067,7065]
  } else if (a.role==='reclaimer') {
    if (a.field) headline=a.id===7338?'渊海 · 守望者残骸':'高阶渊海 · C4 至 C6 守望者残骸'
    hint=(a.field?'偶尔在回收物中发现，也可购买玩家挂单。':'停靠后可向港务采购。')+'安装在高槽，锁定渊海残骸后启动。自动重试，技能提高成功率。'
    kit=[6873]
  } else if (a.id === 5348) {
    headline = '港务采购 · 建筑制造'
    hint =
      '内置开采服务。可在低安、零安或渊海的卫星锚地部署，制造时每座消耗一件预装支架。投产前备好启动燃料和熔核气。'
    kit = [7175, 7017, 7083, 7170]
  } else if (a.id === 7175) {
    headline = '港务采购 · 月井残体'
    hint = '每座自动月井预装一件。摧毁时完整掉落，也可直接向港务采购。'
    next.push(5348)
  } else if (a.branch === 'filament') {
    const grade = a.stats.grade,
      name = a.name
        .split(' · ')
        .pop()
        .replace(/深渊引线$/, '')
    if (grade > 0) {
      kit = [a.id - 1]
      headline = '深渊 · ' + name + ' T' + (grade - 1) + ' 或 T' + grade
      hint = '回收相同环境的主储藏舱，有机会取得同级或高一级引线。也能在发明设施制造。'
      if (grade === 1) hint += ' 港务亦有供货。'
    } else hint = '可直接向港务购买。每次进入都要消耗引线，数量与船型有关。'
  } else if (a.branch === 'raw') {
    headline = '行星开采 · ' + (mines.get(a.id) || []).join(' / ')
    hint = '部署匹配的指挥中心，设置开采控制单元和采集头，再向仓储设施建立运输路线。'
    kit = book.articles
      .filter((x) => x.branch === 'center' && mines.get(a.id)?.includes(book.worlds[x.stats.world - 1]))
      .map((x) => x.id)
  } else if (cycle) {
    headline = '行星生产 · ' + factories[a.stats.level]
    hint =
      '每轮 ' +
      cycle.seconds / 60 +
      ' 分钟，产出 ' +
      cycle.units +
      ' 件。' +
      (a.stats.level === 4 ? '高精制造厂仅限温带或荒原行星。' : '通过运输路线送入原料、移出产物。')
  } else if (a.role === 'lunarOre') {
    const packed = a.branch === 'lunarPress'
    headline = 'R' + a.stats.rarity + ' 月矿 · ' + (packed ? '无损压缩' : '卫星矿带')
    hint = packed
      ? '在本星系内有提炼服务的授权建筑压缩。每份 10 m³ 缩至 0.1 m³，保留品相和分选产出。'
      : '在卫星信标建造精炼环厂，启动 6 至 56 天的月岩牵引。碎裂后矿带对外开放，可亲自驾驶矿船采集。'
    kit = packed ? [a.id - 60, 5413] : [5344, 5404, 7170, 7172]
    next.push(...book.lunar[a.stats.composition].map((row) => row[0]))
  } else if (a.branch === 'salts') {
    headline = '卫星矿带 · 月矿分选'
    hint = '原矿和压缩矿均可在站内分选。也可用潮涌月井自动提取。部分低阶材料也会在高阶矿的伴生产物中出现。'
    kit = book.lunar.flatMap((rows, i) => (i % 3 === 0 && rows.some((r) => r[0] === a.id) ? [7195 + i] : []))
    kit.push(5348)
    next.push(7018)
  } else if (a.role === 'annals') {
    headline = '考古 · 遗迹及防卫秘库'
    hint =
      '在学区外破解遗迹或防卫秘库，回收容器后可随舰带往云海之眼的考古馆。每只容器的发现概率为 3% 加难度等级的百分点。'
    kit = [7068, 7071]
  } else if (a.stats?.keys) {
    headline = '云海之眼 · 现场兑换'
    hint = '边卫馆接受密存凭证，考古馆接受旧历星简。选择其一，接近 5 km 内交割。'
    kit = [7164, 7315]
    if (a.branch === 'seal') {
      hint += '将蓝图匣送至开通制造服务的建筑。每匣消耗一次，制造 ' + a.stats.lotSize + ' 件。'
      next.push(a.stats.imprint)
    } else {
      hint += ' 注入后训练。' + researchEffects[a.stats.course - 124]
      next.push(...book.articles.filter((x) => x.stats?.apprentice === a.stats.course).map((x) => x.id))
    }
  } else if (a.stats?.dies) {
    headline = '云海交换所 · 单批制造'
    hint = '每批消耗一件蓝图匣，可在开放制造的工程建筑生产。' + researchEffects[a.stats.apprentice - 124]
    kit = [a.stats.dies, book.courses[a.stats.apprentice].item]
  } else if (a.role === 'archiveKey') {
    headline = '零安温带行星 · 边卫栖舱'
    hint =
      '在运行中的轨道吊港 10 km 内部署栖舱，管理者可提取密存凭证。完成边卫委托能提升发展，满级时额外获得 350 份。'
    kit = [5034, 5035, 6833, 7163]
  } else if (a.id === 7135) {
    headline = '低安与零安 · 虹析裂隙'
    hint = '探针定位相位矿场。裂隙穿过矿体后可采，工业舰连接相位锚可以提高采集效率。推进过半将公开位置。'
    kit = [7067, 7065, 5033]
  } else if (a.id === 7136) {
    headline = '虹析岩 · 无损压缩'
    hint = '选择本星系内已授权并提供提炼服务的设施，在矿物加工页免费压缩。每单位体积从 40 降至 0.4 m³。'
    kit = [7135]
  } else if (a.id === 7137) {
    headline = '深层氖雾 · 分馏'
    hint = '在矿物加工页将采自云海的深层氖雾分馏为天穹气团。每单位得到 25 份。也可从含气月矿分选获得。'
    kit = [7074, 7070, 5348]
  } else if (a.branch === 'crystal') {
    headline = '矿物加工 · 随机或定向提炼'
    hint = '每 100 单位虹析岩或压缩虹析岩独立随机得到一种矿物。先做粗矿反应可指定类型，实际产量会波动。'
    kit = [7135, 7136, a.id + 8]
  } else if (a.branch === 'partial') {
    headline = '复合反应 · 定向提炼'
    hint =
      '在低安、零安或渊海启动复合反应。每批压缩虹析岩 100 单位与天穹气团 ' +
      a.stats.gasBill +
      ' 份，耗时基准 6 分钟。配方随产物退回。'
    kit = [7136, 7137, a.id + 8, 7134]
  } else if (a.branch === 'recipe') {
    headline = '港务采购 · 可复用配方'
    hint = '在复合反应服务下达定向粗矿订单前，先学习复合反应 II。配方随成品退还。'
    kit = [7134]
  } else if (a.field) {
    const route = fieldGuide[a.role]
    if (!route) throw Error('Missing source for ' + a.id)
    ;[headline, hint, kit = []] = route
  }
  if (a.role === 'annals' || a.role === 'archiveKey')
    next.push(...book.articles.filter((v) => v.stats?.keys).map((v) => v.id))
  if (a.id === 7083 || a.id === 7017) next.push(5348)
  if(a.branch==='cloudGas'||a.branch==='salts'||a.branch==='reactant'||a.fabrication?.formula||a.role==='cell') {
    for(const x of book.articles)if(x.fabrication?.inputs?.[a.id]&&!next.includes(x.id))next.push(x.id)
  }
  const record = { headline, hint, kit, next, cycle }
  sourcesByID.set(a.id, record)
  return record
}

// All parents have a greater item ID than their inputs. Visiting in descending
// order joins common inputs before rounding to whole production batches.
export function plantPlan(book, goal, qty, stock = {}) {
  const { turns } = index(book)
  const needed = new Map([[goal, qty]]),
    rows = []
  for (let id = goal; id >= 5000; id--) {
    if (!needed.has(id)) continue
    const target = needed.get(id),
      available = id === goal ? 0 : Math.min(target, stock[id] || 0)
    const lack = target - available
    const r = turns.get(id),
      steps = r ? Math.ceil(lack / r.units) : 0
    const a = book.articles[id - 5000]
    rows.push({
      id,
      target,
      available,
      lack,
      steps,
      level: a.stats.level,
      seconds: steps * (r?.seconds || 0),
      extra: r ? r.units * steps - lack : 0,
    })
    if (!r || !steps) continue
    for (const [k, n] of r.need) needed.set(k, (needed.get(k) || 0) + n * steps)
  }
  return rows
}
import { ripples } from './rippledata.js'
