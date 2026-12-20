import { fieldSettings } from './fieldguard.js'
import { factorOf, specialty, nativeStrength } from './traitmath.js'
import { battery, instrumentUse } from './gunstock.js'
import { frameCapacity } from './plating.js'
import { chargeAt } from './powercell.js'
// Predict locally so scrolling, trial fits and cancelled changes never
// issue flight or purchase commands. The server recomputes every total.
import {
  carried,
  carriedAt,
  onlineBypass,
  onlineStabilizer,
  usableBand,
  currentFrame,
  labelOf,
  idOf,
  off,
  headOf,
  partNo,
  rackOf,
  incompatibility,
} from './fitdata.js'
import { foundation } from './coredata.js'
import { thresholdTime } from './propulsion.js'
import { roman } from './ui.js'
const round = (x) => Math.floor(x + 0.500000001)
const adjust = (x, m) => Math.max(1, round(x * m))
const neural = (s, k, dir = 1) => Math.max(0.1, 1 + dir * (s.brief?.mind?.[k] || 0) * 0.01)
const two = (x) => Math.floor(x * 100 + 0.500001) / 100
export const fmt = (x, d = 2) => Number(x).toLocaleString('en-US', { maximumFractionDigits: d })
export const partial = (id, index) => Math.exp(-((index / 2.67) ** 2))
export const spend = (g, r) => ({
  cpu: two(g.cpu * (g.mount && g.active === 'emitter' ? 1 - 0.05 * (r[18] || 0) : 1)),
  pg: two(
    g.pg *
      (g.shieldExt
        ? 1 - 0.05 * (r[16] || 0)
        : g.mount && g.active === 'emitter'
          ? 1 - 0.02 * (r[19] || 0)
          : 1),
  ),
})
export function missing(s, g, r = s.brief.career.ranks) {
  const n = g.requires
  return n && (r[n[0]] || 0) < n[1] ? s.catalog.skills[n[0]].name + ' ' + roman[n[1]] : ''
}
export function enabled(s, v, i) {
  const id = v.slots[i]
  if (!id || off(id)) return false
  const g = s.catalog.hardware[id]
  if (!g.active) return false
  if (g.active === 'emitter') return true
  if (g.active === 'boost') return id === 19 || !v.slots.includes(19)
  return true
}
export function initialModes(s, v, all = false) {
  return v.slots.map((raw, i) => (!raw || off(raw) ? 0 : all && enabled(s, v, i) ? 2 : 1))
}
export function modeName(g, m) {
  return g.position === 4
    ? ['待命', '待命', '作战中'][m] || '待命'
    : g.position === 3
      ? '已安装'
      : ['已停用', '已启用', '激活', '超载'][m]
}
export function loadNumber(g, v, s) {
  if (g.active === 'emitter') return Math.ceil((g.energy * s.catalog.lenses[v.lens].draw) / 100)
  return g.energy || 0
}
export function timeNumber(g, mode) {
  const cycle = g.ticks || 0
  return (mode === 3 && ['flare', 'barrier', 'link'].includes(g.active) ? round(cycle * 0.85) : cycle) / 5
}
export const roleLabels = {
  shield: '护盾容量',
  armor: '装甲与结构总量',
  wing: '舰载机伤害',
  velocity: '巡航速度',
  mine: '采矿产量',
  resolution: '扫描分辨率',
  range: '最佳射程',
  hold: '货舱容量',
  support: '远程回充量',
  strength: '基础伤害',
}
export function inspectFit(s, v, skillRanks = s.brief.career.ranks) {
  const h = s.catalog.hulls[v.hull],
    f = currentFrame(s, v.hull),
    r = skillRanks
  const issues = [],
    counts = new Map(),
    families = new Map(),
    mounts = { turret: 0, launcher: 0 }
  let usedCPU = 0,
    usedPG = 0,
    calibration = 0,
    cpuGain = 1,
    gridGain = 1,
    flat = 0,
    links = 0
  const costs = []
  for (const [i, raw] of v.slots.entries()) {
    if (!raw) continue
    const id = idOf(raw),
      g = s.catalog.hardware[id]
    const issue = (text) => issues.push({ i, text })
    if (!g) {
      issue('未知装备')
      continue
    }
    const incompatible = incompatibility(s, v.hull, id)
    if (incompatible) issue(incompatible)
    if (g.position !== rackOf(i) || (i < 27 && i % 8 >= f.slots[rackOf(i)]))
      issue(g.name + ' 不能安装在' + labelOf(i))
    if (g.mount) {
      mounts[g.mount]++
      if (mounts[g.mount] > f[g.mount + 's']) issue((g.mount === 'turret' ? '炮台' : '发射器') + '挂点不足')
    }
    counts.set(id, (counts.get(id) || 0) + 1)
    const family = g.series || id
    families.set(family, (families.get(family) || 0) + 1)
    if (g.limit && families.get(family) > g.limit) issue(g.name + ' 同系列最多装配 ' + g.limit + ' 件')
    if (off(raw)) {
      if (i >= 24) issue('该槽位不能停用')
      continue
    }
    if (g.active === 'link' && ++links > 1) issue('仅可同时启用一套远程回充器')
    const skill = missing(s, g, r)
    if (skill) issue(g.name + ' 需要' + skill)
    const { pg } = (costs[i] = spend(g, r))
    if (h.freighter && id === 1) costs[i].cpu = 0
    usedCPU += costs[i].cpu
    usedPG += pg
    calibration += g.calibration || 0
    cpuGain *= 1 + 0.01 * (g.effect?.cpu || 0)
    gridGain *= 1 + 0.01 * (g.effect?.grid || 0)
    flat += g.effect?.flatGrid || 0
  }
  for (const [i, id] of carried(s, v.hull).entries()) {
    if (!id) continue
    const a = carriedAt(s, v.hull, i)
    if (v.slots[i]) issues.push({ i, text: labelOf(i) + ' 已安装' + (a?.name || '勘探仪器') })
    if (!a) {
      issues.push({ i, text: '正在读取舰载设备' })
      continue
    }
    if (a.role === 'gas' && !a.stats.heavyGas && ++mounts.turret > f.turrets)
      issues.push({ i, text: '采气需要空闲的炮台挂点' })
    if (battery(a)) {
      const key = a.stats.mount === 2 ? 'launcher' : 'turret'
      if (++mounts[key] > f[key + 's']) issues.push({ i, text: (key === 'turret' ? '炮台' : '发射器') + '挂点不足' })
    }
    if (id > 0) {
      const cost = instrumentUse(s, v.hull, a, r)
      usedCPU += cost.cpu
      usedPG += cost.mw
    }
  }
  const cpu = two(f.cpu * (1 + 0.05 * (r[14] || 0)) * cpuGain * neural(s, 'cpu')),
    pg = two((h.power + 7 * r[9] + flat) * (1 + 0.05 * (r[15] || 0)) * gridGain * neural(s, 'grid'))
  usedCPU = two(usedCPU * neural(s, 'cpuSave', -1))
  usedPG = two(usedPG * neural(s, 'gridSave', -1))
  if (calibration > f.calibration) issues.push({ i: -1, text: '校准值不足 ' + (calibration - f.calibration) })
  if (usedCPU > cpu) issues.push({ i: -1, text: 'CPU 不足 ' + fmt(usedCPU - cpu) + ' tf' })
  if (usedPG > pg) issues.push({ i: -1, text: '能量栅格不足 ' + fmt(usedPG - pg) + ' MW' })
  return {
    issues,
    counts,
    families,
    costs,
    calibration,
    cpu,
    pg,
    usedPG,
    usedCPU,
    turrets: mounts.turret,
    launchers: mounts.launcher,
  }
}
function modifiers() {
  const groups = new Map(),
    penalties = []
  function add(i, key, amount, rank = true) {
    if (!amount) return
    if (!groups.has(key)) groups.set(key, [[], [], []])
    groups.get(key)[rank ? (amount > 0 ? 0 : 1) : 2].push([i, amount * 0.01])
  }
  function factor(name) {
    let out = 1
    if (!groups.has(name)) return out
    for (const [j, bucket] of groups.get(name).entries()) {
      if (j !== 2) bucket.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      for (const [u, [slot, value]] of bucket.entries()) {
        const effective = j === 2 ? 1 : partial(name, u)
        if (effective !== 1) (penalties[slot] ||= []).push({ key: name, value, effective })
        out *= 1 + value * effective
      }
    }
    return out
  }
  return { factor, add, penalties }
}
export const attributeNames = {
  agility: '惯性系数',
  velocity: '巡航速度',
  signature: '信号半径',
  resolution: '扫描分辨率',
  lockRange: '锁定距离',
  strength: '伤害',
  shieldResist: '护盾抗性',
  hullResist: '装甲抗性',
  frameResist: '结构抗性',
}
export const yardVelocity = (h, speed, nav) =>
  h.line ? adjust(h.speed, Math.max(0.2, 1 + (speed - h.speed + 20 * nav) / 2000)) : speed
export function numbers(s, v, modes = initialModes(s, v), r = s.brief.career.ranks, plan = false) {
  const trait = key => factorOf(s, v.hull, key, id => specialty(s,id,plan))
  const h = s.catalog.hulls[v.hull],
    f = currentFrame(s, v.hull),
    core = foundation[v.core][3],
    d = s.self.level - 1
  const n = inspectFit(s, v, r),
    { add, factor, penalties } = modifiers()
  let speed = h.speed + 100 * d + (core.speed || 0) + 80 * r[0],
    hold = (h.hold ? adjust(h.hold, trait('cargoHold')) : 0) + 20 * d + (core.hold || 0) + 18 * r[1]
  let hull = h.armor + 20 * d + 15 * r[3],
    shield = h.shield + 20 * d + (core.shield || 0) + 14 * r[2]
  let damage = h.damage + 4 * d + (core.damage || 0) + 2 * r[4],
    reach = h.range + 0.5 * r[5],
    mass = h.drive.mass
  let mine = h.mine + Math.floor(d / 2) + (core.mine || 0) + r[6],
    scan = h.scan,
    repair = 35 + 4 * r[3],
    link = 42 + 5 * r[10] + (v.hull === 6 ? 20 : 0),
    energy = 5
  let group = 0,
    miners = 0,
    abID = 0,
    mwd = false,
    shieldPulse = 0,
    salvage = 0,
    repairer = false
  const groups = new Map()
  let activeEmitters = 0,
    activeBoost = 0,
    flare = false,
    barrier = false,
    hotMiners = 0,
    activeMiners = 0,
    activeRep = 0,
    activeShield = 0
  const cycles = []
  for (const [i, raw] of v.slots.entries()) {
    if (!raw) continue
    const id = idOf(raw),
      g = s.catalog.hardware[id],
      on = !off(raw),
      a = s.catalog.modules[id],
      e = g.effect || {}
    mass += g.mass || 0
    if (a) {
      const old = a.effects || {},
        drive = a.drive || {}
      mass += round(h.drive.mass * (drive.plating || 0))
      if (on || old.hold < 0) hold += old.hold || 0
      if (on || old.speed < 0) speed += old.speed || 0
      if (on || old.armor < 0) hull += old.armor || 0
      if (on) {
        shield += old.shield || 0
        reach += old.range || 0
        damage += old.damage || 0
        mine += old.mine || 0
        scan += old.scan || 0
        repair += old.repair || 0
        link += old.repair || 0
        energy += 2 * (old.regen || 0)
        add(i, 'agility', -100 * (drive.agility || 0))
        add(i, 'velocity', 100 * (drive.velocity || 0))
      }
    }
    const drawback = i >= 24 && i < 27 ? (1 - 0.1 * (r[17] || 0)) * neural(s, 'tuning', -1) : 1
    if (on || e.shield < 0) shield += e.shield || 0
    if (on || e.signature > 0) add(i, 'signature', (e.signature || 0) * drawback)
    for (const key of ['velocity', 'hullPct', 'shieldPct'])
      if (on || e[key] < 0) add(i, key, (e[key] || 0) * (e[key] < 0 ? drawback : 1), key === 'velocity')
    if (!on) continue
    const m = modes[i] || 1,
      hot = m === 3,
      active = m >= 2
    if (id === v.slots[v.primary - 1]) group++
    if (g.active === 'mine') miners++
    if (g.active === 'boost') {
      if (id === 19) mwd = true
      else abID ||= id
    }
    if (g.active === 'repair') repairer = true
    if (e.pulseShield) shieldPulse = e.pulseShield
    salvage += e.salvage || 0
    mine += e.mine || 0
    scan += e.scan || 0
    link += e.link || 0
    energy += e.energy || 0
    hull += e.armor || 0
    add(i, 'agility', -e.agility)
    add(i, 'strength', e.strength)
    add(i, 'resolution', e.resolution)
    add(i, 'lockRange', e.lockRange)
    add(i, 'holdPct', e.holdPct, false)
    add(i, 'shieldResist', -e.shieldResist)
    add(i, 'hullResist', -e.hullResist)
    add(i, 'shieldResist', -e.defense, false)
    add(i, 'hullResist', -e.defense, false)
    add(i, 'frameResist', -3 * e.defense, false)
    if (g.active && active) {
      if (g.active === 'emitter') {
        activeEmitters++
        const lot = groups.get(id) || { count: 0, hot: 0 }
        lot.count++
        if (hot) lot.hot++
        groups.set(id, lot)
      }
      if (g.active === 'boost') {
        if (activeBoost) continue
        activeBoost = id
      }
      if (g.active === 'mine') {
        activeMiners++
        if (hot) hotMiners++
      }
      if (g.active === 'flare') flare = true
      if (g.active === 'barrier') barrier = true
      if (g.active === 'repair') activeRep = hot ? 1.15 : 1
      if (g.active === 'shield') activeShield = hot ? 1.15 : 1
      cycles.push({ i, draw: loadNumber(g, v, s), time: timeNumber(g, m), hot })
    }
  }
  const role = 1 + f.bonus * 0.01
  switch (f.role) {
    case 'armor':
      add(-1, 'hullPct', f.bonus, false)
      break
    case 'shield':
      add(-1, 'shieldPct', f.bonus, false)
      break
    case 'velocity':
      add(-1, 'velocity', f.bonus, false)
      break
    case 'mine':
      mine = adjust(mine, role)
      break
    case 'resolution':
      add(-1, 'resolution', f.bonus, false)
      break
    case 'range':
      reach *= role
      break
    case 'hold':
      add(-1, 'holdPct', f.bonus, false)
      break
    case 'support':
      link = adjust(link, role)
      break
    case 'strength':
      add(-1, 'strength', f.bonus, false)
      break
  }
  hold = adjust(hold, factor('holdPct'))
  hull = adjust(hull, factor('hullPct'))
  shield = adjust(shield, factor('shieldPct'))
  damage = adjust(damage, factor('strength'))
  if (!miners) mine = 0
  const rx = h.receiver
  const receiver = {
    resolution: adjust(
      rx.resolution,
      (1 + 0.05 * r[8]) * (1 + 0.15 * (scan - h.scan)) * factor('resolution'),
    ),
    range: adjust(rx.range, (1 + 0.05 * r[5]) * factor('lockRange')),
    signature: adjust(rx.signature, factor('signature')),
  }
  for (const [i, id] of carried(s, v.hull).entries()) {
    if (!id) continue
    const a = carriedAt(s, v.hull, i)
    if (id>0&&a?.branch==='bombBay') receiver.signature+=a.stats.signatureM||0
    if (a?.role === 'shade') receiver.resolution = adjust(receiver.resolution, a.stats.acuity)
  }
  const device=onlineBypass(s,v.hull)
  const coreUnit=onlineStabilizer(s,v.hull)
  const filters=[device,coreUnit].map(a=>fieldSettings(a,v.hull)).filter(Boolean)
  if(filters.length){
    const multiple=k=>filters.reduce((value,f)=>value*(1+f[k]/100),1)
    receiver.range=adjust(receiver.range,multiple('range'))
    receiver.resolution=adjust(receiver.resolution,multiple('scan'))
  }
  const stability=nativeStrength(s,v.hull,course=>specialty(s,course,plan))
  const mult = (k) => neural(s, k),
    less = (k) => neural(s, k, -1)
  if (s.brief?.mind) {
    shield = adjust(shield, mult('shield'))
    hull = adjust(hull, mult('bulk'))
    if (mine > 0) mine = adjust(mine, mult('mining'))
    damage = adjust(damage, mult('hit') * mult('aim') * mult('rate'))
    repair = adjust(repair, mult('repair') * mult('restore'))
    link = adjust(link, mult('assist'))
    energy = adjust(energy, mult('recharge') * mult('cell'))
    receiver.resolution = adjust(receiver.resolution, mult('lock') * mult('sensor'))
    receiver.range = adjust(receiver.range, mult('target'))
    receiver.signature = adjust(receiver.signature, less('signature') * less('evade'))
    reach *= mult('reach') * mult('flight')
  }
  const baseCruise = adjust(yardVelocity(h, speed, r[0]), factor('velocity')),
    cruise = adjust(baseCruise, mult('speed')),
    driveID = activeBoost || (mwd ? 19 : abID),
    thrustPart = s.catalog.hardware[driveID]
  const inertia = h.drive.inertia * (1 - 0.05 * r[12]) * factor('agility') * less('turn')
  const hasDrive = !!driveID
  const hotMass = mass + (hasDrive ? h.drive.addition : 0)
  const hotBoost = activeBoost && modes[v.slots.indexOf(activeBoost)] === 3
  const bonus = hasDrive
    ? (driveID === 19 ? 3.2 : h.drive.bonus * (thrustPart.burn || 100) * 0.01) *
      (1 + 0.05 * r[13]) *
      (hotBoost ? 1.5 : 1)
    : 0
  const peak = adjust(adjust(baseCruise, 1 + (bonus * h.drive.thrust) / hotMass), mult('speed'))
  const drive = {
    mass,
    hotMass,
    inertia,
    cruise,
    peak,
    thrust: hasDrive ? h.drive.thrust : 0,
    bonus,
    cost: hasDrive ? adjust(thrustPart.energy, less('efficiency')) : 0,
  }
  const shieldResistance = two(100 * (1 - factor('shieldResist') * trait('shieldLoss'))),
    hullResistance = two(100 * (1 - factor('hullResist') * trait('armorLoss'))),
    frameResistance = two(100 * (1 - factor('frameResist')))
  const frame = frameCapacity(h,f.role,hull), armor = hull - frame
  const ehp = round(
    (shield / (1 - shieldResistance / 100) + armor / (1 - hullResistance / 100) +
      frame / (1 - frameResistance / 100)) * (barrier ? 2 : 1),
  )
  const head = headOf(v),
    weapon = s.catalog.emitters[head],
    lens = s.catalog.lenses[v.lens]
  const unit = weapon ? Math.max(1, Math.floor((damage * weapon.strength * lens.strength) / 10000)) : 0
  const spreads = []
  let volley = 0,
    totalDPS = 0
  for (const [id, lot] of groups) {
    const w = s.catalog.emitters[partNo(id)],
      single = Math.max(1, Math.floor((damage * w.strength * lens.strength) / 10000))
    const amount = Math.floor(
      (Math.floor((single * (100 * lot.count + 15 * lot.hot)) / 100) * (flare ? 155 : 100)) / 100,
    )
    const band = round((reach * (w.span * lens.span)) / 1000) / 10
    volley += amount
    totalDPS += (amount * 5) / w.cycle
    spreads.push({
      id,
      name: w.name,
      count: lot.count,
      amount,
      range: band,
      dps: two((amount * 5) / w.cycle),
    })
  }
  const weaponRange = weapon ? round((reach * (weapon.span * lens.span)) / 1000) / 10 : 0
  const rack = s.brief.batteries?.hull===v.hull ? s.brief.batteries : null
  const capacity = rack?.capacity || 100
  // The owner's private snapshot was calculated with the real launcher,
  // charge, skills and hull bonuses. Simulated legacy modules only affect
  // their own contribution. Never add a pending replacement twice.
  for(const slot of rack?.banks || []) {
    const {slot:i,unit,steps,draw,volley:amount} = slot
    const tool = carriedAt(s,v.hull,i)
    if(v.slots[i] || unit !== carried(s,v.hull)[i] || !tool || !(steps>0)) continue
    const name = 'F'+(i+1)+' · '+tool.name
    if(draw>0) cycles.push({i,draw:draw*100/capacity,time:steps/5,name,device:true})
    totalDPS += amount*5/steps
    volley += amount
    spreads.push({id:unit,name,count:1,amount,range:slot.reach/1000,dps:two(amount*5/steps),device:true})
  }
  if (rack?.link) {
    const {slot:i,unit,steps,draw}=rack.link
    const tool=carriedAt(s,v.hull,i)
    if (!v.slots[i]&&unit===carried(s,v.hull)[i]&&tool?.role==='mandate'&&steps>0&&draw>0) {
      cycles.push({i,draw:draw*100/capacity,time:steps/5,name:'F'+(i+1)+' · '+tool.name,device:true})
    }
  }
  // One-shot. Include a separate debit, not a continuously repeating drain.
  const screen=rack?.screen?.device===device?.id&&device?rack.screen:null
  const stabilizer=coreUnit && (rack?.stabilizer?.device===coreUnit.id ? rack.stabilizer : {...fieldSettings(coreUnit,v.hull),draw:coreUnit.stats.drawGJ})
  const range = weaponRange || spreads.find(x=>x.device)?.range || 0
  const dps = two(totalDPS)
  // The game keeps energy as a percent plus a fractional remainder.
  // For system-equipped hulls use the physical recharge period in ms.
  const regen = rack ? 250000/rack.recharge*(1+.1*Math.max(0,energy-5)) : energy
  const drain = cycles.reduce((sum, c) => sum + c.draw / c.time, 0)
  const cap = cellEstimate(regen, drain, cycles)
  if(rack){
    cap.capacity = capacity
    cap.peak = regen*capacity/100
    cap.drain = drain*capacity/100
    cap.margin = cap.peak-cap.drain
  }
  const align = thresholdTime(drive)
  const extraction = activeMiners ? adjust(mine, 1 + (0.15 * hotMiners) / activeMiners) : 0
  return {
    ...n,
    spreads,
    hold,
    shield,
    hull,
    damage,
    reach,
    range,
    group,
    mine,
    miners,
    scan,
    screen,
    stabilizer,
    stability,
    band:usableBand(s,v.hull),
    link,
    repair,
    repairer,
    shieldPulse,
    ab: !!abID,
    mwd,
    salvage,
    energy,
    receiver,
    drive,
    shieldResistance,
    hullResistance,
    frameResistance,
    frame,
    armor,
    ehp,
    align,
    cycles,
    activeBoost,
    peak,
    cruise,
    extraction,
    volley,
    dps,
    unit,
    activeEmitters,
    barrier,
    cap,
    penalties,
    repRate: Math.floor(activeRep * repair),
    shieldRate: two(Math.floor(activeShield * shieldPulse) / 2.4),
  }
}

// The shipyard and shared drawing cards use the same performance preview
// as the circular fitting desk. The old inspector still takes SW1 arrays.
export function workshopStats(s, v, level = s.self.level) {
  const env = level === s.self.level ? s : { ...s, self: { ...s.self, level } }
  const a = numbers(env, v)
  const mask = { link: 8, flare: 2, barrier: 4 }
  const abilities = v.slots.reduce((m, id) => m | (mask[s.catalog.hardware[id]?.active] || 0), 0)
  return {
    ...s.catalog.hulls[v.hull],
    ...a,
    regen: a.energy,
    speed: a.cruise,
    draw: a.usedPG,
    power: a.pg,
    abilities,
  }
}
export function cellEstimate(peak, drain, cycles) {
  const base = { peak, drain: two(drain), margin: two(peak - drain), duration: 250 / peak }
  if (!cycles.length) return { ...base, stable: 100, depleted: null }
  const plan = new Map()
  for (const c of cycles) {
    const t = round(c.time * 5)
    plan.set(t, (plan.get(t) || 0) + c.draw)
  }
  let c = 100,
    low = c
  const schedule = [...plan]
  // A sequence at its simultaneous activation period is monotone and
  // bounded. Check at least two refill times and all lengthy duty cycles.
  const horizon = 1800
  for (let frame = 0; frame <= horizon; frame++) {
    if (frame > 0) c = chargeAt(c, peak, 0.2)
    for (const [period, draw] of schedule) {
      if (frame % period) continue
      if (c + 1e-8 < draw) return { ...base, stable: 0, depleted: frame / 5 }
      c -= draw
      low = Math.min(low, c)
    }
  }
  return { ...base, stable: Math.floor(low), depleted: null, bounded: true }
}
