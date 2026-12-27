import { esc, num, when, item, loadOf, pair, title, note, pads, quote, learn, modify, meter, pct } from './chartkit.js'

const letters = 'ABC'
const modes = ['待机', '执法', '封锁']
function status(x, now) {
  if (!x) return '空闲'
  if (x.status === '失联') return x.status
  if (x.ready > now) return '施工'
  if (!x.mode) return '待机'
  if (x.ammo === 0) return '缺弹'
  if (x.next > now) return '装填'
  return x.ammo < 0 ? x.status : modes[x.mode]
}

export function defenses(s, v, b, q) {
  const d = q.district, r = d.ring, now = s.now()
  const slot = v.ringSlot || 0, x = r.sites[slot], ticket = x?.id || d.orbit
  const dock = b.docked && q.sector === q.here, depot = dock ? b.stock : b.cargo
  const supply = dock || d.overhead, access = supply ? '' : '请到本星系空间站或该行星临空轨道交割装备'
  const arrange = (label, action, id, why, opt = {}, style = '') =>
    quote(label, action, {ticket, slot, ...opt}, id, style, why)
  const gear = (id, n) => {
    const a = item(s, id)
    return pair(esc(a.name) + ' × ' + num(loadOf(depot,id)), dock && !a.field && a.price && n > 0
      ? quote('采购 × ' + n, 'dealer', {count:n,price:a.price}, id, 'small')
      : learn(id, '查市场','small'))
  }
  const sockets = r.sites.map((a,i) => modify(
    `<b>${letters[i]}</b> ${status(a,now)}`, {ringSlot:i}, i === slot ? 'selected' : ''
  )).join('')
  const panel = () => {
    if (!x) return note('从' + (dock ? '本站仓库' : '舰船货舱') + '交付一座发射器，' + r.warmup + ' 秒后建成。') +
      (r.block ? '' : gear(r.rack, 1) + pads(arrange('部署防御台','ringDeploy',r.rack,
        access || (!loadOf(depot,r.rack) ? '请准备发射器' : ''), {}, 'primary')) + note(access))
    const integrity = pair('防御台强度',num(x.hp) + ' / ' + num(r.max)) + meter(pct(x.hp,r.max))
    if (x.ready > now) return pair('安装剩余',when(s,x.ready)) + integrity
    const rounds = x.ammo >= 0 ? pair('弹仓', x.ammo + ' / ' + r.limit) + meter(pct(x.ammo,r.limit)) : ''
    if (r.block) return integrity + rounds
    const room = r.limit - x.ammo, count = Math.min(loadOf(depot,r.round), room)
    const held = x.next > now ? '装填或发射冷却中' : ''
    const idle = x.mode ? '请先设为待机' : x.hot > now ? '仍在交战中' : held
    return integrity + rounds +
      (room > 0 ? gear(r.round,room-count) + pads(arrange('装入导弹 × ' + count,'ringLoad',r.round,
        access || held || (!count ? '请准备轻型城防导弹' : ''),{count}, 'primary')) + note(access) : '') +
      (held ? pair('下次可用',when(s,x.next)) : '') +
      title('交战指令', modes[x.mode]) +
      `<div class="ct-rails ct-ring-orders">${modes.map((label,node) => arrange(label, 'ringOrder', 0,
        x.mode === node ? '当前指令' : node === 2 && !r.blockade ? '仅限零安和无安保空间' :
        node && !x.ammo ? '请先补充弹药' : '', {node}, node === x.mode ? 'selected' : '')).join('')}</div>` +
      pads(arrange('修复','ringRepair',0,idle || (x.hp === r.max ? '已完好' : '')),
           arrange('回收','ringReturn',0,idle || access || (x.hp < r.max ? '请先修复' : ''))) +
      (x.hot > now ? pair('脱离交战',when(s,x.hot)) : '')
  }
  return `<div class="ct-card ct-ring-card">
    ${title('近轨防御',r.link ? '轨道联机' : '轨道失联')}
    <div class="ct-ring-slots">${sockets}</div>
    ${pair(letters[slot]+' 轨位 · '+status(x,now),r.range+' km　/　预警 '+ r.warning +' 秒')}
    ${note(esc(r.block || ''))}
    ${panel()}
    ${note('执法只拦截嫌犯、罪犯和法外舰。'+(r.blockade ? '封锁还会拦截无公共港使用权的非盟舰。' : '本星系禁止封锁。'))}
    ${note('不攻击友军、逃生舱或受保护的舰船。失去轨道控制即停火，野外勘察始终开放。')}
  </div>`
}

// Orbital schematic on the planet's own plate. The three angles match
// the deployed structures in the approach grid, with range compressed.
export function orbitPlot(el, c, d, canvas, x, y, r) {
  const {g,w,h,line,ring,text} = canvas
  const angles = [0,1,2].map(i => .51 + i*Math.PI*2/3)
  const band = r*1.42, v = c.v
  g.save()
  g.setLineDash([3,4])
  ring(x,y,band+6,'','#9bd1ea5f')
  g.setLineDash([])
  ring(x,y,band,'','#96d9f37d')
  const marks = d.ring.sites.map((a,i) => {
    const u = Math.cos(angles[i]), t = Math.sin(angles[i])
    const px = x + band*u, py = y - band*t, selected = i === (v.ringSlot || 0)
    const shade = a?.mode && d.ring.link && a.ammo !== 0 ? '#ffbe73' : a ? '#8ffde6' : '#9ebbd1'
    if (selected) {
      g.beginPath()
      g.arc(x,y,band,-angles[i]-.52,-angles[i]+.52)
      g.strokeStyle=shade
      g.lineWidth=2.5
      g.stroke()
      ring(px,py,19,shade+'19',shade,1)
    }
    line(shade+'70',1,x+u*(r+3),y-t*(r+3),px,py)
    ring(px,py,13,'#071827',shade,1.5)
    text(letters[i],px,py+4,shade,'bold 13px system-ui','center')
    if (w>350 && h>280) {
      const shift = i === 2 ? 1 : 0
      const ax = px+u*17, ay = py-t*17, tx = px+u*30, ty = py-t*27-shift*36
      const dir = tx < x ? -1 : 1
      const last = Math.max(35,Math.min(w-35,tx+dir*18))
      line(shade+'9c',1,ax,ay,tx,ty,last,ty)
      text(status(a,c.s.now()),last,ty-5,shade,'12px system-ui','center')
    }
    return [px,py]
  })
  g.restore()
  el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = el.onwheel = null
  el.onclick = (e) => {
    const rect=el.getBoundingClientRect()
    const slot=marks.findIndex(([u,t]) => Math.hypot((e.clientX-rect.left)*w/rect.width-u,(e.clientY-rect.top)*h/rect.height-t)<26)
    if (slot < 0) return
    v.ringSlot=slot
    c.refresh()
  }
}
