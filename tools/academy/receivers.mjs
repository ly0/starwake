// A local range officer and instrumented ships. They connect as ordinary
// pilots to this one private sortie. The range officer requires "start".
// The XL gunner returns fire on incoming cruise missiles. The command
// ship has an independent pilot and a normal ship, lock and loss record.
// No URL, credentials or aim are taken from Chrome.
import { once } from 'node:events'
import { setTimeout as pause } from 'node:timers/promises'

const classes = new Set(['signal', 'ripple', 'undertow', 'titan'])
const tests = new Set(['rippleWeb', 'rippleIlluminate', 'rippleDampen', 'rippleDistort', 'rippleJammer'])
const age = () => performance.now()
const point = (e) => [e.x, e.y, e.z || 0]

class Receiver {
  constructor(team, index) {
    this.team = team
    this.index = index
    this.id = team.packet.pilotIds[index]
    this.hits = new Map()
  }
  async boot(token) {
    const socket = (this.socket = new WebSocket(this.team.url))
    socket.binaryType = 'arraybuffer'
    const read = this.team.decode({ privateFix: true })
    socket.onmessage = ({ data }) => {
      try {
        const m = read(data)
        if (!m) return
        if (m.type === 'scene') {
          this.scene = m
          if (m.owner) this.me = m.owner
          this.last = age()
        } else if (m.type === 'self') this.me = m
        else if (m.type === 'error') this.team.error = '陪练席未能入场'
        if (this.me && this.scene) this.sample()
      } catch {
        this.team.error = '陪练席数据异常'
      }
    }
    socket.onclose = () => {
      if (!this.team.closed) this.team.error = '陪练席断开，请重开本场'
    }
    socket.onerror = () => {
      this.team.error = '陪练席连接异常'
    }
    await once(socket, 'open', { signal: AbortSignal.timeout(10000) })
    socket.send(JSON.stringify({ op: 'join', mode: 's3', clientBuild: 172, token }))
    const until = age() + 14000
    while (!this.me || !this.scene) {
      if (this.team.error || age() > until) throw Error(this.team.error || '陪练席入场超时')
      await pause(55)
    }
    if (this.me.id !== this.id || this.scene.sector.id !== this.team.packet.stops[0].sector)
      throw Error('陪练席离开演习场')
  }
  sample() {
    if (this.team.course === 'titan') {
      if (this.index === 1) this.defend()
      return
    }
    if (this.team.patrol) return this.supervise()
    const incoming = this.me.waves?.in || []
    for (const effect of incoming) {
      if (effect.id !== this.team.host) continue
      if (this.team.course === 'signal') {
        if (effect.effect === 'jammer' || effect.effect === 'web') this.hits.set(effect.effect, 1)
      } else if (tests.has(effect.effect)) {
        // A frame with a newly received effect belongs to one discharge.
        // Repeated samples cannot turn two separate misses into a success.
        if (effect.left === effect.span || !this.hits.has(effect.effect)) {
          this.hits.set(effect.effect, this.scene.frame + effect.left - effect.span)
        }
      }
    }
  }
  defend() {
    const deck = this.me.defenseDeck
    if (
      !deck ||
      deck.post !== this.team.packet.stops[0].fort ||
      deck.reason ||
      age() - (this.sent || 0) < 390
    )
      return
    const ref = deck.post
    if (!deck.session) return this.send({ mode: 'claim', ref })
    const target = this.team.packet.pilotIds[0]
    const track = deck.contacts?.find((e) => e.id === target)
    if (!track || track.reason) return
    const args = { ref, runId: deck.session, trade: deck.sequence, target }
    if (track.left < 0) return this.send({ ...args, mode: 'lock' })
    if (track.left) return
    // Respond to the fleet, including a commander who holds personal fire.
    // Fire control assigns each rack once per 33 s salvo. The actual deck
    // still checks contact, range, cycle, magazine and flight independently.
    const battle = this.scene.siege
    if (battle?.post !== ref || battle.lead !== target || !battle.order || battle.result || !battle.tick) return
    const salvo = Math.floor((battle.tick - 1) / 165)
    if (this.salvo !== salvo) {
      this.salvo = salvo
      this.fired = new Set()
    }
    const racks = (deck.racks || []).filter(
      (r) =>
        [5397, 5393].includes(r.mount) &&
        !r.block &&
        !r.loading &&
        !r.next &&
        r.clip?.units &&
        !this.fired.has(r.slot),
    )
    const rack = racks.find((r) => r.mount === 5397) || racks[0]
    if (!rack) return
    this.fired.add(rack.slot)
    this.send({
      ...args,
      mode: 'once',
      slot: rack.slot,
      item: rack.mount,
      charge: rack.clip.charge,
      value: rack.clip.units,
      price: rack.clip.stamp || 0,
    })
  }
  supervise() {
    const group = this.team
    const deck = this.me.defenseDeck
    if (!deck || deck.post !== group.packet.stops[0].fort) return
    if (this.scene.hazards?.some((h) => h.shape === 'ripple' && h.sender === group.host && h.weapon === 5364))
      group.armed = true
    if (this.scene.hazards?.some((h) => h.shape === 'rippleField' && h.weapon === 5364)) group.field = true
    if (!group.requested || group.armed || age() - (this.sent || 0) < 1200) return
    if (!deck.session) {
      if (deck.reason) return
      this.send({ mode: 'claim', ref: deck.post })
      return
    }
    const ship = this.scene.entities.find((e) => e.id === group.packet.pilotIds[0])
    const rack = deck.racks?.find((e) => e.mount === 5364)
    if (!ship || ship.docked || !rack || rack.next || rack.block || rack.loading || !group.aim) return
    const [x, y, z] = group.aim
    this.send({
      mode: 'ripple',
      ref: deck.post,
      runId: deck.session,
      trade: deck.sequence,
      item: rack.mount,
      slot: rack.slot,
      price: rack.clip.stamp || 0,
      charge: 0,
      value: 0,
      x,
      y,
      z,
      pulse: 1,
    })
  }
  send(p) {
    if (this.socket.readyState !== WebSocket.OPEN) return
    this.sent = age()
    this.socket.send(JSON.stringify({ op: 'gunnery', ...p }))
  }
  lookup(id) {
    return this.scene?.entities.find((e) => e.id === id)
  }
  values() {
    const actor = this.lookup(this.id),
      host = this.lookup(this.team.host)
    const data = this.me.waves
    const inside = this.me.interdiction
    return {
      name: this.team.packet.pilotNames[this.index],
      class: this.me.class,
      status: this.team.error ? 'lost' : age() - this.last > 5200 ? 'waiting' : 'online',
      offset:
        actor && host
          ? point(actor).map((n, i) => Math.round((n - point(host)[i]) * 1000) / 1000)
          : undefined,
      energy: this.me.energy,
      velocity: data?.speed,
      range: data?.range,
      signature: data?.signature,
      strength: data?.strength,
      held: !!inside?.depth,
      effects: (data?.in || [])
        .filter((e) => e.id === this.team.host)
        .map((e) => [e.effect, e.power, e.left, e.span]),
    }
  }
}

export async function receivers(base, decode, packet, tokens) {
  const { course } = packet
  if (!classes.has(course)) return null
  const env = new URL(base)
  if (env.hostname !== '127.0.0.1' || env.protocol !== 'http:' || !env.port || env.username || env.password)
    throw Error('只支持本机演习')
  const team = {
    course,
    packet: { pilotIds: packet.pilotIds, pilotNames: packet.pilotNames, stops: packet.stops },
    decode,
    host: 'yard-' + packet.stops[0].fort.toString(16),
    url: 'ws://127.0.0.1:' + env.port + '/ws',
    patrol: course === 'undertow',
    requested: false,
    armed: false,
    field: false,
  }
  const seats = [1, ...(course === 'ripple' || course === 'titan' ? [2] : [])].map((i) => new Receiver(team, i))
  const close = () => {
    team.closed = true
    for (const s of seats) s.socket?.close()
  }
  try {
    await Promise.all(seats.map((s) => s.boot(tokens[s.index])))
  } catch (e) {
    close()
    throw e
  }
  return {
    close,
    update(_pilot, order) {
      if (team.error) throw Error(team.error)
      if (course === 'titan') return {}
      if (team.patrol) {
        const officer = seats[0]
        const ship = officer.lookup(packet.pilotIds[0]),
          base = officer.lookup(team.host)
        const ready =
          ship &&
          !ship.docked &&
          base &&
          Math.hypot(...point(ship).map((n, i) => n - point(base)[i])) < (base.rimM || 0) / 1000 + 290
        if (order === 'start' && ready && !team.requested) {
          team.aim = point(ship)
          team.requested = true
          officer.supervise()
        }
        return {
          patrol: team.field
            ? 'active'
            : team.armed
              ? 'charging'
              : team.requested
                ? 'pending'
                : ready
                  ? 'ready'
                  : 'waiting',
        }
      }
      const rows = seats.map((s) => s.values())
      const linked =
        course === 'signal'
          ? seats[0].hits.has('web') && seats[0].hits.has('jammer')
          : [...seats[0].hits].some(
              ([k, t]) => seats[1].hits.has(k) && Math.abs(seats[1].hits.get(k) - t) <= 1,
            )
      return { receivers: rows, linked }
    },
  }
}
