import { coolingBerth } from './berthwatch.js'
// A hold is a preview. Retain only a grid address and target identity,
// never a row index or a live selection that can change during a drag.
import { fieldSubject } from './fieldmenu.js'
import { missionTarget } from './designation.js'
import { targetTag } from './sortietags.js'
import { slipAnchor } from './ui.js'
import { dist, kinds } from './icons.js'
import { flightCommand, rim } from './spatial.js'
import { ruinOrder, slipBlock, maxArrivalKM, gateReadout } from './flightbounds.js'
import { orbitOf, foldCost, needsCharge, bearingName, underway } from './astrometry.js'
import { stars, stationName } from './galaxy.js'
import { finalApproach } from './approachplan.js'
import { standbySeconds } from './standby.js'
import { circleStats, selectedPower } from './governor.js'
import { topSpeed } from './propulsion.js'
import { wingPace, circleBudget } from './wingpace.js'
import { citadel, dockIssue, dockLabel, berthHint } from './citadel.js'
import { ruinNumber } from './berthspec.js'
import { ticketOf } from './deepguide.js'

const option = (op, label, glyph, detail, reason = '', range = null) => ({
  op,
  label,
  glyph,
  detail,
  reason,
  range,
})
const range = (min, max, initial) => ({
  min,
  max,
  initial: Math.min(max, Math.max(min, Math.round(initial))),
})
const unavailable = (why) => option('none', '不可用', 'close', '', why)
const extra = option('more', '更多', 'plus', '打开目标的完整操作菜单')

// Preset radii are edge gaps at gates, whereas the flight integrator
// goes around the centre. Match the dressing-room orbit calculator.
export function rosePrediction(s, entry, order, km) {
  if (order.reason) return order.reason
  if (!order.range) return order.detail
  if (order.op === 'nearGate' || order.op === 'slip') {
    const gate = entry.remote ? entry.remote.to : entry.local.kind === 'gate'
    const port = entry.remote ? entry.remote.way[5] : entry.local.kind === 'station'
    if (gate) {
      const left = km - 2.5
      return left <= 0 ? '停在门区 · 不会过门' : '距通行区 ' + left.toFixed(1) + ' km · 不过门'
    }
    if (port && km === 0) return '引航分配落点 · 不停靠'
    if (port) return km <= 1 ? '停在信标旁 · 不停靠' : '距停靠区 ' + (km - 1) + ' km · 不停靠'
    return '沿当前航线停在目标外侧'
  }
  const e = entry.local
  if (order.op === 'hold') {
    const delta = e.distance - km
    return Math.abs(delta) < 0.02
      ? '位于指定距离'
      : '当前需' + (delta > 0 ? '接近 ' : '拉开 ') + dist(Math.abs(delta))
  }
  const drive = s.brief?.stats?.drive
  if (!drive) return order.detail
  const moving = wingPace(s, e, km)
  const hot = s.self.boost > 0
  const budget = circleBudget(moving, (topSpeed(s) * selectedPower(s.self, 100)) / 100)
  if (!(budget > 0)) return '当前推力不足以跟上目标'
  const data = circleStats(drive, budget, km + rim(e), hot)
  return (
    (hot ? '加力' : '') +
    (moving ? '相对约 ' : '约 ') +
    Math.round(data.speed) +
    ' m/s · ' +
    (data.period < 100 ? data.period.toFixed(1) : Math.round(data.period)) +
    ' s/圈'
  )
}

// A press on a protected core is always a selection, even if the final
// relay falls during the gesture. No targeting or firing on service ships,
// players or legally ambiguous contacts follows from this option.
function fieldOrder(s, e, sensor, primaryGroup) {
  const state = fieldSubject(s, e.id)
  if (!state) return
  const { q, m, law, scope, guard } = state
  const main = s.primaryTarget?.() || ''
  const weapon = primaryGroup?.()
  const stopping = main === e.id
  if (!stopping && guard) {
    const choices = guard.prerequisites.filter((p) =>
      s.entities.some((x) => x.id === p.id && !x.docked && x.action !== 'cross'),
    )
    const next = choices.find((p) => p.id === s.selected) || choices[0]
    if (!next) return option('opWatch', '防护中', 'battle', guard.reason)
    const name = s.entities
      .find((x) => x.id === next.id)
      .name.split(' · ')
      .at(-1)
    const relay = q.rule === 'hack'
    return {
      ...option(
        'fieldStep',
        relay ? '看发射器' : '看节点',
        'supplyGrid',
        '只选中 ' + name + ' · ' + guard.short,
      ),
      step: next.id,
      stamp: JSON.stringify([scope, next.id, next.role]),
    }
  }
  if (!stopping && (law.blocked || m.act !== 'attack' || !missionTarget(s, e.id))) return
  if (!weapon) return option('opWatch', '行动', 'battle', '查看现场目标和可用操作')
  const mode = stopping ? 'fieldCease' : main ? 'fieldShift' : 'fieldStart'
  const label = stopping ? '主组停火' : main ? '主组转火' : '主组攻击'
  const scan = !sensor
    ? '先锁定'
    : sensor.waiting
      ? '等待进入射程'
      : sensor.left
        ? '锁定中 ' + (sensor.left / 5).toFixed(1) + ' s'
        : '已锁定'
  const status = stopping
    ? '仅停止该组 · 保留锁定'
    : scan +
      (q.rule === 'hack' && m.role === 'core'
        ? ' · 窗口 ' + q.window + ' s'
        : main
          ? ' · 替换原目标'
          : ' · 自动交战')
  return {
    ...option(mode, label, stopping ? 'cease' : 'salvo', weapon.key + ' · ' + status),
    stamp: JSON.stringify([scope, mode, main, weapon.stamp]),
  }
}

function primary(s, e) {
  if (s.scene.rift?.objective && targetTag(e))
    return option('opWatch', '行动', 'battle', '查看现场目标和可用操作')
  if (s.scene.rescue?.id === e.id) return option('rescueDesk', '搜救', 'fleet', '检查舱门与交接距离')
  if (s.scene.convoy?.id === e.id) return option('escort', '护航', 'fleet', '加入护航编队')
  switch (e.kind) {
    case 'habitat': {
      const site = citadel(s, ticketOf(e))
      if (site) {
        const label = dockLabel(s, site, e)
        return option('citadelDock', label, 'dock', label === '停靠' ? '接近泊位并申请停靠' : berthHint(label), dockIssue(s, site))
      }
      return option('portVisit', '设施', 'habitat', '查看设施')
    }
    case 'station':
      return option('dock', '停靠', 'dock', '接近停靠信标并入港')
    case 'gate':
      return option(
        'useGate',
        '过门',
        'gate',
        '前往 ' +
          (stars[e.variant - 1]?.name || '另一星系') +
          ' · ' +
          (gateReadout(e, coolingBerth(s))?.next || '接近后过门'),
      )
    case 'asteroid':
      return option(
        'mine',
        '采矿',
        'mine',
        '接近矿脉并持续采集',
        e.hp <= 0 ? '矿脉已枯竭' : s.brief?.stats?.equipment?.miners === 0 ? '未装配可用采矿器' : '',
      )
    case 'flotsam':return option('salvage','取货','flotsam','检查漂浮货柜与归属')
    case 'wreck':
      if (ruinNumber(e)) {
        const order = ruinOrder(s.self, e)
        return option('salvage', order.label, 'cargo', order.detail || order.why, order.why)
      }
      if(e.livery&4)return option('salvage','回收','wreck','检查货物与高槽打捞器')
      return option('salvage', '打捞', 'wreck', '接近并打捞残骸')
    case 'echo':
      return option('recover', '解码', 'echo', '接近并解码遗迹')
    case 'landmark':
      if (e.variant !== 1) return option('orbits', '轨道图', 'planet', '在星图中查看所在航区')
      return option('sample', '校准', 'scan', '校准轨道天梯')
    case 'siphon':
      return option('sample', '采样', 'siphon', '前往浮标采样')
    case 'relay':
      return option('guild', '领地', 'guild', '查看领地中继')
    case 'breach':
      return option('scan', '裂隙', 'breach', '查看裂隙难度')
    case 'ferry':
      return option('returnHome', '返港', 'dock', '折航返回中心港并停靠')
    case 'player':
      return option('inspect', '档案', 'player', '查看飞行员档案')
    case 'beacon':
      return option('distance', '机动', 'tune', '查看机动参数和试算')
    default:
      return option('parallel', '并航', 'ruler', '查看两舰的相对运动')
  }
}

function localOrders(s, e, targets, view, primaryGroup) {
  const supported = slipAnchor(e)
  const noSlip = supported ? slipBlock(e, s.self.energy, orbitOf(s)) : '请选固定航标或矿脉'
  const sensor = targets.track(e.id)
  const lock = sensor ? (sensor.left || sensor.waiting ? '取消锁定' : '解锁') : '锁定'
  const config = s.brief?.stats?.receiver
  const offset = e.kind === 'gate' && e.rimM ? '距门缘 ' : ''
  const slip = s.features?.rangeSlip ? range(2, maxArrivalKM, s.slipRange || 2) : null
  return {
    name: e.name,
    local: e,
    field: !!(s.fireControl?.inOperation() && s.scene.rift.objective.marks?.some(m=>m.id===e.id)),
    place: targetTag(e) || kinds[e.kind] || '本地目标',
    distance: offset + dist(e.distance),
    choices: [
      fieldOrder(s, e, sensor, primaryGroup) || primary(s, e),
      option('approach', '接近', 'approach', '常规推进 · 靠近至 1 km'),
      extra,
      option('orbit', '环绕', 'orbit', offset + '环绕距离', '', range(1, 24, s.orbit)),
      option(
        sensor ? 'unlock' : 'lock',
        lock,
        'target',
        sensor ? targets.label(e.id) : config ? '锁定距离 ' + config.range + ' km' : '请求建立锁定',
        s.features?.targeting ? '' : '当前服务不支持目标锁定',
      ),
      option('hold', '保持', 'hold', '保持指定距离', '', range(1, 24, s.hold)),
      option('focusTarget', '查看', 'focus', '将视角移至目标', view.available ? '' : '此设备只支持战术视图'),
      option('slip', '滑跃', 'slip', '滑跃至 2 km · 不会过门', noSlip, slip),
    ],
  }
}

function remoteOrders(s, item, directory) {
  if (item.site) {
    const site = item.site
    return {
      name: site.name, remote: item, place: item.extra, distance: item.distance,
      choices: [
        option('depart', '停靠', 'dock', '折航至城塞并申请停靠', dockIssue(s, site)),
        option('citadelVisit', '设施', 'habitat', '查看服务及访问权限'),
        extra,
        site.owner ? option('citadelRename', '改名', 'tune', '打开城塞管理') : unavailable('需要城塞管理权限'),
        unavailable('抵达后可锁定'),
        unavailable('抵达后可保持距离'),
        unavailable('抵达后可查看'),
        option('warp', '折航', 'slip', '只到城塞外，不停靠'),
      ],
    }
  }
  const { system, i, to, way, here } = item
  const gate = !!to
  const port = !gate && !!way[5]
  const stop = directory.lastWaypoint(item)
  const name = gate ? '星门 · ' + to.name : port ? stationName(system, i) : bearingName(s, i)
  const map = option('ephemeris', '轨道图', 'planet', '查看目的地的轨道与距离')
  const focus = option('locateSky', '对准', 'focus', '将镜头对准航点')
  const energy = option('energy', '电容', 'energy', '查看航线所需电量')
  if (here)
    return {
      name,
      remote: item,
      place: '当前航区',
      distance: '本地',
      choices: [
        i > 0 && i < 5
          ? option('survey', '作业', item.glyph, '选择本地作业设施')
          : option('scan', '探测', 'scan', '查看本地信号'),
        unavailable('已在当前航区'),
        extra,
        option('nearby', '星座图', 'map', '在星图中查看周边星系'),
        unavailable('在本地总览中选择具体目标'),
        option('plot', '规划', 'flag', '规划星际航线'),
        map,
        unavailable('已在当前航区'),
      ],
    }
  const plan = (gate || port) && finalApproach(system, i, s.id, s.catalog, orbitOf(s))
  const km = plan
    ? range(port ? 0 : plan.min, plan.max, (s.features?.rangeSlip && s.slipRange) || (gate ? 2 : 0))
    : null
  const charge = needsCharge(s, i) ? '等待电容恢复至 ' + foldCost(s, i) + ' 点' : ''
  const exit = stop ? '到终点' : gate ? '过门' : port ? '停靠' : '折航'
  const jump = stop
    ? '按已规划的终点停船'
    : gate
      ? '折航并过门 · 安等 ' + to.security.toFixed(1)
      : port
        ? '折航并停靠空间站'
        : '折航至所在航区'
  const flight = standbySeconds(s, i, item.seconds).toFixed(1) + ' s · 电容 ' + foldCost(s, i)
  return {
    name,
    remote: item,
    place: gate ? '星门' : port ? '空间站' : '远距航点',
    distance: item.distance,
    choices: [
      option('depart', exit, stop ? 'flag' : gate ? 'gate' : port ? 'dock' : 'send', jump, charge),
      option('standby', '定向', 'location', '向航点加速 · 暂不起航'),
      extra,
      option('course', '航程', 'orbit', '预览航程 · ' + flight),
      energy,
      plan
        ? option('landing', '落点', 'tune', '指定落距与进入方向')
        : option('longwave', '测向', 'radar', '测量航点方向'),
      map,
      plan ? option('nearGate', '折航', 'slip', flight, charge, km) : focus,
    ],
  }
}

export function roseOrders(s, { primaryGroup, targets, directory, view, select, act, send, route, toast }) {
  function at(ref) {
    if (!s.me || !s.scene || !s.self || s.self.docked || underway(s) || !s.catalog) return
    if (
      ref &&
      (ref.system !== s.scene.sector.id ||
        ref.from !== orbitOf(s) ||
        ref.me !== s.id ||
        ref.hull !== s.self.class)
    )
      return
    const site = ref?.local ? null : directory.preview(ref?.data)
    if (!ref?.local && ref?.data && !site) return
    const id = ref?.local || (site ? site.here && site.target?.id : !ref?.key && s.selected)
    if (id) {
      const e = s.entities.find((a) => a.id === id && a.action !== 'cross' && !a.docked && a.id !== s.id)
      if (e && (!ref?.kind || e.kind === ref.kind)) {
        const entry = localOrders(s, e, targets, view, primaryGroup)
        // Capture at pointer-down, before the delay to open. Scanning
        // progress can change, but a press cannot acquire a new meaning.
        if (ref && Object.hasOwn(ref, 'field') && ref.field !== entry.choices[0].stamp)
          entry.choices[0] = option('fieldChanged', '已变化', 'battle', '', '现场有变化，请重新打开轮盘')
        return entry
      }
    }
    if (site && site.system === s.scene.sector.id) {
      const key = [site.system, site.i, site.exit ?? '-', site.here].join('/') + (site.site ? '/' + site.site.id : '')
      if (!ref?.key || ref.key === key) return { ...remoteOrders(s, site, directory), key }
    }
  }
  function begin(source) {
    const ref = {
      local: source?.id,
      preserve: !!source?.preserve,
      data: source?.data,
      key: source?.data ? null : undefined,
      system: s.scene?.sector.id,
      from: orbitOf(s),
      me: s.id,
      hull: s.self?.class,
    }
    const entry = at(ref)
    if (!entry) return
    if (entry.local) {
      ref.data = null
      ref.local = entry.local.id
      ref.field = entry.choices[0].stamp
      ref.kind = entry.local.kind
    }
    ref.key = entry.key
    return { ref, entry }
  }
  // A release must mean what the pilot last saw. In particular, losing
  // a lock while dragging "unlock" must not request a fresh lock.
  function commit(intent, point) {
    const { ref, slot, op, km } = intent
    const current = at(ref)
    const order = current?.choices[slot]
    if (!order || order.op !== op) return toast('目标或操作已变化，未执行', false)
    if (order.reason) return toast(order.reason, false)
    if (order.range && (!Number.isInteger(km) || km < order.range.min || km > order.range.max))
      return toast('当前航点不支持该距离', false)
    if (current.remote) {
      if (ref.data) directory.process(ref.data)
      if (directory.preview()?.i !== current.remote.i) return toast('航点已变化，未执行', false)
      if (op === 'more') return directory.popup(point)
      return directory.action(op, km)
    }
    const id = current.local.id
    if (op === 'more') return targets.popup(id, point, ref.preserve)
    if (op === 'fieldStep') return select(order.step, true)
    select(id, ref.preserve)
    if (s.selected !== id) return
    if (op === 'lock' || op === 'unlock') return targets.pin(id, op === 'unlock')
    if (op === 'fieldStart' || op === 'fieldShift' || op === 'fieldCease') return act('attack')
    if (order.range) {
      const data = op === 'slip' ? { rangeKm: km } : { value: km }
      route.interrupt()
      return send(op, flightCommand(s.scene.sector, { target: id, ...data }))
    }
    return act(op)
  }
  return { begin, at, commit }
}
