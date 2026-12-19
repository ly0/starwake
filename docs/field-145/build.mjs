// Field book 0.145.0. Export server facts and the live client's source hints.
// Never touches account files, trading orders, coordinates or player chat.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, relative, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { entries, dataSheet } from '../../web/batchcard.js'
import { originOf, plantPlan } from '../../web/provenance.js'
import { grade } from '../../web/chartkit.js'
import { effects } from '../../web/fieldnotes.js'
import { reachClass } from '../../web/reach.js'
import { routes, sources } from './routes.mjs'
import { stars, portName } from '../../web/galaxy.js'
const root = dirname(fileURLToPath(import.meta.url))
const base = join(root, '../..')
const read = (name) => readFileSync(join(root, name), 'utf8')
const json = (name) => JSON.parse(read(name))
const sha = (v) => createHash('sha256').update(v).digest('hex')
const tag = json('../../package.json').version
const source = (key) => json('../../internal/sim/' + key + '.json')
const book = source('territory'),
  homes = source('enrollment'),
  c = source('catalog')
const prior = JSON.parse(
  read('../market-142.html')
    .split('<script id="market-copy" type="application/json">')[1]
    .split('</script>')[0],
)
const media = {},
  sheets = json('plates.json')
const image = (file, digest) => {
  const path = join(root, file)
  assert(!relative(base, path).startsWith('..'))
  assert(/^\.(?:jpg|webp)$/.test(extname(path)) && existsSync(path), file)
  if (!media[file]) {
    const b = readFileSync(path)
    if (digest) assert.equal(sha(b), digest)
    media[file] =
      'data:image/' + (extname(file) === '.jpg' ? 'jpeg' : 'webp') + ';base64,' + b.toString('base64')
  }
  return 'field-145/' + file
}
const pictures = Object.fromEntries(
  Object.entries(sheets).map(([k, m]) => [k, image('plates/' + k + '.jpg', m.sha256)]),
)
const cultures = homes.cultures.map((f) => ({
  ...f,
  image: image('../../web/art/origins/' + f.tag.toLowerCase() + '.webp'),
  origin: stars[f.home].name,
  ports: f.ports.map(portName),
  skills: f.ranks.map((r, i) => [2010 + i, r]).filter((v) => v[1]),
}))
const photo = (k) => image('../../web/' + k)
assert.equal(tag, '0.145.0')
assert.equal(cultures.length, 4)
assert.equal(book.articles.length, 2340)
assert.equal(book.recipes.length, 68)
assert.equal(book.courses.length, 128)
assert.equal(prior.records.length, 245)
const skills = (rows) => (rows || []).map(([i, n]) => [2010 + i, n])
const advanced = (rows) =>
  (rows || []).map(([key, rank]) => {
    const def = book.courses[key]
    return [def.bridge ? 2009 + def.bridge : def.item, rank]
  })
const ico = (key) => (key === 'book' ? 'book' : 'cargo')
const records = prior.records.map((x) => {
  const { id, label, family, tag: topic, asset, origin, cost, criteria, path, more } = x
  const data = {
    id,
    label,
    family,
    topic,
    asset: asset.includes('/') ? photo(asset) : ico(asset),
    origin,
    cost,
    criteria,
    path,
    more,
    channel: 'base',
    facts: [],
    need: [],
    kit: [],
    next: [],
    usage: [],
  }
  const fact = (name, value) => data.facts.push([name, String(value)])
  if (id >= 2010 && id < 2040) {
    const d = c.skills[id - 2010]
    assert.equal(d.name + ' · 技能书', label)
    data.need = skills(d.prerequisites)
    data.more = d.effect + '。已注入的课程可继续训练，先在 K 键技能面板核对自己的等级。'
    fact('训练倍率', '× ' + d.trainingFactor)
  } else if (id >= 2001 && id <= 2007) {
    const h = c.hulls[id - 2000]
    assert.equal(h.name, label)
    fact('船长', h.length + ' m')
    fact('货舱', h.hold + ' m³')
    fact('基础速度', h.speed + ' m/s')
    fact('基础信号半径', h.receiver.signature + ' m')
  } else if (id >= 1000 && id < 2000) {
    const g = c.hardware[id - 1000]
    assert.equal(g.name, label)
    if (g.requires) data.need = skills([g.requires])
    if (g.corp) fact('兑换机构', c.workshops[g.corp - 1].name)
    if (g.lp) fact('忠诚点', g.lp + ' LP')
    if (g.cpu) fact('CPU', g.cpu + ' tf')
    if (g.pg) fact('能量栅格', g.pg + ' MW')
    if (g.limit) fact('数量上限', g.limit)
    if (g.calibration) fact('校准', g.calibration)
    if (g.volume) fact('单位体积', g.volume + ' m³')
    if (c.pressPlans[id - 1000]?.source === 'original') data.kit.push(1100 + id)
  } else if (id >= 2100) {
    const plan = c.pressPlans[id - 2100]
    assert.equal(plan.source, 'original')
    if (prior.records.some((e) => e.id === id - 1100)) data.next.push(id - 1100)
    fact('基础时间', plan.seconds + ' 秒')
    fact('基础加工费', plan.fee.toLocaleString('en-US') + ' CR')
    for (const [k, n] of plan.lines) fact(c.goods[k].name, '× ' + n)
  } else if (id < 1000) assert.equal(c.goods[id].name, label)
  return data
})
const paths = {
  base: 'Shift+O → 远港设施',
  module: 'Shift+O → 装配',
  rig: 'Shift+O → 装配',
  neural: 'Shift+N → 克隆与植入',
  drone: 'Shift+A → 无人机',
  planet: 'Shift+P → 行星生产',
  study: 'Shift+K → 专业技能',
  rift: 'Shift+X → 探针扫描',
  supply: 'Shift+R → 星港物资',
}
const routeHints = {
  base: '未部署的资产可以挂单。锚定前先查看部署条件、启动时间和货舱容量。',
  module: '仅库存中的实物可以流通。启用时还应核对建筑插槽、燃料、供电和操作权限。',
  rig: '建筑改装消耗校准值。安装前先检查尺寸与可用余量，拆除会损失改装件。',
  neural: '交易限可用库存。植入或使用后在克隆档案核对持续效果，先查看替换和失去克隆的风险。',
  drone: '先从机库转入无人机舱。出航使用受带宽、容量、技能和控制范围限制。',
  planet: '控制中心要与行星类型匹配。部署后请用行星生产窗口管理殖民地。',
  study: '交易未注入的教材。注入会消耗教材。训练前核对先修技能和当前队列。',
  supply: '可直接采购或出售库存。若供货标为玩家来源，请检查本星域委托、生产条件和回收渠道。',
  rift: '交易库存中的实物。消耗品需要随舰携带，研究设备须装配后才能使用。',
}
const htmlText = (s) =>
  s
    .replace(/<[^>]+>/g, '')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&')
    .trim()
const s = { products: book }
const courseMap = new Map(book.courses.map((e, i) => [e.item, i]).filter((e) => e[0]))
const branches = new Map(book.groups.map((g) => [g.key, g]))

for (const { a, cat, tags } of entries(s)) {
  const acquired = originOf(book, a)
  const rendered = dataSheet(s, a)
  const branch = branches.get(a.group)
  const facts = Array.from(
    rendered.matchAll(/<div class="ct-pair ([^"]*)"><span>(.*?)<\/span><b>(.*?)<\/b><\/div>/g),
    (m) => [htmlText(m[2]), htmlText(m[3]), m[1]],
  )
  assert(facts.length >= 2 && facts.length === rendered.split('class="ct-pair ').length - 1, a.name)
  assert(!/undefined|NaN|\[object/.test(rendered), a.name)
  const need = advanced(a.need)
  const kit = [...new Set(acquired.kit)]
  const next = [...new Set(acquired.next)]
  const data = {
    id: a.id,
    label: a.name,
    family: branch.name,
    topic: cat,
    asset: photo('art/mill/' + a.art + '.webp'),
    origin: acquired.headline,
    cost: a.field ? 0 : a.price,
    criteria: routeHints[a.group],
    path: paths[a.group],
    more: acquired.hint,
    channel: a.field ? 'field' : 'vendor',
    facts,
    need,
    kit,
    next,
    usage: [],
    maker: a.maker,
    tags,
    part: a.branch,
    role: a.role,
  }
  if (a.placement?.text) data.criteria = a.placement.text
  if (a.role === 'lunarRack' || a.role === 'lunarProbe') data.path = 'Shift+X → 卫星勘探'
  if (a.role === 'isotope') data.path = 'Shift+O → 引擎跳跃'
  if (a.id === 7074 || (a.id >= 7135 && a.id <= 7161) || (a.id >= 7176 && a.id <= 7314))
    data.path = 'Shift+O → 加工'
  if (a.role === 'brace' || a.role === 'archiveKey') data.path = 'Shift+O → 部署'
  if (a.branch === 'kit' && a.stats?.rack) data.path = 'Shift+X → 装配仪器'
  if (a.branch === 'filament') data.path = 'Shift+X → 深渊'
  if (a.group === 'planet' && a.branch !== 'center') {
    data.path = 'Shift+O → 部署'
    data.criteria = '轨道设施由远港设施窗口管理。请先核对部署轨道与军团权限。'
  }
  if (a.branch === 'fighter')
    data.criteria = '先核对舰载机舱的型号、发射管与机体数量。建筑机群还需取得控制权限。'
  if (a.role === 'product') {
    data.path = paths.planet
    data.level = a.stats.level
    data.criteria = acquired.cycle
      ? '单批产出 ' + acquired.cycle.units + ' 件，耗时 ' + acquired.cycle.seconds / 60 + ' 分钟。'
      : '选择有这种资源的行星，用采集头取得原料。'
    if (acquired.cycle) data.cycle = acquired.cycle
  }
  if (a.role === 'reclaimer') {
    data.path = 'Shift+X → 勘探装配 → 残骸'
    data.criteria = '装入高槽，接近并锁定残骸后启动。每轮持续 10 秒，未取走的货物保留原有货权。'
  }
  if (a.role === 'blue') {
    data.path = 'Shift+R → 轨道学宫 → 港务收购'
    data.cost = a.price
    data.offer = '学宫收购'
    data.criteria = '在有轨道学宫服务的空间站按鉴定价交付。在其他地点可查最近的收购站，买入要查看玩家卖单。'
  }
  if (a.role === 'lunarOre') {
    data.path = 'Shift+O → 加工'
    data.criteria = '分选结果随矿种和品相变化。先核对窗口显示的实际回收率。'
  }
  if (a.stats?.imprint) data.next.push(a.stats.imprint)
  if (a.stats?.dies && !kit.includes(a.stats.dies)) data.kit.push(a.stats.dies)
  if (a.stats?.keys) {
    data.path = 'B → 云海交换所'
    data.criteria = '在云海之眼的交易馆 5 km 内现场兑换。两馆各收一种凭证，成品放入随舰货舱。'
  }
  if (courseMap.has(a.id)) {
    const i = courseMap.get(a.id)
    const course = book.courses[i]
    data.need = advanced(course.need)
    data.facts.push(['训练倍率', '× ' + course.factor])
    if (course.initial) data.facts.push(['起始等级', grade[course.initial]])
  }
  records.push(data)
}
records.sort((a, b) => a.id - b.id)
const index = new Map(records.map((row) => [row.id, row]))
assert.equal(index.size, 2585)
assert.equal(records.filter((row) => row.channel === 'field').length, 303)
const row = (id) => {
  const r = index.get(id)
  assert(r, 'missing trade link #' + id)
  return r
}
for (const item of records) {
  item.kit = Array.from(new Set(item.kit))
  item.next = Array.from(new Set(item.next))
  assert(item.label && item.path && item.criteria && item.origin && Number.isSafeInteger(item.cost))
  for (const k of item.kit) row(k)
  for (const k of item.next) row(k)
  for (const [k, n] of item.need) {
    assert(n >= 1 && n <= 5)
    row(k).usage.push([item.id, n])
  }
}
const families = Array.from(new Set(records.map((k) => k.family)))
const toName = (k) => row(k).label
const line = (v) => v.map((k) => '#' + k + ' ' + toName(k)).join(' / ')
const human = (r) =>
  r.offer
    ? '远港 · 玩家供应 / ' + r.offer
    : { base: '基础市场', field: '远港 · 玩家供应', vendor: '远港 · 港务供货' }[r.channel]
const flat = [
  [
    '编号',
    '名称',
    '类别',
    '分组',
    '渠道',
    '来源',
    '港务或机构参考价 CR',
    '使用入口',
    '所需技能或先修课程',
    '使用与交易',
    '如何取得',
    '相关物品',
    '后续用途',
    '单批配方',
    '属性与条件',
    '需要此技能的商品或教材',
  ],
  ...records.map((r) => [
    r.id,
    r.label,
    r.family,
    r.topic,
    human(r),
    r.origin,
    r.cost || '',
    r.path,
    r.need.map(([id, n]) => toName(id) + ' ' + grade[n]).join(' / '),
    r.criteria,
    r.more,
    line(r.kit),
    line(r.next),
    r.cycle?.need.map(([id, n]) => toName(id) + ' × ' + n).join(' / ') || '',
    r.facts.map(([k, v, detail]) => (detail === 'ct-bad' ? '潜在副作用 · ' : '') + k + ' ' + v).join(' / '),
    r.usage.map(([id, n]) => toName(id) + ' ' + grade[n]).join(' / '),
  ]),
]
const escape = (v) => {
  const s = String(v)
  assert(!/[\r\n\x00]/.test(s) && !/^\s*[=+@-]/.test(s), 'unsafe CSV field ' + s.slice(0, 55))
  return '"' + s.replaceAll('"', '""') + '"'
}
const csv = '\uFEFF' + flat.map((f) => f.map(escape).join(',')).join('\r\n') + '\r\n'
const recipes = book.recipes
// Reuse the exact calculator from the market panel. Only its private
// WeakMap is replaced with an index of the exported processing recipes.
const computation = plantPlan.toString()
const meta = {
  tag,
  build: book.build,
  source: book.source,
  counts: { art: new Set(book.articles.map((a) => a.art)).size, frames: Object.keys(pictures).length },
  pictures,
  cultures,
  studies: homes.studies,
  starts: homes.landings.map((i) => stars[i].name),
  families,
  records,
  grade,
  recipes,
}

const universe = source('nuages')
const samples = source('orbits')
const bands = new Map()
for (const star of stars) {
  const c = reachClass(star.id, 3 << 26)
  if (c) bands.set(c, (bands.get(c) || 0) + 1)
}
assert.equal(universe.length, 2599)
assert.equal(
  Array.from(bands.values()).reduce((a, b) => a + b, 0),
  universe.length,
)
meta.outer = {
  bands: [...bands].sort((a, b) => a[0] - b[0]),
  total: universe.length,
  fractures: universe.filter((a) => a.fractured).length,
  planets: universe.reduce((s, n) => s + n.bodies.length, 0),
  moons: universe.reduce((s, n) => s + n.bodies.reduce((u, b) => u + b[2], 0), 0),
  effects,
  sun: samples.sun,
}
meta.routes = routes
meta.sources = sources
meta.sky = stars.length
meta.district = homes.systems.length
meta.flights = sheets
meta.sectors = prior.records.length
meta.chapterGroups = [
  ['初次出港', ['first', 'body', 'trade']],
  ['扫描与航行', ['survey', 'holes', 'dead', 'relics', 'abyss']],
  ['渊海作业', ['yard', 'reclaim', 'mining']],
  ['工业与主权', ['colonies', 'base', 'fracture', 'moon', 'watch']],
]
meta.expeditions = [
  ['first', '第一次进洞', '准备探针，飞出学区，在入口两端留下返航坐标。'],
  ['dead', '穿过加速轨道', '检查通行条件，逐层解封，追踪后续线索。'],
  ['abyss', '从深渊返航', '带好引线，在二十分钟内穿过三层。'],
  ['yard', '探访警戒遗址', '识别守卫，解除封锁，带走补给和资料。'],
  ['moon', '安排月岩开采', '在轨道上取样，选择开裂时间或自动提取。'],
]
assert.deepEqual(meta.chapterGroups.flatMap((g) => g[1]).sort(), routes.map((r) => r.key).sort())
meta.routes = meta.chapterGroups.flatMap((g) => g[1]).map((k) => routes.find((r) => r.key === k))
assert.equal(new Set(routes.map((r) => r.key)).size, routes.length)
for (const r of routes) {
  assert(r.parts.length >= 3 && pictures[r.cover] && r.sources.every((k) => sources[k]))
  for (const part of r.parts) {
    assert(pictures[part.plate] && part.caption && part.desc, part.plate)
    part.related.forEach(row)
  }
}
assert(Object.values(sources).every(([label, url]) => label && url.startsWith('https://')))
meta.ref = [
  ['文明与学院', 'internal/sim/enrollment.json', sha(read('../../internal/sim/enrollment.json'))],
  ['物资与生产', 'internal/sim/territory.json', sha(read('../../internal/sim/territory.json'))],
  ['基础目录', 'internal/sim/catalog.json', sha(read('../../internal/sim/catalog.json'))],
  ['渊海星体', 'internal/sim/nuages.json', sha(read('../../internal/sim/nuages.json'))],
  ['天象样本', 'internal/sim/orbits.json', sha(read('../../internal/sim/orbits.json'))],
  ['配方算法', 'web/provenance.js', sha(read('../../web/provenance.js'))],
]

// The guide and the standalone edition use the same interaction code.
// All captures are from disposable test pilots. No connection is made to
// a live server. Only an explicit jump to a source or a game leaves here.
const pack = (x) =>
  JSON.stringify(x).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
const html = (title, sheet, code, data, files, flat) => `<!doctype html>
<html lang="zh-CN">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <meta name="color-scheme" content="dark">
 <meta name="referrer" content="no-referrer">
 <meta name="application-version" content="${tag}">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src file: data: 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
 <title>${title}</title>
 <style>${sheet}</style>
</head>
<body>
<a id="skip" href="#main">跳到正文</a>
<header id="head"></header>
<main tabindex="-1" id="main"></main>
<footer id="foot"></footer>
<dialog id="finder" aria-label="全册查找"></dialog>
<dialog id="viewer" aria-label="放大查看实飞画面"></dialog>
<div role="status" aria-live="polite" id="notice"></div>
<noscript>请在 Chrome 中启用 JavaScript 以查看交互手册。</noscript>
<script id="field-info" type="application/json">${pack(data)}</script>
<script id="field-media" type="application/json">${pack(files)}</script>
<script id="field-csv" type="application/json">${pack(flat)}</script>
<script>
'use strict'
${computation}
${code}
</script>
</body>
</html>
`
const check = process.argv.includes('--check')
function emit(path, value) {
  const full = join(root, path)
  if (check) {
    assert(existsSync(full), 'not found: ' + path)
    assert.equal(sha(readFileSync(full)), sha(value), 'old export: ' + path)
  } else {
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, value)
  }
  console.log(check ? 'verified' : 'built', relative(base, full), Buffer.byteLength(value), sha(value))
}
const title = '星潮 · 深空航行手册'
const css = read('atlas.css'),
  code = read('atlas.js')
assert(!/<\/script/i.test(code + computation) && !/<\/style/i.test(css))
const single = Object.fromEntries(Object.entries(media).map(([file, value]) => ['field-145/' + file, value]))
emit('../field-145.csv', csv)
emit('../field-145.html', html(title, css, code, meta, {}, ''))
emit('../../output/Starwake-145-field.html', html(title, css, code, meta, single, csv))
console.log({
  routes: routes.length,
  steps: routes.reduce((t, r) => t + r.parts.length, 0),
  pictures: meta.counts.frames,
  assets: Object.keys(single).length,
  items: records.length,
  formulas: recipes.length,
  colonies: meta.outer.total,
})
