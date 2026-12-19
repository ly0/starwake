// Original, offline-authored galaxy. This is the only geography compiler.
// Coordinates use one fixed galactic frame and a separate km-scale system
// frame. The immutable output is shared by the client and authoritative sim.
import { readFile, writeFile } from 'node:fs/promises'
import { planetsOf, gatesOf, laneSurvey } from './ephemeris.mjs'
import { surveyFit } from './spacing.mjs'
import { shoreline } from './shoreline.mjs'
import { zenith } from './zenith.mjs'
import { moorings } from './moorings.mjs'
import { prospects } from './deposits.mjs'
import { streams } from './streams.mjs'
import { constellationNames } from './names.mjs'
import assert from 'node:assert/strict'
const base = new URL('../internal/sim/', import.meta.url)
const catalog = JSON.parse(await readFile(new URL('catalog.json', base)))
const dataFile = new URL('galaxy.json', base)
const count = 4096
const { sin, cos } = Math
const round = (n) => Math.round(n * 100) / 100
const security = (id) => (id === 0 ? 0.9 : (((id * 43 + 3) % 9) + 1) / 10)
// High- and low-security regimes occupy coherent neighbourhoods. Keep
// the pre-charting systems' registry numbers and security intact for saves.
const tables = [
  // Elevation (chart units), traditional constellation, capital, regional travel notes
  [0, '风筝', '曙光星系', '三条干线汇入造船坞，北线矿船往来频繁。'],
  [31, '双鹿', '药师', '白鹿庭掌管内环航路。外侧的流亡港离矿区更近。'],
  [55, '巨镐', '鎏川', '北弧的冶炼走廊。夜班矿队从北方冰带出发。'],
  [61, '潮池', '临渊', '穹顶城向整条东弧供应食物和氧气。'],
  [40, '孔雀', '云塔', '高地天文镜阵在东南航道的尽头守望。'],
  [21, '火舌', '苍垣', '要塞群扼守长桥，沿路遗迹常有舰队出没。'],
  [-12, '长钉', '远望', '测绘员把星图的边界称为最后一站。'],
  [-39, '岩鹭', '峭峰', '冰岩采掘带延伸到南方边境的重力井。'],
  [-56, '弯刀', '晓月', '南方商会经营跨域中转仓和深空冷链。'],
  [-79, '独角', '朝钟', '西陲的疗养站接纳穿越寒流的受损船队。'],
  [-74, '白鲸', '凛冬', '水冰、冷剂和燃料经由此处向西转运。'],
  [-44, '火蜥', '灰烬', '荒烬炉群深处，夜铱矿和危险航路相伴。'],
  [-13, '鹤羽', '青苔', '这是旧迁徙路线的生态保育区。'],
  [16, '桅杆', '雁归', '北线最后的造船港，与曙光争夺装配订单。'],
  [-8, '弦弓', '澜桥', '东西向的船流在这里汇合，沿线商港密集。'],
  [-31, '双生', '执灯', '双星和暗天体之间留有几条古老的捷径。'],
]
// Link adjacent groups in a settlement by distance, then provide
// secondary exits without erasing the sparse frontier cul-de-sacs.
function weave(r) {
  const house = r.groups,
    choices = [],
    edges = [],
    counts = new Map()
  const key = (a, b) => Math.min(a, b) * 100 + Math.max(a, b)
  const exists = new Set()
  for (let a = 0; a < 28; a++)
    for (let b = a + 1; b < 28; b++) {
      choices.push({ a, b, d: metric(groups[house[a]], groups[house[b]]) })
    }
  choices.sort((a, b) => a.d - b.d)
  const link = ({ a, b }) => {
    if (exists.has(key(a, b))) return
    exists.add(key(a, b))
    counts.set(a, (counts.get(a) || 0) + 1)
    counts.set(b, (counts.get(b) || 0) + 1)
    edges.push([a, b])
    near(groups[house[a]].members, groups[house[b]].members)
  }
  for (const [start, end, budget] of [
    [0, 15, 6 + (r.id % 5)],
    [15, 28, 1 + (r.id % 3)],
  ]) {
    const part = choices.filter((q) => q.a >= start && q.b < end)
    const connected = new Set([start])
    while (connected.size < end - start) {
      const next = part.find((q) => connected.has(q.a) !== connected.has(q.b))
      link(next)
      connected.add(next.a)
      connected.add(next.b)
    }
    let extra = budget
    for (const q of part) {
      if (!extra || q.d > 51) break
      if (exists.has(key(q.a, q.b)) || counts.get(q.a) >= 4 || counts.get(q.b) >= 4) continue
      link(q)
      extra--
    }
  }
  const exits = choices.filter((q) => q.a < 15 && q.b >= 15)
  const terminals = new Set()
  for (const q of exits) {
    if (terminals.has(q.a) || terminals.has(q.b)) continue
    link(q)
    terminals.add(q.a)
    terminals.add(q.b)
    if (terminals.size >= (3 + (r.id % 3)) * 2) break
  }
}
// Lifelines (customs), bypasses (unpatrolled) and the two old post roads.
// All entries are specific, bidirectional bridges. There is no wraparound.
const customs = [
  [0, 14],
  [0, 15],
  [0, 12],
  [0, 13],
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 14],
  [5, 6],
  [6, 7],
  [7, 8],
  [7, 15],
  [8, 9],
  [8, 15],
  [9, 10],
  [10, 11],
  [11, 12],
  [12, 13],
  [13, 1],
  [14, 1],
  [14, 15],
]
const bypass = [
  [0, 11],
  [1, 3],
  [1, 13],
  [2, 4],
  [3, 5],
  [4, 14],
  [6, 8],
  [9, 15],
  [10, 12],
  [10, 15],
  [11, 13],
  [7, 14],
  [1, 15],
]
const proper = new Map([
  [1, '白鹿径'],
  [2, '钛湾'],
  [16, '信风'],
  [32, '织女河'],
  [48, '落帆'],
  [64, '烬海'],
  [80, '晨星湾'],
  [96, '琉璃屿'],
  [112, '南方站'],
  [128, '避风塘'],
  [144, '双潮'],
  [4095, '永夜尖塔'],
])
const prefix =
  '金缕 朔风 琥珀 群青 三叶 止水 长松 破晓 青鸟 静水 天琴 流云 远帆 霜降 冻土 鹿鸣 远山 朝雾 千鹤 荧火 鹭羽 双子 冬青 黄铜 白沙 涟漪 飞鱼 碧涛 孤灯 夕岚 薄暮 雨林 北极 流萤 钴蓝 鱼鳞 浅滩 蓝鲸 绯红 蒲苇 蜜蜡 狮心 青铜 沉船 暮云 雪原 松针 龙骨 黑曜 朱雀 玉衡 云雀 银杏 夜雨 星落 墨玉 雷鸣 蓝沙 云海 烟雨 极光 繁星 飞瀑 长夜'.split(
    ' ',
  )
const suffix =
  '港 礁 湾 泉 岭 海 角 隘 塔 原 屿 丘 台 湖 冢 灯 井 镜 月 城 巢 岬 岸 滩 环 谷 岛 桥 堡 场 峡 洲 院 亭 埠 坞 河 峰 滨 门 滨海 石林 沙丘 原野 幽谷 流域 隘口 群礁 钟台 花园 灯塔 要塞 墓园 峭壁 群峰 走廊 草甸 群岛 盆地 渡口 穹顶 北岸 之眼 之冠'.split(
    ' ',
  )
assert.equal(new Set(prefix).size, 64)
assert.equal(new Set(suffix).size, 64)

const regions = [],
  groups = [],
  stars = Array(count),
  lanes = new Map()
const metric = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.52)
function gate(a, b) {
  assert(a !== b && stars[a] && stars[b])
  const x = Math.min(a, b),
    y = Math.max(a, b)
  if (lanes.has(x * count + y)) return
  lanes.set(x * count + y, [x, y])
  stars[x].links.push(y)
  stars[y].links.push(x)
}
function near(g, h) {
  let best = Infinity,
    choice
  for (const a of g)
    for (const b of h) {
      const x = stars[a],
        y = stars[b],
        cost =
          metric(x, y) +
          0.83 * (x.links.length + y.links.length) +
          3 * Math.max(0, Math.max(x.links.length, y.links.length) - 4)
      if (cost < best) {
        choice = [a, b]
        best = cost
      }
    }
  gate(...choice)
}
function name(id) {
  if (proper.has(id)) return proper.get(id)
  const k = (id * 1699 + 351) % 4096
  return prefix[k >> 6] + suffix[k % 64]
}
const layouts = [
  [
    [0, 0],
    [-4, -4],
    [-2, -9],
    [4, -5],
    [9, -6],
    [6, 1],
    [8, 6],
    [2, 7],
    [-4, 4],
    [-9, 3],
    [-8, -3],
    [-2, 9],
  ],
  [
    [0, 0],
    [4, 3],
    [6, 8],
    [-2, 6],
    [-6, 5],
    [-8, 0],
    [-5, -3],
    [-3, -8],
    [1, -5],
    [6, -4],
    [9, 0],
    [5, -9],
  ],
  [
    [0, 0],
    [1, -5],
    [-5, -7],
    [-6, -2],
    [-6, 4],
    [-1, 6],
    [4, 7],
    [5, 3],
    [8, -2],
    [6, -7],
    [-10, 1],
    [1, 10],
  ],
  [
    [0, 0],
    [-5, 2],
    [-8, 6],
    [-1, 6],
    [4, 7],
    [5, 1],
    [9, -2],
    [4, -5],
    [0, -9],
    [-4, -5],
    [-9, -2],
    [8, 4],
  ],
]
function starsOf(region, pool, group, local, n) {
  const shape = layouts[(local * 7 + region * 5 + Math.floor(local / 4)) % layouts.length]
  const angle = local * 2.41 + region * 0.51
  for (let j = 0; j < n; j++) {
    const id = pool.shift()
    const [a, b] = shape[j]
    const x = round(group.x + a * cos(angle) - b * sin(angle)),
      y = round(group.y + a * sin(angle) + b * cos(angle))
    const z = round(group.z + 2.5 * sin(id * 1.45) + 0.08 * a)
    group.members.push(id)
    stars[id] = {
      id,
      name: name(id),
      region,
      group: group.id,
      x,
      y,
      z,
      security: security(id),
      links: [],
    }
  }
  const systems = group.members
  // Construct a shortest physical backbone and selected closing links.
  const connected = [systems[0]],
    todo = systems.slice(1)
  while (todo.length) {
    let score = Infinity,
      edge
    for (const a of connected)
      for (const b of todo) {
        const d = metric(stars[a], stars[b])
        if (d < score) {
          score = d
          edge = [a, b]
        }
      }
    gate(...edge)
    connected.push(edge[1])
    todo.splice(todo.indexOf(edge[1]), 1)
  }
  const candidates = []
  for (let j = 0; j < n; j++)
    for (let k = j + 1; k < n; k++) {
      const a = stars[systems[j]],
        b = stars[systems[k]]
      if (!a.links.includes(b.id)) candidates.push([metric(a, b), a, b])
    }
  candidates.sort((a, b) => a[0] - b[0])
  let budget = local >= 15 ? 1 + (group.id % 3) : 3 + (group.id % 2)
  for (const [d, a, b] of candidates) {
    if (!budget || d > 9.3) break
    if (a.links.length >= 4 || b.links.length >= 4) continue
    if (a.links.some((i) => b.links.includes(i)) && d > 5.6) continue
    gate(a.id, b.id)
    budget--
  }
}

for (let i = 0; i < tables.length; i++) {
  const [z, title, capital, history] = tables[i],
    anchors = streams[i]
  assert.equal(anchors.length, 28)
  const [x, y] = anchors[0]
  const pool = Array.from({ length: 256 }, (_, j) => j * 16 + i)
  const inner = pool.filter((id) => security(id) >= 0.5),
    outer = pool.filter((id) => security(id) < 0.5)
  const reg = {
    id: i,
    name: catalog.sectors[i].name,
    x,
    y,
    z,
    history,
    capital: inner[0],
    groups: [],
    port: catalog.sectors[i].station,
    industry: catalog.sectors[i].industry,
  }
  if (i !== 0 && !proper.has(reg.capital)) proper.set(reg.capital, capital)
  if (i === 0) proper.set(0, capital)
  regions.push(reg)
  // Let the size vary without altering the number of namespaces per region.
  const part = (total, n, offset) => {
    const size = Array.from(
      { length: n },
      (_, j) => Math.floor((total * (j + 1)) / n) - Math.floor((total * j) / n),
    )
    for (let j = 0; j < n - 1; j += 2) {
      const d = (j + offset) % 3
      size[j] += d
      size[j + 1] -= d
    }
    return size
  }
  const counts = part(inner.length, 15, i).concat(part(outer.length, 13, i + 3))
  for (let j = 0; j < anchors.length; j++) {
    const [gx, gy] = anchors[j]
    const group = {
      id: groups.length,
      name: j ? constellationNames[i][j - 1] : title + '座',
      region: i,
      x: gx,
      y: gy,
      z: round(z + (gx - x) * 0.17 + (gy - y) * 0.067 + Math.sin(i * 4.18 + j) * 6.32),
      members: [],
    }
    groups.push(group)
    reg.groups.push(group.id)
    starsOf(i, j < 15 ? inner : outer, group, j, counts[j])
  }
  assert(!inner.length && !outer.length)
  weave(reg)
}
// Customs hubs serve more connections than a settlement on the outskirts.
// Map these routes to specific anchors, never to anonymous sector edges.
for (const r of regions) {
  const capital = r.capital,
    centre = (g) => groups[r.groups[g]].members[0]
  for (const g of [3, 8, 13, 17, 22, 26]) {
    const lane = groups[r.groups[g]].members
    const hub = lane[0]
    for (const k of [2, 5]) if (stars[hub].links.length < 6) gate(hub, lane[k])
  }
  if (r.id === 0) {
    gate(0, 48)
    gate(0, 80)
  } else for (const g of [1, 3, 5, 7, 10]) if (stars[capital].links.length < 7) gate(capital, centre(g))
  if (r.id % 3 !== 0) gate(centre(15), centre(24))
}
const members = (region, high) =>
  regions[region].groups.filter((_, i) => i < 15 === high).flatMap((group) => groups[group].members)
for (const [a, b] of customs) near(members(a, true), members(b, true))
// Mail routes terminate in different inner constellations, one hop from
// each capital. Use a physical exit on both sides. Leave the outer border
// crossings intact: traffic need not go through a capital to change regions.
const terminals = regions.map((r) => new Set(stars[r.capital].links.filter((i) => security(i) >= 0.5)))
function takePort(r, t) {
  const ports = Array.from(terminals[r])
  const ref = regions[t]
  const score = (i) => metric(stars[i], ref) + 6 * stars[i].links.length
  const id = ports.sort((a, b) => score(a) - score(b))[0]
  assert(id !== undefined)
  terminals[r].delete(id)
  return id
}
for (const [a, b] of customs) gate(takePort(a, b), takePort(b, a))
for (const [a, b] of bypass) near(members(a, false), members(b, false))
for (const [a, b] of [
  [0, 1],
  [0, 64],
  [0, 16],
  [1, 2],
  [2, 14],
  [4095, 15],
])
  gate(a, b)

function reach(id, high = false) {
  const steps = new Map([[id, 0]])
  for (const [i, n] of steps)
    for (const j of stars[i].links) {
      if (!steps.has(j) && (!high || security(j) >= 0.5)) steps.set(j, n + 1)
    }
  return steps
}
const full = reach(0),
  safe = reach(0, true)
assert.equal(full.size, stars.length)
assert.equal(safe.size, stars.filter((s) => s.security >= 0.5).length)
assert.equal(new Set(groups.map((g) => g.name)).size, groups.length)
assert.equal(new Set(stars.map((s) => s.name)).size, stars.length)
const allNames = [...groups, ...regions, ...stars].map((s) => s.name)
assert.equal(new Set(allNames).size, allNames.length)
// Separate the rare close pairs in the flattened projection as well.
let minD = Infinity
for (let pass = 0; pass <= 7; pass++) {
  const sorted = [...stars].sort((a, b) => a.x - b.x)
  minD = 3.2
  for (let i = 0; i < count; i++)
    for (let j = i + 1; j < count && sorted[j].x - sorted[i].x < 5; j++) {
      const a = sorted[i],
        b = sorted[j],
        dx = a.x - b.x,
        dy = a.y - b.y,
        d = Math.hypot(dx, dy)
      minD = Math.min(minD, d)
      if (d >= 3.15 || pass === 7) continue
      const force = ((3.21 - d) * 0.5) / d
      a.x = round(a.x + dx * force)
      a.y = round(a.y + dy * force)
      b.x = round(b.x - dx * force)
      b.y = round(b.y - dy * force)
    }
}
assert(minD >= 3)
let stats = {}
for (const s of stars) stats[s.links.length] = (stats[s.links.length] || 0) + 1
console.log({
  systems: count,
  regions: regions.length,
  constellations: groups.length,
  paired: lanes.size,
  high: safe.size,
  steps: Math.max(...full.values()),
  spacing: minD,
  degrees: stats,
  home: stars[0],
  danger: stars[1],
})

// Galactic chart units are converted with lyPerUnit. Local flight points:
// [x km,y km,planet(1-based),moon(1-based),surface,port role,z km]
// The first five addresses are the capital berth + the four survey targets.
// After them, the planets run inside out and the moons follow in parent order.
function establish(s) {
  const { id, region, links } = s
  const capital = id === regions[region].capital
  // Gently bend the ecliptic to make each orbital view recognisable, while
  // never changing a planet's coordinates to follow the current selection.
  const high = s.security >= 0.5
  s.star =
    id === 64 || (!high && !capital && (id * 983 + 191) % 103 < 5)
      ? 5
      : id === 0
        ? 0
        : region === 15 && id % 3
          ? 4
          : [0, 1, 1, 2, 2, 3, 4, 0, 6, 0, 1, 0, 2][(id * 219 + Math.floor(id / 17)) % 13]
  const n = (s.planets =
    id === 0 ? 8 : 4 + ((id * 13 + region * 19 + Math.floor(id / 11) + Number(capital) * 2) % 7))
  const m = id === 0 ? 3 : 2 + ((id * 7 + region + Math.floor(id / 19)) % Math.min(3, n - 2))
  const surface = (catalog.sectors[region].globe + Math.floor(id / 64)) % 4
  const [worlds, satellites] = planetsOf(s, m, surface)
  const docks = [0]
  // Closest moon of the primary, the outer shipyard, then a mix of
  // moons and surface-orbit terminals. A market belongs to its host port.
  const mark = (body, dept) => {
    if (body && body[5] === 0) {
      body[5] = dept
      docks.push(s.ways.indexOf(body))
    }
  }
  mark(
    satellites.find((x) => x[2] === m),
    2,
  )
  const cap = capital
    ? 6
    : Math.min(6, 2 + (links.length >= 3 ? 1 : 0) + ((id + region + Math.floor(id / 37)) % 3))
  if (docks.length < cap) mark(worlds[n - 1], 3)
  if (docks.length < cap)
    mark(
      satellites.find((x) => x[2] === m + 1),
      4,
    )
  if (docks.length < cap) mark(worlds[0], 5)
  if (docks.length < cap) mark(worlds[Math.max(1, m - 2)], 6)
  // Stable ordering for route preferences, independent of physical distances.
  const order = (a) =>
    Math.min(id, a) === 0 ? (a === 1 || id === 1 ? -5 : a === 64 || id === 64 ? -4 : -3) : 0
  links.sort((a, b) => order(a) - order(b) || metric(s, stars[a]) - metric(s, stars[b]) || a - b)
  gatesOf(s, stars)
  for (const w of s.ways) assert(w.length === 7 && w.every(Number.isSafeInteger))
  assert(s.ways.length < 48 && docks.length === cap)
}
stars.forEach(establish)
let planets = 0,
  moons = 0,
  docks = 0,
  holes = 0,
  passages = 0,
  bridges = 0
const compare = (a, b) => (a.region !== b.region ? 2 : a.group !== b.group ? 1 : 0)
for (const s of stars) {
  planets += s.planets
  moons += s.bodies.length - s.planets
  docks += s.ways.filter((p) => p[5]).length
  holes += Number(s.star === 5)
  for (const id of s.links) {
    const t = stars[id]
    assert(s.id !== id && t.links.includes(s.id))
    if (id > s.id) {
      const kind = compare(s, t)
      if (kind === 2) bridges++
      if (kind === 1) passages++
    }
  }
}
console.log({ planets, moons, legacyDocks: docks, holes, bridges, passages })
// name, service explanation, silhouette. The main port is regional.
const offices = [
  ['', '', ''],
  ['中心港', '负责航图签收、星港护航和边界中继。', ''],
  ['月面精炼所', '材料和补给品的生产时间缩短 20%。', 2],
  ['远洋船坞', '舰船和设备的生产时间缩短 25%。', 4],
  ['凝霜冰库', '蓝冰和超流冷剂的收购价上浮 12%。', 3],
  ['近日能源站', '晶格电池和折光玻璃的售价降低 12%。', 1],
  ['轨道学宫', '在学宫购买实体技能书享受 15% 折扣，远程注入按标准价另计。', 0],
].map(([name, benefit, model], id) => ({ name, benefit, model: Number(model), id }))
// Each pattern describes station, departure beacon and mineral deposit
// as (angle in degrees, radius in km) relative to the local approach axis.
// Compile it once for both navigation estimates and the authoritative grid.
const anchorages = [
  [
    [-18, 8.6],
    [10, 24.2],
    [21, 8.6],
  ], // 曙光环区
  [
    [14, 8.2],
    [-12, 17.5],
    [-57, 14],
  ], // 紫衍星链
  [
    [-17, 13.7],
    [7, 17.8],
    [-4, 10],
  ], // 苍冕矿带
  [
    [10, 10.6],
    [-15, 23],
    [48, 12],
  ], // 珊潮穹顶
  [
    [-12, 7.1],
    [20, 19],
    [-36, 16],
  ], // 云陛高地
  [
    [16, 11.2],
    [-1, 15.6],
    [42, 18.4],
  ], // 余光星湾
  [
    [-18, 12.7],
    [-4, 24.8],
    [42, 11.5],
  ], // 无垠走廊
  [
    [13, 14.8],
    [-13, 19.3],
    [-61, 8.2],
  ], // 暗丘边境
  [
    [-20, 8.6],
    [5, 15.7],
    [-1, 24],
  ], // 朔望群岛
  [
    [15, 7.6],
    [-17, 15.4],
    [39, 16],
  ], // 鎏金港
  [
    [-8, 12.7],
    [24, 24.7],
    [13, 8.8],
  ], // 青岚链
  [
    [-17, 9.6],
    [9, 22.4],
    [48, 12],
  ], // 霜火星渊
  [
    [20, 12.4],
    [-4, 23.6],
    [-30, 9.2],
  ], // 寒绸云
  [
    [-15, 13.1],
    [12, 15.1],
    [27, 25.7],
  ], // 归帆星域
  [
    [9, 8.1],
    [-19, 24.6],
    [40, 17],
  ], // 弦月商廊
  [
    [-15, 11.1],
    [12, 18.9],
    [-3, 23.2],
  ], // 双影星团
]
// Local approach axes use the founding survey. Updating the distances
// between constellations should never move ships, berths or ore under them.
for (const star of stars) {
  const hub = stars[regions[star.region].capital]
  star.apron = [round(star.x - hub.x), round(star.y - hub.y), round(star.z - hub.z)]
}
// Preserve gate and port IDs and all km-scale coordinates from the
// original survey. Their distant neighbours can be charted more precisely.
const fit = surveyFit(stars, groups, regions)
assert(fit.minimum >= 3, 'overlapping systems in XY projection')
console.log({ surveySeparation: fit.minimum })
// Continuity for authored approaches, the founding mail hubs and the
// championship circuits. Ports and non-gate sites are fixed everywhere.
const heritage = new Set([
  ...proper.keys(),
  318,
  526, // express checkpoints on the two established Shuangze racing routes
  647, // championship moon-shadow finish
  403,
  1718, // optical survey and eclipse training grounds
])
for (const region of regions) {
  for (const id of stars[region.capital].links) heritage.add(id)
}
laneSurvey(stars, heritage)
for (const s of stars) s.belts = prospects(s)
// Preserve historical roster indices for route saves. The survey itself
// uses only the eight founding drives. Later shipyards extend the travel
// table without affecting the placement of a single survey site.
const warpSpeed = [5.2, 7.8, 3.1, 6.4, 4.8, 3.4, 4.1, 3.2]
const protectedSites = new Set([...heritage, 4002, 4050])
const extra = moorings(stars, groups, protectedSites, { anchorages, warpSpeed })
assert.equal(extra.moon + extra.planet, groups.length)
console.log({ companion: extra, docks: docks + extra.planet + extra.moon })
console.log({ harbourSurvey: zenith(stars, protectedSites) })
console.log({ feederSurvey: shoreline(stars, protectedSites) })
// Law is published after the survey: no geometry, physical chord, belt,
 // historical fix, route, address or former port moves across this edition.
const frontier = []
for (const region of regions) {
  const port=stars[region.capital]
  const distance=(g)=>Math.hypot(port.x-g.x,port.y-g.y,port.z-g.z)
  const candidates=region.groups.map(i=>groups[i]).filter(g=>g.members.every(id=>stars[id].security<.5&&id>255&&!protectedSites.has(id)))
  candidates.sort((a,b)=>distance(b)-distance(a)||a.id-b.id)
  assert(candidates.length>=2)
  for(const group of candidates.slice(0,2)){
    for(const id of group.members)stars[id].security=0
    frontier.push(group)
  }
}
console.log({frontier:frontier.length,unclaimed:stars.filter(s=>!s.security).length})
const pack = (values) => '[\n' + values.map((v) => JSON.stringify(v)).join(',\n') + '\n]'
const data =
  '{"version":2,"lyPerUnit":0.143,"warpSpeed":' +
  pack([...warpSpeed, ...catalog.hulls.slice(warpSpeed.length).map((h) => h.warp)]) +
  ',\n"anchorages":' +
  pack(anchorages) +
  ',\n"offices":' +
  JSON.stringify(offices) +
  ',\n"regions":' +
  pack(regions) +
  ',\n"groups":' +
  pack(groups) +
  ',\n"stars":' +
  pack(stars) +
  '}\n'
if (process.argv.includes('--check')) {
  assert(
    (await readFile(dataFile, 'utf8')) === data,
    'compiled atlas differs; run node tools/cartography.mjs',
  )
} else await writeFile(dataFile, data)
