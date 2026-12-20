import {signalAddress,orderSignal} from './campaign.js'
import { stationIssue, stationBrief, stationReadout, stationNote } from './stationpass.js'
import {
  wayAt,
  stars,
  plateColor,
  portalNames,
  gradeTint,
  portList,
  offices,
  orbitalCode,
  gateWay,
  gateDest,
  gateKey,
  bodyCode,
  gateType,
  passages,
  pigments,
  stationName,
  surfaces,
  groups,
  starKinds,
  starTints,
} from './galaxy.js'
import {
  orbitOf,
  separation,
  activity,
  leg,
  bearingName,
  travelTo,
  flag,
  underway,
} from './astrometry.js'
import { holdAt, requestBearing, standbySeconds } from './standby.js'
import { isolated, orbitalAddress } from './reach.js'
import { surveyAction } from './ephemerides.js'
import { stellarRadius } from './limbfix.js'
import { costChip } from './drivecheck.js'
import { fieldMark } from './minerals.js'
import { mineralRisk } from './mandate.js'
import { icon, dist, gateSymbol, escapeHTML as esc } from './icons.js'
import { measurable, localPorts, berthAddress, citadel, dockIssue, dockLabel, warpIssue, standKM, standMenu, berthHint } from './citadel.js'
const tabs = ['星门', '空间站', '天体', '测绘']
const sheets = ['gates', 'ports', 'sights', 'survey']
function destination(s, n, tab, globe = false) {
  const id = s.scene.sector.id,
    a = stars[id],
    exit = tab === 0 ? n : null,
    i = globe ? orbitalAddress(orbitOf(s), n) : exit != null ? gateWay(id, n) : n
  const way = wayAt(a, i),
    to = stars[exit],
    ore = way[4],
    role = offices[way[5]]
  const here = orbitOf(s) === i
  const target =
    !globe && here && s.entities.find((e) => e.id === (to ? gateKey(id, exit) : (i ? 'o' + i + '-' : '') + 'port'))
  let unit = leg(id, orbitOf(s), i, s.self.class, null, s.brief?.stats?.drive)
  const distance = target ? dist(target.distance) : separation(unit.au)
  const code = orbitalCode(a, i)
  const kind = surfaces[ore] + (way[3] ? '卫星' : '行星')
  let label, glyph, tone, extra, tooltip
  const terse = (value, shade) => '<em style="color:' + shade + '">' + value + '</em>'
  if (to) {
    const tier = gateType(a, to)
    label = to.name + ' ' + terse(to.security.toFixed(1), gradeTint(to.security))
    glyph = 'gate'
    tone = plateColor[tier]
    extra = passages[tier] + ' · ' + code
    tooltip =
      portalNames[tier] +
      ' · ' +
      groups[to.group].name +
      ' · 抵达对侧星门 12 km 处 · ' +
      orbitalCode(to, gateWay(exit, id))
    if (to.security < 0.5) tooltip += ' · 低安星系'
  } else if (tab === 1) {
    glyph = 'station'
    tone = '#a5d6ef'
    label = i ? bodyCode(way) + ' ' + role.name : stationName(id)
    extra = here ? '本地' : kind
    tooltip = role.benefit
  } else if (globe) {
    const sun = n === 4, radius = sun ? stellarRadius[a.star] : a.bodies[n-5][3]
    label = sun ? '主星 ' + starKinds[a.star] : bodyCode(way) + ' ' + kind
    tone = sun ? starTints[a.star] : pigments[ore]
    glyph = 'planet'
    extra = here ? '正在临空' : 'R ' + radius.toLocaleString('en-US') + ' km'
    const visit = here && surveyAction(s, n)
    tooltip = '半径 ' + radius.toLocaleString('en-US') + ' km · ' +
      (here ? '本地航标 · 右键' + (visit || '查看天体') : '双击跃迁至临空航标，右键查看天体')
  } else if (tab === 2) {
    label = bodyCode(way) + ' ' + kind
    tone = pigments[ore]
    glyph = 'planet'
    extra = way[5] ? role.name : way[3] ? '富矿' : '巡天台'
    tooltip = way[5] ? role.benefit : way[3] ? '卫星的主矿脉有双倍储量' : '巡天台 · 可扫描附近的信号'
  } else {
    const spec = activity(s, i)
    label = bearingName(s, i)
    tone = '#fbc977'
    glyph = spec.subject
    extra = flag(s) & (1 << (i - 1)) ? '已测绘' : spec.tag
    tooltip = spec.objective
  }
  const field = !globe && fieldMark(a, i)
  if (field && tab === 2) {
    extra = field.name
    tooltip += ' · ' + field.bonus
  }
  const tag = to ? '星门 · ' + label : label
  const route = here ? extra : extra + ' · ' + standbySeconds(s, i, unit.time).toFixed(1) + ' s'
  return {
    system: id,
    globe,
    n,
    i,
    exit,
    to,
    here,
    target,
    way,
    label,
    // In this single-system directory the breadcrumb already names
    // the system. Retain the full station address in the selection.
    rowLabel: tab === 1 && i === 0 ? label.split(' · ').at(-1) : label,
    glyph,
    symbol: to ? gateSymbol(gateType(a, to)) : glyph,
    tone,
    tag,
    extra,
    tooltip,
    distance,
    route,
    seconds: unit.time,
    d: target ? target.distance / 149597870.7 : unit.au,
  }
}
export function systemDirectory(s, { send, toast, route, open, select, act, html, refresh }) {
  const menu = document.querySelector('#context'),
    rows = document.querySelector('#rows'),
    head = document.querySelector('#overview')
  // Each window owns its own list. There is one selected destination and
  // one command surface for the ship, regardless of how many lists are open.
  const sources = new Map()
  const cache = [null, null]
  let serial = 0, tab = 0, selection = null, active = null
  const visible = () => s.filter === 'system' && !isolated(orbitOf(s))
  const local = () => selection ? selection.address != null : visible() && !s.selected
  const selected = () => !!selection && (selection.hop != null || selection.source !== primary)
  const currentTab = () => selection?.source.tab ?? tab
  function clear() {
    selection = null
    active = null
    if (menu.dataset.remote) menu.hidden = true
  }
  // Remote navigation rows have no combat ID and never enter the WebGL
  // or lock lists. One server sector may have several independent gates.
  function remote(filter, chosen) {
    if (
      !s.scene ||
      isolated(orbitOf(s)) ||
      !s.self ||
      !(chosen ? chosen !== 'none' : ['all', 'base', 'asteroid','signal'].includes(filter))
    ) {
      return []
    }
    const id = s.scene.sector.id,
      here = orbitOf(s)
    const nodes=(s.scene.nodes||[]).filter(n=>n.way!==here).map(n=>signalAddress(s,n))
    if(filter==='signal'&&!chosen)return nodes
    const end = route.active() && !route.remaining() ? route.destinationWay() : null
    const extra = end != null && !wayAt(stars[id], end)[5] && gateDest(stars[id], end) == null ? end : null
    const minerals = filter === 'asteroid' || chosen === 'belts'
    const ports = minerals ? [] : localPorts(s)
    const key = id + '-' + here + '-' + (s.self.class || 0) + '-' + extra + '-' + minerals + JSON.stringify([ports, s.brief?.stats?.drive?.warp, s.brief?.stats?.drive?.cruise, s.brief?.stats?.drive?.mass, s.brief?.stats?.drive?.inertia])
    const slot = minerals ? 1 : 0
    if (key !== cache[slot]?.key) {
      const build = (item) => {
        if (item.site) {
          const code = 'citadel-' + item.site.id
          return {
            id: 'far-' + code, code, kind: 'habitat', name: item.site.name,
            distance: item.d * 149597870.7, remote: item,
          }
        }
        if (minerals) {
          const field = fieldMark(stars[id], item.i)
          const risk = s.features?.justice && mineralRisk(stars[id].security)
          const code = 'way-' + item.i
          const detail = {
            ...item,
            glyph: 'asteroid',
            symbol: 'asteroid',
            tone: field.tone,
            tag: field.addr,
            route: (risk ? risk.label + '矿带' : '矿带') + ' · ' + standbySeconds(s, item.i, item.seconds).toFixed(1) + ' s',
            tooltip: (risk ? risk.text + ' · ' : '') + field.bonus + ' · 抵达后选矿脉，按 2 采集',
          }
          return {
            id: 'far-' + code,
            code,
            kind: 'asteroid',
            name: field.addr,
            distance: item.d * 149597870.7,
            remote: detail,
          }
        }
        const code =
          item.i === extra
            ? 'way-' + item.i
            : item.to
              ? gateKey(id, item.n)
              : (item.i ? 'o' + item.i + '-' : '') + 'port'
        return {
          id: 'far-' + code,
          code,
          kind: item.glyph,
          name:
            item.i === extra
              ? bearingName(s, item.i)
              : item.to
                ? '星门 · ' + item.to.name
                : stationName(id, item.i),
          distance: item.d * 149597870.7,
          remote: item,
        }
      }
      const distant = (
        minerals
          ? (stars[id].belts || []).map(([i]) => destination(s, i, i === 2 ? 3 : 2))
          : [
              ...stars[id].links.map((n) => destination(s, n, 0)),
              ...portList(id).map((n) => destination(s, n, 1)),
              ...ports.map((x) => berthAddress(s, x)),
              ...(extra != null ? [destination(s, extra, extra < 5 ? 3 : 2)] : []),
            ]
      )
        .filter((item) => !item.here)
        .map(build)
      cache[slot] = { key, distant }
    }
    // Sorting a window may never reorder another window's cache.
    return minerals||chosen && !['all','bases','ports'].includes(chosen)?cache[slot].distant.slice():cache[slot].distant.concat(nodes)
  }
  // A remote address belongs to one star system. Orbit numbers can be
  // reused across gates, and a moon entry is not a request for its port.
  function address(id) {
    if (!active || active.here || active.system !== id || !(selection?.hop != null || (local() && currentTab() <= 1))) return
    if (!active.site && (active.to || active.way[5])) return active.i
  }
  function adjustable(item) {
    return item && !item.site && !item.here && (item.exit != null || !!item.way[5])
  }
  // Read an address without selecting it. The same index in two
  // tabs can refer to different places, e.g. a gate exit or a moon.
  function preview(data) {
    if (!data) return active
    const source = data.navRef != null ? sources.get(data.navRef) : primary
    if (!source || source.system !== s.scene?.sector.id || source.orbit !== orbitOf(s)) return
    return source.lookup(data)
  }
  function lastWaypoint(item) {
    return (
      route.active() &&
      !route.remaining() &&
      route.stopsInSpace() &&
      !item.here &&
      route.destinationWay() === item.i
    )
  }
  const handGap = () => (s.features?.rangeSlip && s.slipRange) || 2
  function options(item) {
    if(item?.globe) {
      const list = [['ephemeris','轨道图','map'],['planetSheet','天体详情','planet']]
      if (!item.here && !s.self.docked) list.push(['standby', holdAt(s) === item.i ? '定向中' : '定向','location'])
      const visit = item.here && surveyAction(s, item.n)
      if (visit) list.unshift(['descent', visit, 'lift'])
      if (item.here) list.push(['centerDisc','对准天体','focus'])
      else list.push(['depart','临空折航','send'])
      return list
    }
    if(item?.node)return [...(s.self.docked?[]:[['depart','折航','send'],['warp10','10 km','orbit'],['warp50','50 km','orbit']]),['battle','星座战役','flag']]
    if (item?.site) {
      const site = item.site
      const result = []
      if (!s.self.docked) {
        result.push(['depart', dockLabel(s, site), 'dock', dockIssue(s, site)])
        if (!item.here) result.push(['warp', '仅折航', 'send', warpIssue(s, site)])
      }
      result.push(['citadelVisit', '查看设施', 'habitat'])
      if (site.owner) result.push(['citadelRename', '城塞改名', 'tune'])
      return result
    }
    const list = [['ephemeris', '轨道图', 'planet']]
    if (!item) return [...list, ['nearby', '星座图', 'orbit'], ['plot', '规划航线', 'map']]
    const { to, here, way, target } = item
    const stop = lastWaypoint(item)
    if (to) list.push(['other', '对侧星系', 'map'], ['sight', '寻星', 'focus'])
    if (here && target) list.push(['view', '查看', 'focus'])
    if (!here && !s.self.docked)
      list.push([
        'standby',
        holdAt(s) === item.i ? (s.self.phase >= 1 ? '就绪' : '转向') : '定向',
        'location',
      ])
    if (to) {
      if (!here) {
        if (s.features?.gateFlight) list.push(['nearGate', handGap() === 2 ? '贴门停' : handGap() + ' km', 'slip'])
        list.push(['warp', s.features?.gateFlight ? '观测带' : '只到门前', 'send'])
      }
      list.push(['depart', stop ? '到航线终点' : here ? '过门' : '折航并过门', stop ? 'flag' : 'gate'])
    } else if (way[5] && (!here || !s.self.docked)) {
      if (!here) list.push(['warp', '仅折航', 'send'])
      const blocked = !stop && stationIssue(s, item.i)
      list.push(['depart', stop ? '到航线终点' : blocked ? '不可停靠' : here ? '停靠' : '折航并停靠', stop ? 'flag' : 'dock', blocked])
    } else if (!here) list.push(['depart', '折航', 'send'])
    else if (s.self.docked) list.push(['market', '市场', 'market'])
    else if (currentTab() === 3) list.push(['survey', '作业', item.glyph])
    else list.push(['scan', '探测', 'scan'])
    return list
  }
  function bindList(element, strip, count, signal) {
    let previous = '', signature = '', contents = [], catalog = false
    const source = { draw, lookup, invalidate, ref: '', tab: null }
    function invalidate() {
      if (selection?.source === source) clear()
      sources.delete(source.ref)
      previous = signature = ''
      contents = []
      source.ref = ''
    }
    function lookup(d) {
      if (catalog && d.address != null) return contents.find((item) => item.n === Number(d.address))
      if (!catalog && d.hop != null) return contents.find((row) => row.code === d.hop)?.remote
    }
    function draw(filter, plan, sheet, asc) {
      const id = s.scene.sector.id, here = orbitOf(s)
      const next = filter === 'system' && !isolated(here)
      const key = JSON.stringify([id, here, filter, plan?.name, plan?.destination, next ? sheet : null])
      if (key !== previous) {
        invalidate()
        if (catalog || next) element.replaceChildren()
        catalog = next
        element.scrollTop = 0
        previous = key
        source.ref = String(++serial)
        element.dataset.navRef = source.ref
        source.system = id
        source.orbit = here
        source.tab = catalog ? sheet : null
        sources.set(source.ref, source)
      }
      // Catalog rows and distant rows carry an epoch. A command gesture
      // started in another system or on an old tab cannot resolve here.
      if (!catalog) {
        contents = remote(filter, plan?.destination)
        updateSelection()
        return contents
      }
      const a = stars[id], ports = localPorts(s)
      const files = [a.links, [...portList(id), ...ports], [4, ...a.bodies.map((_, j) => j + 5)], [1, 2, 3, 4]]
      const total = String(files[sheet].length)
      if (count.textContent !== total) count.textContent = total
      count.removeAttribute('title')
      const labels = files.map((items, i) =>
          `<button ${source === primary ? 'data-directory' : 'data-sheet'}="${i}" class="${sheet === i ? 'current' : ''}" aria-pressed="${sheet === i}">${tabs[i]} <small>${items.length}</small></button>`,
        ).join('')
      if (strip._labels !== labels) {
        strip.innerHTML = labels
        strip._labels = labels
      }
      contents = files[sheet].map((n) => typeof n === 'object' ? berthAddress(s, n) : destination(s, n, sheet, sheet === 2))
      contents.sort((a, b) => (a.d - b.d) * (asc ? 1 : -1) || a.n - b.n)
      updateSelection()
      const print = contents.map((item) => item.n).join(',') + (sheet === 1 ? JSON.stringify(ports) : '')
      if (signature !== print) {
        element.innerHTML = contents.map((item) =>
          `<button class="row remote" data-nav-ref="${source.ref}" data-address="${item.n}" title="${esc(item.tooltip)}" style="--tone:${item.tone}"><i>${icon(item.symbol, 16)}</i><span class="name">${item.rowLabel}</span><span class="route-tag"></span><span class="range"></span></button>`,
        ).join('')
        signature = print
      }
      for (const [j, item] of contents.entries()) {
        const row = element.children[j]
        row.classList.toggle('active', selection?.source === source && String(item.n) === selection.address)
        row.classList.toggle('onsite', item.here)
        row.classList.toggle('plotted', route.active() &&
          (route.remaining() ? item.to && route.next() === item.exit : route.destinationWay() === item.i))
        if (row.children[2].textContent !== item.extra) row.children[2].textContent = item.extra
        if (row.children[3].textContent !== item.distance) row.children[3].textContent = item.distance
      }
      return null
    }
    function updateSelection() {
      if (selection?.source !== source) return
      const fresh = lookup(selection)
      if (!fresh || s.selected || active?.i !== fresh.i || active?.exit !== fresh.exit ||
          active?.site?.id !== fresh.site?.id || active?.site?.port !== fresh.site?.port) clear()
      else active = fresh
    }
    element.addEventListener('dblclick', (e) => {
      if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return
      const d = e.target.closest('[data-address],[data-hop]')?.dataset
      if (d && selection?.ref === d.navRef && selection.hop === d.hop &&
          selection.address === d.address && preview(d)) action('depart')
    }, { signal })
    element.addEventListener('contextmenu', (e) => {
      const d = e.target.closest('[data-address],[data-hop]')?.dataset
      if (!d) return
      e.preventDefault()
      if (pick(d)) popup(e)
    }, { signal })
    signal?.addEventListener('abort', invalidate, { once: true })
    return source
  }
  const primary = bindList(rows, document.querySelector('#directory-tabs'), document.querySelector('#count'))
  function render() {
    head.classList.toggle('is-system', visible())
    if (selection && s.selected) clear()
    return primary.draw(s.filter, s.watchlist?.current(), tab, s.asc)
  }
  const commandLabel = (label) =>
    label
      .replace('对侧星系', '对侧<span class="dc-long">星系</span>')
      .replace('折航并', '<span class="dc-long">折航并</span>')
  function npcTerminal(item) {
    return item && item.glyph === 'station' && item.system === s.scene?.sector?.id &&
      !item.site && item.way?.[5] && stationBrief(s, item.i)
  }
  function show() {
    if (!local() && !selection) return false
    const a = stars[s.scene.sector.id]
    // A remote address has no local warrant. Clear the previous contact's hover text.
    const port = npcTerminal(active)
    document.querySelector('#subject').title = port
      ? active.tooltip + ' · ' + stationNote(s, active.i)
      : active?.tooltip || ''
    const label = active?.tag || a.name
    const estimate =
      active && !active.here && (active.site || holdAt(s) === active.i)
        ? active.extra + ' · ' + standbySeconds(s, active.i, active.seconds).toFixed(1) + ' s'
        : active?.route
    const info = active
      ? s.drives && !active.here && !underway(s)
        ? `<span class="dc-estimate">${estimate} · </span><span class="dc-distance">${active.distance}</span>`
        : estimate + ' · ' + active.distance
      : starKinds[a.star] + ' · ' + a.planets + ' 行星 · ' + (a.bodies.length - a.planets) + ' 卫星'
    const stand = active?.site && !active.here && !s.self.docked && !warpIssue(s, active.site)
    const thumb =
      active && !active.here && !active.site && !active.node
        ? `<button class="subjectThumb" data-flyto="locateSky" aria-label="镜头对准航点" title="镜头对准此航点 [V]" style="color:${active.tone}">${port?.image || icon(active.symbol, 21)}<em>对准</em></button>`
        : `<span class="subjectThumb" style="color:${active?.tone || '#8bdbf8'}">${port?.image || icon(active?.symbol || 'orbit', 26)}</span>`
    html(
      '#subject',
      `${thumb}<div title="${esc(active?.tooltip || info)}"><b>${label}</b><small>${info}</small></div>${costChip(s, active)}${stand ? `<button class="fp-quick" title="预览城塞站外落点与系留范围" data-site="${active.site.id}" data-flyto="citadelPlot">${icon('tune', 14)}落点</button>` : adjustable(active) ? `<button class="fp-quick" title="选择折航落点" data-flyto="landing">${icon('tune', 14)}落点</button>` : ''}`,
    )
    html(
      '#commands',
      options(active)
        .map(
          ([op, name, glyph, reason]) =>
            active?.site
              ? `<button data-flyto="${op}" data-site="${active.site.id}" ${reason ? 'disabled' : ''} aria-label="${name}" title="${esc(reason || berthHint(name))}">${icon(glyph, 18)}<span>${commandLabel(name)}</span></button>`
              : reason
                ? `<button data-flyto="${op}" disabled aria-label="${name}" title="${esc(reason)}">${icon(glyph, 18)}<span>${name}</span></button>`
                : `<button data-flyto="${op}" aria-label="${name}" title="${op === 'standby' ? '向目标加速，定向待命 [Shift+W]。会中止自动航行并解除离门保护。' : op === 'sight' ? '对准对侧星系的主星' : name}${op === 'depart' ? ' [D]' : op === 'nearGate' ? ' [S] · 距' + (s.features?.gateRim ? '门缘' : '门心') + ' ' + handGap() + ' km，不会自动过门' : op === 'warp' ? (active?.exit != null && s.features?.gateFlight ? ' · 7.8 km 停船 · 右键选落距' : ' · 右键选择落点') : ''}">${icon(glyph, 18)}<span>${commandLabel(name)}</span></button>`,
        )
        .join(''),
    )
    return true
  }
  function action(op, rangeKm) {
    if (!local() && !selection) return
    if (!active?.node && op === 'nearGate' && adjustable(active)) {
      const km = rangeKm ?? (s.features?.rangeSlip ? s.slipRange : 0)
      if (km) return travelTo(s, send, route, toast, active.i, false, km)
    }
    return run(op, active, currentTab(), true)
  }
  // A pointer selection is an address, not a contact. Resolve it again
  // on invocation rather than changing the overview filter or target.
  function at(way, op) {
    const a = stars[s.scene.sector.id],
      dest = gateDest(a, way)
    if (!wayAt(a, way)) return
    const tab = dest != null ? 0 : wayAt(a, way)[5] ? 1 : way >= 5 ? 2 : 3
    const site = destination(s, dest ?? way, tab)
    return run(op, site, tab, false)
  }
  function run(op, active, tab, following) {
    menu.hidden = true
    const id = s.scene.sector.id
    if(active?.node){
      if(op==='battle')return open('guild',{tab:'campaign',warSite:active.node.site})
      if(!['depart','warp','warp10','warp50','nearGate'].includes(op))return
      if(active.system!==id||!s.scene?.nodes?.some(n=>n.site===active.node.site&&n.ticket===active.node.ticket&&n.way===active.i))
        return toast('节点已离开航区，请重新选择',false)
      return orderSignal(s,send,toast,active.node,op==='warp10'?10:op==='warp50'?50:0)
    }
    if (active?.site) {
      const site = citadel(s, active.site.id)
      if (active.system !== id || !site || site.port !== active.site.port)
        return toast('城塞或所在航区已变化，请重新选择')
      if (op === 'citadelVisit' || op === 'citadelRename' || op === 'citadelPlot' || op === 'citadelScale') return act(op, site.id)
      if (op === 'depart') return act('citadelDock', site.id)
      const km = standKM(op)
      if (op === 'warp' || op === 'nearGate' || km) return act('citadelWarp', site.id, km)
      if (op === 'locateSky') return act('citadelVisit', site.id)
      return toast('请从城塞菜单选择停靠或查看设施', false)
    }
    if (op === 'compareSites' && npcTerminal(active) && !s.tactical)
      return act('compareSites', active.i)
    if (op === 'dockProfile' || op === 'dockScale') {
      if (!npcTerminal(active) || !s.brief?.career || s.tactical || s.self.shuttle) return
      const { i } = active, own = s.self.class || 0
      return import('./portscale.js').then(({ comparePort }) => {
        if (s.scene?.sector?.id === id && (s.self?.class || 0) === own &&
            s.brief?.career && !s.tactical && !s.self.shuttle && npcTerminal(active))
          comparePort(s, own, 'p' + i, op === 'dockProfile')
      }).catch(() => toast('无法打开空间站对照，请检查三维显示'))
    }
    if (op === 'nearby') return open('map', { tab: 'nearby' })
    if (op === 'plot') return open('map', { tab: 'planner', item: id })
    if (active?.globe) {
      if (active.system !== id || isolated(orbitOf(s))) return toast('所在航区已变化，请重新选择')
      if (op === 'descent') {
        if (!surveyAction(s, active.n)) return toast('请抵达该天体的临空航标')
        return s.descent.open()
      }
      if (op==='planetSheet' || op==='depart' && active.here) return s.planetDesk.show(active.n)
      if (op==='centerDisc') return s.watch.look(active.n===4?'sun':'b'+active.n)
      if (op==='ephemeris')return open('map',{tab:'orbits',system:id,way:active.n,sheet:active.n===4?'survey':'sights'})
      if (op==='depart' || op==='warp' || op==='nearGate' || /^above(10|30|50|70|100)$/.test(op))
        return travelTo(s,send,route,toast,active.i,false,op.startsWith('above')?Number(op.slice(5)):0)
      if (op!=='standby') return
    }
    if (op === 'ephemeris')
      return open('map', {
        tab: 'orbits',
        system: id,
        way: active?.i ?? orbitOf(s),
        sheet:
          !following || local()
            ? sheets[tab]
            : active?.to
              ? 'gates'
              : active?.way[5]
                ? 'ports'
                : active?.i < 5
                  ? 'survey'
                  : 'sights',
        exit: active?.exit ?? null,
      })
    if (!active) return toast('请先选择目的地')
    const { i, exit, to, target, here, way } = active
    if (op === 'energy') return s.driveCheck.show(i)
    if (op === 'standby') return requestBearing(s, active, { send, route, toast })
    if (op === 'tele') return s.wayGlass?.track(id, i)
    if (op === 'observe') {
      if (active.system !== id || !adjustable(active) || orbitOf(s) === i)
        return toast('当前位置或航点已改变')
      if (underway(s)) return toast('抵达后可重新观测航标', false)
      return s.scope.beacon(id, orbitOf(s), i, !(s.trueSky && s.anchorView))
    }
    if (op === 'landing') {
      if (adjustable(active)) s.approachPlan.show(i)
      else toast('当前位置或航点已改变')
      return
    }
    if (op === 'longwave') return here ? toast('只能测量本地总览以外的航标') : s.longwave.show(i)
    if (op === 'course' && !here) return s.flightRecord.preview(id, orbitOf(s), i)
    if (op === 'locateSky') return s.watch.inspect(i, following && local() ? sheets[tab] : null)
    if (op === 'sight' && to) return act('sight', exit)
    if (op === 'other' && to)
      return open('map', {
        tab: 'orbits',
        system: exit,
        way: gateWay(exit, id),
        exit: id,
        sheet: 'gates',
      })
    if (op === 'view' && target) {
      select(target.id)
      return act('focusTarget')
    }
    if (op === 'depart' && following && lastWaypoint(active)) return route.advance()
    if (op === 'nearGate') {
      if (exit != null && s.features?.gateFlight)
        return travelTo(s, send, route, toast, i, false, 2)
      op = 'warp'
    }
    if (exit != null && op === 'warp') return travelTo(s, send, route, toast, i)
    if (exit != null) return route.useGate(exit)
    if (here && s.self.docked) return open('market')
    if (here && tab === 3) return act('doSurvey')
    if (here && !way[5]) return act('scan')
    return travelTo(s, send, route, toast, i, op !== 'warp' && !!way[5])
  }
  function pick(d) {
    const item = preview(d)
    if (!item) return false
    const source = d.navRef != null ? sources.get(d.navRef) : primary
    clear()
    s.selected = ''
    selection = { source, ref: source.ref, address: d.address, hop: d.hop }
    active = item
    refresh()
    s.wayGlass?.follow()
    return true
  }
  function process(d) {
    if (d.hop != null || d.address != null) {
      pick(d)
      return true
    }
    if (d.directory != null) {
      clear()
      s.selected = ''
      tab = +d.directory
      refresh()
      return true
    }
    if (d.flyto) {
      if (d.site && active?.site?.id !== Number(d.site)) {
        menu.hidden = true
        toast('城塞已变化，请重新选择')
        return true
      }
      action(d.flyto)
      return true
    }
    return false
  }
  document.querySelector('#commands').addEventListener('contextmenu', (e) => {
    if (!e.target.closest('[data-flyto="warp"],[data-flyto="nearGate"]')) return
    if (active?.site) {
      e.preventDefault()
      return popup(e)
    }
    if (adjustable(active)) {
      e.preventDefault()
      action('landing')
    }
  })
  function popup(e) {
    if (!active) return
    menu.dataset.remote = '1'
    delete menu.dataset.id
    const port = npcTerminal(active)
    const measure = port && s.brief?.career && !s.tactical && !s.self.shuttle
    if (active.globe) {
      const list=options(active)
      if(!active.here) for(const km of [10,30,50,70,100]) list.push(['above'+km,'停在临空航标外 '+km+' km','orbit'])
      menu.innerHTML = `<div><b style="color:${active.tone}">${esc(active.label)}</b> · ${active.distance}<br>${esc(active.tooltip)}</div>` +
        list.map(([op,name,glyph])=>`<button data-flyto="${op}">${icon(glyph,16)}${name}</button>`).join('')
    } else if (active.node) {
      menu.innerHTML=`<div><b style="color:${active.tone}">${active.tag}</b> · ${active.distance}<br>${esc(active.tooltip)}</div>`+options(active).map(([op,name,glyph])=>`<button data-flyto="${op}">${icon(glyph,16)}${name}</button>`).join('')
    } else if (active.site) {
      const issue = dockIssue(s, active.site)
      menu.innerHTML =
        `<div><b style="color:${active.tone}">${active.tag}</b> · ${active.distance}<br>${esc(active.tooltip)}${issue && !active.tooltip.includes(issue) ? '<br>' + esc(issue) : ''}</div>` +
        options(active).concat(measurable(s, active.site) ? [['citadelScale','本舰与设施同尺对照','ruler']] : [])
        .map(([op, label, glyph, reason]) =>
          `<button data-flyto="${op}" data-site="${active.site.id}" ${reason ? 'disabled' : ''} title="${esc(reason || berthHint(label))}">${icon(glyph, 16)}${label}</button>` +
          (op === 'warp' ? standMenu(s, active.site, 'flyto') : ''),
        ).join('')
    } else menu.innerHTML =
      (port
        ? `<div class="st-card"><b style="color:${active.tone}">${active.tag}</b><br>${active.here
          ? (active.target ? '距引航标 ' + active.distance : '本地空间站')
          : '航程 ' + active.distance} · ${esc(active.tooltip)}${stationReadout(s, active.i)}</div>`
        : `<div><b style="color:${active.tone}">${active.tag}</b><br>${active.tooltip}</div>`) +
      [
        ...options(active).map(([op,name,glyph,reason])=>[op,op==='nearGate'?(handGap() === 2 ? '贴门停船　2 km · S' : '门前停船　' + handGap() + ' km · S'):op==='warp'&&active?.exit!=null&&s.features?.gateFlight?'停在观测带　7.8 km':name,glyph,reason]),
        ...(measure ? [
          ['dockScale', '本舰与空间站同尺对照', 'ruler'],
          ['dockProfile', '坞口剖面与净空', 'station'],
          ['compareSites', '空间站同尺并排', 'station'],
        ] : []),
        ...(adjustable(active) ? [['landing', '选择落点', 'tune']] : []),
        ...(s.drives && !active.here && !underway(s) ? [['energy', '折航电容', 'energy']] : []),
        ...(active.here
          ? []
          : [
              ...(!s.self.docked ? [['longwave', '长波测向　Shift+D', 'radar']] : []),
              ['course', '航程观测', 'orbit'],
              ['locateSky', '镜头对准航点　V', 'focus'],
              ...(address(s.scene.sector.id) != null
                ? [
                    ...(s.wayGlass?.available() ? [['tele', '舰外长焦', 'focus']] : []),
                    ['observe', '放大观测航标', 'optical'],
                  ]
                : []),
            ]),
      ]
        .map(([op, name, glyph, reason]) => `<button data-flyto="${op}"${reason ? ' disabled title="' + esc(reason) + '"' : ''}>${icon(glyph, 16)}${name}</button>`)
        .join('')
    menu.hidden = false
    menu.scrollTop = 0
    menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 8, e.clientX)) + 'px'
    menu.style.top = Math.max(6, Math.min(innerHeight - menu.offsetHeight - 8, e.clientY)) + 'px'
  }
  return {
    popup,
    preview,
    lastWaypoint,
    render,
    process,
    action,
    at,
    local,
    visible,
    bindList,
    show,
    selected,
    clear,
    distant: () => !!(active && !active.here && (local() || selection)),
    focused: () => selection?.hop || '',
    address,
  }
}
