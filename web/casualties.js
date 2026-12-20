import { icon, escapeHTML as esc, num } from './icons.js'
import { orbitalCode, stars } from './galaxy.js'
import { seaName } from './reach.js'
import { shipImg } from './ui.js'
import { vehicleSpec } from './capspec.js'
import { lossIcon, lossSource } from './lossitems.js'

const category = { all: '全部', loss: '损失', kill: '击毁' }
const outcomes = { vacant: '整舰幸存', lost: '损毁', space: '遗落', home: '送回母港', licence: '授权组件' }
const incident = { loss: '舰船被毁', vacant: '无人舰被毁', abyss: '深渊覆灭', medical: '太空舱被毁' }
const cause = {
  pulse: '脉冲',
  prism: '棱镜',
  tide: '潮汐',
  shard: '碎片',
  kite: '机群',
  nova: '爆发',
  null: '干扰',
}
const metric = (k, v, style = '') => `<div class="${style}"><small>${k}</small><strong>${v}</strong></div>`
const bt = (id, caption, cls = '', args = '') =>
  `<button type="button" data-ls="${id}" class="${cls}" ${args}>${caption}</button>`
const flag = (s, row) => (row.owner === s.id ? 'loss' : 'kill')
const z = (n) => String(n).padStart(2, '0')
function localTime(stamp, part = false) {
  const d = new Date(stamp * 1000)
  const datePart = d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate())
  const h = z(d.getHours()) + ':' + z(d.getMinutes())
  return part ? datePart.slice(5) + ' ' + h : datePart + '  ' + h + ':' + z(d.getSeconds())
}
const place = (row) => (row.realm >= 4096 ? seaName(row.realm) : stars[row.system]?.name || '深空')
const name = (s, h) => esc(vehicleSpec(s.catalog, h)?.name || '未识别舰体')
const amount = (n) => `${num(n)} <i>CR</i>`
const size = (v) => (v?.length >= 1000 ? parseFloat((v.length / 1000).toFixed(3)) + ' km' : v?.length + ' m')
const heading = (r) => (r.mode === 'medical' ? '太空舱' : r.mode === 'vacant' ? '无人舰' : '舰船')
function summary(s, row, selected) {
  const tag = flag(s, row),
    victim = tag === 'loss'
  return `<button type="button" class="ls-entry ${tag}" aria-current="${selected}" data-id="${row.id}">
  ${shipImg(row.hull)}
  <span><b>${name(s, row.hull)}</b><small>${esc(place(row))} · ${esc(victim ? row.target : row.name)}</small>
  <span><em>${category[tag]} · ${heading(row)}</em><time>${localTime(row.at, true)}</time></span></span>
 </button>`
}
function participants(s, r) {
  const labels = {
    environment: '环境损伤',
    guard: '巡防舰',
    pirate: '掠袭舰',
    warden: '守卫',
    raider: '入侵者',
    anomaly: '环境损伤',
    others: '其他',
  }
  return r.sources
    .map((b) => {
      const total = r.damage || 0,
        pct = total ? (100 * b.applied) / total : 0
      const vessel = b.hull >= 0 ? name(s, b.hull) : labels[b.kind] || '本地目标'
      return `<div class="ls-person">
       ${b.hull >= 0 ? shipImg(b.hull) : '<span>' + icon(b.kind === 'guard' ? 'shield' : 'battle', 21) + '</span>'}
       <div><strong>${esc(b.name)} ${b.final ? '<i>最后一击</i>' : ''}</strong><small>${vessel}${cause[b.method] ? ' · ' + cause[b.method] : ''}</small></div>
       <div class="ls-percent"><span>${total ? pct.toFixed(1) + '%' : '—'}</span><div><b style="width:${pct.toFixed(3)}%"></b></div></div>
       <b>${num(b.applied)} <i>HP</i></b></div>`
    })
    .join('')
}
function goodsView(d, filter) {
  const r = d.detail
  const list = (r.goods || []).slice()
  if (r.prints) list.push({ item: -1, from: 'cargo', count: r.prints, status: r.printStatus })
  const lookup = (g) => {
    const card = d.items?.[g.item] || { name: '已登记蓝图', price: 0 }
    return g.piece ? { ...card, name:'重构 · '+card.name+' #'+g.piece.serial } : card
  }
  if (!list.length) return '<div class="ls-blank">没有随舰物资或装配记录</div>'
  const chips = Object.entries({ all: '全部', ...outcomes })
    .map(([id, label]) => {
      const count = list.filter((g) => id === 'all' || g.status === id).length
      return count
        ? bt(
            'choose',
            label + ' ' + num(count),
            'ls-chip ' + id,
            `data-key="${id}" aria-pressed="${filter === id}"`,
          )
        : ''
    })
    .join('')
  const lines = list.filter((g) => filter === 'all' || g.status === filter)
  const rows = lines
    .map((g) => {
      const card = lookup(g)
      const price = card.price && g.status !== 'licence' ? amount(card.price * g.count) : '—'
      return `<div class="ls-line ${g.status}">
     <div>${g.item === -1 ? icon('industry', 20) : lossIcon(g.item, card)}<span title="${esc(card.name)}">${esc(card.name)}</span></div>
     <span>${lossSource(g)}</span><span>${num(g.count)}</span><span>${price}</span><b>${outcomes[g.status]}</b></div>`
    })
    .join('')
  return `<div role="group" class="ls-chips" aria-label="筛选装备与货物">${chips}</div>
  <div class="ls-line ls-label"><span>物品</span><span>位置</span><span>数量</span><span>参考价</span><span>结算</span></div>
  ${rows}
  <p>遗落数量以舰船解体时为准。授权组件不会生成实物。估值按目录价计算，含舰体和遗落物，不含送回母港的物资。</p>`
}
function location(d) {
  const r = d.detail
  if (!r.wreck) return r.mode === 'medical' ? '太空舱没有可回收货舱' : '深渊覆灭，无可回收残骸'
  if (!d.live) return '现场已清理或消散'
  const crate = d.live.startsWith('jetsam-')
  return (
    (crate ? '漂浮货柜' : '舰船残骸') +
    ' · ' +
    (d.local ? '在本航区' : '在 ' + esc(place(r))) +
    ' · ' +
    localTime(d.expires).slice(12) +
    ' 前可回收'
  )
}
function detail(s, d, entry, broken) {
  const r = d.detail,
    v = vehicleSpec(s.catalog, r.hull)
  const system = stars[r.system],
    sec = r.realm < 4096 ? system?.security : -1
  const where = r.orbit && r.realm < 4096 ? orbitalCode(system, r.orbit) : r.orbit ? '独立航区' : '中心港'
  const family = [v?.code, v?.family || v?.group, size(v)].filter(Boolean).join('　/　')
  const tag = flag(s, entry)
  const crew = participants(s, r)
  return `<section class="ls-account ${tag}">
   <div><em>${category[tag]}</em> ${incident[r.mode]} <span>·</span> ${esc(r.name)}</div>
   <small title="本地时间">${localTime(r.at)}　 <span>№ ${num(r.id)}</span></small>
 </section>
 <div class="ls-show">
  <div class="ls-art">
   <div class="ls-grid"></div>
   <div class="ls-preview">${shipImg(r.hull)}</div>
   <div class="ls-hull"><strong>${name(s, r.hull)}</strong><small>${esc(family)}</small></div>
   <div class="ls-rotate">${bt('reset', icon('focus', 15), '', 'title="重置视角" aria-label="重置视角"')}
   ${r.wreck ? bt('model', broken ? '查看原舰' : '查看残骸', '', 'aria-pressed="' + broken + '"') : ''}</div>
  </div>
  <div class="ls-metrics">
    ${metric('战损估值', amount(entry.estimate), 'cost')}
    ${metric('实际承伤', num(r.damage) + ' <i>HP</i>')}
    ${metric('交战位置', `<span class="${sec >= 0.5 ? 'secure' : sec > 0 ? 'low' : 'null'}">${Number(sec).toFixed(1)}</span> ${esc(place(r))}`)}
    <small>${esc(where)}</small>
  </div>
 </div>
 <section class="ls-salvage">
   <span>${icon(r.wreck ? 'wreck' : 'skills', 18)}${location(d)}</span>
   ${d.local && d.live ? bt('find', '定位现场', 'ls-primary') : ''}
   ${d.local && d.live ? bt('inspect', '回收清单') : ''}
 </section>
 <h3>参战记录 <small>${r.sources.length} 方 · 有效伤害</small></h3>
 ${crew}
 <h3>装备与物资 <small>${r.insured ? '货运险已使用' : r.mode === 'medical' ? '当前身体' : '解体时清单'}</small></h3>
 <div class="ls-lines">${goodsView(d, 'all')}</div>`
}
function page() {
  return `<header><b>${icon('battle', 19)}战损报告</b><span>作战档案</span>
    ${bt('refresh', icon('refresh', 16) + ' 刷新')}${bt('close', icon('close', 18), '', 'aria-label="关闭战损报告" title="关闭 [Esc]"')}</header>
 <section class="ls-main">
   <div class="ls-index">
     <div class="ls-tabs">${Object.entries(category)
       .map(([x, t]) => bt('filter', t, '', 'data-key="' + x + '"'))
       .join('')}</div>
     <div class="ls-list"></div>
   </div>
   <div class="ls-page" tabindex="0" aria-live="polite"></div>
 </section>
 <footer><span>只对原船主与最后一击者开放</span><span class="ls-state"></span>${bt('export', '导出本份报告')}</footer>`
}
export function casualtyDesk(s, { send, select, act, toast }) {
  let root,
    q,
    tab,
    viewer,
    broken,
    waiting = false,
    timeout,
    generation = 0
  const find = (sel) => root.querySelector(sel)
  function bind() {
    if (root?.open) root.close()
    generation++
    waiting = false
    q = null
    clearTimeout(timeout)
    viewer?.leave()
  }
  function request(ref = 0) {
    if (waiting) return
    if (!send('brief', { mode: 'casualties', ref })) return
    waiting = true
    root.setAttribute('aria-busy', 'true')
    clearTimeout(timeout)
    timeout = setTimeout(() => {
      waiting = false
      root.removeAttribute('aria-busy')
      if (root.open) find('.ls-state').textContent = '暂未收到档案，请刷新'
    }, 6000)
  }
  function open(id = 0) {
    if (!s.features?.playerWrecks) return toast('请连接支持战损报告的服务器')
    if (!root) {
      root = document.createElement('dialog')
      root.id = 'casualties'
      root.setAttribute('aria-label', '战损报告')
      document.body.append(root)
      root.innerHTML = page()
      root.addEventListener('click', click)
      root.addEventListener('keydown', (e) => e.stopPropagation())
      root.addEventListener('close', () => {
        if (!root.open) bind()
      })
    }
    waiting = false
    tab = 'all'
    broken = true
    q = null
    find('.ls-list').replaceChildren()
    find('.ls-page').innerHTML = `<div class="ls-empty">${icon('battle', 32)}<b>正在同步战损档案</b></div>`
    find('.ls-state').textContent = ''
    find('[data-ls=export]').disabled = true
    if (!root.open) root.showModal()
    request(Number(id) || 0)
  }
  async function preview() {
    const id = ++generation
    viewer?.leave()
    if (!window.WebGL2RenderingContext) {
      find('.ls-rotate')?.remove()
      return
    }
    const node = find('.ls-preview')
    if (!node || !q.detail) return
    const { lossViewer } = await import('./lossviewer.js')
    if (id !== generation || !root?.open) return
    if (viewer === undefined) viewer = lossViewer()
    if (viewer) await viewer.show(node, q.detail, vehicleSpec(s.catalog, q.detail.hull).length, broken)
    if (!node.classList.contains('ready') && id === generation && !viewer)
      node.parentNode.querySelector('.ls-rotate')?.remove()
  }
  function draw() {
    const entries = q.entries.filter((t) => tab === 'all' || flag(s, t) === tab)
    const box = find('.ls-list')
    const scrolled = box.scrollTop
    for (const b of root.querySelectorAll('[data-ls=filter]'))
      b.setAttribute('aria-pressed', String(b.dataset.key === tab))
    const row = entries.find((r) => r.id === q.detail?.id)
    box.innerHTML =
      entries.map((r) => summary(s, r, r === row)).join('') || '<div class="ls-blank">暂无记录</div>'
    box.scrollTop = scrolled
    box.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    find('.ls-state').textContent = '最近 ' + entries.length + ' 份'
    find('[data-ls=export]').disabled = !row
    const content = find('.ls-page')
    viewer?.leave()
    generation++
    content.scrollTop = 0
    if (!row) {
      content.innerHTML = `<div class="ls-empty">${icon('battle', 42)}<b>暂无${tab === 'all' ? '战损' : category[tab]}报告</b><span>舰船或太空舱被击毁时，由服务器生成档案。</span></div>`
      if (entries.length) request(entries[0].id)
      return
    }
    content.innerHTML = detail(s, q, row, broken)
    preview().catch(() => find('.ls-rotate')?.remove())
  }
  function receive(data) {
    if (!root?.open) return
    clearTimeout(timeout)
    waiting = false
    root.removeAttribute('aria-busy')
    q = data
    draw()
  }
  function click(ev) {
    ev.stopPropagation()
    const b = ev.target.closest('button')
    if (!b || b.disabled) return
    const { ls, key, id } = b.dataset
    if (ls === 'close') return root.close()
    if (ls === 'refresh') return request(0)
    if (!q || waiting) return
    if (id) {
      broken = true
      return request(Number(id))
    }
    if (ls === 'filter') {
      tab = key
      broken = true
      return draw()
    }
    if (!q.detail) return
    if (ls === 'choose') {
      const top = find('.ls-page').scrollTop
      find('.ls-lines').innerHTML = goodsView(q, key)
      find('.ls-page').scrollTop = top
      return
    }
    if (ls === 'reset') return viewer?.reset()
    if (ls === 'model') {
      broken = !broken
      b.textContent = broken ? '查看原舰' : '查看残骸'
      b.setAttribute('aria-pressed', String(broken))
      return preview().catch(() => find('.ls-rotate')?.remove())
    }
    if (ls === 'export') {
      const a = document.createElement('a')
      const data = {
        record: q.detail,
        items: q.items || {},
        estimate: q.entries.find((t) => t.id === q.detail.id)?.estimate,
      }
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      a.download = 'Starwake-loss-' + q.detail.id + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1500)
    }
    if (ls === 'find' || ls === 'inspect') {
      const target = q.live
      if (!q.local || s.self?.docked || !s.entities.some((e) => e.id === target)) {
        request(q.detail.id)
        return
      }
      root.close()
      select(target, true)
      if (s.selected === target) act(ls === 'find' ? 'focusTarget' : 'salvage')
    }
  }
  return { open, bind, receive }
}
