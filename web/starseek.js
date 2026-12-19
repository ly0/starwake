// A read-only inverted view of the navigation chart. Each result carries
// the actual system and grid, never an ordinal in a filtered list.
import {
  stars,
  groups,
  regions,
  offices,
  systemCount,
  starNumber,
  starKinds,
  starTints,
  bodyCode,
  orbitalCode,
  stationName,
  gateDest,
  gateSite,
  gateType,
  passages,
  pigments,
  surfaces,
  plateColor,
} from './galaxy.js'
import { leg, separation } from './astrometry.js'
import { gateSymbol } from './icons.js'
import { surveyName } from './graph.js'
import { fieldAt, fieldMark } from './minerals.js'
import { plainName, soundKeys } from './namesound.js'

export const sections = {
  all: '全部',
  sky: '星图',
  site: '站点与天体',
  ship: '舰船与装配',
  goods: '物资',
  desk: '功能',
  private: '我的',
}
export const kinds = {
  region: '星域',
  group: '星座',
  star: '星系',
  port: '空间站',
  gate: '星门',
  planet: '行星',
  moon: '卫星',
  landmark: '航区',
  hull: '舰船',
  npc: '非玩家舰船',
  mod: '装备',
  paint: '涂装',
  skill: '技能',
  cargo: '货品',
  recipe: '蓝图',
  tool: '功能',
  mission: '航篇',
  medal: '勋章',
  mark: '航标',
  outfit: '方案',
  stock: '仓库',
  hold: '货舱',
}
const codes = new Map(
  Object.entries(kinds).flatMap(([k, v]) => [
    [k, k],
    [v, k],
  ]),
)
for (const [k, v] of Object.entries({
  system: 'star',
  station: 'port',
  module: 'mod',
  ship: 'hull',
  body: 'planet',
  item: 'cargo',
  map: 'star',
  矿带: 'belt',
  恒星: 'star',
  星港: 'port',
  船: 'hull',
  设备: 'mod',
  模块: 'mod',
  星门端点: 'gate',
  船舱: 'hold',
  物资: 'cargo',
  蓝图: 'recipe',
  任务: 'mission',
  bookmark: 'mark',
  asset: 'stock',
  belt: 'belt',
}))
  codes.set(k, v)
const classCode = (name) => codes.get(plainName(name))
const aliases = {
  region: 'region',
  group: 'constellation',
  star: 'system 恒星',
  port: '空间站 港口 星港 station',
  gate: '星门 跃迁门 stargate',
  planet: 'planet',
  moon: 'moon',
  landmark: 'beacon',
}
const testRange = (op, value) => (n) =>
  op === '>='
    ? n >= value
    : op === '>'
      ? n > value
      : op === '<='
        ? n <= value
        : op === '<'
          ? n < value
          : n === value
const normalise = (q) =>
  String(q || '')
    .slice(0, 96)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replaceAll('≤', '<=')
    .replaceAll('≥', '>=')
export function parseTerm(input) {
  const dotted = normalise(input).split(/\s*(?:→|->)\s*/)
  const pieces = (dotted.length > 1 ? '' : dotted[0]).split(/[\s·/，,|]+/).filter(Boolean)
  const tokens = [],
    restrictions = [],
    types = new Set()
  let system = null,
    error = '',
    local = false
  const bad = (word) => {
    error = '未识别「' + word + '」'
  }
  const pair = dotted.length === 2 ? dotted.map(plainName) : null
  if (dotted.length > 1) {
    if (!pair || pair.some((x) => !x)) error = '请在箭头两侧分别填写星系名称或编号'
    types.add('gate')
  }
  for (const p of pieces) {
    let m
    if (/^-\d|^#(?!\d+$)/.test(p)) {
      bad(p)
      continue
    }
    if (p === '本星系' || p === '本地' || p === 'here') {
      local = true
      continue
    }
    if (p === '高安' || p === '低安') {
      restrictions.push((s, h) => (p === '高安' ? s.security >= 0.5 : s.security < 0.5))
      continue
    }
    if ((m = p.match(/^(?:编号[:=]?|id[:=]?|#|№|no\.?)(\d+)$/)) || (/^\d{1,5}$/.test(p) && (m = [p, p]))) {
      if (+m[1] >= systemCount || (system !== null && system !== +m[1])) bad(p)
      system = +m[1]
      continue
    }
    if ((m = p.match(/^(?:跳数|跳|jumps?)(:|<=|>=|<|>|=)(\d+)$/)) || (m = p.match(/^(<=|>=|<|>|=)?(\d+)跳$/))) {
      const check = testRange(m[1] || '=', +m[2])
      restrictions.push((s, h) => check(h))
      continue
    }
    if ((m = p.match(/^(?:安等|安全|sec)(:|<=|>=|<|>|=)(\d?(?:\.\d+)?|\d+)$/)) && m[2]) {
      const check = testRange(m[1], +m[2])
      restrictions.push((s, h) => check(s.security))
      continue
    }
    if ((m = p.match(/^(?:类型|类别|type|kind):(.+)$/))) {
      const kind = classCode(m[1])
      if (kind) types.add(kind)
      else bad(p)
      continue
    }
    if ((m = p.match(/^([^:]+):(.*)$/))) {
      const kind = classCode(m[1])
      if (!kind) {
        bad(p)
        continue
      }
      types.add(kind)
      if (!m[2]) continue
      if (kind === 'star' && /^\d+$/.test(m[2])) {
        system = +m[2]
        if (system >= systemCount) bad(p)
        continue
      }
      tokens.push(plainName(m[2]))
      continue
    }
    if (/[<>:=]/.test(p)) {
      bad(p)
      continue
    }
    const t = plainName(p)
    if (!t) bad(p)
    else tokens.push(t)
  }
  if (tokens.length > 12) error = '关键词过多，请缩短搜索'
  const filtered = local || system !== null || restrictions.length > 0
  return {
    tokens,
    error,
    filtered,
    types,
    pair,
    empty: !pieces.length && !pair && !error,
    place: (id, hops) =>
      !filtered ||
      (id != null &&
        (!local || hops === 0) &&
        (system === null || id === system) &&
        restrictions.every((f) => f(stars[id], hops))),
    kind: (k, belt = false) => !types.size || types.has(k) || (belt && types.has('belt')),
  }
}

// Two thousand or more grids can have the same surface, planet number and
// service. Compile these short strings once, independent of the host star.
export function entryKeys(name, extra = '') {
  const key = plainName(name),
    [spell, initials] = soundKeys(key)
  const words = extra.split(/\s+/).filter(Boolean).map(plainName)
  const aux = words.map(soundKeys)
  return {
    key,
    spell,
    initials,
    alias: words.join(' '),
    sounds: aux.map((p) => p[0]).join(' '),
    letters: aux.map((p) => p[1]).join(' '),
  }
}
export function matchName(keys, t) {
  const { key, spell, initials, alias, sounds, letters } = keys
  if (t === key) return 120
  if (key.startsWith(t)) return 102
  if (key.includes(t)) return 87
  if (alias.includes(t)) return alias === t || alias.split(' ').includes(t) ? 76 : 65
  if (!/^[a-z0-9]+$/.test(t)) return 0
  if (spell === t) return 115
  if (spell.startsWith(t)) return 93
  if (initials === t) return 92
  if (initials.startsWith(t)) return 81
  if (sounds.includes(t)) return 57
  if (t.length >= 2 && letters.split(' ').some((w) => w.startsWith(t))) return 50
  if (t.length >= 3 && spell.includes(t)) return 48
  return 0
}
function weight(keys, terms) {
  let score = 0
  for (const token of terms) {
    const n = matchName(keys, token)
    if (!n) return -1
    score += n
  }
  return score
}
function distances(from) {
  const q = new Uint16Array(systemCount),
    d = new Int16Array(systemCount).fill(-1)
  q[0] = from
  d[from] = 0
  let n = 1
  for (let i = 0; i < n; i++) {
    const j = q[i]
    for (const k of stars[j].links)
      if (d[k] < 0) {
        d[k] = d[j] + 1
        q[n++] = k
      }
  }
  return d
}
const starClass = ['yellow', 'blue', 'giant', 'white', 'binary', 'blackhole', 'pulsar']
const ores = ['星砂矿', '钛辉石', '蓝冰', '夜铱']
function siteInfo(a, w, i, body = false) {
  const exit = gateDest(a, i),
    code = w[2] ? bodyCode(w) : '',
    base = surfaces[w[4]] + (w[3] ? '卫星' : '行星')
  const material = fieldAt(a, i)
  let kind, name, sub, icon, tint, more, short
  if (exit != null) {
    const b = stars[exit],
      tier = gateType(a, b)
    kind = 'gate'
    name = b.name + '星门'
    sub = passages[tier] + ' · ' + gateSite(a, i)
    icon = gateSymbol(tier)
    tint = plateColor[tier]
    more = b.name + ' ' + b.name + '门 ' + starNumber(exit) + ' ' + passages[tier] + ' ' + gateSite(a, i)
    // Match the destination via the shared star key, not a separate
    // transliteration of each of 11,088 links.
    short = '星门'
  } else if (w[5] && !body) {
    const office = offices[w[5]]
    kind = 'port'
    name = i ? office.name : regions[a.region].port
    sub = code + ' · ' + base
    icon = 'station'
    tint = '#92daff'
    more = office.name + ' ' + (i ? code + office.name : regions[a.region].industry) + ' ' + base + ' ' + code
    short = name
  } else if (i < 5) {
    kind = 'landmark'
    name = orbitalCode(a, i)
    sub = code ? code + ' · ' + base : '深空'
    icon = ['', 'landmark', 'asteroid', 'echo', 'scan'][i]
    tint = '#f1c78c'
    more = ['', '地表 行星开发', '矿区 采矿 asteroid', '遗迹', '恒星'][i] + ' ' + code
    short = name
  } else {
    kind = w[3] ? 'moon' : 'planet'
    name = code + ' ' + base
    sub = fieldMark(a, i)?.name || (w[3] ? '卫星采集区' : '巡天台')
    icon = 'planet'
    tint = pigments[w[4]]
    more = code + ' ' + base + ' ' + sub + ' ' + w[2] + '号' + kinds[kind]
    short = name
  }
  if (material != null) more += ' 矿带 矿区 采矿 ' + ores[material] + ' ' + fieldMark(a, i).name
  return { kind, name, sub, icon, tint, exit, code, material, short, more }
}

let atlas
function builder() {
  const templates = new Map(),
    systems = [],
    hierarchy = [],
    dictionary = [],
    berths = new Map()
  const regional = regions.map((x) => entryKeys(x.name, '星域 region ' + x.industry))
  const groupKeys = groups.map((x) => entryKeys(x.name, '星座 constellation'))
  function address(a, w, i, body = false) {
    const exit = gateDest(a, i),
      ore = fieldAt(a, i)
    if (w[5] && !body) berths.set(plainName(stationName(a.id, i)), [a.id, i])
    const key =
      exit != null
        ? 'g' + gateType(a, stars[exit]) + '-' + w[2]
        : i === 0
          ? 's' + a.region
          : (i < 5 ? orbitalCode(a, i) : '') + ':' + [w[2], w[3], w[4], body ? 0 : w[5], ore].join('/')
    let type = templates.get(key)
    if (type === undefined) {
      const { kind, short, more } = siteInfo(a, w, i, body)
      const extra = exit != null ? passages[gateType(a, stars[exit])] + ' ' + gateSite(a, i) : more
      type = dictionary.length
      dictionary.push({
        kind,
        belt: ore != null,
        keys: entryKeys(short, [kinds[kind], aliases[kind], extra].join(' ')),
      })
      templates.set(key, type)
    }
    return type
  }
  const step = () => {
    const a = stars[systems.length]
    const type = starKinds[a.star],
      flat =
        aliases.star + ' 星系 ' + type + ' ' + starClass[a.star] + ' ' + starNumber(a.id) + ' ' + surveyName(a.id)
    // A docking grid and the celestial body below it are separate hits.
    // Companion stations share their original body and add no new moon.
    const hosts = [],
      ids = a.ways.map((w, i) => address(a, w, i))
    for (let i = 5; i < a.gates[0]; i++)
      if (a.ways[i][5]) {
        hosts.push(i)
        ids.push(address(a, a.ways[i], i, true))
      }
    systems.push({ a, keys: entryKeys(a.name, flat), types: Uint16Array.from(ids), hosts })
  }
  function finish() {
    if (atlas) return atlas
    for (const r of regions)
      hierarchy.push({
        kind: 'region',
        key: 'r' + r.id,
        id: r.capital,
        name: r.name,
        sub: r.industry,
        icon: 'map',
        tint: '#9bc2ff',
        keys: regional[r.id],
      })
    for (const g of groups)
      hierarchy.push({
        kind: 'group',
        key: 'c' + g.id,
        id: g.members[0],
        name: g.name,
        sub: regions[g.region].name,
        icon: 'fleet',
        tint: '#7be1db',
        keys: groupKeys[g.id],
      })
    return (atlas = { systems, dictionary, regional, groupKeys, hierarchy, berths })
  }
  return { step, finish, complete: () => systems.length >= systemCount }
}
let pending
export function prepareIndex() {
  if (atlas) return
  if (!pending) {
    pending = builder()
    const batch = () => {
      if (!pending) return
      const until = performance.now() + 4
      do {
        if (pending.complete()) {
          pending.finish()
          pending = null
          return
        }
        pending.step()
      } while (performance.now() < until)
      setTimeout(batch, 1)
    }
    setTimeout(batch, 1)
  }
}
export function chartIndex() {
  if (atlas) return atlas
  const b = pending || builder()
  while (!b.complete()) b.step()
  pending = null
  return b.finish()
}

const siteKinds = { port: 1, gate: 2, planet: 3, moon: 4, landmark: 5 }
export function skyCard(id, way = null, body = false) {
  const a = stars[id]
  if (!a) return null
  if (way === null)
    return {
      section: 'sky',
      key: 's' + id,
      kind: 'star',
      id,
      name: a.name,
      sub: starKinds[a.star] + ' · ' + groups[a.group].name,
      icon: a.star === 5 ? 'lensHole' : 'location',
      tint: starTints[a.star],
    }
  if (!a.ways[way]) return null
  const site = siteInfo(a, a.ways[way], way, body)
  let { name, sub, kind, exit } = site
  if (kind === 'port') name = stationName(id, way)
  else if (kind === 'gate') {
    name = a.name + ' → ' + stars[exit].name
    sub = site.sub + ' · 星门'
  } else name = a.name + ' ' + name
  return { ...site, name, sub, section: 'site', key: (body ? 'b' : 'w') + id + '-' + way, id, way, body }
}
export function entryKey(row) {
  return (row.keys ??= entryKeys(
    row.name,
    (kinds[row.kind] || '') + ' ' + (row.sub || '') + ' ' + (row.alias || ''),
  ))
}

const order = { star: 0, region: 1, group: 2, tool: 3, mission: 4, hull: 5, npc: 6, mod: 7, skill: 8, cargo: 9 }
export function makeSearch() {
  let origin = -1,
    hops
  return function search({
    text = '',
    from = 0,
    way = 0,
    section = 'all',
    extras = [],
    suggested = [],
    recent = [],
  } = {}) {
    if (!stars[from]) throw new RangeError('No chart origin')
    if (origin !== from) {
      hops = distances(from)
      origin = from
    }
    const p = parseTerm(text),
      counts = Object.fromEntries(Object.keys(sections).map((k) => [k, 0]))
    const rows = [],
      tags = new Set()
    function add(sec, row, s, id, kind, grid = null, body = false) {
      counts[sec]++
      counts.all++
      if (section !== sec && section !== 'all') return
      // Logical ranks come first. The next keys are shortest gate count,
      // then the actual local grid separation, then a deterministic address.
      const here = id === from && grid != null
      const proximity = here ? leg(from, way, grid).au : 0
      rows.push({
        row,
        s,
        id,
        grid,
        body,
        rank: order[kind] ?? 12 + (siteKinds[kind] || 9),
        hop: id == null ? 0 : hops[id],
        proximity,
      })
    }
    const result = () => {
      rows.sort(
        (a, b) =>
          b.s - a.s ||
          a.hop - b.hop ||
          a.rank - b.rank ||
          a.proximity - b.proximity ||
          (a.id ?? 0) - (b.id ?? 0) ||
          (a.grid ?? 0) - (b.grid ?? 0),
      )
      const at = (i) => {
        const m = rows[i]
        if (!m) return null
        const row = m.row || skyCard(m.id, m.grid, m.body)
        const local = row.id === from
        return {
          ...row,
          here: local,
          hops: row.id == null ? null : m.hop,
          measure:
            row.id == null
              ? ''
              : !local
                ? m.hop + ' 跳'
                : row.way != null
                  ? separation(leg(from, way, row.way).au)
                  : '本星系',
        }
      }
      return {
        at,
        size: rows.length,
        counts,
        error: p.error,
        empty: p.empty,
        slice: (start = 0, n = 40) =>
          Array.from({ length: Math.max(0, Math.min(n, rows.length - start)) }, (_, i) => at(i + start)),
      }
    }
    if (p.error) return result()
    if (p.empty && section === 'all') {
      let score = 200
      for (const row of [...recent, ...suggested]) {
        if (!row || tags.has(row.key)) continue
        tags.add(row.key)
        add(row.section, row, score--, row.id, row.kind, row.way)
      }
      return result()
    }
    for (const row of extras) {
      if (!p.kind(row.kind) || !p.place(row.id, hops[row.id])) continue
      const keys = entryKey(row),
        query = p.tokens.join('')
      const precise =
        query &&
        (query === keys.key ||
          row.exact?.includes(query) ||
          query === keys.spell ||
          (['npc', 'hull'].includes(row.kind) && query === plainName(row.meta)))
      const score = precise ? 125 * p.tokens.length : weight(keys, p.tokens)
      if (score >= 0) add(row.section, row, score, row.id, row.kind, row.way)
    }
    const { systems, dictionary, regional, groupKeys, hierarchy, berths } = chartIndex()
    if (!p.filtered)
      for (const row of hierarchy) {
        if (!p.kind(row.kind)) continue
        const n = weight(row.keys, p.tokens)
        if (n >= 0) add('sky', { ...row, section: 'sky' }, n, row.id, row.kind)
      }
    const term = p.tokens,
      combined = term.join('')
    const port = berths.get(term.join(''))
    // An exact printed address (including a capital station without a
    // system prefix) resolves to that dock even if another name starts
    // with the same characters.
    if (port && p.kind('port') && p.place(port[0], hops[port[0]]) && (section === 'all' || section === 'site')) {
      add('site', null, 180, port[0], 'port', port[1])
      return result()
    }
    if (p.pair) {
      const hit = (sys, t) => (/^\d+$/.test(t) ? +t === sys.a.id : matchName(sys.keys, t) >= 65)
      for (const source of systems) {
        if (!hit(source, p.pair[0])) continue
        source.a.links.forEach((to, i) => {
          if (hit(systems[to], p.pair[1])) add('site', null, 120, source.a.id, 'gate', source.a.gates[i])
        })
      }
      return result()
    }
    const maps = (keys) => term.map((t) => matchName(keys, t))
    const world = systems.map(({ keys }) => maps(keys))
    const parentKeys = (keys) => term.map((t) => ([keys.key, keys.spell, keys.initials].includes(t) ? 1 : 0))
    const groupScores = groupKeys.map(parentKeys),
      regionScores = regional.map(parentKeys)
    const slots = dictionary.map((d) => (p.kind(d.kind, d.belt) ? maps(d.keys) : null))
    const anySite = slots.some(Boolean),
      star = p.kind('star'),
      gateSearch = term.length >= 2 && term.some((t) => ['星门', 'gate', 'stargate'].includes(t))
    for (const { a, keys, types, hosts } of systems) {
      const id = a.id
      if (!p.place(id, hops[id])) continue
      const base = world[id],
        zone = regionScores[a.region],
        group = groupScores[a.group]
      let sky = 0,
        all = true
      for (let k = 0; k < term.length; k++) {
        const part = base[k] || (group[k] || zone[k] ? 32 : 0)
        if (!part) {
          all = false
          break
        }
        sky += part
      }
      if (star && combined && (combined === keys.key || combined === keys.spell))
        add('sky', null, 124 * term.length, id, 'star')
      else if (star && all) add('sky', null, sky, id, 'star')
      if (!anySite) continue
      sites: for (let idx = 0; idx < types.length; idx++) {
        const body = idx >= a.ways.length,
          i = body ? hosts[idx - a.ways.length] : idx
        const type = types[idx],
          words = slots[type]
        if (!words) continue
        const kind = dictionary[type].kind
        const target = kind === 'gate' ? a.links[i - a.gates[0]] : null
        let total = 0,
          matched = false
        for (let k = 0; k < term.length; k++) {
          let found = words[k]
          if (target != null) {
            const dest = world[target][k]
            if (dest > 0) found = Math.max(found, Math.min(dest, 84))
            else if (term[k].endsWith('门') && term[k].replace(/星?门$/, '') === systems[target].keys.key)
              found = 105
          }
          // Also accept the formatted station label copied from the chart.
          if (!found && term[k].length > keys.key.length && term[k].startsWith(keys.key)) {
            const rest = term[k].slice(keys.key.length)
            found = matchName(dictionary[type].keys, rest)
            if (!found && target != null && rest === systems[target].keys.key) found = 117
          }
          if (found > 0) matched = true
          const direct = base[k] && kind === 'gate' && gateSearch
          const n = found || (direct ? base[k] : base[k] ? 15 + base[k] * 0.46 : group[k] || zone[k] ? 24 : 0)
          if (!n) continue sites
          total += n
        }
        // A star name alone should not bury its star card below every grid.
        if (!matched && term.length && section !== 'site' && !p.types.size) continue
        add('site', null, total, id, kind, i, body)
      }
    }
    return result()
  }
}
