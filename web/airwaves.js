// Optional hints for the existing story. The header, scanner, shortcuts,
// manual flight and the J window keep their normal behaviour.
import { icon, dist, escapeHTML as esc } from './icons.js'
import { $, pads, portrait, bar } from './ui.js'
import { updateDOM } from './controls.js'
import { airGuide } from './airscript.js'
import { airTrace } from './airplot.js'

export function airwaves(s, { panel, act, send, select, audio, toast, fold, makeSpace }) {
  const tray = $('#mission'),
    call = $('#air-call'),
    live = $('#air-live'),
    plot = airTrace()
  let key,
    active = false,
    last = '',
    clicked = 0,
    received = 0
  const available = () => s.id && s.brief?.career && s.scene && s.me && s.self && s.catalog?.campaign
  const connected = () => $('#disconnected').hidden
  function remember() {
    if (!s.id || key === 'swAir:' + s.id) return
    key = 'swAir:' + s.id
    active = localStorage.getItem(key) === '1'
    if (active && innerWidth < 900 && $('#overview.collapsed') && $('#radio.collapsed')) fold('Mission', false)
    last = ''
    clicked = 0
    received = 0
    plot.reset()
  }
  function set(on) {
    if (!available()) return
    remember()
    localStorage.setItem(key, on ? '1' : '0')
    active = on
    if (!on) {
      last = ''
      plot.reset()
    }
    sync()
  }
  function show(on = !active || tray.classList.contains('collapsed'), inBook = false) {
    if (!available()) return
    if (on) {
      if (tray.classList.contains('collapsed')) {
        makeSpace()
        fold('Mission', false)
      }
      tray.scrollTop = 0
    }
    const ping = !active && on
    set(on)
    const agent = s.catalog.campaign[s.brief.career.chapter]?.agent
    if (ping && !s.scene.armada && agent != null && connected()) audio.cue('air' + agent)
    // In a compact hangar or on a plotted route, this tray is hidden.
    // The same guidance stays accessible alongside the active chapter.
    if (on && !inBook && !s.scene.armada && !live.getClientRects().length) panel.open('tasks', { tab: 'story' })
  }
  function signature(g, b) {
    return JSON.stringify([
      s.id,
      g.idx,
      b.page,
      b.options,
      b.pick,
      b.op,
      b.target,
      b.claim,
      b.desk,
      s.scene.sector.id,
      s.scene.sector.orbit || 0,
    ])
  }
  function actions(g, inside = false) {
    return g.buttons
      .map((b, i) => {
        if (inside && b.page === 'tasks' && b.options.tab === 'story') return ''
        const code = esc(signature(g, b)),
          hint = b.key ? `<kbd>${b.key}</kbd>` : ''
        return `<button type="button" data-key="${code}" data-air="${i}" data-proof="${code}" title="${esc(b.label + (b.key ? ' [' + b.key + ']' : ''))}">${esc(b.label)}${hint}</button>`
      })
      .join('')
  }
  function chapter(g) {
    const n = s.catalog.campaign.length,
      idx = Math.min(g.idx, n - 1)
    const q = g.q || s.catalog.campaign[idx]
    const agent = s.catalog.agents[q.agent]
    const slim = g.end ? '15/15' : s.brief.career.achieved + '/' + q.qty
    const count = g.end ? '终章' : pads(idx + 1) + ' / ' + pads(n)
    return `<button type="button" class="air-id" data-key="${g.idx}" data-page="tasks" data-tab="story" title="打开任务中心 [J]">
   <span class="air-mini">${esc(g.end ? '航篇完结' : q.title)} <em>${slim}</em></span>${portrait(agent.portrait, agent.name)}<span><b>${esc(agent.name)} <small>${count}</small></b><strong>${g.end ? '航篇完结' : esc(q.title)}</strong></span>${icon('right', 14)}</button>`
  }
  function progress(g) {
    const q = g.q
    if (!q) return ''
    const n = s.brief.career.achieved
    return `<div class="air-goal"><span>${esc(q.hint)}</span><b>${n}/${q.qty}</b></div>${bar(n, q.qty, g.ready ? 'success' : 'accent')}`
  }
  function target(g) {
    const e = g.focus
    if (!e || !Number.isFinite(e.distance)) return ''
    return `<button class="air-signal" data-air-pick="${esc(e.id)}" data-key="${esc(e.id)}" title="在总览选中目标">${icon('target', 14)} <span>${esc(e.name)}</span><b>${dist(e.distance)}</b></button>`
  }
  function atDesk() {
    if (!available()) return ''
    const g = airGuide(s)
    return `<div class="air-story"><button type="button" data-do="air" class="air-story-call" aria-pressed="${active}" title="随航提示 [Alt+X]">${icon('scan', 15)} 随航${active ? '中' : '提示'}<span>${active ? '收起' : '开启'}</span></button>${active ? `<div class="air-voice">${esc(g.text)}</div><div class="air-keys">${actions(g, true)}</div>` : ''}</div>`
  }
  function fleetHint(report) {
    if (!connected()) return '正在接回舰船遥测…'
    if (report.result === 'held') return '初始奇点已沉没。白昼舰队守住了晨昏线。'
    if (report.result === 'lost') return '永昼王座已沉没。下次接管后尽早集火初始奇点。'
    const target = report.flags[1]
    if (s.self.fire === target)
      return '主炮正在攻击初始奇点。切换镜头仍会继续射击，点「停火」结束攻击。'
    if (s.self.fire) return '正在攻击其他目标。点「停火」后，再点「选敌旗舰」。'
    if (s.selected !== target) return '点「选敌旗舰」，选中蚀日舰队的初始奇点。'
    const track = s.self.sensors?.tracks?.find((c) => c.id === target)
    if (!track) return '已选中初始奇点。按 L 或点「锁定」，等锁定完成再开火。'
    if (track.left) return '正在锁定初始奇点。等锁定完成再开火。'
    return '已锁定初始奇点。按 F1 或点「攻击」，启动主炮。'
  }
  function sync() {
    if (!available()) return
    remember()
    if (call.hidden) call.hidden = false
    const battle = s.scene.armada
    const label = battle
      ? active ? '关闭会战提示' : '查看会战提示'
      : active ? '返回任务追踪' : '接通随航提示'
    if (call.getAttribute('aria-label') !== label) {
      call.title = label + ' [Alt+X]'
      call.setAttribute('aria-label', label)
      call.setAttribute('aria-pressed', String(active))
    }
    tray.classList.toggle('on-air', active && !battle)
    if (!active) {
      if (live.firstChild) {
        updateDOM(live, '')
        delete $('#modules').dataset.coach
      }
      return
    }
    // The drill has its own objectives. Keep the flagship controls
    // available and never lead a pilot out of the fight to mine.
    if (battle) {
      const text = fleetHint(battle)
      if (live.dataset.stage !== 'armada' || live.textContent !== text) {
        live.dataset.stage = 'armada'
        delete $('#modules').dataset.coach
        updateDOM(live, `<div class="air-voice" role="status" aria-live="polite">${esc(text)}</div>`)
      }
      last = ''
      return
    }
    const g = airGuide(s)
    const stamp = [g.idx, g.ready ? 'ready' : 'listen'].join('.')
    if (last && stamp !== last && connected()) {
      if (g.ready) audio.cue('reward')
      else if (g.q) audio.cue('air' + g.q.agent)
    }
    const hint =
      g.buttons[0]?.key && connected() && !tray.classList.contains('collapsed') && !s.brief.trial
        ? g.buttons[0].op
        : ''
    const modules = $('#modules')
    if (modules.dataset.coach !== hint) modules.dataset.coach = hint
    last = stamp
    const stage = g.ready ? 'ready' : g.end ? 'done' : g.q.event
    if (live.dataset.stage !== stage) live.dataset.stage = stage
    if (!connected()) plot.reset()
    const chart = connected() && !g.end ? plot.render(s) : ''
    const rest = connected() ? '' : `<p class="air-link">正在接回舰船遥测…</p>`
    updateDOM(
      live,
      chapter(g) +
        progress(g) +
        `<div class="air-voice" role="status" aria-live="polite">${esc(g.text)}</div>` +
        target(g) +
        chart +
        rest +
        `<div class="air-keys">${actions(g)}</div>`,
    )
  }
  function dispatch(e) {
    const el = e.target.closest('[data-air],[data-air-trim],[data-air-pick]')
    if (!el || !active || !available()) return
    const book = !!el.closest('#dialog')
    e.stopPropagation()
    if (e.detail) el.blur()
    if (!connected()) return toast('等候重新接入，指令尚未发送', false)
    const g = airGuide(s),
      b = g.buttons[+el.dataset.air]
    const expired = () => toast('随航提示已更新，请重新选择', false)
    if (el.hasAttribute('data-air-trim')) return s.throttle.toggle()
    if ('airPick' in el.dataset) {
      if (g.focus?.id !== el.dataset.airPick) return expired()
      return select(g.focus.id)
    }
    if (!b || signature(g, b) !== el.dataset.proof) return expired()
    const now = performance.now()
    // A double click on the old reward must not act on a new chapter.
    if (now < clicked && b.op !== 'stop' && b.op !== 'cease') return
    if (b.page) return panel.open(b.page, b.options, book)
    if (b.claim != null) {
      if (!g.ready || now < received) return
      if (send('chapter', { item: b.claim })) {
        received = now + 850
        clicked = now + 550
        if (book) panel.close()
        audio.cue('click')
      }
      return
    }
    if (book) panel.close()
    if (b.desk) return s.lightDesk.open()
    if (b.pick) return select(b.pick)
    if (!b.op) return
    if (b.target) {
      if (!s.entities.some((x) => x.id === b.target)) return expired()
      select(b.target)
    }
    clicked = now + 360
    act(b.op)
  }
  live.addEventListener('click', dispatch)
  $('#dialog').addEventListener('click', dispatch)
  call.addEventListener('click', (e) => {
    if (e.detail) call.blur()
    show()
  })
  return {
    sync,
    show,
    reset() {
      plot.reset()
      if (active) sync()
    },
    desk: atDesk,
    toggleDesk() {
      show(!active, true)
      panel.refresh()
    },
    active: () => active,
  }
}
