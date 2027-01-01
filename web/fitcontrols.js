// Bind controls to the server's installed drawing. A simulation, saved
// design, or catalogue selection must never replace a live flight order.
import { onboard, waveCell, waveRun, waveItem, waveMetric, emitterRoles, period } from './waves.js'
import { icon, escapeHTML as esc } from './icons.js'
import {
  carried,
  carriedAt,
  fitted,
  unpack,
  idOf,
  off,
  partNo,
  rackSlots,
  labelOf,
  hotkey,
  switchPacket,
  slots,
} from './fitdata.js'
import { shiftSlots, tile, groupable, groupLoad, teammates, liveMode, activeVerbs, rackTints } from './fitmedia.js'
import { timeNumber, loadNumber, fmt, numbers } from './fitphysics.js'

import {dropData} from './dropdata.js'
import { launchState } from './probes.js'
import { at, deviceButton, hotCycle, rackState } from './shipdevices.js'
import { hasDock } from './berthspec.js'
import { reviewCitadel } from './siegeorder.js'
const runAt = (s, i) => s.self.sensors?.runs?.[i === 27 ? 8 : i] || ''
const settings = {
  flare: 'module-1',
  barrier: 'module-2',
  link: 'module-3',
  repair: 'repair',
  mine: 'mine',
}
const order = (s) => s.brief.career.equipment?.order || 0
const hot = (s, i) => i < 24 && !!(s.self.rack?.switches?.hot & (1 << i))
const wear = (s, v, i) => s.brief.career.equipment?.wear?.[v.hull]?.[i] || 0
const ticks = (t) => fmt(t / 5, 1) + ' s'
const fKey = (i) => (i < 24 ? 'F' + ((i % 8) + 1) : '')

// A client state label is never a clock. Both reload and acquisition arcs
// derive from remaining ticks in the private owner snapshot.
export function reading(s, v, i, group) {
  const m = s.self,
    raw = v.slots[i],
    id = idOf(raw),
    g = s.catalog.hardware[id],
    a = g.active
  const b = m.rack?.switches || {},
    d = s.catalog.emitters[partNo(id)],
    j = i === 27 ? 8 : i
  const active = liveMode(s, v, i)
  let remaining = 0,
    total = g.ticks,
    units = '',
    label = '',
    pending = false,
    ready = false
  let target =
    a === 'emitter'
      ? runAt(s, i)
      : a === 'link'
        ? m.sensors?.link
        : a === 'mine' && m.action === 'mine'
          ? m.target
          : ''
  if (!off(raw)) {
    if (d) {
      const { loaded, loading } = groupLoad(s, v, group)
      if (d.magazine) units = String(loaded)
      remaining = loading
      if (remaining) {
        label = '装填中'
        total = d.reload
        pending = true
      } else if (m.rack?.tuning?.[v.hull]) {
        remaining = m.rack.tuning[v.hull]
        label = '调谐中'
        total = 10
        pending = true
      } else remaining = b.cycles?.[j] || 0
    } else if (a === 'boost' && b.drive === id) remaining = m.boostTicks ?? m.boost * 5
    else if (a === 'repair' || a === 'shield') remaining = b[a] || 0
    else if (a === 'mine' && m.action === 'mine') remaining = m.mining?.wait || 0
    else if (settings[a]) remaining = m.cd?.[Number(settings[a].slice(-1)) - 1] || 0
    const t = target && m.sensors?.tracks?.find((t) => t.id === target)
    if (t && (t.left || t.waiting)) {
      label = t.waiting ? '接近中' : '锁定中'
      remaining = t.left || 0
      total = t.total
      pending = true
    } else if (target && a === 'mine' && !m.sensors?.extracting) {
      label = '接近中'
      pending = true
    }
    ready = !pending && !!(target || remaining > 0 || active === 2)
    if (!label) label = ready ? (target ? '循环中' : '运转中') : a ? '待命' : '被动'
  } else label = wear(s, v, i) >= 100 ? '热损坏' : '已停用'
  const targetName = target && s.entities?.find((e) => e.id === target)?.name
  const fraction = remaining > 0 && total > 0 ? 1 - Math.min(remaining / total, 1) : ready || pending ? 1 : 0
  const channel = target && m.sensors?.tracks?.findIndex((t) => t.id === target)
  return {
    units,
    label,
    remaining,
    targetName,
    target,
    ready,
    pending,
    fraction,
    channel: target && channel >= 0 ? channel + 1 : 0,
  }
}

function cell(s, v, i) {
  const raw = v.slots[i],
    name = labelOf(i),
    key = hotkey(i)
  const science = carried(s, v.hull)[i]
  if (science) return researchCell(s, v, i, science)
  if (!raw)
    return `<button type="button" data-key="hole${i}" data-flight="${i}" class="fc-hole" aria-label="${name} · 空槽" title="${name} · 点击装配">${icon('plus', 13)}</button>`
  const id = idOf(raw),
    g = s.catalog.hardware[id],
    group = teammates(s, v, i)
  if (group[0] !== i) return ''
  const x = reading(s, v, i, group),
    burn = hot(s, i),
    damage = Math.max(...group.map((j) => wear(s, v, j)))
  const selected = group.includes(v.primary - 1)
  const op = !off(raw) && { emitter: 'attack', boost: 'boost', ...settings }[g.active]
  const next = op === 'attack' && i < 8 && !x.target && !s.fireControl?.primed(i) && s.fireControl?.directed()
  const aim = next && s.sensorTrack?.(next)?.channel
  const subject = aim && s.entities.find(e => e.id === next)?.name
  const tip = [
    name +
      ' · ' +
      g.name +
      (group.length > 1 ? ' ×' + group.length : '') +
      (key ? ' [' + group.map(hotkey).join(' / ') + ']' : ''),
    [x.label, x.remaining && ticks(x.remaining), x.targetName, selected && '主组', burn && '超载']
      .filter(Boolean)
      .join(' · '),
    subject && '启动后指向通道 ' + aim + ' · ' + subject,
    g.active &&
      '每轮 ' + loadNumber(g, v, s) * group.length + ' GJ · ' + fmt(timeNumber(g, burn ? 3 : 1)) + ' s',
    g.active==='repair' && (x.remaining ? '本轮结束时修复装甲' : '启动时扣电，周期结束时修复装甲'),
    g.active==='shield' && '启动时补充护盾',
    damage && '热损伤 ' + damage + '%',
    '右键或长按查看选项',
  ]
    .filter(Boolean)
    .join('\n')
  return `<button type="button" data-key="live${i}-${id}" data-flight="${i}" ${op ? 'data-act="' + op + '"' : ''} class="fc-cell${s.fireControl?.primed(i) ? ' primed' : ''}${x.ready ? ' executing' : ''}${x.pending ? ' pending' : ''}${off(raw) ? ' offline' : ''}${burn ? ' burning' : ''}${!g.active ? ' passive' : ''}" style="--arc:${(x.fraction * 360).toFixed(2)}deg" draggable="${!!(groupable(g) && !off(raw))}" aria-haspopup="menu" ${key ? 'aria-keyshortcuts="' + key + '"' : ''} aria-label="${esc(tip.split('\n')[0])}" title="${esc(tip)}">
    ${tile(id)}<i class="fc-bezel"></i>
    ${x.channel ? '<i class="fc-track">' + x.channel + '</i>' : ''}
    ${subject ? '<i class="fc-aim" aria-hidden="true">' + aim + '</i>' : ''}
    ${selected ? '<i class="fc-lead"></i>' : ''}
    ${key ? '<kbd>' + fKey(i) + '</kbd>' : ''}
    ${group.length > 1 ? '<b>×' + group.length + '</b>' : ''}
    ${x.units ? '<small>' + x.units + '</small>' : ''}
    ${x.remaining > 0 && (x.pending || x.remaining > 10) ? '<em>' + fmt(x.remaining / 5, 1) + '</em>' : off(raw) ? '<em>停</em>' : ''}
    ${damage ? '<i class="fc-wear" style="--wear:' + damage + '%"></i>' : ''}
    </button>`
}
function rackRow(s, v, frame, r, passives) {
  const list = rackSlots(frame, r)
  if (r === 0 && v.slots[27]) list.push(27)
  const heat = s.self.rack?.switches?.heat?.[r] || 0
  const count = list.filter((i) => v.slots[i] || carried(s, v.hull)[i]).length
  const title = slots[r] + '　' + count + ' / ' + list.length + '　热量 ' + heat + '%'
  return `<div class="fc-line" data-key="row${r}" style="--ink:${rackTints[r]};--heat:${heat}%" title="${title}">
   <button type="button" class="fc-rack" title="${title} · 打开装配" data-gear="fit" aria-label="${title}"><strong>${['高', '中', '低'][r]}</strong><small>${['F', 'Alt', 'Ctrl'][r]}</small></button>
   <div class="fc-strip">${list.map((i) => (!passives && v.slots[i] && !s.catalog.hardware[idOf(v.slots[i])].active ? '' : cell(s, v, i))).join('')}</div>
  </div>`
}
function command(op, name, glyph, shortcut, active = false) {
  return `<button type="button" data-act="${op}" aria-label="${name}" class="fc-global${active ? ' running' : ''}" title="${name} [${shortcut}]">${icon(glyph, 16)}<small>${shortcut}</small></button>`
}
function consoleHTML(s, v, passives, compact) {
  const m = s.self,
    f = s.catalog.frames[v.hull]
  const main = m.docked
    ? command('undock', '离港', 'undock', '5')
    : command('dock', '停靠', 'dock', '5', m.action === 'dock')
  return `<div class="fc-array${compact ? ' fc-occupied' : ''}" data-key="fit${v.hull}">${[0, 1, 2].map((r) => rackRow(s, v, f, r, passives)).join('')}</div><div class="fc-edge">${main}${command('scanPulse', '探测', 'scan', '6', m.sectorScan)}<button type="button" data-gear="options" title="装备选项" aria-label="装备选项" class="fc-global" aria-haspopup="menu">${icon('tune', 16)}</button></div>`
}

export function fittedControls(s, { panel, act, law, send, toast, invalidTarget, render, cue }) {
  const root = document.querySelector('#modules')
  let source = '',
    current = null,
    menu = null,
    owner = '',
    passives = true,
    vacant = localStorage.swRackVacant,
    drag = null,
    hold = 0,
    bypass = null
  function plan() {
    const code = s.features?.equipment && s.self && s.brief?.career && s.catalog?.hardware && fitted(s)
    if (!code) return null
    if (source !== code) {
      current = unpack(s, code)
      source = code
    }
    return current
  }
  function fingerprint() {
    return [
      s.id,
      s.self?.id,
      s.scene?.sector.id,
      s.scene?.sector.orbit,
      fitted(s),
      order(s),
      s.self.docked,
    ].join(':')
  }
  function hideVacancies() {
    const q=s.scene?.rift?.objective
    return !s.self.docked && (vacant == null ? !!q && !q.outcome : vacant === 'hide')
  }
  function html() {
    const v = plan()
    if (menu && (!v || owner !== fingerprint() || document.querySelector('dialog[open]'))) close()
    return v ? consoleHTML(s, v, passives, hideVacancies()) : null
  }
  function channel(i) {
    const { target: note, origin, item, ref } = switchPacket(s, i, '')
    return { slot: i + 1, note, origin, item, ref }
  }
  function cease(i, id) {
    return send('cease', { ...channel(i), target: id })
  }
  function control(i, mode, extra = {}) {
    const { op, ...packet } = switchPacket(s, i, mode)
    return send(op, { ...packet, ...extra })
  }
  function browse(i) {
    panel.open('ship', { tab: 'outfit', focusSlot: i, fromControls: true }, true)
  }
  function refillAll() {
    const i = plan()?.slots.findIndex((n) => partNo(n) >= 0)
    if (i == null || i < 0) return toast('没有启用需要装填的装备', false)
    return control(i, 'refillAll')
  }
  function pulse(i, part, pulse=1, stopID=0) {
    const run=waveRun(s.self,i)
    if (stopID && run?.serial!==stopID) return toast('该周期已经结束',false)
    const {origin,item}=switchPacket(s,i,'')
    const c={origin,item,slot:i,value:part.id,ref:order(s),pulse}
    if (run) {
      if (run.state==='cooling') return toast('设备冷却剩余 '+period(run.left),false)
      if (run.state!=='acquire'&&!run.repeat) return toast('本轮结束后将自动关闭')
      return send('array',{...c,pulse:3,runId:run.serial})
    }
    if (stopID) return
    if (onboard(part)) {
      if (part.role==='surge'&&s.self.waves?.scram) return toast('受到近距扰频，加力推进器仍可用',false)
      return send('array',c)
    }
    const e=s.target()
    if (invalidTarget()||!e||e.id===s.id) return toast('请选择本航区的目标舰船',false)
    if (e.immortal || !['player','guard','pirate','raider','warden','trader'].includes(e.kind)) return toast('该目标不适用此设备',false)
    if (part.stats.points&&e.kind!=='player') return toast('此设备用于阻止玩家舰船折航',false)
    if (e.kind==='trader'&&!['web','illuminate'].includes(part.role))return toast('商船不适用该项干扰',false)
    const limit=(part.stats.reach+2*(part.stats.falloff||0))/1000
    if (e.distance>limit+.02)return toast('设备最远作用距离 '+limit+' km，请接近目标',false)
    // If the report is truncated, leave the complete source check to the sector.
    const field = s.self.waves
    if (field?.blind)return toast('范围阻塞期间无法锁定目标',false)
    if (field?.jammed && field.count === field.in?.length && !field.in?.some(x=>x.id===e.id&&x.effect==='jammer'))
      return toast('感应干扰中，仅可锁定干扰源',false)
    return law.fire('array',e,{...c,note:fitted(s)})
  }
  function activate(i, shift = false) {
    const v = plan(),
      m = s.self
    if (!v) return
    const raw = v.slots[i],
      id = idOf(raw),
      g = s.catalog.hardware[id]
    if (carried(s, v.hull)[i]) {
      const part = carriedAt(s, v.hull, i)
      if (!part) return
      if (m.docked || carried(s, v.hull)[i] < 0 || shift) return scienceDesk(i)
      const target = s.target()
      if (!at(s, i) && !invalidTarget() && target?.kind === 'habitat') {
        if (part.role === 'daystar')
          return toast('定向末日只能攻击旗舰或旗舰级货舰。请用舰炮或导弹攻击建筑。', false)
        if (part.branch === 'xlRack' && hasDock(target.variant))
          return reviewCitadel(s, i, part, { send, act, toast, invalidTarget })
      }
      if(part.group==='capital')return hotCycle(s,i,part,{send,toast,panel,invalidTarget})
      if (part.group==='electronic') return pulse(i,part)
      if (part.role==='reclaimer'){
        const active=m.reclaim?.find(a=>a.slot===i && a.item===part.id)
        const current=s.survey?.site===(s.scene.sector.orbit||0)&&s.survey?.recovery
        const record=active||!invalidTarget()&&current?.entries?.find(x=>x.target===s.target()?.id && !x.packed)
        if(!record){
          if(s.target()?.kind==='wreck'&&s.target()?.livery&4)s.request('survey')
          return scienceDesk(i,'recovery')
        }
        if(!active&&!s.sensorTrack?.(record.target))return toast('请先锁定残骸，再启动 '+part.name,false)
        return send('explore',{mode:'stripWreck',origin:s.scene.sector.id+1,item:s.scene.sector.orbit||0,ref:record.site,target:record.target,slot:i,value:active?0:1})
      }
      if (part.role === 'shade')
        return send('explore', {
          mode: 'shade',
          origin: s.scene.sector.id + 1,
          item: s.scene.sector.orbit || 0,
          value: m.optics?.device ? 0 : 1,
        })
      return scienceDesk(i, ['scanner', 'deep'].includes(part.role) ? 'scan' : 'local')
    }
    if (!raw) return browse(i)
    if (m.docked) return browse(i)
    if (shift) {
      if (off(raw) || !g.active || i >= 24) return toast('该槽位无法超载', false)
      return control(i, hot(s, i) ? 'cool' : 'heat')
    }
    if (!g.active || off(raw)) return open(root.querySelector('[data-flight="' + i + '"]'), i)
    if (g.active === 'emitter') {
      const target = runAt(s, i)
      if (target) return cease(i, target)
      if (s.fireControl?.activate(i)) return
      if (invalidTarget() || !s.target()) return toast('先选择本地目标，再启动 ' + g.name, false)
      return law.fire('cycle', s.target(), channel(i))
    }
    if (g.active === 'mine' && m.action === 'mine') return act('stop')
    if (g.active === 'boost') return control(i, 'drive')
    if (g.active === 'shield') return control(i, 'shield')
    const op = settings[g.active]
    if (op) return act(op)
  }
  function mainToggle(fromModule) {
    const i = (plan()?.primary || 0) - 1
    if (i < 0) return false
    const target = runAt(s, i)
    if (!target || (!fromModule && s.selected !== target)) return false
    cease(i, target)
    return true
  }
  function close(focus = false) {
    if (!menu) return
    const back = menu.anchorButton
    menu.remove()
    menu = null
    if (focus && back?.isConnected) back.focus({ preventScroll: true })
  }
  function scienceDesk(i, signalPane = 'gear') {
    const product = Math.abs(carried(s, plan().hull)[i])
    if(s.products?.articles?.[product-5000]?.group==='capital')return panel.open('ship',rackState(s,i),true)
    if (s.products?.articles?.[product-5000]?.group==='electronic')return panel.open('ship',{tab:'radio',product,kitSlot:i},true)
    panel.open('scan', { tab: 'signal', product, kitSlot: i, signalPane }, true)
  }
  function open(button, i = -1, confirm = false) {
    close()
    const v = plan()
    if (!v || !button) return
    const lab=carriedAt(s,v.hull,i)
    if (carried(s,v.hull)[i] && lab?.group!=='electronic') return scienceDesk(i)
    const opts = [],
      m = s.self
    const add = (action, label, sub = '') =>
      opts.push(
        `<button type="button" role="menuitem" data-circuit="${action}">${label}<small>${sub}</small></button>`,
      )
    let header = ''
    const wave=lab?.group==='electronic'&&waveRun(m,i)
    if (lab?.group==='electronic') {
      const offline=carried(s,v.hull)[i]<0
      const type=emitterRoles[lab.role][0]
      const sub=offline?'离线':wave?wave.state==='acquire'?'锁定中':period(wave.left):waveMetric(lab)
      header=`<header><img src="/art/mill/${lab.art}.webp" alt="" width="35" height="35"><div><strong>${esc(lab.name)}</strong><small>${labelOf(i)} · ${type} · ${sub}</small></div></header>`
      if (!m.docked&&!offline&&!wave) {
        add('loopWave','循环启动',hotkey(i))
        add('oneWave','仅运行一轮',lab.stats.cycle/1000+' s')
      }
      if (wave&&wave.state!=='cooling'&&(wave.repeat||wave.state==='acquire')) add('stopWave',wave.state==='acquire'?'取消待机':'本轮结束后关闭')
      add('rackWave','查看设备与装配')
      if (!onboard(lab)) add('protection','交战保护','Alt + Shift + S')
    } else if (i >= 0 && v.slots[i]) {
      const raw = v.slots[i],
        id = idOf(raw),
        g = s.catalog.hardware[id],
        group = teammates(s, v, i),
        d = s.catalog.emitters[partNo(id)]
      const { label, targetName, units } = reading(s, v, i, group)
      header = `<header>${tile(id)}<div><strong>${esc(g.name)}${group.length > 1 ? ' ×' + group.length : ''}</strong><small>${esc(labelOf(i) + ' · ' + label + (targetName ? ' · ' + targetName : ''))}</small></div></header>`
      if (confirm) {
        header += `<p>在太空启用将消耗 95 GJ 电容。当前剩余 ${m.energy} GJ。</p>`
        add('close', '取消')
        if (m.energy >= 95) add('online', '确认启用', '−95 GJ')
      } else {
        if (g.active && !off(raw) && !m.docked) {
          const on = (!!runAt(s, i) && !!d) || (g.active === 'mine' && m.action === 'mine')
          add('activate', on ? '停止循环' : activeVerbs[g.active], hotkey(i))
          if (i < 24)
            add(hot(s, i) ? 'cool' : 'heat', hot(s, i) ? '停止超载' : '超载', '热损伤 ' + wear(s, v, i) + '%')
        }
        if (d && !off(raw)) {
          if (d.magazine) add('refill', '重新装填', units + ' / ' + d.magazine)
          if (!group.includes(v.primary - 1)) add('lead', '设为主组', '1')
          if (groupable(g)) {
            const count = v.slots.filter((n) => n === raw).length
            if (count > group.length) add('group', '编组所有同型装备', '×' + count)
            if (group.length > 1) {
              if (group.length > 2) add('detach', '移出编组', hotkey(i))
              add('split', '取消编组', '×' + group.length)
            }
          }
          add('battery', '弹药与频段')
        }
        if (i < 24 && wear(s, v, i) < 100)
          add(
            off(raw) ? (m.docked ? 'online' : 'ask') : 'offline',
            off(raw) ? '启用装备' : '停用装备',
            off(raw) && !m.docked ? '95 GJ' : '',
          )
        add('fit', '查看装配', 'Alt + F')
      }
    } else {
      header = '<header><strong>舰船装备</strong></header>'
      add('fit', '装配窗口', 'Alt + F')
      add('refillAll', '全部装填', 'Ctrl + R')
      add('passive', passives ? '隐藏被动装备' : '显示被动装备')
      if(!m.docked) add('vacant',hideVacancies()?'显示空槽':'隐藏空槽')
      if(vacant!=null) add('vacantAuto','仅行动中隐藏空槽')
      add('battery', '弹药与频段')
      add('protection', '交战保护', 'Alt + Shift + S')
      if (m.fire || m.sensors?.fire || m.waves?.out?.some(x=>x.target&&x.state!=='cooling')) add('cease', '全部停火')
    }
    const sheet = document.createElement('div')
    sheet.className = 'fc-menu'
    sheet.setAttribute('role', 'menu')
    sheet.setAttribute('aria-label', '装备选项')
    sheet.innerHTML = header + opts.join('')
    menu = sheet
    sheet.anchorButton = button
    owner = fingerprint()
    document.body.append(sheet)
    const r = button.getBoundingClientRect()
    sheet.style.left =
      Math.max(8, Math.min(innerWidth - sheet.offsetWidth - 8, r.right - sheet.offsetWidth + 24)) + 'px'
    sheet.style.top = Math.max(8, r.top - sheet.offsetHeight - 6) + 'px'
    sheet.addEventListener('click', (ev) => {
      const mode = ev.target.closest('[data-circuit]')?.dataset.circuit
      if (!mode || sheet !== menu) return
      const valid = !!plan() && owner === fingerprint()
      close(true)
      if (!valid || mode === 'close') return
      if (mode==='rackWave') return scienceDesk(i)
      if (mode==='stopWave') return pulse(i,lab,3,wave.serial)
      if (mode==='oneWave'||mode==='loopWave') {
        if (waveRun(s.self,i)) return toast('设备已经启动',false)
        return pulse(i,lab,mode==='oneWave'?2:1)
      }
      if (mode === 'ask') return open(button, i, true)
      if (mode === 'fit') return browse(i)
      if (mode === 'activate') return activate(i)
      if (mode === 'battery' || mode === 'cease') return act(mode)
      if (mode === 'protection') return law.safety.open()
      if (mode === 'vacant' || mode === 'vacantAuto') {
        if(mode==='vacantAuto'){
          localStorage.removeItem('swRackVacant')
          vacant = null
        }else{
          vacant = hideVacancies()?'show':'hide'
          localStorage.setItem('swRackVacant',vacant)
        }
        return render()
      }
      if (mode === 'passive') {
        passives = !passives
        return render()
      }
      if (mode === 'refillAll') return refillAll()
      return control(i, mode)
    })
    sheet.querySelector('button')?.focus({ preventScroll: true })
  }
  function cancelHold() {
    clearTimeout(hold)
    hold = 0
  }
  root.addEventListener('pointerdown', (ev) => {
    const btn = ev.target.closest('[data-flight]')
    bypass = null
    if (!btn || ev.pointerType === 'mouse') return
    cancelHold()
    hold = setTimeout(() => {
      bypass = btn
      open(btn, +btn.dataset.flight)
    }, 480)
  })
  for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'dragstart', 'scroll'])
    root.addEventListener(event, cancelHold, true)
  // In a narrow cockpit, a standard mouse wheel should reach the same
  // slots as a horizontal gesture without scrolling the other two racks.
  root.addEventListener(
    'wheel',
    (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || Math.abs(ev.deltaX) >= Math.abs(ev.deltaY)) return
      const row = ev.target.closest('.fc-strip')
      if (!row || row.scrollWidth <= row.clientWidth + 1) return
      ev.preventDefault()
      ev.stopPropagation()
      cancelHold()
      const step = ev.deltaMode === 2 ? row.clientWidth : ev.deltaMode === 1 ? row.clientHeight : 1
      row.scrollLeft += ev.deltaY * step
    },
    { passive: false },
  )
  root.addEventListener('contextmenu', (ev) => {
    const b = ev.target.closest('[data-flight],[data-gear]')
    if (!b || !plan()) return
    ev.preventDefault()
    ev.stopPropagation()
    cancelHold()
    open(b, b.dataset.flight == null ? -1 : +b.dataset.flight)
  })
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-flight],[data-gear]')
    if (!b || !plan()) return
    ev.preventDefault()
    ev.stopPropagation()
    if (bypass === b) {
      bypass = null
      return
    }
    cue('click')
    if (b.dataset.gear === 'options') return open(b)
    if (b.dataset.gear === 'fit') return browse(-1)
    activate(+b.dataset.flight, ev.shiftKey)
  })
  shiftSlots(
    root,
    'data-flight',
    () => plan() && fingerprint(),
    (i, j) => control(i, 'combine', { value: j }),
  )
  root.addEventListener('dragstart', (ev) => {
    const b = ev.target.closest('[data-flight]')
    if (!b || !plan() || !ev.shiftKey || b.draggable !== true) return ev.preventDefault()
    drag = { i: +b.dataset.flight, stamp: fingerprint() }
    ev.dataTransfer.setData('text/plain', labelOf(drag.i))
    ev.dataTransfer.effectAllowed = 'link'
  })
  root.addEventListener('dragover', (ev) => {
    if (drag && ev.target.closest('[data-flight]')) {
      ev.preventDefault()
      ev.dataTransfer.dropEffect = 'link'
    }
  })
  root.addEventListener('drop', (ev) => {
    const b = ev.target.closest('[data-flight]')
    if (!drag || !b) return
    ev.preventDefault()
    const { i, stamp } = drag
    drag = null
    if (plan() && stamp === fingerprint() && i !== +b.dataset.flight)
      control(i, 'combine', { value: +b.dataset.flight })
  })
  root.addEventListener('dragend', () => {
    drag = null
  })
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (menu && !menu.contains(ev.target)) close()
    },
    true,
  )
  window.addEventListener('resize', () => close())
  window.addEventListener('blur', () => {
    close()
    cancelHold()
    drag = null
  })
  function key(ev) {
    if (menu) {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        close(true)
      }
      if (['ArrowDown', 'ArrowUp', 'Tab'].includes(ev.key)) {
        ev.preventDefault()
        const buttons = [...menu.querySelectorAll('button')]
        const n = buttons.indexOf(document.activeElement) + (ev.key === 'ArrowUp' || ev.shiftKey ? -1 : 1)
        buttons[(n + buttons.length) % buttons.length].focus()
      }
      return true
    }
    if (ev.metaKey || !plan()) return false
    if (ev.ctrlKey && !ev.altKey && !ev.shiftKey && ev.code === 'KeyR') {
      ev.preventDefault()
      if (!ev.repeat) refillAll()
      return true
    }
    if (ev.altKey && ev.shiftKey && !ev.ctrlKey && ev.code === 'KeyS') {
      ev.preventDefault()
      law.safety.open()
      return true
    }
    const n = /^F([1-8])$/.exec(ev.code)
    if (!n || (ev.altKey && ev.ctrlKey)) return false
    const r = ev.ctrlKey ? 2 : ev.altKey ? 1 : 0
    const i = 8 * r + Number(n[1]) - 1
    ev.preventDefault()
    if (ev.repeat) return true
    if (i % 8 >= s.catalog.frames[current.hull].slots[r]) toast('当前舰船没有 ' + labelOf(i), false)
    else if (!carried(s, current.hull)[i] && !current.slots[i]) toast(labelOf(i) + ' 为空 · Alt + F 装配', false)
    else activate(i, ev.shiftKey)
    return true
  }
  let cachedPlan, measured, baseReach
  // Only the live drawing and the owner's private assignments identify a
  // weapon group. The legacy fire summaries omit all but the first target.
  function groupsFor(e) {
    const v = plan()
    if (!v) return []
    const runs = s.self.sensors?.runs || []
    if (!runs.includes(e.id)) return []
    const groups = []
    if (v !== cachedPlan || measured !== s.brief.stats) {
      cachedPlan = v
      measured = s.brief.stats
      baseReach = numbers(s, v).reach
    }
    for (const [j, id] of runs.entries()) {
      if (id !== e.id) continue
      const i = j === 8 ? 27 : j
      const d = s.catalog.emitters[partNo(v.slots[i])]
      if (!d) continue
      const group = teammates(s, v, i)
      if (group[0] !== i) continue
      const range = Math.round((baseReach * d.span * s.catalog.lenses[v.lens].span) / 1000) / 10
      const state = reading(s, v, i, group)
      groups.push({
        slot: i,
        key: (i === 27 ? '无人机' : hotkey(i)) + (group.length > 1 ? '×' + group.length : ''),
        graphic: tile(idOf(v.slots[i])),
        name: s.catalog.hardware[idOf(v.slots[i])].name,
        within: e.distance <= range, range, state,
      })
    }
    return groups
  }
  function line(e) {
    const groups = groupsFor(e)
    if (!groups.length) return ''
    return '　' + groups.map(g => g.key).join(' / ') + (groups.some(g => g.within) ? '' : '　射程外')
  }
  function primaryTarget() {
    const v = plan()
    return v ? v.primary && runAt(s, v.primary - 1) : s.self?.fire || s.self?.sensors?.fire
  }
  function primaryGroup() {
    const v = plan()
    if (!v) return { key: 'F1', stamp: 'default' }
    if (!v.primary) return null
    const i = v.primary - 1
    const slots = teammates(s, v, i)
    const key = (i === 27 ? '无人机' : hotkey(i)) + (slots.length > 1 ? '×' + slots.length : '')
    return { key, stamp: [fingerprint(), i, slots.join(',')].join('/') }
  }
  function ordersFor(e) {
    const groups = groupsFor(e)
    for (const wave of s.self?.waves?.out || []) {
      const part = waveItem(s,wave.item)
      if (!part || wave.target !== e.id || wave.state === 'cooling' || onboard(part)) continue
      const pending = wave.state === 'acquire'
      const t = pending && s.sensorTrack?.(wave.target)
      const remaining = t ? t.left : wave.left
      const span = t ? t.total : wave.span
      groups.push({
        slot: wave.slot, serial: wave.serial, key: '中' + (wave.slot - 7), name: part.name,
        graphic: '<img class="fit-pic" alt="" draggable="false" src="/art/mill/' + part.art + '.webp">',
        within: true, last: !pending && !wave.repeat,
        state: { pending, remaining, fraction: t?.waiting || !span ? 0 : 1 - Math.min(1,remaining/span),
          label: pending ? '锁定中' : wave.state === 'miss' ? '干扰未命中' : !wave.repeat ? '末轮' : '循环中' },
      })
    }
    return groups
  }
  function stopGroup(i, id, serial) {
    if (serial) {
      const run = waveRun(s.self,i)
      if (run?.serial !== serial || run.target !== id) return
      const part = waveItem(s,run.item)
      if (part && !onboard(part)) pulse(i,part,1,serial)
      return
    }
    if (!plan() || !id || !Number.isInteger(i) || (i !== 27 && (i < 0 || i > 7))) return
    if (runAt(s, i) === id) cease(i, id)
  }
  // A primed group is a local intention, never a reservation. Resolve
  // the live head and all members again on the actual target click.
  function gun(i) {
    const v = plan()
    if (!v) {
      if (i !== -1 || primaryTarget() || !s.self || s.self.docked) return
      return { slot: -1, key: 'F1', stamp: [s.id,s.self.class || 0,s.self.id].join('/') }
    }
    if (!Number.isInteger(i) || i < 0 || i > 7 || s.self.docked || carried(s,v.hull)[i]) return
    const group = teammates(s,v,i)
    const slot = group[0], raw = v.slots[slot]
    if (!raw || off(raw) || s.catalog.hardware[idOf(raw)]?.active !== 'emitter' ||
        group.some(n=>runAt(s,n))) return
    return { slot, key: hotkey(slot), stamp: fingerprint() + '/' + group.join(',') }
  }
  function startGun(request, target) {
    const live = gun(request.slot)
    if (!live || live.slot !== request.slot || live.stamp !== request.stamp || invalidTarget()) return
    return law.fire('cycle', target, live.slot < 0 ? {} : channel(live.slot))
  }
  function release(binding,manage){
    const b=dropData(s)
    if(!b||b.key!==binding||plan()?.hull!==(s.self.class||0))return
    if(manage||!b.b)return scienceDesk(b.slot)
    return activate(b.slot)
  }
  function probe(binding, manage) {
    const bay=launchState(s)
    if(!bay || bay.key!==binding || plan()?.hull!==(s.self.class||0))return
    if(manage || !bay.round)return scienceDesk(bay.slot)
    return activate(bay.slot)
  }
  function screen(binding,core=false) {
    const x=core?s.brief?.batteries?.stabilizer:s.brief?.batteries?.screen
    const h=plan()?.hull
    if(!x||!s.self||s.self.docked||(s.self.class||0)!==h||s.brief.batteries.hull!==h||
        carried(s,h)[x.slot]!==x.device||carriedAt(s,h,x.slot)?.role!==(core?'stabilizer':'nullifier')||
        binding!==x.device+'-'+x.slot+'-'+s.brief.career.equipment.order)return
    return activate(x.slot)
  }
  return { line, html, plan, screen, probe, release, key, interacting: () => !!(menu || drag || hold), mainToggle, primaryTarget, primaryGroup, ordersFor, stopGroup, gun, startGun, menuKey: (ev) => !!menu && key(ev) }
}

function researchCell(s, v, i, raw) {
  const a = carriedAt(s, v.hull, i),
    m = s.self,
    key = hotkey(i)
  if (!a) return `<button class="fc-hole" type="button" disabled title="同步仪器">…</button>`
  if(a.group==='capital')return deviceButton(s,i,raw,a)
  if (a.group==='electronic') return waveCell(s,i,raw,a,key,labelOf(i))
  const cloak = a.role === 'shade',
    x = m.optics || {},
    now = s.now() * 1000
  const ring = a.role==='reclaimer' && raw>0 && m.reclaim?.find(r=>r.slot===i&&r.item===raw)
  const salvageTime=ring?ticks(ring.left):''
  const lit = cloak && x.device === raw
  const delay = cloak ? Math.max(0, Math.ceil(((x.ready || 0) - now) / 1000)) : 0
  const tune = cloak ? Math.max(0, Math.ceil(((x.calibrate || 0) - now) / 1000)) : 0
  const shield = lit ? Math.min(a.stats.grace, Math.max(0, Math.ceil((x.steady - now) / 1000))) : 0
  const mmss = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
  const arc = ring?1-Math.min(1,ring.left*200/a.stats.cycle):lit ? shield / a.stats.grace : delay ? (delay * 1000) / a.stats.repeat : 0
  const text =
    m.docked || raw < 0
      ? '打开装配'
      : a.role==='reclaimer'? (ring?'停止打捞':'打捞已锁定的残骸') : !cloak
        ? '前往勘探面板'
        : lit
          ? '解除光隐'
          : delay
            ? '冷却 ' + delay + ' 秒'
            : '启动光隐'
  const tip = [
    labelOf(i) + ' · ' + a.name + ' [' + key + ']',
    raw < 0 ? '已离线' : '',
    lit ? (shield ? '稳定保护 ' + mmss(shield) : '巡察镜可以发现本舰') : '',
    tune ? '重校感应器 ' + tune + ' 秒' : '',
    text,
    ring&&'第 '+(ring.attempts+1)+' 轮 · '+salvageTime+' · '+(s.entities.find(e=>e.id===ring.target)?.name||'残骸'),
    a.role==='reclaimer'&&(a.stats.reach/1000)+' km · '+(a.stats.cycle/1000)+' s / 轮 · 失败自动重试',
    cloak ? '光隐时需远离其他实体至少 2 km' : '',
    '右键查看装配',
  ]
    .filter(Boolean)
    .join('\n')
  return `<button type="button" class="fc-cell fc-lab${raw < 0 ? ' offline' : ''}${lit||ring ? ' executing' : ''}${delay ? ' pending' : ''}" data-key="lab-${i}-${raw}" data-flight="${i}" data-gear-type="${a.role}" style="--arc:${Math.min(360, arc * 360).toFixed(2)}deg" aria-keyshortcuts="${key}" title="${esc(tip)}" aria-label="${esc(text + ' · ' + a.name)}" ${cloak||a.role==='reclaimer' ? 'aria-pressed="' + !!(lit||ring) + '"' : ''}>
 <img class="fit-pic" src="/art/mill/${a.art}.webp" alt="" draggable="false"><i class="fc-bezel"></i><kbd>${fKey(i)}</kbd>
 ${raw < 0 ? '<em>停</em>' : ring?'<em>'+fmt(ring.left/5,1)+'</em>':lit ? '<em>' + (shield ? mmss(shield) : '隐') + '</em>' : delay ? '<em>' + (tune ? '校 ' + tune : delay) + '</em>' : ''}</button>`
}
