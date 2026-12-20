import { icon } from './icons.js'
import { carried, carriedAt, hotkey } from './fitdata.js'
import {
  at,
  body,
  clockText,
  controlsRead,
  duration,
  hotCycle,
  phase,
  rackState,
  readings,
  remaining,
  riskText,
} from './shipdevices.js'
import { kinds } from './aidlog.js'

const devices = new Map([
  ['shieldRelay', 'shield'],
  ['armorRelay', 'armor'],
  ['hullRelay', 'hull'],
  ['powerRelay', 'power'],
  ['triage', 'triage'],
])
const label = (kind) => kinds.get(kind) || ['分诊', 'rescue']
const finish = (kind) => kind === 'armor' || kind === 'hull'
const suffix = (kind) => (kind === 'power' ? ' GJ' : ' HP')

// Read the actual fittings, never a suggested loadout. Click only fires
// safe, single-shot transfers after the owner snapshot confirms the lock.
// Costly cores, access changes and non-green legal states go to the normal
// device review. No support button may authorize risk or fire a weapon.
export function aidGear(s, box, api) {
  const { send, read, panel, toast, local } = api
  const line = box.querySelector('.aw-caption')
  const strip = box.querySelector('.aw-rack')
  let layout = '',
    queried = '',
    due = 0,
    blockedUntil = 0
  let lastAim = '',
    stale
  const shown = new Map()
  function clear() {
    blockedUntil = due = 0
    queried = lastAim = ''
    stale = undefined
    if (shown.size) {
      shown.clear()
      layout = ''
      strip.replaceChildren()
    }
    box.hidden = true
  }
  function intent(b) {
    const gear = shown.get(+b.dataset.socket)
    return gear && [gear.unit, gear.run, gear.revision, gear.aim, gear.locked, gear.request].join('/')
  }
  function order(b, preview) {
    const k = +b.dataset.socket
    const args = shown.get(k)
    const a = carriedAt(s, body(s), k)
    if (!args || !a || a.id !== args.unit || !devices.has(a.role) || !s.self || s.self.docked) return
    const r = at(s, k)
    const review = () => panel.open('ship', rackState(s, k), true)
    const info = readings(s)
    if (
      preview ||
      a.role === 'triage' ||
      carried(s, body(s))[k] < 0 ||
      !info ||
      info.revision !== args.revision
    )
      return review()
    if ((r?.key || 0) !== args.run) return toast('设备状态已变，请重新查看', false)
    if (!r) {
      const id = args.aim
      if (!id || id !== s.selected || !local(id) || s.target()?.id !== id)
        return toast('请先选中队友、月井或跃桥', false)
      if (!s.pinned(id)) return toast(s.acquiring(id) ? '等待锁定完成' : '请先锁定支援目标', false)
      if (!args.locked || info === stale) return toast('设备数据同步中，请稍候', false)
      const unit = info.slots?.find((row) => row.slot === k && row.unit === a.id)
      if (!info.locked || info.target !== id || info.aid || !unit?.service || unit.block) return review()
      if (!unit.service.coverage) return toast('支援目标超出设备有效距离', false)
      if (a.role !== 'powerRelay' && !unit.service.applied) return toast('目标对应防护层完好', false)
    }
    hotCycle(s, k, a, { send, toast, panel, invalidTarget: () => !s.selected || !local(s.selected) })
  }
  function refresh(call) {
    if (!s.self || s.self.docked) return clear()
    const slots = new Map()
    carried(s, body(s)).forEach((value, i) => {
      const a = value && carriedAt(s, body(s), i)
      const kind = devices.get(a?.role)
      if (kind) slots.set(i, { a, kind, off: value < 0 })
    })
    if (!slots.size) return clear()
    box.hidden = false
    const aim = local(s.selected)
    const locked = aim && s.pinned(aim.id)
    const key = [
      s.id,
      s.scene.sector.id,
      s.scene.sector.orbit,
      body(s),
      s.selected,
      !!locked,
      call?.ref || 0,
    ].join('/')
    // Damage and a fresh request may arrive while the same ship is still
    // selected. Do not offer the previous cycle's estimate for that call.
    if (lastAim !== key) {
      lastAim = key
      stale = readings(s)
    }
    const now = performance.now()
    if (now >= blockedUntil && (key !== queried || now >= due) && !document.querySelector('#dialog')?.open) {
      controlsRead(s, read)
      queried = key
      due = now + 1000
      blockedUntil = now + 240
    }
    const info = readings(s)
    const ready = aim && locked && info !== stale && info?.locked && info?.target === aim.id
    const order = [...slots].map(([i, x]) => i + ':' + x.a.id).join(',')
    if (layout !== order) {
      strip.replaceChildren()
      for (const [i, { kind }] of slots) {
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.socket = i
        b.dataset.kind = kind
        b.innerHTML = icon(label(kind)[1], 13) + '<b>' + hotkey(i) + '</b><small></small><i></i>'
        strip.append(b)
      }
      layout = order
    }
    let note = aim
      ? aim.name +
        ' · ' +
        (!locked
          ? s.acquiring(aim.id)
            ? '锁定中'
            : '未锁定'
          : !ready
            ? '同步设备'
            : info.aid
              ? riskText(info.aid)
              : '已锁定')
      : '选中队友、月井或跃桥查看设备'
    let j = 0,
      best = 0
    shown.clear()
    for (const [i, { a, kind, off }] of slots) {
      const r = at(s, i)
      const u = info?.slots?.find((q) => q.slot === i && q.unit === a.id)
      const n = strip.children[j++]
      const target = s.fleet.members.find((m) => m.id === r?.target)
      const core = kind === 'triage'
      const response = call && aim && call.id === aim.id && call.kind === kind
      const details = [hotkey(i) + ' · ' + a.name]
      const estimate = ready && !core && u?.service
      if (u) {
        details.push('每轮 ' + (u.steps / 5).toFixed(1) + ' s · ' + (u.draw || 0) + ' GJ')
        if (u.fuel && u.count) {
          const available = (info.stock?.[u.fuel] || 0) + (info.tank?.[u.fuel] || 0)
          const fuel = s.products?.articles?.[u.fuel - 5000]?.name || '燃料'
          details.push(
            fuel + ' · 每轮 ' + u.count + ' 份 · 还可启动 ' + Math.floor(available / u.count) + ' 轮',
          )
        }
      }
      if (!core) details.push(finish(kind) ? '周期结束时结算' : '周期开始时结算')
      let value = off ? '离线' : label(kind)[0]
      if (r) {
        if (!core && !r.cold && aim && r.target === aim.id && (response || best < 8)) {
          best = response ? 10 : 8
          note =
            aim.name +
            ' · ' +
            label(kind)[0] +
            ' · ' +
            (finish(kind) ? '结算倒计时 ' : '周期剩余 ') +
            clockText(remaining(r))
        }
        value = clockText(remaining(r)).replace(' s', '')
        details.push([target?.name, phase(r), clockText(remaining(r))].filter(Boolean).join(' · '))
        details.push(r.repeat ? '点击以停止续转' : '本轮结束后自动停机')
      } else if (!off) {
        if (!core && aim && locked && !ready) details.push('已锁定，正在同步设备数据')
        else if (core) details.push('打开分诊确认页 · 锁定推进，禁止外部维修与供电')
        else if (u?.block) details.push(u.block)
        else if (ready && info.aid) details.push(riskText(info.aid) + ' · 打开支援确认页')
        else if (estimate) {
          const available = estimate.applied || 0
          const stage =
            (finish(kind) ? '末' : '初') +
            ' · ' +
            (estimate.coverage ? '预计 +' + available + suffix(kind) : '距离过远')
          details.push(aim.name + ' · 周期' + stage, '点击运行一轮')
          const score = (response ? 4 : 0) + (available ? 2 : 0) + (estimate.coverage ? 1 : 0)
          if (score > best) {
            best = score
            note = aim.name + ' · ' + label(kind)[0] + ' · 周期' + stage
          }
        } else details.push('选中同场队友并完成锁定')
      }
      details.push('右键查看设备详情')
      n.classList.toggle('running', !!r)
      n.classList.toggle('matching', !!response && !off)
      n.classList.toggle('offline', off)
      n.style.setProperty('--progress', r ? (100 * duration(r, a)).toFixed(1) + '%' : '0%')
      n.title = details.join('\n')
      n.setAttribute('aria-label', details.join(' · '))
      const caption = n.querySelector('small')
      if (value !== caption.textContent) caption.textContent = value
      shown.set(i, {
        unit: a.id,
        aim: aim?.id,
        request: call?.ref,
        locked: !!ready,
        run: r?.key || 0,
        revision: info?.revision,
      })
    }
    line.title = note
    if (line.textContent !== note) line.textContent = note
  }
  return { refresh, order, intent, clear }
}
