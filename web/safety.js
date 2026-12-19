import { icon, escapeHTML as esc } from './icons.js'
import { updateDOM } from './controls.js'
import {
  levels,
  safetyLevel,
  prevents,
  patrolOn,
  warrant,
  orderGrid,
  attentionText,
  sampleSeconds,
} from './mandate.js'

const agencies = { police: '执法舰', marshal: '巡缉舰', sentry: '哨卫' }
const riskName = { criminal: '刑事', suspect: '嫌疑' }
const selectedRule = (w) => {
  if (w.blocked) return '不可交战'
  if (w.risk) return '受保护'
  if (w.right && !w.hostile) return '双方许可'
  return '可交战'
}

// A button links two visible objects. The target on a public ship belongs
// to that ship. It does not grant any rights to the pilot following the link.
export function responsePair(s, e, w = warrant(s, e)) {
  if (!w || !e || e.remote) return
  const officer = patrolOn(s, e)
  if (officer) return { peer: officer, label: agencies[officer.flag] + '追踪中', officer }
  if (!agencies[e.flag] || !e.target || e.kind !== 'guard') return
  const peer = s.entities.find((q) => q.id === e.target && q.kind === 'player' && !q.docked)
  if (peer) return { peer, label: '追踪 ' + (peer.id === s.id ? '本舰' : peer.name), officer: e }
}

// The protection setting is independent of the station grade, contact
// identity, incoming lock state and private bi-lateral permission.
export function safetyDesk(s, { send, select, ask, toast }) {
  const button = document.querySelector('#safety-button')
  const sheet = document.querySelector('#safety-settings')
  const line = document.querySelector('#threat-readout')
  let session,
    returnTo,
    reviewRequest,
    serial = 0
  const scope = () => ({
    pilot: s.id,
    ...orderGrid(s),
    level: safetyLevel(s),
    until: sampleSeconds(s) + 30,
  })
  const valid = (entry) =>
    entry &&
    s.self &&
    s.scene &&
    s.features?.safety &&
    entry.pilot === s.id &&
    entry.origin === orderGrid(s).origin &&
    entry.item === orderGrid(s).item &&
    entry.level === safetyLevel(s) &&
    entry.until > sampleSeconds(s)
  const current = () => s.target?.()
  const enabled = () => !!(s.self && s.scene && s.features?.safety)
  const refreshSetting = () => {
    const from = session.level
    const to = Number(sheet.querySelector('input:checked').value)
    const apply = sheet.querySelector('[data-safety-apply]')
    apply.disabled = from === to
    apply.dataset.level = levels[to].code
    apply.textContent = from === to ? '已生效' : to === 2 ? '确认关闭保护' : '启用' + levels[to].name
    const summary = sheet.querySelector('#safety-effect')
    const ctx = session.cause
    const note = ctx
      ? prevents(s, ctx.mode, to)
        ? '此档仍会拦截这次' + ctx.action + '。'
        : '更改后需要重新下令，原操作不会自动执行。'
      : to < from
        ? '将停止新档位禁止的任务，已生效的计时不变。'
        : to > from
          ? '这会放宽限制，执行有风险的操作前仍须确认。'
          : '适用于当前飞行员，换船和重新登录后保留。'
    summary.textContent = note
  }
  function open(cause) {
    if (!enabled() || sheet.open || document.querySelector('#consequences').open) return false
    reviewRequest = null
    session = { ...scope(), cause }
    const { level } = session
    const sector = s.scene.sector
    const e = current()
    const w = warrant(s, e)
    const location =
      sector.name + ' · ' + sector.security.toFixed(1) + (sector.security >= 0.5 ? ' 高安' : ' 低安')
    let context = '控制本舰能否执行会触发治安处罚的操作。选择目标和单独锁定不受影响。'
    if (cause && e) {
      const consequence =
        cause.mode === 'criminal'
          ? sector.security >= 0.5
            ? '会触发刑事标记和执法响应'
            : '会触发刑事标记，进入高安将被追缉'
          : '会触发嫌疑标记，其他人可合法交战'
      context =
        e.name +
        ' · ' +
        (cause.action === '支援' ? '传输护盾' : e.immortal ? '不可损坏，尝试交战仍' : '交战') +
        consequence +
        '。本次操作已取消。'
    } else if (w && !w.blocked && e?.id !== s.id) {
      context =
        e.name +
        ' · ' +
        selectedRule(w) +
        '。' +
        (w.risk ? '主动交战会触发' + riskName[w.risk] + '标记。' : '与此目标交战无需降低保护。')
    }
    sheet.innerHTML = `<form>
      <div class="sf-head">${icon('shield', 19)}<h2 id="safety-title">${cause ? '已拦截' + cause.action : '交战保护'}</h2><small>${esc(location)}</small>
        <button type="button" aria-label="关闭" data-safety-cancel>${icon('close', 17)}</button></div>
      <div class="sf-core">
        <p id="safety-context">${esc(context)}</p>
        <fieldset>
          <legend>选择保护等级</legend>
          ${levels
            .map(
              (a, i) => `<label data-level="${a.code}">
            <input type="radio" name="degree" value="${i}" ${i === level ? 'checked' : ''}>
            ${icon('shield', 22)}
            <span><strong>${a.name}</strong>${i === level ? '<small>当前</small>' : ''}<span>${a.effect}</span></span>
          </label>`,
            )
            .join('')}
        </fieldset>
        <p id="safety-effect" role="status"></p>
        <div class="sf-actions"><button type="button" data-safety-cancel>返回</button>
          <button type="submit" data-safety-apply disabled></button></div>
      </div>
    </form>`
    refreshSetting()
    button.setAttribute('aria-expanded', 'true')
    const anchor = document.activeElement
    returnTo = anchor?.closest?.('button,[tabindex]') || button
    sheet.showModal()
    sheet.querySelector('input:checked').focus({ preventScroll: true })
    return true
  }
  // WebKit can keep sending keys to a radio in a closed dialog. Leave
  // native restoration untouched when it has already succeeded.
  function restoreFocus() {
    if (sheet.open || !sheet.contains(document.activeElement)) return
    const next = returnTo?.isConnected && returnTo.getClientRects().length ? returnTo : button
    next.focus({ preventScroll: true })
    if (sheet.contains(document.activeElement)) document.activeElement.blur()
  }
  sheet.addEventListener('close',restoreFocus)
  function close() {
    session = null
    if (sheet.open) sheet.close()
    button.setAttribute('aria-expanded', 'false')
    restoreFocus()
    returnTo = null
  }
  function hideReadout() {
    line.hidden = true
    // A departed contact's counterpart, permission and name must leave
    // the DOM together. Clear through the same renderer so re-selecting
    // the same ship also rebuilds its controls on the next encounter.
    if (line.firstChild) updateDOM(line, '')
    delete line.dataset.rule
  }
  function reset() {
    reviewRequest = null
    close()
    button.hidden = true
    hideReadout()
  }
  function stale() {
    close()
    reviewRequest = null
    toast('保护设置、航区或目标已变化，请重新核对。', false)
  }
  sheet.addEventListener('cancel', () => close())
  sheet.addEventListener('change', () => {
    if (session) refreshSetting()
  })
  sheet.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-safety-cancel]')) close()
  })
  sheet.addEventListener('submit', (ev) => {
    ev.preventDefault()
    if (!valid(session) || (session.cause && current()?.id !== session.cause.target)) return stale()
    const level = Number(sheet.querySelector('input:checked')?.value)
    if (!levels[level] || level === session.level) return
    // Only the authoritative self record changes the HUD, even if this
    // request loses the connection or another action moves to a new grid.
    send('safety', { ...orderGrid(s), ref: session.level + 1, mode: levels[level].code })
    close()
  })
  button.addEventListener('click', () => open())
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-safety-open]')) open()
  })
  window.addEventListener(
    'keydown',
    (ev) => {
      if (sheet.open) {
        // WebKit can skip buttons in its default keyboard mode. Keep the
        // dialog operable even there, with one tab stop for the radio group.
        if (ev.key === 'Tab' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
          const stops = [...sheet.querySelectorAll('button:enabled,input:checked')]
          const at = stops.indexOf(document.activeElement)
          ev.preventDefault()
          stops[(at + (ev.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus()
        }
        ev.stopImmediatePropagation()
        return
      }
      const control = ev.target?.closest?.('#safety-button,#threat-readout,[data-safety-open]')
      if (!control || ev.metaKey || ev.altKey || ev.ctrlKey || ev.shiftKey || ev.isComposing) return
      // Focus-visible may still be false at keydown after pointer input in
      // Firefox. Never let the flight shortcut swallow a focused idle button.
      // In flight, plain Space after a mouse click and Ctrl+Space still brake.
      const idle = s.self?.docked || !s.self?.action || s.self.action === 'idle'
      if (ev.key === 'Enter' || (ev.code === 'Space' && (idle || control.matches(':focus-visible'))))
        ev.stopImmediatePropagation()
    },
    true,
  )
  function draw() {
    button.hidden = !enabled()
    if (!enabled()) {
      if (sheet.open || reviewRequest) reset()
      return
    }
    if (session && (!valid(session) || (session.cause && current()?.id !== session.cause.target))) stale()
    if (reviewRequest && (!valid(reviewRequest) || current()?.id !== reviewRequest.target))
      reviewRequest = null
    const level = levels[safetyLevel(s)]
    const key=s.features?.equipment && s.brief?.career?.equipment?.ships?.[s.self.class||0] ? 'Alt+Shift+S' : 'Alt+F1'
    if (button.dataset.level === level.code&&button.getAttribute('aria-keyshortcuts')===key) return
    button.setAttribute('aria-keyshortcuts',key)
    button.dataset.level = level.code
    button.querySelector('b').textContent = level.name
    button.title = level.name + ' · ' + level.effect + ' ['+key+']'
    button.setAttribute('aria-label', '交战保护 · ' + level.name)
  }
  function readout(e, w) {
    if (
      !enabled() ||
      !e ||
      !w ||
      s.self.docked ||
      e.remote ||
      !(
        w.player ||
        w.hostile ||
        e.kind === 'guard' ||
        e.kind === 'trader' ||
        (['gate', 'station'].includes(e.kind) && s.self.sensors?.tracks?.some((t) => t.id === e.id))
      )
    ) {
      hideReadout()
      return
    }
    const pair = responsePair(s, e, w)
    const other = pair && pair.peer.id !== s.id
    const risk = w.risk === 'criminal' ? '交战会被追缉' : '交战会成为嫌疑人'
    const text =
      pair?.label ||
      attentionText[w.pressure] ||
      w.blocked ||
      (w.risk ? risk : w.right && !w.hostile ? '仅限双方' : w.short)
    const label = selectedRule(w)
    const settings = !other && w.risk && !w.blocked
    const action = other ? '选中' + pair.peer.name : settings ? '查看交战保护' : '查看交战规约'
    const mood = w.blocked ? 'block' : w.risk ? 'guard' : w.right && !w.hostile ? 'duel' : 'clear'
    const note = w.blocked || (w.risk ? '主动交战将触发' + riskName[w.risk] + '标记' : w.detail)
    line.dataset.rule = mood
    line.hidden = false
    updateDOM(
      line,
      `<button type="button" data-act="law" aria-label="${esc(label + ' · ' + note + ' · 查看交战规约')}" title="${esc(note)}">
      ${icon(w.blocked || w.risk ? 'shield' : 'target', 14)}<b>${label}</b></button>
      <button type="button" ${other ? 'data-related="' + esc(pair.peer.id) + '" data-subject="' + esc(e.id) + '"' : settings ? 'data-safety-open aria-haspopup="dialog"' : 'data-act="law"'}
        aria-label="${esc(text + ' · ' + action)}" title="${esc(action)}">
        <span>${esc(text)}</span>${icon('right', 13)}</button>`,
    )
  }
  line.addEventListener('click', (ev) => {
    const n = ev.target.closest('[data-related]')
    if (!n) return
    ev.stopPropagation()
    const e = current()
    const peer = responsePair(s, e)?.peer
    if (peer && e.id === n.dataset.subject && peer.id === n.dataset.related && peer.id !== s.id)
      select(peer.id, true)
  })
  // Third-party permissions are never taken from a projected public record.
  // Solicit only the risk of this shield transfer, then bind the response
  // to this pilot, grid, receiver and still-selected ship.
  function cancelReview() {
    reviewRequest = null
  }
  function review(e) {
    if (!enabled() || sheet.open || document.querySelector('#consequences').open) return false
    reviewRequest = {
      ...scope(),
      target: e.id,
      name: e.name,
      ref: ++serial,
      hull: s.self.class || 0,
      cutoff: performance.now() + 5000,
    }
    const sent = send('aidCheck', { ...orderGrid(s), target: e.id, ref: serial })
    if (!sent) cancelReview()
    return sent
  }
  function receive(m) {
    const req = reviewRequest
    if (!req || req.ref !== m.ref || req.target !== m.target) return
    reviewRequest = null
    if (
      performance.now() >= req.cutoff ||
      document.visibilityState === 'hidden' ||
      document.querySelector('dialog[open]')
    )
      return stale()
    const mode = m.risk
    const check = () =>
      valid(req) &&
      current()?.id === req.target &&
      current()?.name === req.name &&
      !current()?.docked &&
      !s.self.docked &&
      !['slip', 'cross'].includes(s.self.action) &&
      (s.self.class || 0) === req.hull &&
      current()?.distance <= 16
    if (!check() || sheet.open || document.querySelector('#consequences').open) return stale()
    const commit = () =>
      send('activate', { item: 3, slot: req.item + 1, origin: req.origin, mode, target: req.target })
    if (mode === '') return commit()
    if (!Object.hasOwn(riskName, mode)) return stale()
    if (prevents(s, mode)) return open({ target: req.target, mode, action: '支援' })
    ask({
      mode,
      tag: riskName[mode] + '风险',
      heading: '确认传输护盾？',
      name: req.name,
      note: '目标的公开标记或现有交战关系会影响支援。',
      details: [
        mode === 'suspect'
          ? '将获得 15 分钟嫌疑标记，所有飞行员可合法交战。'
          : '将获得 15 分钟刑事标记，在高安区会被执法舰追缉。',
        '支援生效后会继承目标剩余的交战计时。锁定结束时会再次核对条件。',
      ],
      agree: '确认支援',
      check,
      commit,
    })
  }
  return { draw, readout, open, reset, review, receive, cancelReview }
}
