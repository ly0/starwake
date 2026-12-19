import { vehicleSpec } from './capspec.js'
import { num } from './icons.js'
import { lightFlight, lightShell, lightIntro, lightDebrief, dist, km } from './lightpanel.js'
import { lightPlan, lightForecast, hasPassed, flyingLights } from './lightplan.js'
import { recorder, openTrace } from './lightlog.js'
import { lightTape } from './lighttape.js'
const ahead = (n) => (n < -0.0005 ? '−' : n > 0.0005 ? '+' : '')
const state = () => document.body.classList
const sec = (n) => (n / 5).toFixed(1) + ' s'

export function lightDesk(s, { view, act, send, toast, panel, route, audio }) {
  const root = document.createElement('section')
  root.id = 'light-desk'
  root.setAttribute('aria-label', '港外试航')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.hidden = true
  root.tabIndex = -1
  root.innerHTML = lightShell()
  document.body.append(root)
  const get = (key) => root.querySelector('[data-ll="' + key + '"]')
  const btn = (key) => root.querySelector('[data-lamp="' + key + '"]')
  const label = (k, val) => {
    const el = get(k)
    if (el && el.textContent !== val) el.textContent = val
  }
  const pick = (mode) => root.querySelector('[data-lamp-check="' + mode + '"]')
  const gate = (s) => s.scene?.sector
  const pad = () => s.entities.find((x) => x.kind === 'station')
  const tape = recorder()
  let stopTrace
  function returnToScore(focus = true) {
    if (!stopTrace) return
    stopTrace()
    stopTrace = null
    root.classList.remove('lc-review')
    if (focus) btn('trace')?.focus({ preventScroll: true })
  }
  function trace() {
    const r = flight()
    if (stopTrace || !r?.cut || r.stage !== 'finish') return
    root.classList.add('lc-review')
    stopTrace = openTrace(root, r, tape.reads(), s.brief.stats.drive, returnToScore)
  }
  const active = () => !root.hidden
  const here = () => !!(s.features?.lightRun && gate(s) && s.self && s.me && s.brief?.stats?.drive && pad())
  let index = 0,
    look = 'track',
    loaded = '',
    dismissed = -1,
    retry = 0,
    saved,
    silence = 0,
    past = '',
    lastCuts = -1,
    lastGate = 0,
    lastSide = false
  let pending = 0
  const obscured = []
  const flight = () => {
    const r = s.self?.lightRun
    return r?.start === dismissed ? null : r
  }
  const sight = () => {
    const r = active() && flight()
    if (
      !r ||
      r.stage === 'void' ||
      s.self?.docked ||
      !here() ||
      r.port !== gate(s).id + (gate(s).orbit || 0) * 4096
    )
      return null
    return r
  }
  const lens = () => look
  function setLens(name) {
    look = name
    for (const l of ['track', 'flank', 'free']) btn('lens-' + l).setAttribute('aria-pressed', String(name === l))
  }
  const hide = () => root.classList.remove('lc-quiet')
  function quiet() {
    if (flyingLights(flight()) && !s.tactical) root.classList.toggle('lc-quiet')
  }
  function say(note) {
    if (!active() || !note || note.startsWith('试航 ·') || note.startsWith('推进器增压')) return
    label('system', note)
    get('system').hidden = false
    clearTimeout(silence)
    silence = setTimeout(() => {
      get('system').hidden = true
    }, 3300)
  }
  function close(leave = false) {
    if (!active()) return false
    const r = flight()
    if (leave) {
      if (pending) send('lightRun', { mode: 'cancel', ref: pending })
      if (r) send('lightRun', { mode: 'exit', ref: r.start })
    }
    pending = 0
    returnToScore(false)
    tape.clear()
    for (const n of obscured.splice(0)) n.inert = false
    state().remove('light-training')
    clearTimeout(silence)
    get('system').hidden = true
    root.hidden = true
    hide()
    loaded = ''
    if (saved?.isConnected && saved.getClientRects().length) saved.focus({ preventScroll: true })
    else root.blur()
    saved = null
    return true
  }
  function open() {
    if (active()) return close(true)
    if (!document.querySelector('#disconnected').hidden) return
    if (document.querySelector('dialog:modal') || !document.querySelector('#checkAction').hidden) return
    if (!s.features?.lightRun) return toast('此服务端暂未开放港外试航', false)
    if (!here()) return toast('请在空间站所在航区打开试航', false)
    if (!['idle', 'cruise'].includes(s.self.action) && !s.self.docked) return toast('请先结束当前航行指令', false)
    if (state().contains('cinema')) act('hide')
    if (panel.folded()) panel.close()
    s.passing.close()
    s.throttle.close()
    s.rescue.close()
    s.pilotage.close(true)
    s.vertical.close()
    if (s.wayGlass.active()) s.wayGlass.toggle()
    s.soundings.escape()
    if (s.finder.active()) s.finder.close()
    view.leaveWorld()
    saved = document.activeElement
    for (const n of document.body.children) {
      if (n === root || n.id === 'viewport' || n.id === 'disconnected' || n.inert || n.tagName === 'SCRIPT')
        continue
      obscured.push(n)
      n.inert = true
    }
    state().add('light-training')
    root.hidden = false
    root.focus({ preventScroll: true })
    dismissed = -1
    retry = 0
    loaded = ''
    setLens('track')
    sync()
  }
  function ready(c) {
    if (pending && performance.now() < retry) return ['请求中', '等待港务确认', true]
    if (s.self.docked) return ['离港', '在港外起步', false]
    if (s.self.boostTicks) return ['等待增压', '剩余 ' + sec(s.self.boostTicks), true]
    if (s.self.action !== 'idle') return ['先收油', '保持当前惯性', false]
    if (s.self.speed || s.self.helm?.motion?.some(Boolean))
      return ['等待停稳', '余速 ' + num(s.self.speed) + ' m/s', true]
    if (s.self.energy < c.cost) return ['能量不足', '需要 ' + c.cost + ' 点', true]
    if (s.self.fire || s.self.sensors?.fire) return ['停止交战', '请先结束交战', true]
    return [c.cost ? '增压出发' : '全推力出发', '由当前船位起步', false]
  }
  function launch() {
    const m = s.self
    if ((pending && performance.now() < retry) || !here() || flyingLights(flight())) return
    if (m.docked) return act('undock')
    if (m.action !== 'idle') return act('stop')
    const c = lightPlan(s.brief.stats.drive, index)
    if (ready(c)[2]) return
    const sector = gate(s)
    if (!Number.isSafeInteger(s.scene.frame)) return say('等待航区时钟')
    retry = performance.now() + 850
    route.interrupt()
    pending = s.scene.frame + 1
    if (
      !send('lightRun', {
        mode: 'start',
        value: index,
        price: c.cost,
        item: sector.orbit || 0,
        slot: m.class || 0,
        origin: sector.id + 1,
        ref: pending,
      })
    )
      pending = 0
    sync()
    setTimeout(() => {
      if (active()) sync()
    }, 900)
  }
  function order(pct) {
    const r = flight()
    if (r?.stage !== 'power') return
    if (!pct) return act('stop')
    send('cruise', { origin: gate(s).id + 1, item: gate(s).orbit || 0, value: pct })
  }
  function fillAfter(r) {
    const button = btn('again')
    const c = lightPlan(s.brief.stats.drive, index)
    const advice = ready(c)
    button.disabled = advice[2]
    const txt =
      advice[2] || s.self.action !== 'idle' ? advice[0] : c.cost ? '再增压 · ' + c.cost + ' 能量' : '再飞一次'
    if (button.textContent !== txt) button.textContent = txt
  }
  function instrument(r) {
    const m = s.self
    const speed = m.helm?.motion ? Math.hypot(...m.helm.motion) * 0.001 : m.speed
    const driven = r.stage === 'power'
    const power = driven ? m.helm?.percent || 100 : 0
    const pulse = m.boostTicks || 0
    const f = lightForecast(r, s.brief.stats.drive, speed, power, pulse)
    const seen = r.through || [0, 0]
    const n = seen.filter(Boolean).length
    const next = r.gates[n]
    const fail = r.gates.some((g, i) => g.mark && seen[i] && !hasPassed(g, seen[i]))
    for (const [i, g] of r.gates.entries()) {
      if (!g.mark) continue
      const v = seen[i]
      label('through' + i, v ? num(v) + ' m/s' : dist(Math.max(0, g.mark - r.at / 1000)))
      pick(i).dataset.ok = v ? (hasPassed(g, v) ? 'yes' : 'no') : ''
    }
    if (n !== lastGate && n) audio.cue(fail ? 'lightMiss' : 'lightClear')
    lastGate = n
    const second = driven && r.index === 1 && n === 1 && power > 53
    if (second && !lastSide) audio.cue('lightQuiet')
    lastSide = second
    let hint = '',
      action = ''
    if (!driven) {
      action = fail ? '过线速度未达标' : '已断推　·　惯性滑行'
      hint = '预计再滑 ' + dist(f.coast) + '　·　等待停稳'
    } else if (second) {
      action = '降到 45% 推力'
      hint = '进入慢行水道　·　按 4 或点 45%'
    } else if (f.left <= 2) {
      action = f.left ? '准备断推' : '现在收油'
      hint = f.offset > 1100 ? '已越过预定停点' : '按空格或点下方收油'
    } else {
      action = fail
        ? '过线速度未达标'
        : pulse
          ? '增压中　' + sec(pulse)
          : next?.mark
            ? '接近 ' + (n + 1) + ' 号灯'
            : '接近断推位置'
      hint = fail
        ? '继续观察停点，或收油退出'
        : next?.max
          ? '控制航速　' + num(next.min) + '–' + num(next.max) + ' m/s'
          : '保持 ' + power + '% 推力　·　注意下方收油提示'
    }
    if (driven && !second && f.left <= 5 && lastCuts > 5) audio.cue('lightBrake')
    if (!driven && lastCuts >= 0) audio.cue('lightCut')
    lastCuts = driven ? f.left : -1
    label('instruction', action)
    label('explain', hint)
    label('speed', num(m.speed))
    label('ETA', driven ? '按当前推力 · 距收油' : '预计停稳')
    label('seconds', driven ? (f.left === 0 ? '收油' : sec(f.left)) : f.seconds.toFixed(1) + ' s')
    label('error', ahead(f.offset) + dist(Math.abs(f.offset)))
    label('projection', driven ? '现在断推 · 偏差' : '预计停点偏差')
    label('over', km(r.at / 1000))
    label('predicted', km(f.point))
    label('power', driven ? power + '% 推力' : '滑行中')
    root.dataset.ready = driven && f.left <= 5 && !second ? 'cut' : second ? 'slow' : ''
    for (const pct of [25, 45, 75, 100]) {
      const b = btn('trim' + pct)
      b.setAttribute('aria-pressed', String(power === pct))
      b.disabled = !driven
    }
    btn('cut').disabled = !driven
    lightTape(root.querySelector('canvas'), r, f)
  }

  function sync() {
    const entrance = document.querySelector('[data-lights]')
    if (entrance) entrance.hidden = !s.features?.lightRun || !pad()
    if (!active()) return
    if (!here()) return close()
    const m = s.self,
      d = s.brief.stats.drive
    const r = flight()
    if (r && r.start >= pending) pending = 0
    tape.sample(r, m, d)
    if (r) index = r.index
    const flying = flyingLights(r)
    const page = flying ? 'flight' : r ? 'finish' : 'intro'
    const key = [
      page,
      index,
      r?.start,
      m.class || 0,
      ...(page === 'intro'
        ? [d.cruise, d.peak, d.mass, d.inertia, d.cost, s.brief.career.lightsBook?.[index]?.mm]
        : []),
    ].join(':')
    if (loaded !== key) {
      returnToScore(false)
      loaded = key
      if (!flying) hide()
      root.dataset.page = page
      root.dataset.ready = ''
      get('content').innerHTML = flying
        ? lightFlight(r)
        : r
          ? lightDebrief(r, s.brief.career.lightsBook?.[index])
          : lightIntro(s, index)
      btn('exit').innerHTML = (flying ? '退出并收油' : '返回') + ' <kbd>Esc</kbd>'
      if (past === 'flight' && page === 'finish') audio.cue(r.medal ? 'reward' : 'lightMiss')
      past = page
      lastCuts = -1
      lastGate = 0
      lastSide = false
    }
    root.querySelector('.lc-camera').hidden = !sight() || s.tactical
    btn('quiet').hidden = !flying || s.tactical
    if (s.tactical) hide()
    label('departure', pad().name)
    label('ship', vehicleSpec(s.catalog, m.class || 0).name + '　·　' + num(d.cruise) + ' m/s')
    label('energy', '能量 ' + m.energy)
    label('shield', '护盾 ' + Math.round((100 * m.shield) / Math.max(1, m.maxShield)) + '%')
    label('hull', '舰体 ' + Math.round((100 * m.hull) / Math.max(1, m.maxHull)) + '%')
    if (flying) return instrument(r)
    if (r) return fillAfter(r)
    const [action, note, disabled] = ready(lightPlan(d, index))
    if (btn('go').textContent !== action) btn('go').textContent = action
    btn('go').disabled = disabled
    label('ready', note)
  }
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-lamp]')
    if (!b || b.disabled || !active()) return
    const op = b.dataset.lamp
    if (op === 'trace') return trace()
    if (op === 'quiet') return quiet()
    if (op === 'exit') return close(true)
    if (op.startsWith('lens-')) return setLens(op.slice(5))
    if (pending && performance.now() < retry) return
    if (op.startsWith('course')) {
      index = Number(op.slice(6))
      sync()
      btn('course' + index)?.focus({ preventScroll: true })
      return
    }
    if (op === 'go' || op === 'again') return launch()
    if (op === 'back') {
      dismissed = flight()?.start ?? -1
      if (dismissed !== -1) send('lightRun', { mode: 'exit', ref: dismissed })
      sync()
      return
    }
    if (op === 'cut') return order(0)
    if (op.startsWith('trim')) return order(Number(op.slice(4)))
  })
  function key(ev) {
    if (!active()) return false
    if (ev.isComposing) return true
    if (stopTrace) {
      if (ev.key === 'Escape' || (ev.altKey && ev.code === 'KeyU')) {
        ev.preventDefault()
        if (!ev.repeat) returnToScore()
        return true
      }
      const shift = ev.shiftKey ? 5 : 1
      if (
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)
      ) {
        ev.preventDefault()
        const slider = root.querySelector('.lc-log input')
        const step = Number(slider.value)
        slider.value =
          ev.key === 'Home'
            ? slider.min
            : ev.key === 'End'
              ? slider.max
              : String(step + (ev.key === 'ArrowLeft' ? -shift : shift))
        slider.dispatchEvent(new Event('input'))
        slider.focus({ preventScroll: true })
      }
      if (ev.code !== 'Tab') return true
    }
    if (ev.code === 'Space' && pending) {
      ev.preventDefault()
      if (!ev.repeat) {
        send('lightRun', { mode: 'cancel', ref: pending })
        pending = 0
      }
      return true
    }
    if (ev.metaKey) return true
    if (ev.code === 'Tab') {
      hide()
      const list = [...root.querySelectorAll('button:not(:disabled),input[type=range]')].filter(
        (b) => b.getClientRects().length,
      )
      const i = list.indexOf(document.activeElement)
      if (list.length && (i === -1 || (ev.shiftKey && i === 0) || (!ev.shiftKey && i === list.length - 1))) {
        ev.preventDefault()
        list[ev.shiftKey ? list.length - 1 : 0].focus()
      }
      return true
    }
    if (ev.key === 'Enter') return true
    if (ev.code === 'Space' && !flyingLights(flight()) && ev.target.closest?.('#light-desk button')) return true
    if (ev.ctrlKey && ev.code !== 'Space') return true
    ev.preventDefault()
    if (ev.repeat) return true
    if (ev.key === 'Escape' || (ev.altKey && ev.code === 'KeyU')) {
      if (root.classList.contains('lc-quiet')) hide()
      else close(true)
    } else if (ev.code === 'KeyH') quiet()
    else if (ev.code === 'Space') order(0)
    else if (ev.code === 'Digit4') order(45)
    else if (ev.code === 'Digit1') order(100)
    return true
  }
  window.addEventListener('resize', () => {
    if (active()) sync()
  })
  return {
    active,
    open,
    key,
    sight,
    lens,
    sync,
    say,
    reset: () => {
      dismissed = -1
      close()
    },
  }
}
