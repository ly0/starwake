// Each edition is a local document. Everything below, including search,
// the packing list and the bill of materials, works without a connection.
const one = (q, root = document) => root.querySelector(q)
const all = (q, root = document) => Array.from(root.querySelectorAll(q))
const take = (id) => {
  const n = document.getElementById(id)
  const result = JSON.parse(n.textContent)
  n.remove()
  return result
}
const data = take('field-info'),
  media = take('field-media'),
  csv = take('field-csv')
const { routes, sources, pictures, records, cultures, recipes, outer, families, grade } = data
const catalog = new Map(records.map((x) => [x.id, x]))
const routeMap = new Map(routes.map((x) => [x.key, x]))
const turns = new Map(recipes.map((x) => [x.item, x]))
const index = () => ({ turns })
const book = { articles: [], recipes }
const products = records.filter((v) => v.level !== undefined)
for (const r of products) book.articles[r.id - 5000] = { stats: { level: r.level } }
const main = one('#main'),
  head = one('#head'),
  foot = one('#foot'),
  finder = one('#finder'),
  viewer = one('#viewer')
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const num = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 3 })
const two = (v) => String(v).padStart(2, '0')
const cr = (v) => num(v) + ' CR'
const url = (v) => media[v] || v
const picture = (k) => url(pictures[k])
const at = (k) => catalog.get(Number(k))
const chapter = (k) => routeMap.get(k)
const getPath = () => location.hash.slice(1).split('/')
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || 0))
const count = (name) => records.filter((r) => r.family === name).length
const fold = (t) =>
  String(t ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[#＃·•，；。()]/g, ' ')
    .trim()
const match = (hay, needle) =>
  fold(needle)
    .split(/\s+/)
    .every((w) => hay.includes(w))
const keys = (...list) => list.map(fold).join(' ')
const cache = new Map()
for (const r of records) {
  cache.set(
    r.id,
    keys(r.id, r.label, r.tags, r.family, r.topic, r.maker, r.origin, r.offer, r.path, r.part, r.role),
  )
}
const plots = routes.map((r) => [
  r,
  keys(r.title, r.intro, r.kbd, r.alert, ...r.parts.flatMap((p) => [p.desc, p.caption])),
])
const glyphs = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  next: 'M9 5l7 7-7 7',
  prev: 'M15 5l-7 7 7 7',
  back: 'M20 12H4m6-6-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M4 12h16M12 4v16',
  find: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  compass: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM8 16l2-6 6-2-2 6Z',
  star: 'M12 1l2.4 8.6L23 12l-8.6 2.4L12 23l-2.4-8.6L1 12l8.6-2.4Z',
  anchor: 'M12 2 3 20l9-5 9 5-9-18ZM12 15V8',
  cargo: 'm3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7 5l9 5',
  book: 'M5 5a2 2 0 0 1 2-2h12v14H7a2 2 0 0 0-2 2V5Zm14 16H7a2 2 0 0 1-2-2M9 3v14',
  pin: 'M6 3h12v18l-6-4-6 4z',
  out: 'M13 4h7v7M20 4 9 15M9 5H4v15h15v-5',
  download: 'M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5',
  zoom: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  eye: 'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  check: 'M4 12l5 5 11-11',
  warn: 'M2 20 12 3l10 17ZM12 10v4m0 3v.1',
  moon: 'M19 12a7 7 0 1 0-14 0 7 7 0 0 0 14 0ZM6 10c-9 6-4 10 8 5s9-8 4-8',
}
const icon = (k, d = 18) =>
  `<svg class="symbol" aria-hidden="true" width="${d}" height="${d}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[k] || glyphs.star}"/></svg>`
const mark = `<svg aria-hidden="true" width="39" height="40" viewBox="0 0 40 40"><path fill="#c5f2ff" d="M20 1 1 35 20 24 39 35 20 1ZM20 8 32 29 20 21 8 29Z" fill-rule="evenodd"/><path fill="#e8b577" d="m20 14-3 6h6zM11 33l9 5 9-5-9 2z"/></svg>`
const flag = (txt, detail = '') =>
  `<div class="eyebrow"><i></i>${esc(txt)}${detail ? '　/　' + esc(detail) : ''}</div>`
const tagName = (r) => r.offer || { field: '玩家供应', base: '基础市场', vendor: '港务供货' }[r.channel]
const label = (k) => at(k)?.label || ''
const commodity = (id, tail = '') =>
  `<a class="lineLink" href="#item/${id}">${esc(label(id))}${tail ? `<b>${esc(tail)}</b>` : ''}${icon('next', 14)}</a>`
const rowLinks = (list) =>
  `<div class="lineLinks">${list.map((v) => (Array.isArray(v) ? commodity(...v) : commodity(v))).join('')}</div>`
const next = (target, text, style = 'btn') =>
  `<a class="${style}" href="#${target}">${esc(text)}${icon('arrow', 17)}</a>`
const back = (target, text) => `<a class="goBack" href="#${target}">${icon('back', 16)}${esc(text)}</a>`
const smallArt = (r, big = false) =>
  r.asset.includes('/')
    ? `<img class="skuArt" loading="${big ? 'eager' : 'lazy'}" src="${esc(url(r.asset))}" alt="">`
    : icon(r.asset, big ? 68 : 26)
const sourceList = (ids) =>
  `<div class="sources">${ids
    .map((k) => {
      const [name, href] = sources[k]
      return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(name)}${icon('out', 14)}</a>`
    })
    .join('')}</div>`
const figure = (key, caption = '', wide = false) =>
  `<button class="frame${wide ? ' wide' : ''}" data-show="${key}" data-caption="${esc(caption)}" aria-label="放大查看 · ${esc(caption)}"><img loading="lazy" src="${esc(picture(key))}" alt="${esc(caption)}"><span>${icon('zoom')}</span></button>`
const warning = (txt) => `<aside class="warning">${icon('warn', 20)}<p>${esc(txt)}</p></aside>`
const tabs = [
  ['home', '航行手册'],
  ['outer', '渊海图鉴'],
  ['items', '物品数据库'],
  ['planet', '生产试算'],
  ['origins', '文明与学院'],
  ['ref', '资料来源'],
]
let toastTimer
const notice = (msg) => {
  const live = one('#notice')
  live.textContent = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (live.textContent = ''), 3000)
}
function shell() {
  head.innerHTML = `<div class="rail">
   <a class="brand" href="#home">${mark}<span>星潮<small>STARWAKE</small></span></a>
   <nav aria-label="主导航">${tabs.map(([key, name]) => `<a href="#${key}" data-tab="${key}">${name}</a>`).join('')}</nav>
   <button class="findBtn" data-action="find" aria-label="搜索全册">${icon('find', 19)}<span>搜索全册</span><kbd>/</kbd></button>
  </div>`
  foot.innerHTML = `<div class="rail"><a class="brand" href="#home">${mark}星潮</a>
 <span>深空航行手册　·　${esc(data.tag)}　·　${csv ? '离线单文件版' : '项目版'}</span>
 <a href="#ref">数据与图像来源</a><button data-action="top">回到顶部 ↑</button></div>`
}
const flight = (k) =>
  `<a href="http://127.0.0.1:${k}/" rel="noopener" target="_blank">${k === 8791 ? '独立试玩服' : '本机主服'} <b>${k}</b>${icon('out', 14)}</a>`
const lead = (backTarget, small, title, body) =>
  `<div class="lead">${backTarget ? back('home', '航行手册') : flag(small)}<h1>${esc(title)}</h1><p>${esc(body)}</p></div>`

const vistas = {
  first: 'viewmouth',
  dead: 'viewrail',
  abyss: 'viewelectric',
  yard: 'near2',
  moon: 'viewquay',
  holes: 'viewnight',
  survey: 'star6',
  relics: 'viewarchive',
  trade: 'viewquay',
  body: 'status',
  mining: 'near4',
  colonies: 'star4',
  reclaim: 'near8',
  base: 'viewquay',
  fracture: 'viewcloud',
  watch: 'viewshatter',
}
const markNo = (r) => two(routes.indexOf(r) + 1)
const readLinks = (r) =>
  `<a class="slotLink" href="#guide/${r.key}"><span class="serial">${markNo(r)}</span><span>${esc(r.title)}<small>${esc(r.kbd)}</small></span><em>${r.parts.length} 步</em>${icon('next', 15)}</a>`
function home() {
  const { outer, counts } = data
  return `<div class="book">
 <div class="hero">
   <img class="heroArt" src="${esc(picture('star2'))}" alt="渊海伴星与引潮黑洞，星潮游戏实景">
   <div class="heroText">
    ${flag('STARWAKE   /   FIELD GUIDE', 'VOL. 01')}
    <h1>深空航行手册</h1>
    <p>从归航学区启航。<br>找到第一条虫洞，给回家的路留下坐标。</p>
    <div class="actions">${next('guide/first', '第一次进洞', 'btn primary')}${next('items/探测与分析', '挑选勘探装备', 'btn')}</div>
   </div>
   <a class="plateCap" href="#outer/2">${icon('eye', 15)}引潮黑洞 <span> / </span> 天象图鉴</a>
 </div>
 <div class="summary">${[
   [data.sky, '常规星系', 'home'],
   [outer.total, '渊海星系', 'outer'],
   [records.length, '市场物品', 'items'],
   [recipes.length, '行星生产配方', 'planet'],
 ]
   .map(
     ([n, caption, dst], i) =>
       `<a href="#${dst}"${!i ? ' data-action="chapters"' : ''}><b>${num(n)}</b><span>${caption}</span>${icon('next', 15)}</a>`,
   )
   .join('')}</div>
 <section><div class="sectionHead"><h2>选择航程</h2><button class="textBtn" data-action="chapters">全部 ${routes.length} 条路线 ${icon('arrow', 16)}</button></div>
 <div class="stories">${data.expeditions
   .slice(1)
   .map(
     ([key, title, desc]) => `<a href="#guide/${key}" class="story">
   <div><img alt="" loading="lazy" src="${esc(picture(vistas[key]))}"><kbd>${esc(chapter(key).kbd.split('  /  ')[0])}</kbd></div>
   <h3>${esc(title)}${icon('next', 15)}</h3><p>${esc(desc)}</p></a>`,
   )
   .join('')}</div>
 </section>
 <section id="chapters"><div class="sectionHead"><h2>全部操作步骤</h2><span>${routes.reduce((t, r) => t + r.parts.length, 0)} 步　/　${counts.frames} 张实景</span></div>
 <div class="chapters">${data.chapterGroups.map(([name, list]) => `<div class="chapter"><h3>${esc(name)}</h3>${list.map((k) => readLinks(chapter(k))).join('')}</div>`).join('')}</div></section>
 <div class="flight"><div><h3>在本机继续航程</h3><p>两个港口独立存档。使用原来的 Chrome 用户资料和端口，找回你的飞行员。</p></div><div class="actions">${flight(8791)}${flight(8787)}</div></div>
 </div>`
}
const routeNav = (key) =>
  data.chapterGroups
    .map(
      ([name, list]) =>
        `<div class="navGroup"><h3>${esc(name)}</h3>${list.map((k) => `<a href="#guide/${k}" ${key === k ? 'aria-current="page"' : ''}><i>${markNo(chapter(k))}</i>${esc(chapter(k).title)}</a>`).join('')}</div>`,
    )
    .join('')
function guide(key) {
  const r = chapter(key) || routes[0],
    to = routes[(routes.indexOf(r) + 1) % routes.length]
  return `<div class="book split guide">
 <aside class="toc">${back('home', '手册目录')}${routeNav(r.key)}</aside>
 <article>
  <div class="guideLead">
   ${flag('航行手册　' + markNo(r), '共 ' + r.parts.length + ' 步')}<h1>${esc(r.title)}</h1>
   <p>${esc(r.intro)}</p><kbd>${esc(r.kbd)}</kbd>
  </div>
  ${r.parts
    .map(
      ({ plate, desc, caption, related }, i) => `
   <section id="step${i + 1}" class="step">
      <div><span class="counter">${two(i + 1)}</span><h2>${esc(caption)}</h2>
      <p>${esc(desc)}</p>
      ${related.length ? rowLinks(related) : ''}
      ${plate === 'bill' ? next('planet/7016', '打开生产试算') : ''}
      ${plate === 'intake' ? next('origins', '比较四种出身') : ''}
      ${plate === 'night' || plate === 'shoal' ? next(plate === 'night' ? 'outer' : 'outer/yard/8', '打开渊海图鉴') : ''}
      </div>${figure(plate, caption)}
   </section>`,
    )
    .join('')}
  ${warning(r.alert)}
  <section class="further"><h3>查阅机制参考</h3>${sourceList(r.sources)}</section>
  <div class="endOf">${back('home', '所有航程')}${next('guide/' + to.key, '下一篇 · ' + to.title)}</div>
 </article></div>`
}

// Catalogue filters are encoded in the address, so a back gesture returns
// to the exact search and page instead of resetting a long list.
const encode = (v) => encodeURIComponent(v || '')
const decode = (v) => {
  try {
    return decodeURIComponent(v || '')
  } catch {
    return ''
  }
}
let lastList = 'items'
const channels = {
  all: '所有渠道',
  field: '玩家供应',
  vendor: '港务供货',
  base: '基础市场',
  offer: '机构收购',
}
const opt = (k, t, current) =>
  `<option value="${esc(k)}"${String(k) === String(current) ? ' selected' : ''}>${esc(t)}</option>`
const bar = (id, items, choice) =>
  `<div class="segmented">${items.map(([key, text]) => `<a href="#${id}/${key}" ${choice === key ? 'aria-current="true"' : ''}>${esc(text)}</a>`).join('')}</div>`
const state = { q: '', family: '', channel: 'all', page: 1 }
const pagesize = 36
function locationForList(f = state) {
  const strings = [f.q, f.family, f.channel === 'all' ? '' : f.channel, f.page > 1 ? f.page : ''].map(encode)
  while (strings.length && !strings.at(-1)) strings.pop()
  return ['items', ...strings].join('/')
}
function items(args) {
  state.q = decode(args[1]).slice(0, 100)
  state.family = families.includes(decode(args[2])) ? decode(args[2]) : ''
  state.channel = Object.hasOwn(channels, args[3]) ? args[3] : 'all'
  state.page = clamp(args[4], 1, 100)
  const catalogOrder = [...families.slice(11), ...families.slice(0, 11)]
  const nav = [['', '全部商品', records.length], ...catalogOrder.map((k) => [k, k, count(k)])]
  return `<div class="book catalog">
 <div class="sectionHead lineHead"><div>${flag('交易参考', num(records.length) + ' 种商品')}<h1>物品数据库</h1></div><button data-action="csv" class="btn">${icon('download')}导出全部 CSV</button></div>
 <div class="shelf">
 <div class="catalogNav">
   ${nav.map(([k, t, n], i) => `${i === 1 || i === 10 ? '<h3>' + (i === 1 ? '远港市场' : '基础市场') + '</h3>' : ''}<button data-cat="${esc(k)}" aria-pressed="${k === state.family}"><span>${esc(t)}</span><b>${num(n)}</b></button>`).join('')}
 </div>
 <div>
 <div class="searchBar">
   <label class="search">${icon('find')}<input aria-label="查找物品" id="productQuery" type="search" maxlength="100" placeholder="编号、物品名、生产商或分类" value="${esc(state.q)}"></label>
   <select id="families" aria-label="选择物品分类">${nav.map(([k, t, n]) => opt(k, t + ' · ' + n, state.family)).join('')}</select>
   <select id="channel" aria-label="选择供应渠道">${Object.entries(channels)
     .map(([k, t]) => opt(k, t, state.channel))
     .join('')}</select>
   <button data-action="reset" class="flat">重置</button>
 </div>
 <div id="results"></div>
 </div></div></div>`
}
function selectItems(persist) {
  const matches = records.filter(
    (r) =>
      (!state.family || r.family === state.family) &&
      (state.channel === 'all' || r.channel === state.channel || (state.channel === 'offer' && r.offer)) &&
      match(cache.get(r.id), state.q),
  )
  const exact = fold(state.q)
  if (exact)
    matches.sort(
      (a, b) =>
        Number(String(b.id) === exact || fold(b.label) === exact) -
        Number(String(a.id) === exact || fold(a.label) === exact),
    )
  const pages = Math.ceil(matches.length / pagesize) || 1
  state.page = clamp(state.page, 1, pages)
  const p = state.page
  const slice = matches.slice((p - 1) * pagesize, p * pagesize)
  lastList = locationForList()
  if (persist && location.hash !== '#' + lastList) history.replaceState(null, '', '#' + lastList)
  const nav =
    pages < 2
      ? ''
      : `<div class="pagination">
 <button class="flat" aria-label="第一页" data-page="1" ${p === 1 ? 'disabled' : ''}>首页</button>
 <button aria-label="上一页" data-page="${p - 1}" ${p === 1 ? 'disabled' : ''}>${icon('prev', 16)}</button>
 <b>${p} / ${pages}</b>
 <button aria-label="下一页" data-page="${p + 1}" ${p === pages ? 'disabled' : ''}>${icon('next', 16)}</button>
 <button class="flat" aria-label="最末页" data-page="${pages}" ${p === pages ? 'disabled' : ''}>末页</button>
 </div>`
  one('#results').innerHTML =
    `<div class="listing"><span aria-live="polite">${num(matches.length)} 种商品</span>${nav}</div>
 <div class="resultHead"><span>名称与编号</span><span>分类</span><span>供应渠道</span><span>参考价 · CR</span></div>
 ${
   slice
     .map(
       (r) => `<a class="stock" href="#item/${r.id}">
   <span class="sku"><span class="mini">${smallArt(r)}</span><span><b>${esc(r.label)}</b><small>#${r.id}</small></span></span>
   <span>${esc(r.topic || r.family)}</span>
   <span class="method ${r.channel}">${esc(tagName(r))}</span>
   <span class="price">${r.cost ? num(r.cost) : r.channel === 'base' ? '见站内行情' : '玩家报价'}</span>
 </a>`,
     )
     .join('') ||
   `<div class="empty"><p>没有找到符合条件的物品。尝试缩短名称，或清除分类。</p><button class="btn" data-action="reset">查看全部商品</button></div>`
 }
 <div class="listing"><small>目录参考值，不含当前星域订单和交易费用。</small>${nav}</div>`
  one('#families').value = state.family
  one('#channel').value = state.channel
  all('button[data-cat]').forEach((x) =>
    x.setAttribute('aria-pressed', String(x.dataset.cat === state.family)),
  )
}
function trainingFor(r) {
  const found = new Map()
  const visit = (child) => {
    for (const [id, n] of child.need) {
      const old = found.get(id) || 0
      if (n <= old) continue
      found.set(id, n)
      visit(at(id))
    }
  }
  visit(r)
  for (const [id, n] of r.need) if (found.get(id) === n) found.delete(id)
  return [...found]
}
const skillsList = (rows) => rowLinks(rows.map(([i, n]) => [i, grade[n]]))
function usageList(usage) {
  if (usage.length <= 24) return skillsList(usage)
  return `<div class="usage"><label class="search">${icon('find')}<input id="usageFilter" type="search" maxlength="80" aria-label="筛选所需物品" placeholder="按名称或编号筛选"></label>${[
    1, 2, 3, 4, 5,
  ]
    .map((n) => {
      const rows = usage.filter(([k, level]) => level === n)
      if (!rows.length) return ''
      return `<details><summary>需要 ${grade[n]} 级　<span>${rows.length} 项</span></summary>${rowLinks(rows.map((x) => x[0]))}</details>`
    })
    .join('')}<p id="noCourse" hidden>没有符合条件的条目。</p></div>`
}
const wall = (name, html, extra = '') =>
  html ? `<section class="detail ${extra}"><h2>${esc(name)}</h2>${html}</section>` : ''
const specs = (facts) =>
  `<dl class="specs">${facts.map(([name, value, kind]) => `<div class="${kind === 'ct-bad' ? 'risk' : ''}"><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`
function itemView(id) {
  const r = at(id)
  if (!r || String(r.id) !== id) return gone()
  const related = routes.filter((route) => route.parts.some((p) => p.related.includes(r.id)))
  const indirect = trainingFor(r)
  const which = locationForList({ family: r.family, channel: 'all' })
  const where = tagName(r)
  const check = r.need.length || indirect.length
  const toGet = r.more && r.more !== r.criteria ? `<p>${esc(r.more)}</p>` : ''
  const price = r.cost ? cr(r.cost) : r.channel === 'field' ? '查询玩家报价' : '以站内报价为准'
  const stock = r.kit.filter((k) => !r.need.some(([n]) => n === k))
  return `<div class="book product">
 <div class="rowPath">${back(lastList, '返回物品列表')}<span>/</span><a href="#${which}">${esc(r.family)}</a><span>/</span><span>#${r.id}</span></div>
 <div class="productTop">
   <div class="plateArt">${smallArt(r, true)}</div>
   <div>${flag('编号 ' + r.id, r.topic || r.family)}<h1>${esc(r.label)}</h1><p>${esc(r.path)}</p>
    <div class="quote"><span>${esc(where)}</span><strong>${esc(price)}</strong><small>${r.cost ? (r.offer ? '机构收购价' : '目录参考价') : '本册无实时行情'}</small></div>
    <div class="actions">${r.cycle ? next('planet/' + r.id, '试算生产用量', 'btn primary') : ''}${next(which, '查看同类物品')}</div>
   </div>
 </div>
 <div class="facts">
 <div>
   ${wall('取得与使用', `<h3>${esc(r.origin)}</h3>${toGet}<p>${esc(r.criteria)}</p>`)}
   ${r.facts.length ? wall('规格与效果', specs(r.facts)) : ''}
   ${r.cycle ? wall('单批投入', `<p>每 ${num(r.cycle.seconds / 60)} 分钟产出 ${num(r.cycle.units)} 件</p>${rowLinks(r.cycle.need.map(([k, n]) => [k, '× ' + num(n)]))}`) : ''}
   ${r.usage.length ? wall('需要这项技能的物品和课程 · ' + r.usage.length, usageList(r.usage)) : ''}
 </div>
 <div>
   ${wall('技能要求', check ? `${skillsList(r.need)}${indirect.length ? '<h3>还需先训练</h3>' + skillsList(indirect) : ''}` : '<p>目录未列出直接技能要求。实际使用还受舰体、设施和权限限制。</p>')}
   ${stock.length ? wall('相关物资', rowLinks(stock)) : ''}
   ${r.next.length ? wall('后续用途', rowLinks(r.next)) : ''}
   ${related.length ? wall('相关航程', related.map(readLinks).join('')) : ''}
   ${wall('交易与交割', `<p>${esc(r.channel === 'base' ? '核对包装方式、是否允许市场挂牌，以及实际交割地点。' : '异地成交的物资留在交割站。先检查运输体积和航程，再确认交易。')}</p>${next('guide/trade', '查看交易流程', 'textBtn')}`)}
 </div></div></div>`
}

// Calculate every line with the same batch rounding as the in-game market.
// The inputs remain mounted on recalculation to preserve caret and focus.
const plan = { goal: 7016, qty: 1, stock: {} }
const byGrade = ['采集', '基础', '精炼', '专业', '高阶']
const hours = (s) =>
  s
    ? (s >= 3600 ? num(Math.floor(s / 3600)) + ' 小时 ' : '') +
      (s % 3600 ? num(Math.round((s % 3600) / 60)) + ' 分钟' : '')
    : '—'
const productGrade = (k) => 'P' + k + ' · ' + byGrade[k]
const qtyInput = (value, props, min, max) =>
  `<input type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${value}" ${props}>`
const selectedPlan = () => plantPlan(book, plan.goal, plan.qty, plan.stock)
function factory(id) {
  if (turns.has(Number(id))) plan.goal = Number(id)
  const root = at(plan.goal)
  const full = plantPlan(book, root.id, plan.qty, {})
  const ids = full.slice(1)
  return `<div class="book production">
   ${lead(false, '工业参考   /   ' + recipes.length + ' 种配方', '行星生产试算', '输入成品需求和现有原料。各级工厂会先合并相同需求，扣除手头库存，再向上取整到完整批次。')}
   <section class="planControls">
    <div class="mini large">${smallArt(root)}</div>
    <label>要生产的物资<select id="goal">${[4, 3, 2, 1]
      .map(
        (n) =>
          `<optgroup label="${productGrade(n)}">${products
            .filter((x) => x.level === n)
            .map((x) => opt(x.id, '#' + x.id + '　' + x.label, root.id))
            .join('')}</optgroup>`,
      )
      .join('')}</select></label>
    <label>成品需求 · 件${qtyInput(plan.qty, 'id="quantity" aria-label="成品需求"', 1, 1000000)}</label>
    ${next('item/' + plan.goal, '查看详情', 'btn')}
   </section>
   <div class="planGrid">
    <aside>
      <div class="sectionHead"><h2>可用库存</h2><button class="textBtn" data-action="empty">清空</button></div>
      <p>按件填写，不会读取或改动游戏内的仓库。</p>
      <div class="quantities">${ids.map((v, i) => `${!i || ids[i - 1].level !== v.level ? `<h3>${productGrade(v.level)}</h3>` : ''}<label><span>${esc(label(v.id))}</span>${qtyInput(plan.stock[v.id] || 0, `data-stock="${v.id}" aria-label="${esc(label(v.id))}可用库存"`, 0, 999999999999)}</label>`).join('')}</div>
    </aside>
    <article>
      <div class="sectionHead"><h2>批次与用量</h2><button class="btn" data-action="bill">${icon('download', 16)}导出用量</button></div>
      <div id="planResults" aria-live="polite"></div>
      ${warning('工时表示各级设备实际占用时间的合计。多条产线可以并行，采集、运输、排队和库存变化都会影响交付时间。')}
      <div class="actions">${next('guide/colonies', '查看行星生产路线', 'textBtn')}${next('items/' + encode('指挥中心'), '查找指挥中心', 'textBtn')}</div>
    </article>
   </div>
 </div>`
}
function planResults() {
  const rows = selectedPlan()
  const eachLevel = [4, 3, 2, 1, 0].map((n) => rows.filter((r) => r.level === n)).filter((a) => a.length)
  const ore = rows.filter((r) => r.level === 0 && r.lack > 0)
  const total = rows.reduce((s, k) => s + k.seconds, 0)
  one('#planResults').innerHTML =
    `<div class="rollup"><p>成品批次<b>${num(rows[0].steps)}</b></p><p>原料缺口<b>${ore.length} 种</b></p><p>总工时<b>${hours(total)}</b></p></div>
 ${eachLevel
   .map(
     (
       group,
     ) => `<h3 class="planHdr">${productGrade(group[0].level)}<span>${hours(group.reduce((s, k) => s + k.seconds, 0))}</span></h3>
 <div class="planLine labels"><span>物资</span><span>需求</span><span>用库存</span><span>需补齐</span><span>批次</span><span>余料</span></div>
 ${group
   .map(
     (v) => `<div class="planLine" data-bill-id="${v.id}">
 <a href="#item/${v.id}">${esc(label(v.id))}</a><span data-title="需求">${num(v.target)}</span><span data-title="用库存">${num(v.available)}</span><span class="${v.lack ? 'highlight' : 'enough'}" data-title="需补齐">${num(v.lack)}</span>
 <span data-title="批次">${v.level ? num(v.steps) : '—'}</span><span data-title="余料">${v.level ? num(v.extra) : '—'}</span></div>`,
   )
   .join('')}`,
   )
   .join('')}`
}
function exportFile(name, body) {
  const a = document.createElement('a')
  a.download = name
  const link = body
    ? URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    : 'field-145.csv'
  a.href = link
  document.body.append(a)
  a.click()
  a.remove()
  if (body) setTimeout(() => URL.revokeObjectURL(link), 30000)
}
function exportBill() {
  const sheet = [
    ['编号', '物品', '物资等级', '需求', '使用库存', '需补齐', '批次', '余料', '设备占用秒数'],
    ...selectedPlan().map((v) => [
      v.id,
      label(v.id),
      v.level,
      v.target,
      v.available,
      v.lack,
      v.steps,
      v.extra,
      v.seconds,
    ]),
  ]
  const quote = (x) => '"' + String(x).replaceAll('"', '""') + '"'
  exportFile(
    'Starwake-' + plan.goal + '-x' + plan.qty + '.csv',
    '\uFEFF' + sheet.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n',
  )
}
function originPage(id) {
  const j = clamp(id, 1, cultures.length) - 1,
    f = cultures[j]
  const stateRef = cultures.map((c) => new Map(c.skills))
  const different = records.filter((v) => new Set(stateRef.map((s) => s.get(v.id) || 0)).size > 1)
  return `<div class="book origin">
 ${lead(false, '人物档案   /   新角色', '文明与学院', '文明决定故乡和基础技能。家系记入档案，学院确定注册地。无论选择哪一种出身，都能继续学习其他方向。')}
 ${bar(
   'origins',
   cultures.map((c, i) => [i + 1, c.name]),
   j + 1,
 )}
 <div class="originView"><div class="portrait"><img alt="${esc(f.name)}人物插画" src="${esc(url(f.image))}"></div>
 <div>
 ${flag(f.tag, '故乡　' + f.origin)}<h2>${esc(f.name)}</h2>
 <h3>${esc(f.trait)}</h3><p>${esc(f.story)}</p>
 <h4>家系</h4><p class="dynasty">${f.lineages.map((s) => `<span>${esc(s)}</span>`).join('')}</p>
 <h4>学院与注册地</h4>${specs(f.schools.map((x, i) => [data.studies[i] + ' · ' + x, f.ports[i]]))}
 <h4>初始声望</h4><p>没有往来记录。交付任务后，打开角色档案查看势力、学院和联系人的实际声望。</p>
 </div></div>
 <section><div class="sectionHead"><h2>不同出身的起始等级</h2>${next('guide/body', '课程与克隆', 'textBtn')}</div>
 <p>只显示等级不同的技能。点名称可查看对应教材和先修课程。</p>
 <div class="rankGrid">
 <div><b>基础技能</b>${cultures.map((v, i) => `<b class="${j === i ? 'chosen' : ''}">${esc(v.name)}</b>`).join('')}</div>
 ${different.map((v) => `<div><a href="#item/${v.id}">${esc(v.label.replace(' · 技能书', ''))}</a>${stateRef.map((m, i) => `<span class="${j === i ? 'chosen' : ''}">${grade[m.get(v.id) || 0]}</span>`).join('')}</div>`).join('')}</div>
 </section>
 <section><h2>${esc(f.name)}　·　全部 ${f.skills.length} 项初始基础技能</h2>${skillsList(f.skills)}</section>
 <section class="school">${figure('academy', '选择初始学院')}<div><h2>第一次停靠</h2><p>服务端从归航学区的 ${data.starts.length} 处落点中选择人数较少的一站。故乡、学院与首次停靠地分别记录。老角色登录时保留原有的训练和位置。</p><p>${data.starts.map(esc).join('　·　')}</p>${next('guide/first', '开始第一次远航', 'btn primary')}</div></section>
 ${sourceList(['birth', 'skill', 'standing', 'train'])}</div>`
}

const ruins = [
  '断弦修造厂',
  '巡星仪废墟',
  '余晖天梯',
  '折线坞群',
  '引潮演算殿',
  '盲区信号井',
  '霜镜石窟',
  '流亡者陵园',
  '无昼库房',
]
const starNames = outer.effects.map((t) => t.split(' · ')[0])
const biases = [
  [],
  [
    ['护盾上限', 1],
    ['电容回充时间', -0.5],
    ['信号半径', 1],
    ['船体受损', 0.5],
  ],
  [
    ['亚光速航速', 1],
    ['目标锁定距离', 1],
    ['惯性系数', 0.5],
    ['牵滞强度', -0.5],
  ],
  [
    ['舰船输出', 1],
    ['目标锁定距离', -0.5],
    ['跟踪效率', -0.5],
  ],
  [
    ['远程援护', 1],
    ['设备可用电容', 1],
    ['本地维修', -0.5],
    ['电容回充时间', 0.5],
  ],
  [
    ['超载加成', 1],
    ['过热损耗', 0.5],
  ],
  [
    ['船体上限', 1],
    ['轻型舰输出', 2],
    ['信号半径', -0.5],
    ['护盾受损', 0.5],
  ],
]
const fronts = [
  ['electric', '电暴'],
  ['fire', '星火'],
  ['mist', '霜雾'],
  ['gravity', '引力'],
  ['dark', '暗潮'],
]
const siteNotes = [
  '沉船和修造平台附近有巡逻群，解除警戒后取回维修舱的磁芯。',
  '从旋转环带辨认遗迹，解除中央观测舱的警戒。',
  '沿天梯寻找残留的缆塔记录。',
  '船台周围散布舰体碎片。先识别现场目标，再检查各个补给点。',
  '档案舱有独立封锁，守卫离场后仍需逐个接入。',
  '第三波的守望者会引出最后一波守卫。',
  '击退巡游舰，再解析分散的遗物舱。',
  '回廊守卫会保护遗物舱。别忘了带上遗迹分析仪。',
  '三波守卫分别照看不同位置。完成警戒目标后分区检查库房。',
]
const places = [
  ['viewmouth', '虫洞入口', 'holes'],
  ['viewnight', '虫洞出口', 'holes'],
  ['viewrail', '加速轨道', 'dead'],
  ['viewarchive', '资料站', 'relics'],
  ['viewcloud', '气云', 'relics'],
  ['viewquay', '远港', 'base'],
  ['viewshatter', '碎裂星系', 'holes'],
]

function encyclopedia(path) {
  const yards = path[1] === 'yard',
    types = path[1] === 'views'
  const n = clamp(path[1] || 2, 1, 6)
  const k = clamp(path[2] || 2, 1, 9)
  const subsets = [
    ['2', '天象与属性'],
    ['yard', '警戒遗址'],
    ['views', '航路与深渊'],
  ]
  const counts = `<div class="bandStats">${outer.bands.map(([c, m]) => `<div><small>C${c}</small><b>${num(m)}</b></div>`).join('')}</div>`
  const jump = bar('outer', subsets, yards ? 'yard' : types ? 'views' : '2')
  let body
  if (types) {
    body = `<section class="fronts"><h2>深渊的五种环境</h2><p>同样的三层航程，天气会改变每层的飞行条件。下列画面采自 T0 航程。选择引线前请查看实际等级和修正。</p>
    <div class="contactSheet">${fronts.map(([key, name]) => `<div>${figure('view' + key, '深渊 · ' + name, true)}${next('guide/abyss', name + ' · T0', 'textBtn')}</div>`).join('')}</div>
    <h2>航路上能看到什么</h2><div class="contactSheet">${places.map(([key, name, slug]) => `<div>${figure(key, name, true)}${next('guide/' + slug, name, 'textBtn')}</div>`).join('')}</div></section>`
  } else if (yards) {
    const tag = k <= 4 ? '警戒异常' : k <= 6 ? '警戒数据站' : k <= 8 ? '警戒遗迹' : '警戒秘库'
    body = `<div class="terrace">
    <div>${figure('yard' + k, ruins[k - 1] + ' · 全景', true)}</div>
    <div>${flag('C1 — C3', tag)}<h2>${ruins[k - 1]}</h2><p>${siteNotes[k - 1]}</p>
     ${specs([
       ['守卫波次', (k === 6 ? 4 : 3) + ' 波'],
       ['现场信号', tag],
     ])}
     <div class="actions">${next('guide/yard', '现场流程', 'btn primary')}${next('guide/reclaim', '回收残骸', 'btn')}</div>
     <button class="textBtn" data-show="near${k}" data-caption="${ruins[k - 1]} · 抵达视角">${icon('eye')}抵达视角</button>
    </div>
   </div>
   <div class="contactSheet tiles">${ruins.map((name, i) => `<a href="#outer/yard/${i + 1}" ${i + 1 === k ? 'aria-current="true"' : ''}><img loading="lazy" src="${esc(picture('yard' + (i + 1)))}" alt=""><span><i>${two(i + 1)}</i>${name}</span></a>`).join('')}</div>
   <section class="school">${figure('shipyard', '守卫舰体同尺对照')}<div><h2>识别守卫</h2><p>跟随镜头能让体型不同的舰船占据相似的画幅。查看舰影档案里的同尺对照，核对船长和轮廓。</p><div class="actions"><button class="btn" data-show="sketch" data-caption="舰体侧视">查看侧视图</button>${next('guide/reclaim', '识别残骸')}</div></div></section>`
  } else {
    const choices = outer.sun.filter(([, i]) => i === n)
    const frequencies = choices.reduce((tot, r) => tot + r[3], 0)
    const band =
      choices.find((x) => x[0] === Number(path[2]) && x[2] === Number(path[3])) ||
      choices.find((x) => x[0] === 6) ||
      choices[0]
    const strength = band[2]
    body = `<div class="ribbon">${starNames
      .slice(1)
      .map(
        (v, i) =>
          `<a href="#outer/${i + 1}" ${i + 1 === n ? 'aria-current="true"' : ''}><img alt="" src="${esc(picture('star' + (i + 1)))}"><b>${esc(v)}</b></a>`,
      )
      .join('')}</div>
   <div class="terrace">
    <div>${figure('star' + n, starNames[n] + ' · 观察伴星', true)}<p>在虫洞航图点击「观察伴星」。图中为强度 100% 的实飞画面。</p></div>
    <div>${flag('天象   ' + two(n), frequencies + ' 个星系')}<h2>${esc(starNames[n])}</h2>
     <p>${esc(outer.effects[n].split(' · ')[1])}</p>
     <label class="field">所在分级及天象强度<select id="skyPower">${choices.map((row) => opt('outer/' + n + '/' + row[0] + '/' + row[2], 'C' + row[0] + '　·　强度 ' + row[2] + '%　·　' + row[3] + ' 个星系', row === band ? 'outer/' + n + '/' + row[0] + '/' + row[2] : '')).join('')}</select></label>
     ${specs(biases[n].map(([s, r]) => [s, (r >= 0 ? '+' : '') + r * strength + '%']))}
     <small>显示天象自身的修正。装配、技能和其他效果还会改变本舰的最终数值。</small>
    </div>
   </div>`
  }
  return `<div class="book observatory">
 ${lead(false, '星图   /   伴星观测', '渊海图鉴', '从入口判断方向，按本地天象检查舰船属性。相同分级的星系也可能有不同强度。')}
 ${jump}${body}
 <section><h2>各级渊海星系</h2>${counts}
 <p>航图中共有 ${num(outer.total)} 个渊海星系，包含 ${num(outer.planets)} 颗行星和 ${num(outer.moons)} 颗卫星。其中 ${outer.fractures} 个星系处于碎裂状态，${num(outer.sun.reduce((t, v) => t + v[3], 0))} 个星系具有特殊天象。这两项统计会有重叠。</p><div class="actions">${next('guide/holes', '虫洞与返航', 'textBtn')}${next('guide/survey', '扫描训练', 'textBtn')}</div></section></div>`
}
function provenance() {
  return `<div class="book refs">${lead(false, '版本 ' + data.tag, '数据与图像来源', '本册记录《星潮》的实际规则。名称、文明、星域、遗址、关卡和经济平衡采用本作设定。参考资料用于说明公开机制和数值的出处。')}
 <div class="facts"><div>
 ${wall(
   '静态数据',
   `<h3>CCP SDE　·　${data.build}</h3><p>采样版本 ${esc(data.source)}。物资目录使用公开的物品分类规模、属性样本、技能要求和生产参数。首发舰体、设备兼容关系、商家、投放概率及航路采用《星潮》的设定。</p>
 <p>虫洞出口距离按照公开的质量样本进行对数插值，再根据损耗程度抽取离散范围。天象数量和强度来自分组统计，星系位置与关联关系由本作生成。</p>
 <p>基础目录 ${data.sectors} 种，远港目录 ${records.length - data.sectors} 种。其中 ${records.filter((v) => v.channel === 'field').length} 种远港商品不提供港务现货，部分有机构收购。玩家订单和实际余额只在游戏内显示。</p>${sourceList(['data', 'drop'])}`,
 )}
 ${wall(
   '图像与模型',
   `<p>本册的 ${data.counts.frames} 张游戏截图来自 Chrome 内的实际渲染与隔离角色测试，包含 0.143 至 0.145 版本。部分天象与遗址全景在拍摄时隐藏了驾驶舱界面。图中的人物、钱包、航线和存量仅用于演示。</p>
 <p>远港物品共使用 ${data.counts.art} 组原创模型和预览图，同系列物品可共用外形。新建角色的四幅人物画由内置图像生成工具制作，生成说明保存在 docs/origins-prompts.json。</p>`,
 )}
 </div>
 <div>
 ${wall(
   '操作依据',
   `<p>行星试算使用与客户端同一段批次计算代码。试算供计划材料和工时使用，实际结算以服务端为准。</p>
 <button class="btn" data-action="csv">${icon('download')}完整物资清单 · CSV</button>
 <details><summary>查看数据文件指纹</summary>${data.ref.map(([t, p, h]) => `<div class="digest"><b>${esc(t)}</b><span>${esc(p)}</span><code>${h}</code></div>`).join('')}</details>`,
 )}
 ${wall('公开资料', `<p>外部资料需要联网。点标题将在新标签页打开相应的 CCP 说明或 EVE University 页面。</p>${sourceList(Object.keys(sources))}`)}
 </div></div>
 <section><h2>实飞底片</h2><p>按操作核对截图时，可以在放大视图中查看拍摄版本、场景与校验值。</p>
 <div class="album">${Object.keys(pictures)
   .map((k) => figure(k, captionFor(k), true))
   .join('')}</div></section>
 </div>`
}
function captionFor(k) {
  const s = routes.flatMap((r) => r.parts).find((x) => x.plate === k)
  if (s) return s.caption
  if (/^star\d$/.test(k)) return starNames[+k.at(-1)]
  if (/^(yard|near)\d$/.test(k)) return ruins[+k.at(-1) - 1] + (k.startsWith('near') ? ' · 抵达' : ' · 全景')
  return (
    places.find((q) => q[0] === k)?.[1] ||
    fronts.find((q) => 'view' + q[0] === k)?.[1] ||
    specific[k] ||
    '星潮实景 · ' + k
  )
}
const specific = {
  curtain: '过门计时',
  starmap: '离开归航学区',
  beyond: '极化状态',
  sketch: '舰体侧视',
  shipyard: '守卫同尺对照',
  grave: '巡游舰残骸',
  twin: '伴星',
  sky: '引潮黑洞',
  shatter: '碎裂星系',
  injury: '空港外观',
  cab: '货柜记录',
  member: '协作权限',
  chamber: '补给舱',
  operation: '栖舱任务',
  shoal9: '无昼库房',
  visit: '交易馆',
  echo: '远场定位',
}
function gone() {
  return `<div class="book empty"><h1>该条目未收录</h1>${next('items', '返回物品数据库')}</div>`
}

// Keyboard search across chapters, atlas entries, cultures, skill books
// and every market record. Keep the complete results a single click away.
const lookup = [
  ...routes.map((r, i) => ['guide/' + r.key, r.title, '航程　·　' + r.kbd, plots[i][1]]),
  ...cultures.map((f, i) => [
    'origins/' + (i + 1),
    f.name,
    '出身　·　' + f.trait,
    keys(f.name, f.origin, ...f.lineages, ...f.schools, ...f.ports),
  ]),
  ...starNames
    .slice(1)
    .map((n, i) => [
      'outer/' + (i + 1),
      n,
      '天象',
      keys(outer.effects[i + 1], ...biases[i + 1].map((x) => x[0])),
    ]),
  ...ruins.map((n, i) => ['outer/yard/' + (i + 1), n, '警戒遗址', keys(n, siteNotes[i])]),
  ...fronts.map(([k, n]) => ['outer/views', '深渊 · ' + n, '天气', keys(n, '深渊')]),
  ['planet', '行星生产试算', '制造与原料', keys('生产 批次 余料 配方 试算 时间 原料 行星生产')],
  ['ref', '资料来源', '版本与依据', keys('数据 官方 链接 版本 SDE 原始来源 CSV 下载')],
]
function searchAll() {
  const s = one('#globalQ').value.trim()
  const a = s
    ? lookup
        .filter(([, , , txt]) => match(txt, s))
        .sort((x, y) => Number(match(fold(y[1]), s)) - Number(match(fold(x[1]), s)))
    : lookup.slice(0, 5)
  const b = s
    ? records
        .filter((r) => match(cache.get(r.id), s))
        .sort(
          (x, y) =>
            (Number(fold(y.label) === fold(s)) || Number(String(y.id) === fold(s))) -
            (Number(fold(x.label) === fold(s)) || Number(String(x.id) === fold(s))),
        )
    : [at(7067), at(7336), at(5033)]
  const result = (href, name, note) =>
    `<a class="hit" href="#${href}"><b>${esc(name)}</b><small>${esc(note)}</small>${icon('next', 15)}</a>`
  const n = one('#hits')
  n.innerHTML = `${
    a.length
      ? `<h3>${s ? '操作与地点' : '常用航程'}</h3>${a
          .slice(0, 7)
          .map((row) => result(...row))
          .join('')}`
      : ''
  }
 ${
   b.length
     ? `<h3>${s ? '物品　·　' + num(b.length) : '常用物品'}</h3>${b
         .slice(0, 10)
         .map((r) => result('item/' + r.id, r.label, '#' + r.id + '　' + r.family))
         .join('')}`
     : ''
 }
 ${b.length > 10 ? next('items/' + encode(s), '浏览全部 ' + num(b.length) + ' 件物品', 'textBtn') : ''}
 ${!a.length && !b.length ? '<p>没有找到条目。可以尝试编号、类别或较短的词。</p>' : ''}`
  n.scrollTop = 0
}
function showFinder() {
  if (viewer.open || finder.open) return
  finder.innerHTML = `<div class="finderHead">${icon('find', 23)}<input id="globalQ" type="search" aria-label="搜索手册与物品" placeholder="输入地点、步骤、物品编号或技能名称" maxlength="100" autocomplete="off"><button class="flat" data-dismiss aria-label="关闭">${icon('close')}</button></div><div id="hits"></div>`
  searchAll()
  finder.showModal()
  one('#globalQ').focus()
}
function showPhoto(key, title) {
  const p = data.flights[key]
  if (!p) return
  viewer.innerHTML = `<div class="viewerHead"><b>${esc(title || captionFor(key))}</b><button class="flat" data-dismiss aria-label="关闭大图">${icon('close', 23)}</button></div>
 <div class="light"><button data-action="zoom" aria-label="切换实际尺寸"><img src="${esc(picture(key))}" alt="${esc(title || captionFor(key))}"></button></div>
 <div class="proof"><span>星潮　·　Chrome　/　${esc(p.capture)}　/　${esc(p.trial)} / ${esc(p.frame)}</span>
 <small>SHA-256　${esc(p.sha256)}</small></div>`
  viewer.showModal()
}
function draw() {
  const parts = getPath(),
    key = parts[0] || 'home'
  for (const popup of [viewer, finder]) if (popup.open) popup.close()
  const page = key === 'item' ? 'items' : key === 'guide' ? 'home' : key
  const pos = tabs.find(([s]) => page === s)
  all('nav [data-tab]').forEach((t) => {
    if (t.dataset.tab === pos?.[0]) t.setAttribute('aria-current', 'page')
    else t.removeAttribute('aria-current')
  })
  const tab = one('nav [aria-current]')
  if (tab) one('nav').scrollLeft = Math.max(0, tab.offsetLeft - 16)
  const f = {
    home,
    guide: () => guide(parts[1]),
    outer: () => encyclopedia(parts),
    items: () => items(parts),
    item: () => itemView(parts[1]),
    planet: () => factory(parts[1]),
    origins: () => originPage(parts[1]),
    ref: provenance,
  }
  main.innerHTML = Object.hasOwn(f, key) ? f[key]() : gone()
  if (key === 'items') selectItems(false)
  if (key === 'planet') planResults()
  document.title = '星潮 · ' + (one('h1', main)?.innerText || pos?.[1] || '航行手册')
  const target = key === 'guide' ? one('.toc [aria-current]') : null
  if (target) target.closest('.toc').scrollTop = Math.max(0, target.offsetTop - 230)
  window.scrollTo(0, 0)
  main.focus({ preventScroll: true })
}
function restoredFocus(target) {
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'nearest' })
}
window.addEventListener('keydown', (e) => {
  if (e.isComposing) return
  if (finder.open) {
    if (e.key === 'Enter' && e.target === one('#globalQ')) one('#hits a')?.click()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = [one('#globalQ'), ...all('#hits a')]
      const j = list.indexOf(document.activeElement)
      if (j < 0) return
      e.preventDefault()
      restoredFocus(list[(j + list.length + (e.key === 'ArrowDown' ? 1 : -1)) % list.length])
    }
    return
  }
  if (
    (!e.altKey && !e.metaKey && !e.ctrlKey && e.key === '/' && !e.target.closest('input,select,textarea')) ||
    ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')
  ) {
    e.preventDefault()
    showFinder()
  }
})
for (const box of [finder, viewer]) {
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-dismiss],a')) box.close()
    if (e.target === box) {
      const r = box.getBoundingClientRect()
      if (e.clientX < r.x || e.clientX > r.right || e.clientY < r.y || e.clientY > r.bottom) box.close()
    }
  })
  box.addEventListener('close', () => {
    if (!box.open) box.replaceChildren()
  })
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('button,a')
  if (!t || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (t.id === 'skip') {
    e.preventDefault()
    main.focus()
    return
  }
  const d = t.dataset
  if (t.matches('a[href^="#"]') && t.hash === location.hash && !d.action) window.scrollTo(0, 0)
  if (d.show) showPhoto(d.show, d.caption)
  if (d.action === 'find') showFinder()
  if (d.action === 'zoom') one('.light').classList.toggle('actual')
  if (d.action === 'top') window.scrollTo(0, 0)
  if (d.action === 'chapters') {
    e.preventDefault()
    one('#chapters')?.scrollIntoView()
  }
  if (d.action === 'csv') exportFile('Starwake-145-items.csv', csv)
  if (d.action === 'bill') exportBill()
  if (d.action === 'empty') {
    plan.stock = {}
    all('[data-stock]').forEach((i) => (i.value = 0))
    planResults()
    notice('已清空试算库存')
  }
  if (d.cat !== undefined || d.action === 'reset' || d.page) {
    if (d.cat !== undefined) state.family = d.cat
    if (d.action === 'reset') {
      Object.assign(state, { family: '', q: '', channel: 'all' })
      one('#productQuery').value = ''
    }
    state.page = Number(d.page) || 1
    selectItems(true)
    one('.searchBar').scrollIntoView({ block: 'nearest' })
  }
})
function changeValue(el, complete = false) {
  if (el.id === 'globalQ') {
    searchAll()
    return
  }
  if (el.id === 'productQuery') {
    state.q = el.value
    state.page = 1
    selectItems(true)
  }
  if (el.id === 'usageFilter') {
    let total = 0
    for (const block of all('.usage details')) {
      let found = 0
      for (const link of all('a', block)) {
        const id = Number(link.hash.substring(6))
        link.hidden = !match(cache.get(id), el.value)
        if (!link.hidden) found++
      }
      total += found
      block.hidden = !found
      block.open = !!el.value && !!found
      one('summary span', block).textContent = found + ' 项'
    }
    one('#noCourse').hidden = total > 0
  }
  if (el.id === 'quantity' || el.dataset.stock) {
    const n = clamp(el.value, Number(el.min), Number(el.max))
    if (complete) el.value = n
    if (el.id === 'quantity') plan.qty = n
    else plan.stock[el.dataset.stock] = n
    planResults()
  }
}
document.addEventListener('input', (e) => changeValue(e.target))
document.addEventListener('change', (e) => {
  const el = e.target
  if (el.id === 'skyPower') location.hash = el.value
  else if (el.id === 'goal') location.hash = 'planet/' + el.value
  else if (el.id === 'families' || el.id === 'channel') {
    state.family = one('#families').value
    state.channel = one('#channel').value
    state.page = 1
    selectItems(true)
  } else if (el.matches('input[type="number"]')) changeValue(el, true)
})
window.addEventListener('hashchange', draw)
shell()
draw()
