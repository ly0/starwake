import { icon, dist, escapeHTML as esc } from './icons.js'
import { updateDOM } from './controls.js'
import {
  clockLabel,
  dutyRecorder,
  prepareCase,
  sampleCase,
  labelOf,
  verdict,
  isOfficer,
  isOnDuty,
} from './dutytape.js'
import { planView, dutyPlot } from './dutyplot.js'
import { capsuleModel } from './capspec.js'
import { vesselInfo } from './vessels.js'

const choices = {
  patrol: '双舰巡缉',
  crime: '高安出警',
  sentry: '港区哨卫',
  expire: '嫌疑到期',
  local: '本地记录',
}
const pressure = { lock: '已锁定本舰', active: '正在攻击本舰', inbound: '在途信号' }
const clamped = (v, min, max) => Math.min(max, Math.max(min, v))
const plural = ['patrol', 'crime', 'sentry', 'expire', 'local']
const resetView = () => ({ spin: 0.69, pitch: 0.244, zoom: 1, wide: false })
const text = (n, s) => {
  if (n.textContent !== s) n.textContent = s
}
const pressed = (n, value) => {
  if (n.getAttribute('aria-pressed') !== String(value)) n.setAttribute('aria-pressed', String(value))
}
const jumpButton = (action, label, glyph) =>
  `<button type="button" data-dt="${action}" title="${label}" aria-label="${label}">${icon(glyph, 17)}</button>`

// The room receives an ordinary read-only scene and a catalogue. It has
// no transport, flight controls or mutation callbacks.
export function dutyRoom(s, view) {
  const dialog = document.querySelector('#duty-room')
  const record = dutyRecorder()
  const el = (q) => dialog.querySelector(q)
  const all = (q) => dialog.querySelectorAll(q)
  const control = (k) => el('[data-dt="' + k + '"]')
  let library, source, tape, models, mode, focus, elapsed, stamp, rate, playing, renderer
  let raf = 0,
    cycle = 0,
    drag,
    observer,
    pins,
    viewport,
    slider,
    plot,
    canvas
  const isOpen = () => dialog.open
  function reset() {
    cycle++
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    observer?.disconnect()
    renderer?.release()
    renderer =
      observer =
      stamp =
      models =
      focus =
      drag =
      source =
      tape =
      viewport =
      slider =
      plot =
      canvas =
        null
    pins = []
    playing = false
  }
  function close() {
    if (dialog.open) dialog.close()
    reset()
    dialog.replaceChildren()
  }
  function clear() {
    record.clear()
    if (dialog.open) close()
  }
  function settle() {
    if (isOpen() && !raf && !document.hidden) raf = requestAnimationFrame(draw)
  }
  function transport(on) {
    playing = on && tape.duration > 0
    const p = control('toggle')
    const caption = playing ? '暂停' : elapsed >= tape.duration ? '从头播放' : '播放'
    p.setAttribute('aria-label', caption)
    p.title = caption + ' [空格]'
    p.innerHTML = icon(playing ? 'pause' : 'play', 18)
    p.disabled = tape.duration === 0
    dialog.dataset.running = String(playing)
    stamp = performance.now()
    settle()
  }
  function seek(at, subject) {
    elapsed = clamped(at, 0, tape.duration)
    if (subject != null) focus = subject
    transport(false)
  }
  function choose(key) {
    if (!source.has(key)) return
    tape = prepareCase(source.get(key))
    mode = resetView()
    mode.wide = !renderer
    dialog.dataset.case = key
    for (const b of all('[data-case]')) pressed(b, b.dataset.case === key)
    text(
      el('.dt-zone'),
      tape.zone + '　' + tape.security.toFixed(1) + '　' + (tape.security >= 0.5 ? '高安' : '低安'),
    )
    text(
      el('.dt-source'),
      key === 'local'
        ? '本次连接 · 打开时截取'
        : '演示记录 · ' + (key === 'patrol' ? '旁观视角' : '雪岫视角'),
    )
    text(
      el('.dt-note'),
      key === 'local'
        ? '只保留本次连接最近一次接触的片段，最长 60 秒。最多显示八艘舰船，断线清空。'
        : '选择舰船查看追踪关系。标记与许可按当时的观察者视角显示。',
    )
    slider.max = tape.duration || 1
    slider.disabled = tape.duration === 0
    text(el('.dt-end'), clockLabel(tape.duration))
    el('.dt-events').innerHTML = tape.events
      .map(
        (e, i) =>
          `<button type="button" data-jump="${i}" aria-pressed="false"><time>${clockLabel(e.at)}</time><span>${esc(e.name)}</span></button>`,
      )
      .join('')
    el('.dt-ticks').innerHTML = tape.events
      .map((e) => `<i style="left:${(100 * e.at) / (tape.duration || 1)}%"></i>`)
      .join('')
    focus = tape.firstEvent?.focus
    seek(tape.firstEvent?.at || 0, focus)
  }
  function inspect(key) {
    focus = key
    if (renderer) mode = resetView()
    settle()
  }
  function roster(rows, selected) {
    const observer = rows.find((c) => c.permit === 'own')
    const sub = (c, tracked) => {
      if (isOfficer(c)) {
        if (isOnDuty(c)) return '当前没有追缉目标'
        return tracked ? '追踪 ' + tracked.name : '目标未记录'
      }
      if (c.pressure) return (c.flag ? labelOf(c) + ' · ' : '') + (pressure[c.pressure] || '')
      const officer = rows.find((r) => r.peer === c.key)
      return labelOf(c) + (officer ? ' · 被' + labelOf(officer) : '')
    }
    const card = (c) => {
      const peer = rows.find((q) => q.key === c.peer)
      const h = vesselInfo(c.model, s.catalog)
      const title = isOfficer(c)
        ? h.name + ' · ' + labelOf(c)
        : c.name + (c.model === capsuleModel ? ' · 太空舱' : '')
      const risk = c.permit
      const hint = c === observer ? '本舰' : verdict(c)
      return `<button type="button" data-key="v${c.key}" data-pick="${c.key}" aria-pressed="${selected === c}" data-rule="${risk || 'legal'}" data-identity="${esc(c.flag)}" title="${esc(title + ' · ' + sub(c, peer) + ' · ' + hint)}">
        <img src="media/hulls/${c.model}.webp" alt=""><span><strong>${esc(title)}</strong><small>${esc(sub(c, peer))}</small></span>
        <b>${hint}</b></button>`
    }
    updateDOM(el('.dt-list'), rows.map(card).join('') || '<p class="dt-empty">本次接触已结束</p>')
    const mate = selected && rows.find((q) => q.key === selected.peer || q.peer === selected.key)
    const partner = el('.dt-couple')
    if (mate) {
      const name = isOfficer(mate)
        ? vesselInfo(mate.model, s.catalog).name + ' · ' + labelOf(mate)
        : mate.name
      const action = isOfficer(mate) ? '被追踪 · 查看' : '正在追踪'
      const gap = Math.hypot(mate.x - selected.x, mate.y - selected.y, mate.z - selected.z)
      updateDOM(
        partner,
        `<button type="button" data-pick="${mate.key}">${icon('locate', 15)}
        <small>${action}</small><strong>${esc(name)}</strong><span>${dist(gap)}</span>${icon('right', 13)}</button>`,
      )
    } else updateDOM(partner, '')
    const heading = el('.dt-subject')
    if (selected) {
      const h = vesselInfo(selected.model, s.catalog)
      const tag = isOfficer(selected) ? h.name : selected.name
      const subline =
        (selected.model === capsuleModel
          ? h.name + ' · ' + h.family
          : isOfficer(selected)
            ? h.family
            : h.name + '级') +
        '　/　' +
        h.length +
        ' m'
      updateDOM(heading, `<b>${esc(tag)}</b><small>${esc(subline)}</small>`)
      text(el('.dt-health'), '护盾 ' + selected.shield + '　舰体 ' + selected.hp)
    } else {
      updateDOM(heading, '<b>已离场</b>')
      text(el('.dt-health'), '')
    }
  }
  function draw(now) {
    raf = 0
    if (!isOpen() || !tape || !viewport) return
    if (playing) {
      elapsed = Math.min(tape.duration, elapsed + Math.max(0, now - stamp) * rate)
      stamp = now
      if (elapsed >= tape.duration) transport(false)
    }
    const { rows, event, index } = sampleCase(tape, elapsed)
    let selected = rows.find((c) => c.key === focus)
    if (!selected) selected = rows.find((c) => c.key === event?.focus) || rows[0]
    const w = viewport.clientWidth,
      h = viewport.clientHeight
    if (w < 1 || h < 1) return
    const projection = renderer
      ? renderer.draw(tape, rows, selected, mode, w, h, elapsed)
      : planView(tape, rows, w, h)
    pins = dutyPlot(plot, projection, rows, selected, w, h, !renderer, mode.wide)
    dialog.dataset.view = !renderer ? 'flat' : mode.wide ? 'wide' : 'follow'
    pressed(control('wide'), mode.wide)
    pressed(control('follow'), !mode.wide)
    control('follow').disabled = !renderer
    viewport.dataset.frame = index
    slider.value = Math.round(elapsed)
    slider.setAttribute('aria-valuetext', clockLabel(elapsed))
    slider.style.setProperty('--dt-progress', (elapsed / (tape.duration || 1)) * 100 + '%')
    text(el('.dt-at'), clockLabel(elapsed))
    for (const b of all('[data-jump]')) pressed(b, tape.events[Number(b.dataset.jump)] === event)
    text(el('.dt-lesson b'), event?.name || '本地记录')
    text(el('.dt-lesson span'), event?.description || '')
    roster(rows, selected)
    if (playing) settle()
  }
  function watchPointer() {
    viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return
      viewport.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, spin: mode.spin, pitch: mode.pitch, id: e.pointerId }
    })
    viewport.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId || mode.wide) return
      mode.spin = drag.spin - (e.clientX - drag.x) * 0.009
      mode.pitch = clamped(drag.pitch + (e.clientY - drag.y) * 0.008, -1.44, 1.44)
      settle()
    })
    viewport.addEventListener('pointerup', (e) => {
      if (!drag || drag.id !== e.pointerId) return
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) {
        const rect = viewport.getBoundingClientRect()
        const point = pins.find(
          (p) => Math.hypot(e.clientX - rect.left - p.x, e.clientY - rect.top - p.y) < 20,
        )
        if (point) inspect(point.key)
      }
      drag = null
    })
    viewport.addEventListener('pointercancel', () => {
      drag = null
    })
    viewport.addEventListener(
      'wheel',
      (e) => {
        if (mode.wide) return
        e.preventDefault()
        mode.zoom = clamped(mode.zoom * Math.exp(e.deltaY * 0.001), 0.54, 2.8)
        settle()
      },
      { passive: false },
    )
    viewport.addEventListener('dblclick', (e) => {
      if (renderer && !e.target.closest('button')) {
        mode = resetView()
        settle()
      }
    })
  }
  async function open() {
    if (
      isOpen() ||
      !s.features?.safety ||
      !s.catalog ||
      document.querySelector('#safety-settings[open],#consequences[open]')
    )
      return
    const id = ++cycle
    const local = record.local()
    dialog.innerHTML = `<div class="dt-loading">正在读取回放…${jumpButton('quit', '关闭', 'close')}</div>`
    dialog.showModal()
    library ??= fetch(new URL('./media/duty.json', import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error('Unable to load example cases')
        return r.json()
      })
      .catch(() => {
        library = null
        return []
      })
    const [cases, art] = await Promise.all([
      library,
      view.available && !s.saver ? import('./dutyscene.js').catch(() => null) : null,
    ])
    if (id !== cycle || !dialog.open) return
    source = new Map(cases.map((t) => [t.key, t]))
    if (local) source.set('local', local)
    if (!source.size) {
      el('.dt-loading').firstChild.textContent = '回放暂时无法载入，请稍后重试。'
      return
    }
    const casesUI = plural
      .map(
        (key) =>
          `<button type="button" data-case="${key}" ${source.has(key) ? '' : 'disabled'}>${choices[key]}</button>`,
      )
      .join('')
    dialog.innerHTML = `
      <div class="dt-head">${icon('shield', 19)}<h2 id="dt-title">治安回放</h2><span class="dt-zone"></span>
        <span class="dt-live">回放期间航行继续</span>${jumpButton('quit', '关闭回放 [Esc]', 'close')}</div>
      <div class="dt-top" role="group" aria-label="选择记录">${casesUI}</div>
      <div class="dt-main">
        <div class="dt-field">
          <canvas class="dt-world" aria-hidden="true"></canvas><canvas class="dt-overlay" aria-hidden="true"></canvas>
          <div class="dt-camera"><button type="button" data-dt="follow">${icon('focus', 14)} 跟镜</button>
            <button type="button" data-dt="wide">${icon('overview', 14)} 全景</button></div>
          <div class="dt-source"></div>
          <div class="dt-subject"></div>
          <div class="dt-health"></div>
        </div>
        <div class="dt-roster">
          <div class="dt-heading"><b>现场舰船</b><span>当时交战许可</span></div>
          <div class="dt-list"></div><div class="dt-couple"></div>
          <p class="dt-note"></p>
        </div>
      </div>
      <div class="dt-console">
        <div class="dt-tools">
          ${jumpButton('toggle', '播放', 'play')}${jumpButton('restart', '回到开头', 'reset')}
          <time class="dt-at"></time><label class="dt-range"><span class="dt-ticks"></span><input aria-label="回放进度" type="range" min="0" step="1"></label>
          <time class="dt-end"></time><button type="button" data-dt="rate" title="切换回放速度">1×</button>
        </div>
        <div class="dt-events" role="group" aria-label="事件节点"></div>
        <div class="dt-lesson" aria-live="polite" aria-atomic="true"><b></b><span></span></div>
      </div>`
    viewport = el('.dt-field')
    plot = el('.dt-overlay')
    canvas = el('.dt-world')
    slider = el('.dt-range input')
    if (art) {
      try {
        renderer = art.dutyScene(canvas, s.catalog, settle)
      } catch {
        renderer = null
      }
    }
    if (!renderer) {
      text(control('wide'), '俯视图')
      canvas.hidden = true
    }
    observer = new ResizeObserver(settle)
    observer.observe(viewport)
    slider.addEventListener('input', () => seek(Number(slider.value)))
    watchPointer()
    rate = 1
    choose(source.has('patrol') ? 'patrol' : source.keys().next().value)
    control('toggle').focus({ preventScroll: true })
  }
  function toggle() {
    if (elapsed >= tape.duration) {
      elapsed = 0
      focus = null
    }
    transport(!playing)
  }
  dialog.addEventListener('click', (e) => {
    e.stopPropagation()
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const a = b.dataset
    if (a.dt === 'quit') return close()
    if (a.case) return choose(a.case)
    if (a.jump != null) {
      const event = tape.events[Number(a.jump)]
      return seek(event.at, event.focus)
    }
    if (a.pick != null) return inspect(Number(a.pick))
    if (a.dt === 'toggle') return toggle()
    if (a.dt === 'restart') return seek(0, tape.events[0].focus)
    if (a.dt === 'rate') {
      rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1
      text(b, rate + '×')
    } else if (a.dt === 'wide') mode.wide = true
    else if (a.dt === 'follow' && renderer) mode = resetView()
    settle()
  })
  dialog.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    close()
  })
  dialog.addEventListener('close', () => {
    if (!dialog.open && viewport) reset()
  })
  document.addEventListener('visibilitychange', () => {
    if (!dialog.open || !tape) return
    if (document.hidden) transport(false)
    else settle()
  })
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!dialog.open) return
      ev.stopImmediatePropagation()
      if (!tape) return
      if (ev.key === 'Escape') {
        ev.preventDefault()
        close()
        return
      }
      if (ev.code === 'Space' && !ev.target?.closest?.('button:focus-visible:not([data-dt=toggle])')) {
        ev.preventDefault()
        if (!ev.repeat) toggle()
      } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault()
        const d = ev.key === 'ArrowRight' ? 1 : -1
        seek(elapsed + d * (ev.shiftKey ? 1000 : 200))
      }
    },
    true,
  )
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-duty-open]')) open()
  })
  return { open, active: isOpen, clear, observe: () => record.observe(s) }
}
