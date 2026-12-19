import { belt, findContact } from './livebelt.mjs'
import { strict as assert } from 'node:assert'

// Every option in every chapter is covered by at least one full journey.
// All commands originate from a normal ship in a disposable game instance.
const paths = [
  [1, 1, 2, 1, 2, 2, 1, 1, 1],
  [1, 2, 2, 2, 1, 2, 2, 2, 2],
  [2, 2, 1, 1, 2, 1, 3, 3, 3],
]
export async function playBranch(
  route,
  {
    pilot,
    restore,
    send,
    items,
    brief,
    until,
    progress,
    dock,
    undock,
    boost,
    jump,
    find,
    near,
    all,
    recover,
    fight,
    log,
    wait,
  },
) {
  const k = Number(route)
  assert.ok(paths[k])
  let p = pilot()
  const path = paths[k],
    f = items.accord.principals[k]
  async function buy(item, n) {
    if (item === 0) {
      const prior = p.self.cargo
      send('buy', { value: n })
      await wait(() => p.self.cargo >= prior + n)
      return
    }
    const before = (await brief()).items[item]
    const old = p.exchange
    send('brief', { mode: 'exchange', item })
    await wait(() => p.exchange !== old)
    const q = p.exchange.quotes[item]
    assert.ok(q.ask > 0 && q.stock >= n && q.ask * n <= p.self.credits, items.goods[item].name)
    send('vendor', { mode: 'buy', item, value: n, price: q.ask })
    await progress('buy', (c) => c.items[item] >= before + n)
  }
  async function make(i, n) {
    let c = await brief()
    const r = items.recipes[i]
    for (const [key, x] of Object.entries(r.inputs)) {
      const id = Number(key)
      const have = id ? c.items[id] : p.self.cargo
      if (have < x * n) await buy(id, x * n - have)
    }
    send('produce', { item: i, value: n })
    const job = (await progress('production', (c) => c.jobs?.[0]?.ready, r.seconds * n * 1000 + 5000))
      .jobs[0]
    send('collect', { ref: job.id })
    await progress('collect', (c) => !c.jobs?.length)
  }
  async function escort() {
    await until('port open', () => !p.scene.convoy, 50000)
    send('convoy', { mode: 'call', item: 1, origin: p.scene.sector.id })
    await wait(() => p.scene.convoy)
    const target = p.scene.convoy.id
    await undock()
    send('convoy', { mode: 'join', target })
    await wait(() => p.self.action === 'escort')
    let frame = 0
    const start = Date.now()
    for (;;) {
      await wait(() => p.scene.frame > frame, 3500)
      frame = p.scene.frame
      const c = p.scene.convoy
      assert.ok(c && Date.now() - start < 244000)
      if (c.phase === 'safe') break
      assert.notEqual(c.phase, 'lost')
      const ship = find(target)
      const hostile = all('pirate').find((e) => e.target === target)
      if (hostile && p.self.fire !== hostile.id) send('cycle', { target: hostile.id })
      if (ship && (ship.shield || 0) < c.capacity && !p.self.duty?.link && p.self.energy >= 38)
        send('convoy', { mode: 'shield', target })
    }
    assert.ok(p.self.duty?.paid > 0)
  }
  async function handle(o) {
    if (o.event === 'gift') {
      const need = o.qty - (await brief()).items[o.goods]
      if (need > 0) {
        if (o.goods === 11) await make(5, need)
        else await buy(o.goods, need)
      }
    } else if (o.event === 'forge') await make(0, o.qty)
    else if (o.event === 'convoy') await escort()
    else if (o.event === 'deliver') {
      await brief()
      send('contract', {
        item: 0,
        ref: Math.floor(p.brief.time / 1200),
        value: p.scene.sector.id,
        price: p.brief.offers[0].pay,
      })
      const contract = (await progress('take courier', (c) => c.task.event === 'deliver')).task
      await undock()
      await jump(contract.dest)
      await dock()
      send('deliver', { ref: contract.until })
      await progress('finish courier', (c) => !c.task.event)
    } else {
      await undock()
      if (o.event === 'jump') {
        for (let i = 0; i < o.qty; i++) await jump(p.scene.neighbors.find((s) => s.security >= 0.5).id)
      } else if (o.event === 'scan' || o.event === 'recover') {
        send('scan')
        await until('new signals', () => all('echo').length === 2)
        if (o.event === 'recover') for (let i = 0; i < o.qty; i++) await recover()
      } else if (o.event === 'mine') {
        const before = p.self.cargo
        send('mine', {target:(await belt(p)).id})
        boost()
        await until('mine', () => p.self.cargo >= before + o.qty)
        send('stop')
      } else if (o.event === 'kill' || o.event === 'salvage') {
        for (let i = 0; i < o.qty; i++) {
          await fight(await findContact(p))
          if (o.event === 'salvage') {
            const wreck = near('wreck')
            assert.ok(wreck)
            send('salvage', { target: wreck.id })
            boost()
            await until('salvage', () => !find(wreck.id))
          }
        }
      } else throw Error(o.event)
    }
    if (!p.self.docked) await dock()
    if (o.event !== 'gift') await progress(o.name, (c) => c.accord?.progress === o.qty)
  }
  async function resume() {
    const c = await brief(),
      before = p.brief.facilities
    await restore()
    p = pilot()
    assert.deepEqual(await brief(), c)
    assert.deepEqual(p.brief.facilities, before)
  }
  for (const [index, item] of path.entries()) {
    const step = items.accord.steps[index],
      o = step.choices[item - 1]
    const c = await brief(),
      version = c.accord?.version || 0
    assert.equal(p.brief.mandate.index, index)
    const packet = { item, ref: version, value: index + 1 }
    send('accord', { mode: 'plan', ...packet })
    await progress('plan', (c) => c.accord?.plan === item)
    await handle(o)
    if (index === 4) await resume()
    const before = await brief()
    const prior = before.journal.at(-1).balance,
      origin = p.scene.sector.id + 1
    await wait(() => p.self.credits === prior && p.self.docked)
    const sign = { ...packet, mode: 'sign', origin, ref: version + 1 }
    send('accord', sign)
    send('accord', sign)
    await progress('signed', (c) => c.accord.path[index] === item)
    await wait(() => p.self.credits === prior + step.reward)
    assert.ok(p.brief.facilities[o.faction] > p.brief.time)
    log('公约', index + 1, o.name, items.accord.principals[o.faction].short, p.self.credits + ' CR')
  }
  assert.equal(p.brief.mandate.leader, k)
  assert.equal((p.brief.ribbons >> 10) & 7, 1 << k)
  assert.deepEqual((await brief()).accord.path, path)
  send('identity', { item: k, value: 10 + k })
  await progress('honor', (c) => c.title === 10 + k)
  const enamel = items.paints.findIndex((p) => p.need === 10 + k)
  send('enamel', { item: 0, value: enamel })
  await progress('paint', (c) => c.paints?.[0] === enamel)
  await wait(() => p.me().livery === enamel)
  await resume()
  assert.equal(p.me().livery, enamel)
  log('涂装', items.paints[enamel].name, '已恢复')
  log(
    'PASS',
    f.ending,
    f.title,
    'trust',
    p.brief.mandate.trust,
    'losses',
    p.brief.career.history.losses,
    '2 restarts',
  )
}
