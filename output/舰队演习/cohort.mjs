// The drill wing connects only to a newly spawned, disposable loopback universe.
// These seats have the same timers, sensors, cargo, movement and weapon cycles as the player.
import { once } from 'node:events'
import { setTimeout as pause } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'

export const radio = '环岛演习'
const route = new Set(['cross', 'slip', 'spool', 'align', 'jump'])
const focusOrder = ['charger', 'sapper', 'drain', 'runner', 'medic', 'snare', 'heavy', 'light', 'anchor', 'node', 'rare']
const chief = new Set(['captain', 'core', 'wanted'])
const minInterval = 420
const since = () => performance.now()

export function role(plan, seat) {
  if (!seat) return '主舰'
  if (plan === 25) return '放电 ' + (seat + 1)
  if (plan === 14 && seat <= 2) return '破译 ' + seat
  if (plan === 20 && seat <= 5) return '破译 ' + (seat < 4 ? 1 : 2)
  return seat >= 12 ? '二队火力' : '火力'
}
function separation(x, y) {
  return Math.max(0, Math.hypot(x.x-y.x, x.y-y.y, (x.z||0)-(y.z||0)) - ((x.rimM||0)+(y.rimM||0))/1000)
}

class Escort {
  constructor(wing, index) {
    this.wing = wing
    this.i = index
    this.status = '报到'
    this.code = index >= 12 ? radio+'二队' : radio
    this.next = new Map()
    this.log = []
    this.assigned = ''
    this.signals = new Map()
    this.commands = 0
    this.attacks = 0
    this.station = true
  }
  async boot(token) {
    const {address, decoder} = this.wing
    const ws = this.socket = new WebSocket(address)
    ws.binaryType = 'arraybuffer'
    const unpack = decoder({privateFix:true})
    ws.addEventListener('message', ({data}) => {
      try {
        const m = unpack(data)
        if (!m || m.type === 'welcome') return
        if (m.type === 'scene') {
          this.scene = m
          if (m.owner) this.me = m.owner
          this.last = since()
        } else if (m.type === 'self') this.me = m
        else if (m.type === 'fleet') {
          if (this.fleet?.code !== m.code) this.signals.clear()
          this.fleet = m
        } else if (m.type === 'fleetCall' && m.code === this.code && this.fleet?.code === m.code &&
            m.id === this.wing.keys[0] && this.i < 12) {
          if (m.end || m.crew?.includes(this.wing.keys[this.i])) this.signals.delete(m.ref)
          else if (m.left > 0 && !this.signals.has(m.ref))
            this.signals.set(m.ref, { ...m, until:since()+m.left })
        }
        else if (m.type === 'operationStatus') this.report = m
        else if (m.type === 'operations') {
          this.sheet = m
          if (m.done === 'launch') this.flying = true
          if (m.message) this.notice = m.message.slice(0,70)
        } else if (m.type === 'error') this.error = '登录未完成'
      } catch {
        this.error = '未能读取飞行记录'
      }
    })
    ws.onclose = () => {
      if (!this.wing.closing) this.error = '僚舰掉线'
    }
    ws.onerror = () => { this.error = '无法连接演习服' }
    await once(ws, 'open', {signal:AbortSignal.timeout(11000)})
    ws.send(JSON.stringify({op:'join', mode:'s3', clientBuild:172, token}))
    const end = since()+18000
    while (!this.me || !this.scene) {
      if (this.error || this.wing.closing || since() > end) throw Error('僚舰报到超时')
      await pause(40)
    }
    if (!this.me.docked || this.me.id !== this.wing.keys[this.i]) throw Error('演习机库与席位不符')
    this.status = '已停靠'
  }
  transmit(op, packet = {}, spacing = minInterval, channel = op) {
    if (this.wing.closing || this.socket.readyState !== WebSocket.OPEN || this.error) return false
    const t = since()
    if (t < (this.next.get(channel)||0)) return false
    this.socket.send(JSON.stringify({op,...packet}))
    this.next.set(channel, t+spacing)
    this.commands++
    if (op === 'attack') this.attacks++
    if (channel !== 'status' && channel !== 'list') {
      this.log.push([this.scene.frame, op, packet.mode||'', packet.target||''])
      if (this.log.length > 24) this.log.shift()
    }
    return true
  }
  task(mode, params = {}, wait = 1250) {
    const area = this.scene.sector
    return this.transmit('operations', {mode, origin:area.id+1, item:area.orbit||0,
      slot:this.me.class||0, ...params}, wait, mode)
  }
  acknowledge() {
    // A receipt confirms only a currently visible mission contact. Even in
    // standby the escort can answer. Neither firing nor movement is implied.
    const {pilot} = this.wing
    const area = this.scene.sector
    for (const [ref, m] of this.signals) {
      if (m.until <= since()) { this.signals.delete(ref); continue }
      if (m.answered || !pilot.online || !pilot.here || !this.grid || this.grid.outcome ||
          area.id+1 !== m.origin || (area.orbit||0) !== m.orbit ||
          !this.grid.marks?.some(x=>x.act==='attack' && x.id===m.target) ||
          !this.scene.entities.some(e=>e.id===m.target && e.kind===m.kind)) continue
      m.answered = this.transmit('fleetCall',{mode:'ack', ref, note:this.code, target:m.target},300)
    }
  }
  standby() {
    const p = this.me
    if (p.fire || p.sensors?.fire || p.action === 'attack') this.transmit('stop', {}, 1550)
    this.assigned = ''
  }
  prepare() {
    const {pilot, plan, order} = this.wing
    const p = this.me, field = this.scene.rift?.objective
    this.live = false
    this.grid = field?.plan === plan && field.id === pilot.ref ? field : null
    if (this.error) return this.error
    if (since()-this.last > 12500) return '等待同步'
    if (!this.arrival && (this.grid?.outcome || this.wing.finished)) return '未赶上'
    if (this.grid?.outcome && !this.report?.settled) {
      this.transmit('operations',{mode:'status',ref:this.grid.id},1200,'settle')
      return '结算中'
    }
    if (this.report?.settled) return this.report.receipt?.income ? '已结算' : '已撤收'
    if (p.class === 214 || p.capsule) return '太空舱'
    if (!this.grid && this.flying && !p.docked && !route.has(p.action) && this.arrival) return '离场'
    if (this.fleet?.code !== this.code && pilot.group && !this.arrival) {
      this.transmit('fleet', {text:this.code}, 3600)
      return '编队'
    }
    if (this.fleet?.code !== this.code && !this.arrival) return '候命'
    if (p.docked) {
      if (!this.flying && pilot.departed && pilot.online) this.transmit('undock', {}, 5000)
      return '已停靠'
    }
    if (this.grid) {
      this.arrival ||= since()
      if (this.signals.size) this.acknowledge()
      this.task('status', {ref:this.grid.id}, 1900)
      if (!pilot.online || !pilot.here || order === 'wait') {
        this.standby()
        return pilot.here?'待命':'已抵达'
      }
      this.live = true
      return '掩护'
    }
    if (this.flying || route.has(p.action)) return p.action === 'slip' ? '跃迁' : '航行'
    if (!pilot.ref) return '等待坐标'
    const row = this.sheet?.rows?.[plan-1]
    if (!row || row.ref !== pilot.ref || row.need || this.sheet?.message) {
      this.task('list', {}, 1800)
      return row?.need ? '确认资格' : '确认坐标'
    }
    this.task('launch', {ref:row.ref, value:plan, runId:this.sheet.front?.id||0, rangeKm:0}, 5000)
    return '准备跃迁'
  }
  engage(m, forced = false) {
    if (!m || m.act !== 'attack' || !this.live) return
    const p = this.me
    if (this.assigned !== m.id) {
      this.assigned = m.id
      this.duties = (this.duties||0)+1
    }
    this.status = p.fire === m.id ? '交战' : '锁定'
    if (p.fire === m.id || p.sensors?.fire === m.id || (p.target === m.id && p.action === 'attack')) return
    if (!forced && (this.grid.marks||[]).some(x=>x.act==='attack'&&(p.fire===x.id||p.sensors?.fire===x.id))) return
    this.transmit('attack', {target:m.id}, 2400, 'fire:'+m.id)
  }
  service(mark, mode, allow) {
    if (!mark) return
    const p = this.me, scene = this.scene
    const me = scene.entities.find(x=>x.id===p.id), dest = scene.entities.find(x=>x.id===mark.id)
    if (!me || !dest) return
    const gap = separation(me,dest)
    const lock = p.sensors?.tracks?.find(x=>x.id===mark.id)
    if (!lock) {
      this.transmit('lock', {target:mark.id, origin:scene.sector.id+1, item:scene.sector.orbit||0}, 3000)
      this.status = '锁定'
      return
    }
    if (gap > 5.91) {
      if (p.action !== 'approach' || p.target !== mark.id) this.transmit('approach',{target:mark.id},3500)
      this.status = '接近'
      return
    }
    if (lock.waiting || lock.left || !allow) return
    const data = {target:mark.id, value:this.grid.plan, ref:this.grid.id}
    if (mode === 'decode') {
      this.status = '破译'
      this.task(mode, {...data, lane:mark.key, pulse:mark.pulse}, 1520)
    } else if (mode === 'invert' && (p.energy||0)>=10) {
      this.status = '放电'
      this.task(mode, data, 3050)
    }
  }
  specialist() {
    const marks = this.grid.marks || []
    const {plan} = this.wing, k = this.i
    const num = plan === 14 ? 2 : plan === 20 ? 5 : 0
    if (k <= num && !this.grid.window) {
      const j = plan === 14 ? k-1 : (k<=3 ? 0 : 1)
      const relay = marks.filter(m=>m.role==='relay')[j]
      if (!relay || relay.act!=='decode') return true
      this.service(relay,'decode',plan===14 || (j ? [4,5,5] : [1,2,3])[relay.step||0]===k)
      return true
    }
    if (plan === 25) {
      const hostile = marks.find(m=>m.act==='attack'&&m.role===(k===1?'charger':'drain')) ||
        (k===2 ? marks.find(m=>m.act==='attack'&&m.role==='light') : null)
      if (hostile) this.engage(hostile)
      const bank = marks.filter(m=>m.role==='bank')[k]
      this.service(bank,'invert',bank?.step>=16)
      return true
    }
    return false
  }
  info() {
    const p = this.me
    return {seat:this.i,status:this.error||this.status,role:role(this.wing.plan,this.i),class:p.class||0,
      group:this.fleet?.code===this.code,arrived:!!this.arrival,here:!!this.grid,commands:this.commands,
      attacks:this.attacks,points:this.report?.receipt?.points||this.report?.personal?.points||0,receipt:this.report?.receipt?.income||0,
      active:!!p.fire,waiting:!!p.sensors?.fire}
  }
}

export class Cohort {
  constructor(base, decoder, plan, keys) {
    const origin = new URL(base)
    if (origin.protocol!=='http:' || origin.hostname!=='127.0.0.1' || !origin.port ||
        +origin.port<=1024 || ['8787','8791'].includes(origin.port)) throw Error('演习服地址无效')
    this.plan = plan
    this.decoder = decoder
    this.keys = keys
    this.address = 'ws://127.0.0.1:'+origin.port+'/ws'
    this.pilot = {online:false}
    this.seats = []
    this.order = 'cover'
  }
  async recruit(tokens) {
    for (let i=1;i<tokens.length;i++) this.seats.push(new Escort(this,i))
    await Promise.all(this.seats.map(x=>x.boot(tokens[x.i])))
    this.timer = setInterval(()=>{
      try { this.tick() }
      catch { this.error = '协作通道异常，请重开本场'; clearInterval(this.timer) }
    }, 470)
  }
  tick() {
    if (this.closing) return
    if (since()-this.heartbeat > 75000) this.pilot.online = false
    for (const s of this.seats) s.status = s.prepare()
    const guns = []
    for (const s of this.seats) {
      if (!s.live) continue
      // Only respond to a human's chosen hostile, never arbitrary target ids.
      if (this.order === 'focus') {
        const aim = s.grid.marks?.find(m=>m.act==='attack'&&m.id===this.pilot.fire)
        if (aim) { s.engage(aim,true); continue }
      }
      if (!s.specialist()) guns.push(s)
    }
    const targets = new Map()
    for (const s of guns) for (const m of s.grid.marks||[]) {
      if (m.act==='attack' && !chief.has(m.role) && focusOrder.includes(m.role)) targets.set(m.id,m)
    }
    const queue = [...targets.values()].sort((a,b)=>focusOrder.indexOf(a.role)-focusOrder.indexOf(b.role))
    const claimed = new Map()
    const free = []
    for (const s of guns) {
      const id = s.me.fire || s.me.sensors?.fire || s.assigned
      if (targets.has(id)) {
        claimed.set(id,(claimed.get(id)||0)+1)
        s.engage(targets.get(id))
      } else free.push(s)
    }
    // Keep the primary target for the player's weapons. Split interceptors first
    // and reinforce a durable threat if there are more hulls than contacts.
    free.sort((a,b)=>(a.duties||0)-(b.duties||0)||a.i-b.i)
    for (const s of free) {
      const m = queue.find(x=>!claimed.has(x.id)) ||
        queue.find(x=>['node','sapper','drain','runner','medic'].includes(x.role)&&(claimed.get(x.id)||0)<2)
      if (!m) break
      claimed.set(m.id,(claimed.get(m.id)||0)+1)
      s.engage(m)
    }
  }
  update(input, order) {
    this.heartbeat = since()
    if (input?.id === this.keys[0]) {
      const ref = Number.isSafeInteger(input.ref) && input.ref > 0 ? input.ref : this.pilot.ref||0
      if (input.settled && ref>0) this.finished=true
      this.pilot = {online:!!input.online,group:!!input.group,departed:!!input.departed,ref,
        here:!!input.here && !!ref,fire:typeof input.fire==='string'?input.fire.slice(0,70):''}
    }
    if (['cover','focus','wait'].includes(order)) this.order = order
    return {order:this.order,seats:this.seats.map(x=>x.info()),error:this.error||''}
  }
  close() {
    this.closing = true
    clearInterval(this.timer)
    for (const s of this.seats) {
      try { s.socket?.close(1000,'Training complete') } catch {}
    }
  }
}
