import { item, num, dots } from './chartkit.js'
import { hotkey, carried } from './fitdata.js'
import { at, controlsRead, readings, sec, riskText } from './shipdevices.js'
import { plan } from './systemcontrol.js'

// A compact version of the ship systems review for the flight rack. A key
// press opens it, but only a subsequent click can authorize a single cycle.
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
        <div><dt>同位素消耗</dt><dd></dd></div><div><dt>电容消耗</dt><dd></dd></div>
      </dl>
      <aside></aside>
      <output role="status"></output>
    </section>
    <footer><button type="button">取消</button><button type="button" disabled>核对目标中</button></footer>`
  const find = (q) => dialog.querySelector(q)
  const text = (node, value) => {
    if (node.textContent !== value) node.textContent = value
  }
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
    const p = live ? plan(s, { fields: {} }, fitting, 1) : null
    const u = p?.u
    const e = s.target()
    const track = s.self.sensors?.tracks?.find((v) => v.id === target)
    const tower = u?.siege
    const needLock = live && tower && !u.block && !track
    const fuel = item(s, p?.fuel)
    text(find('header span'), hotkey(slot) + '　/　' + a.name)
    text(find('h2'), e.name)
    text(find('strong'), dots(e.distance, 1) + ' km')
    text(find('p'), tower?.banner || '驻港设施')
    text(
      rows[0],
      tower?.left && track && !track.left && !track.waiting ? tower.layer + ' ' + num(tower.left) : '—',
    )
    text(rows[1], tower?.rate ? num(tower.rate) + ' / 秒' : '—')
    text(rows[2], fuel ? fuel.name + ' × ' + num(p.burn) : '—')
    text(rows[3], u?.draw ? num(u.draw) + ' GJ' : '—')
    const flags = a.flight?.flags
    text(
      find('aside'),
      '蓄能 ' +
        flags.damageDelayDuration / 1000 +
        ' 秒，舰体固定 ' +
        flags.doomsdayImmobilityDuration / 1000 +
        ' 秒。失锁会中断攻击，燃料不退。' +
        '启动后 ' +
        flags.doomsdayNoJumpOrCloakDuration / 1000 +
        ' 秒内无法跳跃或隐形。',
    )
    const reason = !live
      ? '正在核对交战许可'
      : u?.block ||
        (!tower ? '请选定敌方 XL 驻港城塞' : track?.left ? '正在锁定 · ' + sec(track.left) : p.why)
    text(
      find('output'),
      reason ||
        (p.args.mode ? riskText(p.args.mode) + ' · 将产生交战标记' : '锁定稳定 · 与其他攻击共享承伤上限'),
    )
    find('output').classList.toggle('warning', !!(reason || p?.args.mode))
    fire.disabled = !!reason && !needLock
    text(fire, needLock ? '锁定目标' : track?.left ? '锁定中' : '确认开火')
    approved = fire.disabled
      ? null
      : needLock
        ? 'lock'
        : JSON.stringify([p.args, tower.banner, p.burn, u.draw])
    return p
  }
  fire.onclick = () => {
    const consent = approved
    const p = update()
    if (!p || !consent || consent !== approved) return
    if (consent === 'lock') {
      // Do not leave focus on a button about to change into "fire".
      find('footer button').focus({ preventScroll: true })
      act('lock')
      approved = null
      fire.disabled = true
      requestAt = -Infinity
      return
    }
    if (p.why || p.r || p.args.target !== target || !p.u.siege?.left) return
    fire.disabled = true
    if (send('systemCycle', p.args)) cancel()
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
