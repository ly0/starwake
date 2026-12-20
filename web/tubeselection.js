// Selection stays local. A grouped order always names the displayed lead
// first, then each exact launch. Never adopt a replacement sortie silently.
export const airborne = (u) => !!u?.live && u.mode !== 'slip' && u.mode !== 'recall'
export const waiting = (u) => !!u?.count && !u.live && !u.rest
export const matching = (u, other) => (airborne(u) ? airborne(other) : waiting(u) && waiting(other))
export const stamp = (u) => ({ slot: u.slot, model: u.model, flight: u.flight || 0 })
const same = (s, u) => u && u.model === s.model && (u.flight || 0) === s.flight
export const orderGroup = (mode) =>
  ['Launch', 'Engage', 'Recall', 'Hold', 'Orbit', 'Move', 'Screen', 'Burst', 'Special'].includes(mode)
export const teamKey = (members) =>
  members.map((u) => u.slot + '.' + u.model + '.' + (u.flight || 0)).join('_')

export function tubeSelection() {
  let keys = [],
    launch = null,
    session = 0
  function clear() {
    keys = []
    launch = null
  }
  function read(v, slot) {
    if (session !== v.session) {
      clear()
      session = v.session
    }
    const tubes = v.hangar.tubes
    const u = tubes[slot]
    if (keys.length && keys[0].slot !== slot) clear()
    if (launch && v.sequence !== launch.trade) {
      if (
        v.sequence === launch.trade + 1 &&
        keys.every((k) => tubes[k.slot]?.model === k.model && airborne(tubes[k.slot]))
      ) {
        keys = keys.map((k) => stamp(tubes[k.slot]))
      }
      launch = null
    }
    if (keys.some((k) => !same(k, tubes[k.slot]) || !matching(u, tubes[k.slot]))) clear()
    return keys.length ? keys.map((k) => tubes[k.slot]) : [u]
  }
  function toggle(v, slot, n, range = false) {
    const team = read(v, slot),
      u = team[0],
      list = v.hangar.tubes
    if (n === slot) {
      clear()
      return true
    }
    if (!matching(u, list[n])) return false
    let members = team
    if (range) {
      const a = Math.min(slot, n),
        b = Math.max(slot, n)
      members = [u, ...list.filter((x) => x !== u && x.slot >= a && x.slot <= b && matching(u, x))]
    } else {
      members = team.includes(list[n]) ? team.filter((x) => x.slot !== n) : team.concat(list[n])
    }
    clear()
    if (members.length > 1) keys = members.map(stamp)
    return true
  }
  function selectAll(v, slot) {
    const u = read(v, slot)[0],
      peers = v.hangar.tubes.filter((x) => x !== u && matching(u, x))
    clear()
    if (peers.length) keys = [u, ...peers].map(stamp)
  }
  function issued(packet) {
    if (packet.mode === 'tubeLaunch' && packet.wings?.length) launch = { trade: packet.trade }
  }
  return { read, clear, selectAll, toggle, issued }
}
