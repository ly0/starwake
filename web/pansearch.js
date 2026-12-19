import { escapeHTML as esc, icon, num } from './icons.js'
import { starNumber, stars, gradeTint } from './galaxy.js'
import { orbitOf } from './astrometry.js'
import { kinds, sections, makeSearch, prepareIndex, skyCard, chartIndex } from './starseek.js'
import { destinations, personal, library, recommendations } from './docksearch.js'
import { preview, figure } from './searchpreview.js'

const batch = 48
const examples = [
  '本星系 星门',
  '跳数≤2 空间站',
  '星系:黑洞',
  '类型:矿带 蓝冰',
  '惯性',
  '鲸灯',
  '仓库:',
  '星系:0064',
]
const chip = (text) => `<button type="button" data-term="${esc(text)}">${esc(text)}</button>`
const entry = (key, glyph, title, extra = '') =>
  `<button type="button" data-pan="${key}" title="${title}" aria-label="${title}" ${extra}>${icon(glyph, 18)}</button>`
const compact = () => matchMedia('(max-width: 620px)').matches
function body() {
  return `<div class="pan-shell">
  <div class="pan-top">
   <h2 id="pan-label">${icon('search', 20)}<span>全域搜索</span></h2>
   <div class="pan-query">
    <input type="text" id="pan-query" role="combobox" aria-controls="pan-list" aria-expanded="true" aria-autocomplete="list" aria-label="搜索星系、站点、物资或功能" maxlength="96" placeholder="名称、拼音、首字母或星系编号" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"/>
    ${entry('clear', 'close', '清空搜索', 'hidden')}
    <kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
   </div>
   ${entry('help', 'infoBook', '搜索语法和示例', 'aria-expanded="false" aria-controls="pan-help"')}
   ${entry('close', 'close', '关闭全域搜索')}
  </div>
  <div class="pan-tabs" role="group" aria-label="限定搜索范围">
   ${Object.entries(sections)
     .map(
       ([k, v]) =>
         `<button type="button" data-section="${k}" aria-pressed="${k === 'all'}">${v}<small></small></button>`,
     )
     .join('')}
  </div>
  <div class="pan-columns">
   <section class="pan-rail" aria-label="搜索结果">
    <div class="pan-status"><b role="status" aria-live="polite"></b><span></span></div>
    <div class="pan-viewport"><div id="pan-list" role="listbox" aria-label="搜索结果列表"></div></div>
    <div class="pan-foot">
      <span></span>
      ${entry('prev', 'left', '上一页')}<output aria-label="结果页码"></output>${entry('next', 'right', '下一页')}
    </div>
   </section>
   <section class="pan-preview" aria-label="选中项预览">
    <button class="pan-back" type="button" data-pan="back">${icon('left', 16)}搜索结果</button>
    <div class="pan-paper"></div>
    <div class="pan-choices" role="group" aria-label="可打开的面板"></div>
   </section>
   <section id="pan-help" hidden>
    <div><h3>组合搜索</h3>${entry('dismiss', 'close', '收起帮助')}</div>
    <p>输入中文、拼音或首字母。试试「曙光」、「shuguang」或「sgxx」。按空格分隔条件，按星系编号搜索可用 #0064。</p>
    <div class="pan-examples">${examples.map(chip).join('')}</div>
    <p>用「类型:行星」「类型:卫星」「类型:空间站」或「类型:星门」指定对象。多个类型可并列，其他条件需要同时满足。</p>
    <p>「本星系」「高安」「低安」「安等≥0.7」「跳数≤3」按所在星系筛选。跳数按最少星门数计算。目标预览会计入你的安等与避让设置，不计途经点。</p>
    <p>按 ↑ ↓ 选中，回车打开详情或面板。按 Esc 返回。航行、装配和交易均需要在相应面板内操作。</p>
   </section>
  </div>
 </div>`
}
export function panSearch(s, { directory, panel, toast }) {
  const root = document.createElement('dialog')
  root.id = 'pan-search'
  root.setAttribute('aria-labelledby', 'pan-label')
  root.innerHTML = body()
  document.body.append(root)
  const el = (q) => root.querySelector(q)
  const launch = document.querySelector('#pan-launch'),
    input = el('#pan-query'),
    list = el('#pan-list'),
    help = el('#pan-help')
  const pane = el('.pan-paper'),
    choices = el('.pan-choices'),
    rail = el('.pan-rail'),
    side = el('.pan-preview')
  const search = makeSearch()
  const recent = []
  let found,
    rows = [],
    selected = -1,
    offset = 0,
    section = 'all',
    cards = [],
    privateRows = [],
    universe = '',
    source = '',
    picked,
    actions = []
  let frame,
    composing = false,
    backFocus,
    canPreview = false,
    loading = false
  function keyInfo(row) {
    const remote = row.section === 'sky' || row.section === 'site'
    const state = remote
      ? `<i style="color:${gradeTint(stars[row.id].security)}">${stars[row.id].security.toFixed(1)}</i>`
      : ''
    const position = remote && row.kind === 'star' ? '#' + starNumber(row.id) + ' · ' : ''
    return `<span class="pan-pic">${figure(s, row, true)}</span><span class="pan-names"><strong>${esc(row.name)}${state}</strong><small>${position}${esc(row.sub)}</small></span>
     <span class="pan-end"><span>${kinds[row.kind]}</span><small>${esc(row.measure || row.shortcut || row.meta || '')}</small></span>${icon('right', 13)}`
  }
  function restoreRecent() {
    return recent
      .map((k) => {
        const m = /^([swb])(\d+)(?:-(\d+))?$/.exec(k)
        if (m) return skyCard(+m[2], m[3] == null ? null : +m[3], m[1] === 'b')
        if (/^[rc]\d+$/.test(k)) {
          const place = chartIndex().hierarchy.find((r) => r.key === k)
          return place ? { ...place, section: 'sky' } : null
        }
        return cards.find((row) => row.key === k)
      })
      .filter(Boolean)
  }
  function setPreview(on) {
    canPreview = on
    const narrow = compact()
    root.classList.toggle('pan-reading', narrow && on)
    rail.inert = !help.hidden || (narrow && on)
    side.inert = !help.hidden || (narrow && !on)
    input.setAttribute('aria-expanded', String(!rail.inert))
  }
  function details(row) {
    pane.scrollTop = 0
    choices.replaceChildren()
    actions = []
    picked = row
    if (!row) {
      pane.innerHTML = `<div class="pan-empty">${icon('search', 28)}<b>试试组合搜索</b><div class="pan-examples">${examples.slice(0, 5).map(chip).join('')}</div></div>`
      return
    }
    side.style.setProperty('--tint', row.tint)
    pane.innerHTML = preview(s, row)
    actions = destinations(row)
    choices.innerHTML = actions
      .map((d, i) => `<button type="button" data-action-index="${i}">${esc(d.label)}${icon('right', 15)}</button>`)
      .join('')
  }
  function choose(index, peek = false) {
    selected = Math.max(0, Math.min(rows.length - 1, index))
    const target = rows[selected]
    const option = list.querySelector('[data-record="' + selected + '"]')
    for (const item of list.children)
      if (item.hasAttribute('aria-selected')) item.setAttribute('aria-selected', String(option === item))
    if (option) {
      input.setAttribute('aria-activedescendant', option.id)
      option.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else input.removeAttribute('aria-activedescendant')
    if (peek && compact()) {
      input.blur()
      setPreview(true)
      el('.pan-back').focus({ preventScroll: true })
    }
    if (!compact() || canPreview || !target) details(target)
    else picked = target
  }
  function page(start = 0, position = 0) {
    const pages = Math.ceil(found.size / batch)
    offset = Math.max(0, Math.min(Math.max(0, pages - 1) * batch, start))
    rows = found.slice(offset, batch)
    const quick = found.empty && section === 'all',
      none = found.size === 0
    el('.pan-status b').textContent = quick
      ? recent.length
        ? '最近使用与推荐'
        : '从这里开始'
      : found.error || num(found.size) + ' 条结果'
    el('.pan-status span').textContent =
      loading && section === 'private'
        ? '同步仓库中…'
        : quick
          ? stars[s.scene.sector.id].name
          : '相关度 · 最少跳数'
    el('.pan-foot span').textContent = compact() ? '轻触查看详情' : '↑ ↓ 选择　↵ 打开　Esc 返回'
    el('.pan-foot output').textContent = pages > 1 ? 1 + offset / batch + ' / ' + pages : ''
    el('[data-pan="prev"]').disabled = offset === 0
    el('[data-pan="next"]').disabled = offset + batch >= found.size
    for (const key of ['prev', 'next']) el('[data-pan="' + key + '"]').hidden = pages < 2
    list.innerHTML = none
      ? `<div class="pan-empty">${icon('search', 28)}<b>${found.error ? '请检查搜索条件' : section === 'private' ? '没有匹配的个人项目' : '未找到匹配项'}</b>
    <p>${section === 'private' ? '可查随舰货物、星港库存、个人航标和配装方案。' : '换个关键词，或减少筛选条件。'}</p><div class="pan-examples">${examples.slice(0, 4).map(chip).join('')}</div></div>`
      : rows
          .map(
            (
              row,
              n,
            ) => `<div class="pan-result" role="option" aria-selected="false" id="pan-choice-${n}" data-record="${n}" data-kind="${row.kind}" data-code="${row.key}" aria-posinset="${offset + n + 1}" aria-setsize="${found.size}" style="--tint:${row.tint}">
       ${keyInfo(row)}</div>`,
          )
          .join('')
    list.parentNode.scrollTop = 0
    choose(position)
  }
  function run(keep = false) {
    if (!root.open) return
    cancelAnimationFrame(frame)
    frame = 0
    const previous = keep ? picked?.key : null
    const scroll = [list.parentNode.scrollTop, pane.scrollTop]
    const id = s.scene.sector.id,
      way = orbitOf(s)
    source = input.value
    universe = id + ':' + way
    const fresh = !source.trim() && section === 'all'
    found = search({
      text: source,
      from: id,
      way,
      section,
      extras: [...cards, ...privateRows],
      recent: fresh ? restoreRecent() : [],
      suggested: fresh ? recommendations(s, cards) : [],
    })
    for (const button of root.querySelectorAll('[data-section]')) {
      const sec = button.dataset.section
      button.setAttribute('aria-pressed', String(sec === section))
      const total = found.counts[sec]
      button.querySelector('small').textContent =
        !source.trim() || !total ? '' : total > 999 ? '999+' : String(total)
    }
    el('[data-pan="clear"]').hidden = source.length === 0
    const before = keep ? offset : 0
    const at = previous ? found.slice(before, batch).findIndex((q) => q.key === previous) : -1
    if (at < 0) setPreview(false)
    page(before, Math.max(0, at))
    if (at >= 0) {
      list.parentNode.scrollTop = scroll[0]
      pane.scrollTop = scroll[1]
    }
  }
  function sync() {
    if (!root.open || !s.scene) return
    privateRows = personal(s)
    // Keep an IME draft, the reading position and the chosen row intact
    // during passive brief updates.
    if (composing) return
    run(true)
  }
  function lookup(sectionName = 'all', text = input.value) {
    setHelp(false)
    setPreview(false)
    section = sectionName
    input.value = text
    run()
    el('[data-section="' + section + '"]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function setHelp(on) {
    help.hidden = !on
    el('[data-pan="help"]').setAttribute('aria-expanded', String(on))
    if (on) help.scrollTop = 0
    setPreview(canPreview)
  }
  function back() {
    if (!help.hidden) setHelp(false)
    else if (compact() && canPreview) setPreview(false)
    else return close()
    if (!compact()) input.focus({ preventScroll: true })
  }
  function open() {
    if (root.open || !s.scene || !s.self || !s.catalog || !s.brief) return
    if (document.querySelector('dialog:modal') || !document.querySelector('#checkAction').hidden) return
    if (
      s.vista?.active() ||
      s.scope?.active() ||
      s.longwave?.active() ||
      s.flightRecord?.active() ||
      s.driveCheck?.active() ||
      s.lightDesk?.active() ||
      s.trialDesk?.active() ||
      s.approachPlan?.active()
    )
      return
    backFocus = document.activeElement
    cards = library(s, directory(s))
    privateRows = personal(s)
    loading = true
    root.showModal()
    keyboardViewport()
    launch.setAttribute('aria-expanded', 'true')
    lookup('all', '')
    input.focus({ preventScroll: true })
    s.request('exchange', { item: s.exchange?.item || 0 })
  }
  function close() {
    if (!root.open) return
    cancelAnimationFrame(frame)
    frame = 0
    composing = false
    loading = false
    launch.setAttribute('aria-expanded', 'false')
    root.close()
    if (backFocus?.isConnected) backFocus.focus({ preventScroll: true })
    input.value = ''
    cards = []
    privateRows = []
    rows = []
    picked = null
    actions = []
    found = null
    for (const host of [list, pane, choices]) host.replaceChildren()
  }
  function visit(n) {
    if (source !== input.value || frame) run()
    if (!picked || !root.open) return
    if (compact() && !canPreview) return choose(selected, true)
    const action = actions[n]
    if (!action) return
    if (picked.section === 'private') {
      const latest = personal(s).find((x) => x.key === picked.key)
      if (
        !latest ||
        latest.name !== picked.name ||
        latest.sub !== picked.sub ||
        latest.id !== picked.id ||
        latest.way !== picked.way
      ) {
        sync()
        return toast('项目已更新，请重新选择', false)
      }
    } else {
      const k = recent.indexOf(picked.key)
      if (k >= 0) recent.splice(k, 1)
      recent.unshift(picked.key)
      recent.splice(6)
    }
    close()
    if (action.page) return panel.open(action.page, action.opts, true)
    if (action.view === 'lens') return s.lensDesk.open(action.id)
    panel.close()
    switch (action.view) {
      case 'watch':
        return s.watchlist.open()
      case 'recognition':
        return s.overviewDesk.guide.open()
      case 'overviewShare':
        return s.overviewDesk.share.open()
      case 'throttle':
        return s.throttle.toggle()
      case 'air':
        return s.air.show(true)
      case 'track':
        return s.passing.toggle()
      case 'launch':
        return s.pilotage.toggle()
      case 'replay':
        return s.flightRecord.open()
    }
  }

  function searchInput() {
    if (composing) return
    setHelp(false)
    setPreview(false)
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => run())
  }
  input.addEventListener('compositionstart', () => {
    composing = true
  })
  input.addEventListener('compositionend', () => {
    composing = false
    searchInput()
  })
  input.addEventListener('input', searchInput)
  input.addEventListener('focus', () => {
    setHelp(false)
    setPreview(false)
  })
  root.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    back()
  })
  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    if (ev.target === root) return close()
    const b = ev.target.closest('button,[data-record]')
    if (!b) return
    const { section: scope, term, pan, record, actionIndex } = b.dataset
    if (record !== undefined) {
      choose(+record, true)
      if (!compact()) input.focus({ preventScroll: true })
      return
    }
    if (actionIndex !== undefined) return visit(+actionIndex)
    if (scope) {
      lookup(scope)
      if (!compact()) input.focus({ preventScroll: true })
      return
    }
    if (term !== undefined) {
      lookup('all', term)
      if (!compact()) input.focus({ preventScroll: true })
      return
    }
    if (pan === 'back' || pan === 'dismiss') return back()
    if (pan === 'close') return close()
    if (pan === 'help') return setHelp(help.hidden)
    if (pan === 'clear') {
      lookup(section, '')
      input.focus({ preventScroll: true })
      return
    }
    if (pan === 'prev' || pan === 'next') page(offset + (pan === 'prev' ? -batch : batch))
  })
  root.addEventListener('dblclick', (ev) => {
    ev.stopPropagation()
    if (!compact() && ev.target.closest('[data-record]')) visit(0)
  })
  root.addEventListener('keydown', (ev) => {
    ev.stopPropagation()
    if (composing || ev.isComposing || ev.keyCode === 229) return
    if (ev.key === 'Escape') {
      ev.preventDefault()
      if (!ev.repeat) back()
      return
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      if (ev.code === 'KeyK') {
        ev.preventDefault()
        input.focus()
        input.select()
      }
      return
    }
    if (ev.altKey || !help.hidden || ev.target !== input) return
    if (!['ArrowDown', 'ArrowUp', 'PageUp', 'PageDown', 'Enter'].includes(ev.key)) return
    ev.preventDefault()
    if (frame || source !== input.value) run()
    if (!found.size) return
    if (ev.key === 'Enter') {
      if (!ev.repeat) visit(0)
      return
    }
    const dir = ev.key === 'ArrowDown' || ev.key === 'PageDown' ? 1 : -1
    if (ev.key.startsWith('Page')) return page(offset + dir * batch)
    const next = selected + dir
    if (next >= rows.length && offset + batch < found.size) page(offset + batch)
    else if (next < 0 && offset) page(offset - batch, batch - 1)
    else choose(next)
  })
  const shortcut = (ev) => {
    if (
      root.open ||
      ev.defaultPrevented ||
      ev.isComposing ||
      ev.repeat ||
      ev.code !== 'KeyK' ||
      ev.altKey ||
      ev.shiftKey ||
      !(ev.ctrlKey || ev.metaKey)
    )
      return
    if (ev.target.closest?.('input,textarea,select,[contenteditable],dialog:modal')) return
    if (!s.self || document.body.classList.contains('cinema')) return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    open()
  }
  launch.addEventListener('click', (ev) => {
    ev.stopPropagation()
    open()
  })
  window.addEventListener('keydown', shortcut, true)
  // On phones where the on-screen keyboard overlays the layout
  // viewport, keep the input and the bottom action strip reachable.
  function keyboardViewport() {
    const view = window.visualViewport
    if (!view || !root.open) return
    const reduced = view.scale === 1 && innerHeight - view.height > 60 && innerWidth < 990
    root.classList.toggle('pan-keyboard', reduced)
    if (reduced) {
      root.style.setProperty('--view-height', Math.floor(view.height) + 'px')
      root.style.setProperty('--view-offset', Math.round(view.offsetTop) + 'px')
    }
  }
  window.visualViewport?.addEventListener('resize', keyboardViewport)
  window.visualViewport?.addEventListener('scroll', keyboardViewport)
  window.addEventListener('resize', () => {
    keyboardViewport()
    if (!root.open) return
    if (!compact()) details(rows[selected])
    setPreview(canPreview)
  })
  // The index is co-operative and uses the exact chart already in memory.
  // Opening earlier may finish the remaining slices on demand.
  if (window.requestIdleCallback) window.requestIdleCallback(prepareIndex, { timeout: 6000 })
  else setTimeout(prepareIndex, 2000)
  return {
    active: () => root.open,
    close,
    receive(type) {
      if (!root.open) return
      if (type === 'exchange') loading = false
      if (type === 'sector') {
        if (universe === s.scene.sector.id + ':' + orbitOf(s)) return
        loading = true
        s.request('exchange', { item: s.exchange?.item || 0 })
      }
      if (type === 'brief') cards = library(s, directory(s))
      sync()
    },
  }
}
