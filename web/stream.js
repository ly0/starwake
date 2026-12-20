import { positionLimitKM, positionEnvelope } from './positionlimit.js'
import { onChord } from './midcourse.js'
import { readWakes } from './waketrack.js'
// One decoder per connection. A scope contains immutable object names and
// hull metadata. Only movement, service flags and current effects repeat.
export function sceneDecoder({ privateFix = false } = {}) {
  let scope, parked
  // Only refine our own position when the signed motion fix and the
  // public entity came in the same packet. Other ships retain 10 m cells.
  // The last resting fix can be reused by compact idle packets. A change
  // of grid, pilot, coarse cell or flight order drops it immediately.
  function resolveHelm(owner, entities) {
    if (!owner || owner.docked || (!owner.helm && !parked)) {
      parked = undefined
      return
    }
    const entity = entities.find((e) => e.id === owner.id)
    if (!entity || entity.action !== owner.action) {
      parked = undefined
      return
    }
    const idle = !owner.speed && owner.action === 'idle'
    const prev = parked
    parked = undefined
    let fix = owner.helm?.position
    if (
      !fix &&
      idle &&
      prev &&
      owner.id === prev.id &&
      scope.sector.id === prev.sector &&
      scope.sector.orbit === prev.orbit
    )
      fix = prev.fix
    if (!fix) return
    if (
      !Array.isArray(fix) ||
      fix.length !== 3 ||
      !fix.every((n) => Number.isInteger(n) && Math.abs(n) <= positionEnvelope(scope.sector.orbit) * 1e6)
    )
      throw Error('本舰坐标无效')
    const [x, y, z] = fix.map((n) => n / 1e6)
    if (Math.max(Math.abs(x - entity.x), Math.abs(y - entity.y), Math.abs(z - (entity.z || 0))) > 0.005001) {
      if (owner.helm?.position) throw Error('本舰坐标与航区不符')
      return
    }
    entity.x = x
    entity.y = y
    if (z) entity.z = z
    else if (entity.z !== undefined) delete entity.z
    if (idle) parked = { id: owner.id, sector: scope.sector.id, orbit: scope.sector.orbit, fix }
  }
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const signed = [
    'credits',
    'cargo',
    'capacity',
    'hull',
    'maxHull',
    'shield',
    'maxShield',
    'energy',
    'speed',
    'maxSpeed',
    'level',
    'fit',
    'blueprints',
    'boost',
    'progress',
    'goal',
    'reward',
    'class',
    'freight',
    'cooldown',
    'signal',
    'sync',
    'scanTotal',
    'flare',
    'barrier',
    'orbitKm',
    'taskTime',
    'sectorScan',
  ]
  const actions = [
    '',
    'idle',
    'move',
    'patrol',
    'orbit',
    'dock',
    'docked',
    'jump',
    'mine',
    'attack',
    'approach',
    'align',
    'slip',
    'hold',
    'link',
    'scan',
    'recover',
    'salvage',
  ]
  return function decode(raw) {
    if (typeof raw === 'string') {
      const data = JSON.parse(raw)
      if (data.type !== 'scope') return data
      scope = data
      return null
    }
    const b = new DataView(raw)
    const packed = b.getUint16(0) === 0x5303
    const bundled = packed || b.getUint16(0) === 0x5302
    if (
      !scope ||
      (!bundled && b.getUint16(0) !== 0x5301) ||
      b.getUint32(2, true) !== scope.v ||
      b.getUint16(6, true) !== scope.sector.id
    )
      throw Error('星系快照版本不匹配')
    const price = b.getUint16(8, true)
    const frame = Number(b.getBigUint64(10, true))
    const sampled = Number(b.getBigUint64(18, true))
    let pos = 26,
      owner
    if (bundled) {
      const length = b.getUint16(pos, true)
      pos = 28
      const end = pos + length
      if (!length || end >= b.byteLength) throw Error('座舰快照范围无效')
      if (packed) {
        owner = readSelf()
        if (pos !== end) throw Error('座舰快照长度无效')
      } else {
        owner = JSON.parse(decoder.decode(new Uint8Array(raw, pos, length)))
        if (owner.type !== 'self') throw Error('座舰快照无效')
        pos = end
      }
    }
    function integer() {
      let value = 0
      for (let k = 1; k <= 2 ** 49; k *= 128) {
        const byte = b.getUint8(pos++)
        value += (byte & 127) * k
        if (byte < 128 && Number.isSafeInteger(value)) return value
      }
      throw Error('星系快照数值无效')
    }
    function string() {
      const n = integer()
      const span = new Uint8Array(raw, pos, n)
      pos += n
      return decoder.decode(span)
    }
    function readSelf() {
      if (b.getUint16(pos) !== 0x5003) throw Error('座舰子帧无效')
      const flags = b.getUint8(pos + 2)
      pos += 3
      const v = {
        type: 'self',
        id: string(),
        action: string(),
        target: string(),
        mission: string(),
        docked: !!(flags & 1),
      }
      function number() {
        const n = integer()
        return n % 2 === 0 ? n / 2 : -(n + 1) / 2
      }
      const optional = (key, n) => {
        if (n) v[key] = n
      }
      optional('fire', string())
      optional('rev', integer())
      optional('comms', integer())
      for (let i = 0; i < signed.length; i++) {
        const n = number()
        if (i < 17 || n) v[signed[i]] = n
      }
      if (flags & 2) {
        const joined = b.getUint8(pos++)
        if (joined > 1) throw Error('护航记录无效')
        const duty = { joined: !!joined, points: number(), link: number() }
        const paid = number()
        if (paid) duty.paid = paid
        v.duty = duty
      }
      function real() {
        const n = b.getFloat64(pos, true)
        pos += 8
        if (!Number.isFinite(n)) throw Error('航行读数无效')
        return n
      }
      if (flags & 4) v.reach = real()
      if (flags & 8) v.phase = real()
      if (flags & 16) v.cd = [number(), number(), number(), number()]
      if (flags & 32) {
        optional('manifest', integer())
        optional('sealed', number())
        optional('arrival', integer())
      }
      if (flags & 64) {
        const lane = b.getUint8(pos++)
        if (
          lane < 1 ||
          lane > 4 ||
          !v.orbitKm ||
          v.orbitKm < 1 ||
          v.orbitKm > 100 ||
          !['spool', 'cross'].includes(v.action)
        )
          throw Error('落点方向无效')
        v.lane = lane
      }
      if (flags & 128) {
        const id = integer(),
          orbit = integer(),
          name = string(),
          x = real(),
          y = real(),
          z = real()
        if (
          id >= 4096 ||
          // Static indices 0..47 or the midcourse address block. Flight
          // commands are separately checked against the pilot's own log.
          (orbit >= 48 && !onChord(orbit) &&
            !(orbit >= 2 ** 27 && orbit < 2 ** 28) &&
            (orbit < 2 ** 25 || (orbit >= 2 ** 26 && orbit < 3 * 2 ** 25) || orbit >= 2 ** 28)) ||
          !name ||
          name.length > 96 ||
          Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > positionEnvelope(orbit) ||
          v.orbitKm ||
          v.lane ||
          !['spool', 'cross'].includes(v.action) ||
          v.target !== 'way-' + orbit
        )
          throw Error('个人航标无效')
        v.fix = { id, ...(orbit ? { orbit } : {}), name, x, y, ...(z ? { z } : {}) }
      }
      return v
    }
    function ref() {
      const key = integer()
      if (key > scope.base.length) throw Error('目标索引无效')
      return key ? scope.base[key - 1].id : string()
    }
    const entities = scope.base.map((base) => {
      const x = b.getInt16(pos, true) / 100,
        y = b.getInt16(pos + 2, true) / 100
      const bits = b.getUint16(pos + 4, true)
      pos += 6
      const e = { ...base, x, y }
      const action = bits & 31
      if (action) e.action = action === 31 ? string() : actions[action]
      if (bits & 32) e.hp = integer()
      if (bits & 64) e.shield = integer()
      if (bits & 128) e.ttl = integer()
      if (bits & 256) e.offer = integer()
      if (bits & 512) e.units = integer()
      if (bits & 1024) e.target = ref()
      if (bits & 2048) e.fire = ref()
      if (bits & 4096) e.docked = true
      if (bits & 8192) e.barrier = true
      if (bits & 16384) e.flare = true
      return e
    })
    const extra = pos < b.byteLength ? JSON.parse(decoder.decode(new Uint8Array(raw, pos))) : null
    const limit = positionEnvelope(scope.sector.orbit)
    if (extra?.outskirts !== undefined) {
      const rows = extra.outskirts
      const edge = positionLimitKM * 100
      const project = (x) => Math.max(-edge, Math.min(edge, x)) / 100
      if (limit === positionLimitKM || !Array.isArray(rows) || !rows.length || rows.length > entities.length)
        throw Error('远港航区无效')
      let last = -1
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 3 || !row.every(Number.isInteger))
          throw Error('远港位置读数无效')
        const [i, x, y] = row
        const e = entities[i]
        const outer = Math.max(Math.abs(x), Math.abs(y))
        if (!e || i <= last || outer <= edge || outer > limit * 100 || e.x !== project(x) || e.y !== project(y))
          throw Error('远港位置超界或与目标不符')
        last = i
        e.x = x / 100
        e.y = y / 100
      }
      delete extra.outskirts
    }
    if (extra?.axes) {
      for (const [i, yaw, pitch] of extra.axes) {
        if (
          !Number.isInteger(i) ||
          !entities[i] ||
          !Number.isInteger(yaw) ||
          yaw < 1 ||
          yaw > 36000 ||
          !Number.isInteger(pitch) ||
          Math.abs(pitch) > 9000
        )
          throw Error('航向数据无效')
        entities[i].face = [yaw, pitch]
      }
      delete extra.axes
    }
    if (extra?.heights) {
      for (const [i, z] of extra.heights) {
        if (!Number.isInteger(i) || !entities[i] || !Number.isInteger(z) || Math.abs(z) > limit * 100)
          throw Error('航区高度读数无效')
        if (z) entities[i].z = z / 100
      }
      delete extra.heights
    }
    if (extra?.silos) {
      for(const [key, bay] of Object.entries(extra.silos)) {
        const i=Number(key)
        if(!Number.isInteger(i)||entities[i]?.kind!=='silo'||!Number.isSafeInteger(bay?.port)||bay.port<=0||
          !Number.isSafeInteger(bay?.open)||!(bay.close>bay.open)||!(bay.shield>=0&&bay.shield<=30000)) throw Error('试剂仓状态无效')
        entities[i].silo=bay
      }
      delete extra.silos
    }
    if (extra?.chains) {
      for (const [key, status] of Object.entries(extra.chains)) {
        const i = Number(key)
        if (!Number.isInteger(i) || !entities[i] || !(status?.need > 0))
          throw Error('中枢接管读数无效')
        entities[i].chain = status
      }
      delete extra.chains
    }
    readWakes(extra, entities, limit)
    if (privateFix) resolveHelm(owner, entities)
    return {
      type: 'scene',
      sampled,
      sector: scope.sector,
      neighbors: scope.neighbors || [],
      ...(scope.lines ? { lines: scope.lines } : {}),
      ...(scope.local ? { local: scope.local } : {}),
      price,
      frame,
      entities,
      ...extra,
      ...(bundled ? { owner } : {}),
    }
  }
}
