import { item, num, dots } from './chartkit.js'
import { hotkey, carried } from './fitdata.js'
import { at, controlsRead, readings, sec, riskText } from './shipdevices.js'
import { plan } from './systemcontrol.js'

// A compact version of the ship systems review for the flight rack. A key
// press opens it. Only a subsequent click can authorize the displayed order.
// Both surfaces use the same price, range, safety and command builder.
export function reviewCitadel(s, slot, a, { send, act, toast, invalidTarget }) {
  if (document.querySelector('dialog[open]')) return
  const ship = s.self.class,
    id = s.id,
    target = s.selected,
    grid = s.scene.sector
  const revision = s.brief.career.equipment.order
  const fitting = { slot, a, installed: true, m: { revision } }
  const dialog = document.createElement('dialog')
  dialog.id = 'siege-order'
  dialog.setAttribute('aria-labelledby', 'siege-target')
  dialog.innerHTML = `
    <header><span></span><button type="button" aria-label="关闭开火确认">×</button></header>
    <section>
      <div><h2 id="siege-target"></h2><strong></strong></div>
      <p></p>
      <dl>
        <div><dt>目标防线</dt><dd></dd></div><div><dt>全舰队承伤上限</dt><dd></dd></div>
        <div><dt>本轮用弹</dt><dd></dd></div><div><dt>预计飞行时间</dt><dd></dd></div>
      </dl>
      <aside></aside>
      <label hidden><input type="checkbox" checked><span id="salvo-label"></span></label>
      <label hidden><input id="siege-repeat" type="checkbox">连续齐射</label>
      <label><input id="flash-setting" type="checkbox">摧毁时全屏闪光</label>
      <output role="status"></output>
    </section>
    <footer><button type="button">取消</button><button type="button" disabled>核对目标中</button></footer>`
  const find = (q) => dialog.querySelector(q)
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value
  }
  const salvo = find('label')
  const linked = salvo.querySelector('input')
  const repeat = find('#siege-repeat')
  const assault = s.scene.siege
  const command = assault?.lead === s.id && !assault.result && target === 'yard-' + assault.post.toString(16)
  repeat.parentElement.hidden = !command
  repeat.checked = command && s.siegeRepeat !== false
  const flash = find('#flash-setting')
  flash.checked = s.portFlash ?? !matchMedia('(prefers-reduced-motion: reduce)').matches
  flash.onchange = () => { s.portFlash = flash.checked }
  const rows = dialog.querySelectorAll('dd')
  const fire = find('footer button:last-child')
  const cancel = () => dialog.close()
  const ready = () =>
    s.self &&
    s.id === id &&
    s.self.class === ship &&
    !s.self.docked &&
    s.scene?.sector?.id === grid.id &&
    s.scene.sector.orbit === grid.orbit &&
    s.selected === target &&
    s.target()?.id === target &&
    !invalidTarget() &&
    s.brief?.career?.equipment?.order === revision &&
    carried(s, ship)[slot] === a.id &&
    !at(s, slot)
  let last = readings(s),
    synced = 0,
    requestAt = -Infinity,
    approved
  function update() {
    if (!dialog.open) return
    if (!ready()) {
      cancel()
      toast('目标、航区或装配已改变，请重新确认', false)
      return
    }
    const now = performance.now()
    if (now - requestAt >= 950) {
      requestAt = now
      controlsRead(s, send)
    }
    const d = readings(s)
    if (d !== last) {
      last = d
      synced = d?.target === target && d.revision === revision ? now : 0
    }
    const live = synced && now - synced < 2500
    const pulse = command && repeat.checked ? 2 : 1
    const p = live ? plan(s, { fields: {} }, fitting, pulse) : null
    const u = p?.u
    const e = s.target()
    const track = s.self.sensors?.tracks?.find((v) => v.id === target)
    const tower = u?.siege
    const needLock = live && tower && !u.block && !track
    const gun = u?.gun
    const ammo = item(s, gun?.id)
    // Linked launchers cycle independently on the server. A busy,
    // offline or differently loaded slot cannot silently join the salvo.
    const group = [p]
    if (gun?.units && tower) {
      for (const other of d.slots) {
        if (other.slot === slot || other.unit !== a.id || other.offline || other.block ||
            other.gun?.id !== gun.id || !other.gun.units || at(s, other.slot) ||
            carried(s, ship)[other.slot] !== a.id) continue
        const next = plan(s, { fields: {} }, { ...fitting, slot: other.slot }, pulse)
        if (next.args.target === target && next.args.mode === p.args.mode && !next.r &&
            next.u?.siege && !next.why) group.push(next)
      }
    }
    salvo.hidden = group.length < 2
    text(find('#salvo-label'), '同型齐射　' + group.map((q) => hotkey(q?.slot ?? slot)).join(' · '))
    const orders = linked.checked ? group : [p]
    text(find('header span'), hotkey(slot) + '　/　' + a.name)
    text(find('h2'), e.name)
    text(find('strong'), dots(e.distance, 1) + ' km')
    text(find('p'), tower?.banner || '驻港设施')
    text(rows[0], tower?.left && track && !track.left && !track.waiting ? tower.layer + ' ' + num(tower.left) : '—')
    text(rows[1], tower?.rate ? num(tower.rate) + ' / 秒' : '—')
    text(rows[2], ammo ? ammo.name + ' × ' + orders.length : '未装填')
    const time = gun?.target?.time
    text(rows[3], time ? dots(time, 1) + ' 秒' : '—')
    text(find('aside'), pulse === 2
      ? '保持天垒锁定，按周期连续发射。点「停射」结束循环，在途导弹继续飞行。'
      : '导弹离舰后可解除锁定。目标进入强化或弹头被拦截时，弹药仍会消耗。')
    const reason = !live
      ? '正在核对交战许可'
      : u?.block || (!tower ? '请重新选择驻港设施' : track?.left ? '正在锁定 · ' + sec(track.left)
        : p.why || (!time ? '超出导弹射程，请先接近' : ''))
    const salvoDamage = gun?.volley?.reduce((n, x) => n + x, 0) * (gun?.target?.applied || 0)
    const forecast = '预计伤害 ' + num(Math.min(tower?.left || Infinity, tower?.rate || Infinity, Math.round(salvoDamage) * orders.length)) + ' 点 · 共享承伤上限'
    text(find('output'), reason || (p.args.mode ? riskText(p.args.mode) + ' · 将产生交战标记' : forecast))
    find('output').classList.toggle('warning', !!(reason || p?.args.mode))
    fire.disabled = !!reason && !needLock
    text(fire, needLock ? '锁定目标' : track?.left ? '锁定中' : '确认开火')
    approved = fire.disabled ? null : needLock ? 'lock' : JSON.stringify([orders.map((q) => q.args), tower.banner])
    return orders
  }
  linked.onchange = update
  repeat.onchange = update
  fire.onclick = () => {
    const consent = approved
    const orders = update()
    if (!orders || !consent || consent !== approved) return
    if (consent === 'lock') {
      // Do not leave focus on a button about to change into "fire".
      find('footer button').focus({ preventScroll: true })
      act('lock')
      approved = null
      fire.disabled = true
      requestAt = -Infinity
      return
    }
    if (orders.some((p) => p.why || p.r || p.args.target !== target || !p.u.siege?.left)) return
    fire.disabled = true
    if (command) s.siegeRepeat = repeat.checked
    for (const order of orders) {
      if (!send('systemCycle', order.args)) break
    }
    cancel()
  }
  find('header button').onclick = find('footer button').onclick = cancel
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.code === 'F' + (slot + 1) || (e.repeat && (e.key === 'Enter' || e.key === ' '))) e.preventDefault()
  })
  document.body.append(dialog)
  dialog.showModal()
  const timer = setInterval(update, 150)
  dialog.onclose = () => {
    clearInterval(timer)
    dialog.remove()
  }
  update()
}
