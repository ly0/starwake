import { coolingBerth, portWarning } from './berthwatch.js'
// The helm may highlight the next interaction. Only a fresh private
// survey from this location can supply gate, lock or timer information.
import { effects, skyCaption } from './fieldnotes.js'
import { icon, escapeHTML as esc } from './icons.js'
import { reachName, reachKind, reachClass, boundaryGap, night, realmOf, isolated, realmName } from './reach.js'
import { localCelestial } from './ephemerides.js'
import { stars } from './galaxy.js'
import { count } from './flightcards.js'

import {range3} from './spatial.js'
import { labModel } from './sortietags.js'
import { operationTracker } from './operationflight.js'
const kiosk=e=>e?.kind==='beacon'&&(e.variant===7316||e.variant===7317)
const tags = {
  billow: '环境',
  pylon: '环境',
  remnant: '回收',
  hole: '通行',
  rail: '轨道',
  archive: '开启',
  cloud: '采集',
  quarry: '矿区',
  fieldProbe: '探针',
  depot: '设施',
  habitat: '设施',
}
export const isPost = (e) => e && (e.kind === 'habitat' || e.kind === 'depot')
export const orbitalVerb = (e) => e?.variant===6833?'吊港':e?.variant===5129?'中枢':(e?.variant===5034||e?.variant===5035)?'栖舱':''
export const nearVerb = (e) => labModel(e)&&e.kind==='beacon'?'厂区':kiosk(e)?'兑换':(isPost(e)&&orbitalVerb(e))||e && tags[e.kind]
export function focalPoint(s) {
  const kind = reachKind(s.scene?.sector.orbit)
  if(kind===21)return s.entities.find(e=>e.kind==='station')
  const selected = s.entities.find((e) => e.id === s.selected && (e.kind === 'archive'||e.kind==='cloud'))
  if (selected) return selected
  if (kind===27 || kind===28) return s.entities.find(e=>e.kind==='archive') || s.entities.find(e=>labModel(e))
  return (
    (kind &&
      s.entities.find(
        (e) =>
          nearVerb(e) &&
          (kind === 12 || kind === 20 || !isPost(e)) &&
          !['pylon', 'billow', 'remnant'].includes(e.kind),
      )) ||
    null
  )
}
export const jobFor = (e) => kiosk(e)?'barterVisit':(isPost(e) ? 'portVisit' : 'fieldVisit')
export const canObserve = (id) => id === 5129 || id === 6833 || (id >= 5332 && id <= 5349)
export const ticketOf = (e) => (isPost(e) && /^yard-[0-9a-f]+$/.test(e.id) ? parseInt(e.id.slice(5), 16) : 0)
export function onSite(s) {
  const { id, orbit: i } = s.scene.sector,
    q = s.survey
  return q?.site === i && q.realm === realmOf(id, i) ? q : null
}
const two = (x) => String(x).padStart(2, '0')
const timer = (t) => (t > 0 ? two(Math.floor(t / 60)) + ':' + two(Math.floor(t % 60)) : '00:00')
const fmt = (g) => (g >= 1 ? g.toFixed(g < 10 ? 2 : 1) + ' km' : Math.round(g * 1000) + ' m')
const space = (x) => Math.max(0, Math.min(100, x))
const lens = ['电暴', '霜雾', '星火', '暗潮', '引力']
const archives = ['data', 'vault', 'relic', 'covert', 'laboratory']
export function situation(s) {
  const { id, orbit: i } = s.scene.sector,
    k = reachKind(i)
  const alert = s.self?.picket
  if (alert) {
    const remote = isolated(i)
    return {
      kind:'shield', op:remote ? 'passages' : 'dock', critical:true,
      title:'ABC'[alert.site] + ' 轨防御台锁定', label:alert.left ? timer(alert.left) : '交火中',
      detail:alert.left ? '即将开火，请立即跃迁离场' : '导弹来袭，请立即撤离',
      hint:remote ? '选择离场航点' : '指令返港', key:remote ? 'M' : '5',
      progress:space(100*(1-alert.left/18)),
    }
  }
  if(k===22){
   const target=s.entities.find(kiosk),gap=s.me&&target?range3(s.me,target):null
   return {title:target?.name||reachName(i),kind:'beacon',op:'barterVisit',label:gap==null?'定位中':fmt(gap),
     detail:gap!=null&&gap<=5?'已进入交割范围　·　核对随舰物资':'靠近至 5 km 内　·　仅限现场兑换',hint:'云海交换所',progress:gap==null?0:space(500/Math.max(5,gap))}
  }
  const pe = s.self?.antenna
  if (pe && !s.self.docked) {
    const n = s.now(),
      left = pe.ready
        ? pe.ready + 120 - n
        : pe.fast > n
          ? pe.fast - n
          : pe.linked > n
            ? pe.linked - n
            : Math.max(0, pe.goal - pe.seconds)
    return {
      kind: 'depot',
      op: 'activePost',
      title: pe.ready
        ? '研究品回收'
        : pe.halt
          ? '清除干扰'
          : pe.fast > n
            ? '本舰固定中'
            : !pe.linked
              ? '分析台待接入'
              : '守卫信号源',
      label: pe.halt ? '第 ' + pe.wave + ' / ' + pe.waves + ' 波' : !pe.linked ? '接入' : timer(left),
      detail: pe.ready
        ? '独占倒计时 · 靠近至 2,500 m'
        : pe.fast > n
          ? '跃迁、光隐和系留暂不可用'
          : pe.halt
            ? '敌群存在，计时已暂停'
            : pe.linked
              ? '有效计时 ' + timer(pe.seconds) + ' / ' + timer(pe.goal)
              : '请停稳并接近至 2,500 m',
      progress: pe.goal ? space((100 * pe.seconds) / pe.goal) : 0,
      critical: !!pe.halt,
      hint: '设施总览',
    }
  }
  if (s.self?.slingMS > 0 && !s.self.docked)
    return {
      kind: 'depot',
      op: 'portVisit',
      title: '折跃转接',
      label: (s.self.slingMS / 1000).toFixed(1) + ' 秒',
      detail: '舰首已锁定　·　前移 100 km',
      hint: '设施管理',
      progress: 100 - s.self.slingMS / 120,
    }
  const light = s.self?.prismBeacon
  if (!k && !s.self.docked && light?.closes > s.now()) {
    const end = light.closes - s.now()
    return {
      kind: 'quarry',
      title: '虹析裂隙',
      op: 'listenSea',
      hint: '追踪公开信标',
      label: light.code,
      detail: '第 ' + light.stage + ' / 4 阶段　·　剩余 ' + Math.ceil(end / 60) + ' 分钟',
      progress: space((100 * end) / (20 * 3600)),
    }
  }
  if (!k || !s.me || s.self.docked) return null
  if (k === 23 && s.features?.operations) return operationTracker(s)
  const e = focalPoint(s)
  const q = onSite(s),
    room = q?.room,
    h = q?.hole
  const g = Math.hypot(s.me.x, s.me.y, s.me.z || 0)
  const gap = fmt(e?.distance ?? g)
  const profile = {
    kind: e?.kind || 'scan',
    op: 'fieldVisit',
    title: reachName(i),
    detail: '正在同步现场信号',
    hint: '现场详情',
    label: gap,
    progress: 0,
  }
  if(k===21)return {...profile,title:e?.name||reachName(i),label:gap,detail:'沉舟海 · 独立市场与克隆服务',op:'dock',hint:'停靠',progress:100}
  if (k === 18 && s.self?.crystal?.first) {
    const c = s.self.crystal,
      t = s.now(),
      charged = c.stable > t,
      growing = c.charging > t
    return {
      ...profile,
      kind: 'quarry',
      title: '虹析岩 · ' + c.stage + ' / 4',
      hint: '矿场与相位锚',
      label: !c.stock ? '已采空' : charged ? '100%' : '10%',
      detail: !c.stock
        ? c.stage === 4
          ? '裂隙即将消散'
          : '下一片矿体 · ' + Math.ceil((c.edge - t) / 60) + ' 分钟'
        : charged
          ? '相位稳定　' + timer(c.stable - t)
          : growing
            ? '相位锚充能中　' + timer(c.charging - t)
            : '供能 ' + c.power + ' / 100　·　' + c.stock.toLocaleString('en-US') + ' 份',
      progress: space(
        !c.stock ? 0 : charged ? (c.stable - t) / 3 : growing ? 100 * (1 - (c.charging - t) / 60) : c.power,
      ),
      extra: c.linked ? '供能链路已接通　·　保持在 5 km 内' : '',
    }
  }
  if (k === 12 || k === 20) {
    const m = s.self?.selene
    if (m) {
      const now = s.now(),
        pending = m.due > 0,
        done = pending && m.due <= (m.pause || now)
      const left = pending ? (done ? m.auto : m.due) - (m.pause || now) : m.close - now
      return {
        ...profile,
        title: pending
          ? m.pause
            ? '牵引暂停'
            : done
              ? '月岩就绪'
              : '月岩牵引'
          : m.blue
            ? '蓝闪矿带'
            : '卫星矿带',
        label: left >= 3600 ? Math.floor(left / 3600) + ' 小时' : timer(Math.max(0, left)),
        detail: pending
          ? m.pause
            ? '查验设施供能和防护'
            : done
              ? '距离自动碎裂'
              : '采集环厂　·　' + m.units.toLocaleString('en-US') + ' 份'
          : '剩余 ' +
            s.entities.filter((e) => e.id.includes('-moonrock-')).length +
            ' 处矿脉　·　Shift + M 采集',
        op: 'portVisit',
        hint: '设施管理',
        progress: space(
          100 *
            (1 - left / Math.max(1, pending ? (done ? m.auto - m.due : m.due - m.start) : m.close - m.open)),
        ),
      }
    }
    return {
      ...profile,
      title: e?.name || '远港',
      label: e ? gap : '',
      detail: e?.badge || '查看本地设施',
      op: 'portVisit',
      hint: '设施管理',
      progress: e ? 100 : 0,
    }
  }
  if (k === 29) {
    const body = localCelestial(s.scene.sector)
    const title = body ? realmName(stars[id], i) + ' ' + body.code : '临空轨道'
    const orbit = { ...profile, kind: 'planet', title, label: body?.kind || '', key: 'Shift + L', progress: 100 }
    if (!body || body.sun)
      return { ...orbit, detail: '从本舰观察天体与轨道', op: 'planetDesk', hint: '临空导航' }
    const log = s.self.footprint?.way === i ? s.self.footprint : null
    const height = Math.round(body.height).toLocaleString('en-US') + ' km'
    const recorded = count(log?.seen), pending = recorded - count(log?.handed)
    const note = log
      ? [log.visits && '着陆 ' + log.visits + ' 次', recorded && '考察 ' + recorded + ' 项', recorded && (pending ? '待交接 ' + pending + ' 项' : '已交接')].filter(Boolean).join(' · ')
      : body.solid ? '引导进近 · 净空确认后按 F 着陆' : '无连续固体地表 · 可采集轨道信号'
    return {
      ...orbit, detail: '临空导航 · 航标高度 ' + height, extra: note,
      op: 'landingDesk', hint: body.solid ? '登陆与轨道考察' : '轨道考察',
    }
  }
  if (k === 15 || k === 14) {
    return {
      ...profile,
      title: k === 15 ? '行星 ' + reachName(i) : '私人航标',
      label: night(i) ? 'C' + reachClass(id, i) : '',
      detail: night(i) ? '使用探针定位出口' : '扫描本地信号',
      op: night(i) ? 'passages' : 'listenSea',
      hint: night(i) ? '虫洞航图' : '探针扫描',
      progress: 100,
    }
  }
  if (!q) return profile
  if (h) {
    const blocked = h.lock > s.now(),
      heavy = h.ship > h.size,
      far = g > 5.01 || (g > 4.99 && !(h.inRange ?? g<=5))
    return {
      ...profile,
      title: h.code + ' · ' + h.to,
      detail: coolingBerth(s) ? portWarning(s) :
        s.self.optics?.device ? '返跳前请先解除光隐' : heavy
        ? '整舰质量超过通道上限'
        : blocked
          ? '同向极化　' + timer(h.lock - s.now())
          : far
            ? '接近至 5 km 内'
            : h.return
              ? '可通行 · 请保存返程航标'
              : '可通行 · 检查返航条件',
      hint: '通道信息',
      critical: heavy || blocked,
      progress: space(500 / Math.max(5, g)),
    }
  }
  if (!room) {
    return { ...profile, op: 'listenSea', detail: '信号已消散或变更', label: '', hint: '探针扫描' }
  }
  const r = room,
    abyss = r.kind === 'abyss',
    edge = abyss ? boundaryGap(r, s.me) : 0
  const seconds = r.until - s.now()
  const hostiles = s.entities.filter((e) => ['raider', 'pirate', 'warden'].includes(e.kind) && e.hp).length
  const next = abyss || (r.kind === 'deadspace' && r.stage < r.rooms)
  const goal = abyss ? 5 : 100
  const active = r.collectors?.find(c=>c.target)
  const gasNode = r.clouds?.find(c=>c.object&&c.object===active?.target) ||
    r.clouds?.find(c=>c.object&&c.object===s.selected) || r.clouds?.find(c=>c.units)
  const pin = r.vaults?.find((x) => x.id === e?.id) || r.vaults?.[0]
  profile.detail = !r.open
    ? hostiles
      ? '清除警戒群　剩 ' + hostiles + ' 艘'
      : '正在侦测警戒群'
    : next && g > goal
      ? '接近至 ' + goal + ' km 内'
      : abyss && r.stage === 3
        ? '激活返航门'
        : next
          ? '可进入下一层'
          : r.kind === 'gas'
            ? r.drift
              ? '采集周期　' + r.drift + ' 秒'
              : r.clouds?.length&&!gasNode
                ? '气云已采尽'
              : (gasNode?.gap ?? g) > 1.5
                ? '接近气云至 1.5 km 内'
                : !(gasNode?.locked ?? r.locked)
                  ? '锁定气云'
                  : '启动气云采集器'
            : r.kind === 'ore'
              ? '选择矿脉进行开采'
              : pin
                ? r.decode
                  ? '继续解码'
                  : pin.open
                    ? pin.gap > 2.5
                      ? '接近至 2.5 km 内'
                      : '提取物资'
                    : !r.linkKm
                      ? '需要分析仪'
                      : pin.gap > r.linkKm
                        ? '接近至 ' + r.linkKm + ' km 内'
                        : !pin.locked
                          ? '锁定密封节点'
                          : '开启解码器'
                : r.spoils
                  ? g > 5
                    ? '接近至 5 km 内领取物资'
                    : '领取物资'
                  : '此处作业已结束'
  profile.progress = abyss ? space(seconds / 12) : r.open ? 100 : 0
  profile.hint = next ? '门禁与物资' : archives.includes(r.kind) ? '解码终端' : '现场信息'
  profile.title = abyss
    ? lens[r.weather] + '　' + r.stage + ' / 3 层'
    : r.stage && r.kind === 'deadspace'
      ? '第 ' + r.stage + ' / ' + r.rooms + ' 层'
      : r.title
  if (gasNode) {
    const e=s.entities.find(q=>q.id===gasNode.object)
    profile.title=e?.name || r.title
    profile.label=fmt(gasNode.gap)
    profile.extra=gasNode.flash?'闪燃范围 '+gasNode.radius+' km':gasNode.units.toLocaleString('zh-CN')+' 份可采'
    profile.progress=space(100*gasNode.units/gasNode.initial)
    profile.critical=!!gasNode.flash
  } else if (abyss) {
    profile.label = timer(seconds)
    profile.critical = seconds <= 180 || edge <= 8
    const main = r.boxes?.find((v) => v.node === 0)
    if (main && !main.taken && r.open)
      profile.detail = main.hp ? '开启储藏舱或离开' : main.gap > 2.5 ? '接近储藏舱残体' : '可回收物资'
    profile.extra = edge <= 0 ? '越界受损！立即返回' : '边界余量 ' + fmt(edge)
    profile.active = (r.local || [])
      .filter((x) => x.inside)
      .map((x) => x.name)
      .join(' · ')
    if (edge <= 8) profile.detail = '立即接近转接门'
  } else if (r.flare) {
    const m = r.flare
    profile.label = m.deadline ? timer(m.deadline - s.now()) : m.seals + ' / 4'
    profile.critical = true
    profile.extra = m.deadline
      ? m.deadline > s.now()
        ? '自毁倒计时 · 离开各舱 10 km'
        : '研究舱已坍缩'
      : '单次机会 · 坍缩范围 10 km'
    profile.active = m.pin ? '跳跃受阻 · 远离牵引哨 24 km' : ''
    if (m.deadline) profile.progress = space((100 * (m.deadline - s.now())) / 30)
  } else if (r.stage && r.kind === 'deadspace') profile.extra = r.title
  const raid = s.scene.rift
  if(r.reef && !r.open && raid?.waves){
    const w = raid.wave || 0, ready = raid.next > 0
    profile.label = '第 ' + Math.max(1,w) + ' / ' + raid.waves + ' 波'
    profile.detail = ready ? (w ? '增援抵达　':'警戒群抵达　') + (raid.next/5).toFixed(1)+' 秒' : '区域警戒　剩 ' + raid.remaining + ' 艘'
    profile.extra = w>=4 ? '最后的守卫 · 清理后接入数据舱' : r.objective
    profile.progress=space(100*(w-(ready?0:raid.remaining/Math.max(1,raid.size)))/raid.waves)
  }
  if (r.caution) profile.extra = '警戒群可能随时抵达 · 请备好返程航标'
  if (r.open && r.access) {
    profile.extra = r.access.burns ? '激活消耗 1 枚通行码' : '通行码仅查验'
    if (!r.access.held)
      profile.detail = r.access.source
        ? g > 5
          ? '接近至 5 km 内领取通行码'
          : '拾取监察通行码'
        : '需要监察通行码'
  }
  return profile
}

export function watchField(s, update) {
  const el = document.getElementById('deep-card')
  if (!s.scene || !el || !s.features?.workshop || s.descent?.active()) return
  const i = s.scene.sector.orbit,
    k = reachKind(i)
  if (
    (!k && !s.self?.slingMS && !s.self?.antenna && !(s.self?.prismBeacon?.closes > s.now())) ||
    !s.me ||
    s.self.docked
  ) {
    if (!el.hidden) {
      el.hidden = true
      el.replaceChildren()
      el._template = null
    }
    return
  }
  if (k && ![12, 14, 15, 21, 22, 23, 29].includes(k)) {
    const t = performance.now()
    const key = s.scene.sector.id + '/' + i
    const panel = document.getElementById('dialog')
    const framed = panel?.open && ['signal', 'shoals'].includes(panel.dataset.tab)
    if (!framed && (el.dataset.stamp !== key || t - (s.fieldTime || 0) > (onSite(s) ? 2300 : 720))) {
      s.fieldTime = t
      s.request('survey')
    }
    el.dataset.stamp = key
  }
  const p = situation(s)
  if (!p) return
  el.hidden = false
  const family = night(i) && k !== 11 ? s.scene.sector.family : null
  const companion = family?.effect
    ? `<button class="dg-stellar" type="button" data-act="seeSun" title="${esc(skyCaption(family))}　·　观察伴星"><span>${icon('billow', 14)}${esc(effects[family.effect].split(' · ')[0])}<strong>${family.magnitude}%</strong>${icon('focus', 13)}</span></button>`
    : ''
  el.classList.toggle('hazard', !!p.critical)
  el.dataset.scene = k === 11 ? 'abyss' : night(i) ? 'sea' : 'field'
  update(
    el,
    `<button type="button" data-act="${p.op}" ${p.op === 'dock' ? '' : 'aria-haspopup="dialog"'}>
  <span>${icon(p.kind, 17)}<b>${esc(p.title)}</b><strong>${esc(p.label)}</strong></span>
  <div class="dg-progress"><i style="width:${p.progress.toFixed(1)}%"></i></div>
  <span class="dg-step">${esc(p.detail)}</span>
  ${p.extra ? `<span class="dg-note">${esc(p.extra)}</span>` : ''}
  ${p.active ? `<span class="dg-wind">${icon('billow', 13)}${esc(p.active)}</span>` : ''}
  <span class="dg-open">${esc(p.hint)}<em>${p.key ?? (p.op==='barterVisit'?'A':p.op === 'passages' ? 'M' : p.op === 'portVisit' ? 'Shift + O' : 'Shift + X')}</em>${icon('right', 14)}</span>
 </button>${companion}`,
  )
}

export function distantStrip(s, write, labels, buttons, root, velocity) {
  const { id, orbit: i, name } = s.scene.sector
  if (!isolated(i)) return
  const p = situation(s)
  if (!p) return
  const k = reachKind(i),
    abyss = k === 11
  const grade = s.scene.sector.security.toFixed(1)
  const gap = onSite(s)?.hole
  const text = {
    sky: abyss ? '深渊空间' : '虫洞空间　/　C' + reachClass(id, i),
    star: abyss ? '第 ' + ((i & 7) + 1) + ' 层' : name,
    grade,
    status: p.extra || '本地航行',
    clock: velocity,
    leftSite: '当前航区',
    left: reachName(i),
    leftRange: abyss ? '中心 ' + fmt(Math.hypot(s.me.x, s.me.y, s.me.z || 0)) : p.label,
    sub: abyss ? '共享时限' : '现场信息',
    main: abyss ? p.label : p.title,
    right: p.detail,
    rightSite: p.hint,
    rightRange: gap ? gap.mass : abyss ? '边界 65 km' : 'Shift + X',
  }
  for (const [field, value] of Object.entries(text)) write(field, value || '')
  labels.grade.style.color = '#ff9785'
  labels.grade.title = '本地安全等级 ' + grade
  labels.grade.setAttribute('aria-label', labels.grade.title)
  labels.left.dataset.kind = labels.right.dataset.kind = 'site'
  labels.rightRange.style.color = p.critical ? '#ff8a69' : ''
  root.dataset.phase = 'local'
  root.style.setProperty('--fraction', p.progress / 100)
  if (buttons.firstElementChild?.dataset.act !== p.op || buttons.firstElementChild.textContent !== p.hint) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.act = p.op
    b.textContent = p.hint
    buttons.replaceChildren(b)
  }
}
