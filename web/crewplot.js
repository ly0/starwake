// A crew member is either a local contact, a pair of public flight
// endpoints, or the last public beacon. Only the first has a hull
// position. A private mid-flight coordinate is never inferred here.
import { stars } from './galaxy.js'
import { orbitOf } from './astrometry.js'
import { formationLeg, formationRange } from './formation.js'
import { faceAngles, range3 } from './spatial.js'
import { dist } from './icons.js'

export const crewKey = (id) => 'crew-' + id
export const crewCode = (key) => typeof key === 'string' && key.startsWith('crew-')

export function crewReport(s, member) {
  if (!member || member.id === s.id || !member.id) return null
  const me = s.self?.action === 'cross' ? null : s.me
  const contact =
    me && s.entities?.find((e) => e.id === member.id && e.kind === 'player' && e.action !== 'cross')
  const here = s.scene.sector.id
  const group = {
    key: crewKey(member.id),
    crew: true,
    name: member.name,
    own: false,
    progress: null,
  }
  if (contact) {
    const angle = faceAngles(contact.face)
    const cp = angle && Math.cos(angle.pitch)
    const bow = angle
      ? [cp * Math.sin(angle.bearing), -cp * Math.cos(angle.bearing), Math.sin(angle.pitch)]
      : null
    const way = orbitOf(s)
    return {
      ...group,
      id: here,
      way,
      source: 'local',
      stage: contact.action || 'idle',
      flow: false,
      hull: contact.class || 0,
      fit: contact.fit || 0,
      livery: contact.livery || 0,
      entity: contact,
      bow,
      origin: '本地回报',
      status: contact.docked ? '停靠' : contact.action === 'standby' ? '定向' : '同区',
      docked: !!contact.docked,
      actual: true,
      range: contact.docked ? null : { label: '两舰间距', value: dist(range3(me, contact)) },
    }
  }
  const id = member.sector,
    way = member.orbit ?? 0
  const star = stars[id]
  if (!star) return null
  group.away = here !== id
  const age = (s.scene.frame ?? 0) - (s.fleetFrame ?? 0)
  if (age < 0 || age > 16) return null
  if (member.moving) {
    const q = formationLeg(s, member)
    if (!q) return null
    return {
      ...group,
      id,
      source: 'estimate',
      leg: q,
      stage: 'cross',
      flow: true,
      origin: '公开航段推算',
      status: q.waiting ? '等回报' : '折航',
      hull: q.hull,
      pace: q.pace,
      speedAU: q.speed,
      eta: q.waiting ? null : q.seconds,
      waiting: q.waiting,
      progress: q.fraction,
      phase: q.at / q.frames,
      clock: q.at / q.frames,
      range: here !== id ? formationRange(s, member) : { label: '公开航段', value: q.range },
    }
  }
  if (!Number.isSafeInteger(way) || !star.ways[way]) return null
  const absent = me && here === id && way === orbitOf(s)
  // An observer sees a departure before the next roster reply. Retain
  // only the old public reference and await a confirmed new position.
  return {
    ...group,
    id,
    way,
    source: 'beacon',
    flow: false,
    stage: absent ? 'pending' : 'beacon',
    status: absent ? '等回报' : '航区',
    origin: absent ? '上次航标' : '编组航标',
    waiting: !!absent,
    range: absent ? { label: '位置变化', value: '等回报' } : formationRange(s, member),
  }
}
export function crewReports(s) {
  if (!s.fleet?.code) return []
  return (s.fleet.members || [])
    .map((m) => crewReport(s, m))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key))
}
