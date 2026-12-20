import { coolingBerth, portWarning } from './berthwatch.js'
import { slipSpan } from './flightbounds.js'
import { budget } from './drivepower.js'
import { onMark, sameFix } from './mooring.js'
import { gateKey, gateWay, stars, sector } from './galaxy.js'
import { orbitOf, underway, foldCost } from './astrometry.js'
import {
  inSpace,
  arrivalWay,
  arrivalName,
  arrivalKey,
  validArrival,
  orbitCommand,
} from './destination.js'
import { preferences } from './graph.js'

// A plotted course is advisory. Only a pilot action starts flight. Every
// segment, including the last waypoint, waits for authoritative travel state.
export function autopilot(s, send, toast) {
  let path = [],
    stops = [],
    current = -1,
    arrival = null,
    mode = '',
    phase = '',
    captain,
    prefs
  function rules() {
    if (captain !== s.id || !prefs) {
      captain = s.id
      prefs = preferences(captain, typeof localStorage !== 'undefined' ? localStorage : null)
    }
    return prefs
  }
  const active = () => !!mode
  const manual = () => mode === 'guide'
  const end = () => path.at(-1) ?? current
  const next = () => path[0]
  const remaining = () => path.length
  const going = () => phase !== ''
  const selected = () => (path.length ? gateKey(current, next()) : arrivalKey(current, arrival))
  const atWaypoint = () =>
    !path.length &&
    inSpace(arrival) &&
    arrivalWay(arrival) === orbitOf(s) &&
    (!arrival.fix || (!s.self.docked && s.self.action === 'idle' && !s.self.speed && onMark(arrival.fix, s.me)))
  function unchanged() {
    if (!arrival?.fix || sameFix(arrival.fix, s.brief?.career?.markers?.[arrival.bookmark]))
      return true
    toast('个人航标已变更，请重新选择')
    cancel()
    return false
  }
  function finishAtWaypoint() {
    // A cross-grid fix already has an authoritative named arrival notice.
    if (!arrival?.fix || phase !== 'transfer')
      toast('已抵达 ' + arrivalName(current, arrival, s.catalog) + ' · 导航结束')
    cancel()
  }
  function cancel() {
    stops = []
    path = []
    current = -1
    arrival = null
    mode = phase = ''
  }
  function interrupt() {
    if (manual()) phase = ''
    else cancel()
  }
  function legDraw(to) {
    const gate = path.length && orbitOf(s) === to && s.features?.gateFlight
      ? s.entities?.find(e => e.kind === 'gate')
      : null
    return gate?.distance >= slipSpan ? 35 : foldCost(s, to)
  }
  function advance(always = false) {
    if (!active()) return
    if (underway(s)) return toast('抵达后才能启动导航')
    if (!unchanged()) return
    if (always) mode = 'auto'
    if (phase && !['waiting', 'resume'].includes(phase)) return
    if (
      s.scene.sector.id !== current ||
      (path.length
        ? !s.scene.neighbors.some((n) => n.id === next())
        : arrival == null || !validArrival(current, arrival))
    ) {
      toast('航线失效，请重新选择目的地')
      cancel()
      return
    }
    const here = orbitOf(s)
    const to = path.length ? gateWay(current, next()) : arrivalWay(arrival)
    if (atWaypoint()) return finishAtWaypoint()
    if (s.self.docked) {
      if (!path.length && here === to && !arrival?.fix) {
        cancel()
        return
      }
      // Entry may still be handing off the berth. A rejected departure
      // has no departure frame, so never arm the in-flight wait for it.
      if (coolingBerth(s)) {
        toast(portWarning(s))
        cancel()
        return
      }
      phase = 'depart'
      if (!send('undock')) cancel()
      return
    }
    const draw = legDraw(to)
    if (s.self.energy < draw) {
      if (phase !== 'waiting') toast('正在等待电容恢复至 ' + draw + ' 点')
      phase = 'waiting'
      return
    }
    if (path.length) {
      phase = 'jump'
      if (!send('jump', {
        value: next(), origin: current + 1, target: gateKey(current, next()),
        ...(mode === 'auto' && s.features?.gateFlight ? { mode: 'auto' } : {}),
      }))
        cancel()
    } else if (inSpace(arrival)) {
      phase = arrival.fix && here === to ? 'approach' : 'transfer'
      if (!send(...orbitCommand(current, here, arrival))) cancel()
    } else {
      phase = 'dock'
      if (!send('dock', { mode: 'port', origin: current + 1, item: here, value: to })) cancel()
    }
  }
  function start(ids, depart = false, berth = null, guide = false, waypoints = [], direct = false) {
    if (!guide && underway(s)) return toast('抵达后才能启动导航')
    if (
      !Array.isArray(ids) ||
      (!ids.length && berth == null) ||
      (!guide && s.self.docked && !depart)
    )
      return toast('请先离港并选择目的地')
    let at = s.scene.sector.id
    for (const id of ids) {
      if (!sector(id) || !stars[at].links.includes(id)) return toast('星门航线已变化')
      at = id
    }
    if (!validArrival(at, berth)) return toast('终点或落点距离无效')
    cancel()
    current = s.scene.sector.id
    arrival = inSpace(berth) ? { ...berth } : berth
    path = ids.slice()
    stops = waypoints.slice()
    while (stops[0] === current) stops.shift()
    mode = guide ? 'guide' : direct ? 'direct' : 'auto'
    if (!unchanged()) return
    if (atWaypoint()) return finishAtWaypoint()
    if (guide)
      toast(
        path.length
          ? '已标记下一座星门 · ' + stars[next()].name
          : '已标记 ' + arrivalName(current, arrival, s.catalog),
      )
    else advance()
  }
  function useGate(id) {
    if (manual() && id === next()) advance()
    else start([id], true, null, false, [], true)
  }
  function arrive(id) {
    if (!active() || current === id) return
    if (!path.length || next() !== id) {
      cancel()
      toast('已偏离预定航线')
      return
    }
    current = path.shift()
    while (stops[0] === current) stops.shift()
    if (!path.length && arrival === null) {
      cancel()
      return
    }
    // Scene is processed before self. Wait for sync() to get the new
    // energy, dock status and orbit rather than using the old frame.
    phase = manual() ? '' : 'resume'
  }
  function sync(docked) {
    if (!active()) return
    if (s.self?.inbound?.intercept) return interrupt()
    // The arrival grid is authoritative. Reaching the last gate as
    // its incoming passenger is already success. Do not send another
    // jump, an in-grid transfer, or a dock to an unrelated port.
    if (atWaypoint() && s.scene.sector.id === current && !underway(s)) return finishAtWaypoint()
    // An automatic route to a named fix promises a stationary arrival.
    // The first local scene may already show up to one tick of drift.
    // Recheck ownership and use the existing local approach exactly once.
    // A manual slip, a gate and a warp-only order never enter this branch.
    if (arrival?.fix && phase === 'transfer' && !path.length && s.scene.sector.id === current &&
        !docked && s.self.action === 'idle' && arrivalWay(arrival) === orbitOf(s)) {
      if (!unchanged()) return
      phase = 'approach'
      if (!send(...orbitCommand(current, orbitOf(s), arrival))) cancel()
      return
    }
    if (arrival?.fix && phase !== 'transfer' && phase !== 'approach' && !unchanged()) return
    if (phase === 'depart') {
      if (!docked) {
        phase = ''
        advance()
      }
    } else if (docked) {
      if (!manual() || (!path.length && orbitOf(s) === arrival)) cancel()
      else phase = ''
    } else if (phase === 'resume' || phase === 'waiting') advance()
  }
  return {
    rules,
    start,
    useGate,
    advance,
    arrive,
    interrupt,
    cancel,
    active,
    manual,
    going,
    remaining,
    next,
    selected,
    end,
    sync,
    port: () => (inSpace(arrival) ? null : arrival),
    arrival: () => arrival,
    destinationWay: () => arrivalWay(arrival),
    stopsInSpace: () => inSpace(arrival),
    waiting: () => phase === 'waiting',
    waitingCharge: () => {
      if (phase !== 'waiting') return null
      const to = path.length ? gateWay(current, next()) : arrivalWay(arrival)
      return budget(s, to, legDraw(to))
    },
    path: () => path.slice(),
    stops: () => stops.slice(),
  }
}
