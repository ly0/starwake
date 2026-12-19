import { escapeHTML as esc, icon, kinds } from './icons.js'
import { fieldInfo, tabLimit } from './watchplan.js'
import { planKey, ownerOf } from './watchlayout.js'
import {
  encodeOverview,
  decodeOverview,
  overviewFile,
  readOverviewFile,
  readRecent,
  rememberOverview,
  historyKey,
} from './overviewlink.js'
import { previousDesk, snapshotDesk, appendPlans, writeDesk } from './overviewtransfer.js'

const channels = { chat: '本地', team: '舰队', union: '军团', coalition: '联盟' }
const button = (op, glyph, label) =>
  `<button type="button" data-share-op="${op}">${icon(glyph, 15)}<span>${label}</span></button>`
const count = (n) => n + ' 套方案'
const titleOf = ({ library, layout }) =>
  count(library.plans.length) + ' · ' + layout.windows.length + ' 个独立窗口'
const storage = () => {
  try {
    return localStorage
  } catch {}
}
const timestamp = (ms) =>
  new Date(ms).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const groups = (tabs, top, active, label) =>
  `<section class="os-group"><h4>${icon('watchWindows', 14)}${esc(top)}</h4><div>${tabs
    .map(
      (k) =>
        `<span class="${active === k ? 'current' : ''}">${esc(k.startsWith('p:') ? k.slice(2) : label(k))}</span>`,
    )
    .join('')}</div></section>`

export function overviewShare(s, { layout, label, send, toast, install }) {
  const node = document.createElement('dialog')
  node.id = 'overview-share'
  node.setAttribute('aria-labelledby', 'overview-share-title')
  node.innerHTML = `<header>${icon('watchWindows', 21)}<strong id="overview-share-title">总览分享与备份</strong>
    <span class="grow"></span>${button('close', 'close', '关闭')}</header>
    <div class="os-tabs">
      ${button('mine', 'overview', '我的设置')}
      ${button('recent', 'reset', '最近查看')}
      ${button('backup', 'returnTab', '替换前')}
      <span class="grow"></span>
      ${button('import', 'dock', '导入文件')}
      <input type="file" id="os-file" accept="application/json,.json" hidden>
    </div>
    <main></main>
    <footer><output role="status"></output><div class="os-actions"></div></footer>`
  document.body.append(node)
  const find = (q) => node.querySelector(q)
  const header = (op) => find('[data-share-op="' + op + '"]')
  const content = find('main'),
    actions = find('.os-actions'),
    message = find('output')
  const { library } = s.watchlist
  let page,
    source,
    incoming,
    selected,
    recipient,
    allWindows,
    confirm,
    focus = -1,
    revision = 0
  let recent
  try {
    recent = readRecent(storage()?.getItem(historyKey))
  } catch {
    recent = []
  }
  const msg = (text, issue = false) => {
    message.textContent = text
    message.classList.toggle('issue', issue)
  }
  const capture = () => snapshotDesk(library, layout, storage())
  const allowed = (ch) =>
    ch === 'chat' || (ch === 'team' && s.fleet?.code) || (ch === 'union' && s.social?.guild) ||
    (ch === 'coalition' && s.social?.guild?.alliance)
  function open(index, channel) {
    if (node.open || !s.self || !s.scene) return
    recipient = allowed(channel || s.channel) ? channel || s.channel : 'chat'
    if (index != null && !library.plans[index]) index = null
    show('mine', capture(), null, index)
    node.showModal()
    header('mine').focus({ preventScroll: true })
  }
  function receive(code, sender) {
    if (node.open || document.querySelector('dialog[open]')) return
    const decoded = decodeOverview(code)
    if (!decoded) return toast('无法读取总览，请确认分享版本', false)
    recent = rememberOverview(recent, code, Date.now())
    try {
      storage()?.setItem(historyKey, JSON.stringify(recent))
    } catch {}
    recipient = allowed(s.channel) ? s.channel : 'chat'
    show('incoming', decoded, sender + ' 分享的总览')
    node.showModal()
    header('close').focus({ preventScroll: true })
  }
  function close() {
    revision++
    node.close()
  }

  function navigation() {
    for (const k of ['mine', 'recent', 'backup']) header(k).setAttribute('aria-pressed', String(page === k))
    header('recent').querySelector('span').textContent = '最近查看 ' + recent.length + '/15'
    header('backup').disabled = !previousDesk(storage())
  }
  function history() {
    revision++
    page = 'recent'
    confirm = false
    navigation()
    content.innerHTML =
      `<section class="os-history"><h3>最近打开的共享总览</h3>` +
      (recent.length
        ? recent
            .map(({ code, time }, i) => {
              const item = decodeOverview(code)
              return `<button type="button" data-recent="${i}">${icon('watchWindows', 17)}
          <b>${esc(item.library.plans[0]?.name || '窗口布局')}</b><span>${titleOf(item)}</span>
          <time>${esc(timestamp(time))}</time>${icon('right', 13)}</button>`
            })
            .join('')
        : '<p>点击聊天中收到的总览后，可以从这里再次打开。</p>') +
      '</section>'
    actions.innerHTML = button('mine', 'overview', '返回我的设置')
    msg('只在本机保留最近打开的 15 份共享设置。')
  }
  function show(type, data, name, index) {
    revision++
    page = type
    source = data
    incoming = name
    confirm = false
    const plans = source.library.plans
    selected = new Set(index == null ? plans.map((_, i) => i) : [index])
    focus = index ?? (source.library.active >= 0 ? source.library.active : 0)
    allWindows = index == null && source.layout.windows.length > 0
    navigation()
    content.innerHTML = `<div class="os-overview">
      <section class="os-picker">
        <div class="os-summary"><h3>${esc(incoming || '本机已保存的方案')}</h3><small>${titleOf(source)}</small></div>
        <label class="os-check"><input type="checkbox" data-tick-all>全选 <span class="grow"></span><small>点击方案名称可预览筛选条件</small></label>
        <div class="os-list">${
          plans.length
            ? plans
                .map((p, i) => {
                  const group = ownerOf(source.layout, planKey(p))
                  return `<div class="os-plan"><input type="checkbox" data-tick="${i}" aria-label="选择${esc(p.name)}">
            <button type="button" data-inspect-plan="${i}"><b>${esc(p.name)}</b>
            <small>${p.fields.map((k) => esc(fieldInfo[k].short)).join(' · ')}</small>
            <em>${group ? '窗口 ' + group.id : '主总览'}</em></button></div>`
                })
                .join('')
            : '<p>暂无自定义标签。可按 Alt+O 保存一套筛选方案。</p>'
        }</div>
        <label class="os-check os-layout"><input type="checkbox" data-with-windows>包含窗口分组和排列顺序</label>
      </section>
      <section class="os-preview"><div class="os-detail"></div><div class="os-groups"></div></section>
    </div>`
    content.scrollTop = 0
    if (index != null) find('[data-inspect-plan="' + index + '"]')?.scrollIntoView({ block: 'nearest' })
    draw()
    renderDetail()
  }
  function renderDetail() {
    if (!find('.os-detail')) return
    for (const b of node.querySelectorAll('[data-inspect-plan]'))
      b.setAttribute('aria-pressed', String(+b.dataset.inspectPlan === focus))
    const p = source.library.plans[focus]
    const desc = p
      ? [
          p.range ? '最远 ' + p.range + ' km' : '距离不限',
          { all: '全部关系', fleet: '仅同队', outside: '仅非队友' }[p.relation],
          p.keepLocks ? '保留锁定' : '按类型过滤锁定项',
          p.showDocked ? '显示停靠目标' : '隐藏停靠目标',
          { police: '治安对象', lawful: '可交战', incoming: '对我行动' }[p.interest],
          { match: '显示匹配标记', focus: '仅显示重点标记', normal: '全部空间标记' }[p.marks],
          { ports: '空间站与星门', belts: '折航矿带' }[p.destination],
        ].filter(Boolean)
      : []
    find('.os-detail').innerHTML = p
      ? `<h3>${icon('overview', 16)}${esc(p.name)}</h3>
      <p>${esc(desc.join(' · '))}</p><h4>${p.types.length} 种对象</h4>
      <p>${p.types.map((k) => esc(kinds[k] || k)).join('、')}</p><h4>数据列</h4>
      <p>${p.fields.map((k) => esc(fieldInfo[k].label)).join('、')}<br>按${esc(fieldInfo[p.sort].label)}${p.ascending ? '升序' : '降序'}</p>`
      : '<h3>窗口布局</h3><p>使用内置的快捷筛选。</p>'
    const main = source.library.plans.filter((q) => !ownerOf(source.layout, planKey(q))).map(planKey)
    const active = source.library.plans[source.library.active]
    find('.os-groups').innerHTML =
      (main.length ? groups(main, '主总览', active && planKey(active), label) : '') +
      source.layout.windows.map((w) => groups(w.tabs, '独立窗口 ' + w.id, w.active, label)).join('')
  }
  const subset = () => source.library.plans.filter((_, i) => selected.has(i))
  const complete = () => selected.size === source.library.plans.length
  function payload() {
    if (allWindows && complete()) return encodeOverview(source.library, source.layout)
    const plans = subset()
    return encodeOverview({ plans, active: plans.indexOf(source.library.plans[source.library.active]) })
  }
  function draw() {
    const size = selected.size,
      own = page === 'mine'
    const total = find('[data-tick-all]')
    total.indeterminate = !complete() && size > 0
    total.checked = complete() && size > 0
    total.disabled = !source.library.plans.length
    for (const b of node.querySelectorAll('[data-tick]')) b.checked = selected.has(+b.dataset.tick)
    const group = find('[data-with-windows]')
    group.disabled = !complete() || !source.layout.windows.length
    group.checked = !!(allWindows && complete())
    const empty = !size && !group.checked
    const remaining = tabLimit - library.plans.length
    if (confirm) {
      actions.innerHTML = button('cancel', 'left', '返回') + button('apply', 'check', '确认替换')
      msg('将替换当前的 ' + titleOf({ library, layout }) + '。可通过「替换前」恢复。', true)
      return
    }
    actions.innerHTML =
      button('save', 'undock', '导出文件') +
      (own
        ? `<select aria-label="分享频道" data-recipient>${Object.entries(channels)
            .map(
              ([k, label]) =>
                `<option value="${k}" ${allowed(k) ? '' : 'disabled'} ${recipient === k ? 'selected' : ''}>${label}频道</option>`,
            )
            .join('')}</select>` + button('send', 'send', '发送到' + channels[recipient])
        : button('replace', 'returnTab', page === 'backup' ? '恢复这份设置' : '替换总览…') +
          button('append', 'plus', '添加 ' + size + ' 套'))
    header('save').disabled = empty
    if (own) {
      header('send').disabled = empty || !s.features?.overviewLinks || !allowed(recipient)
      msg(
        !s.features?.overviewLinks
          ? '当前服务仅支持文件导出。'
          : '只分享筛选、数据列、标记和选中的窗口分组。请核对方案名称与频道。',
      )
    } else {
      header('append').disabled = !size || size > remaining
      header('replace').disabled = !complete() || empty
      msg(
        size > remaining
          ? '主总览还可添加 ' + remaining + ' 套，请减少勾选数量或整套替换。'
          : '添加会保留当前配置，同名方案自动编号。整套替换需要再次确认。',
      )
    }
  }

  function apply(append) {
    const before = capture()
    const next = append
      ? appendPlans(before, subset())
      : page === 'backup' && (allWindows || !source.layout.windows.length)
        ? source
        : decodeOverview(payload())
    if (!next) return msg('所选方案不可用，请重新选择。', true)
    if (!writeDesk(storage(), before, next)) return msg('本机未能保存备份，已保留当前方案。', true)
    close()
    s.watchlist.closeEditor()
    install(next, append)
    toast(append ? '已添加 ' + count(selected.size) : '已替换总览，可在「替换前」恢复', true)
  }
  async function importFile(file) {
    const serial = ++revision
    if (!file || file.size > 65536) return msg('请选择不超过 64 KiB 的总览文件。', true)
    let code
    try {
      code = readOverviewFile(await file.text())
    } catch {}
    if (serial !== revision || !node.open) return
    if (!code) return msg('无法读取方案，请选择星潮导出的 JSON 文件。', true)
    show('file', decodeOverview(code), '文件预览')
  }
  node.onchange = (ev) => {
    const b = ev.target,
      d = b.dataset
    if (b.id === 'os-file') {
      const file = b.files[0]
      b.value = ''
      if (file) void importFile(file)
      return
    }
    const confirmBefore = confirm
    confirm = false
    if (d.tick != null) {
      if (b.checked) selected.add(+d.tick)
      else selected.delete(+d.tick)
    } else if (d.tickAll != null) selected = new Set(b.checked ? source.library.plans.map((_, i) => i) : [])
    else if (d.withWindows != null) allWindows = b.checked
    else if (d.recipient != null && allowed(b.value)) {
      recipient = b.value
      header('send').querySelector('span').textContent = '发送到' + channels[recipient]
      header('send').disabled = !s.features?.overviewLinks || header('save').disabled
      if (!confirmBefore) return
    }
    draw()
  }
  node.onclick = (ev) => {
    const b = ev.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    if (d.inspectPlan != null) {
      focus = +d.inspectPlan
      renderDetail()
      return
    }
    if (d.recent != null) {
      const item = recent[+d.recent]
      if (item) show('incoming', decodeOverview(item.code), '最近查看 · ' + timestamp(item.time))
      return
    }
    switch (d.shareOp) {
      case 'close':
        return close()
      case 'mine':
        return show('mine', capture())
      case 'recent':
        return history()
      case 'import':
        return find('#os-file').click()
      case 'backup': {
        const pkg = previousDesk(storage())
        if (pkg) show('backup', pkg, '替换前的本机设置')
        else msg('暂无可用的备份。', true)
        return
      }
      case 'save': {
        const file = new Blob([overviewFile(payload())], { type: 'application/json' })
        const a = document.createElement('a')
        a.download = 'starwake-overviews.json'
        a.href = URL.createObjectURL(file)
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10000)
        return
      }
      case 'send':
        if (page !== 'mine' || !allowed(recipient) || !s.features?.overviewLinks)
          return msg('频道暂不可用，请重新选择。', true)
        if (send(recipient, { overview: payload() })) close()
        else msg('尚未连接服务器。', true)
        return
      case 'append':
        return apply(true)
      case 'replace':
      case 'cancel':
        confirm = d.shareOp === 'replace'
        draw()
        header(confirm ? 'cancel' : 'replace').focus()
        return
      case 'apply':
        if (confirm && complete()) apply(false)
    }
  }
  node.oncancel = (ev) => {
    if (confirm) {
      ev.preventDefault()
      confirm = false
      draw()
    } else revision++
  }
  for (const kind of ['keydown', 'keyup'])
    window.addEventListener(
      kind,
      (ev) => {
        if (node.open) ev.stopImmediatePropagation()
      },
      true,
    )
  return { open, receive }
}
