// Full fresh-pilot journey, in real time. No save seeds, clock manipulation,
// simulated opponents or direct world calls. Only the public client protocol.
import { strict as assert } from 'node:assert'
import { playBranch } from './journeys.mjs'
import { belt, findContact } from './livebelt.mjs'
import { universe } from './host.mjs'

await universe(async ({ connect, wait, pause, restart, url }) => {
  const items = await (await fetch(url + 'catalog.json')).json()
  const began = Date.now()
  let p = await connect('栖星')
  const send = (op, args) => p.send(op, args)
  const all = (kind) => p.scene.entities.filter((e) => e.kind === kind)
  const find = (id) => p.scene.entities.find((e) => e.id === id)
  const distance = (e) => Math.hypot(p.me().x - e.x, p.me().y - e.y)
  const near = (kind) => all(kind).sort((a, b) => distance(a) - distance(b))[0]
  const log = (...words) => console.log(Math.round((Date.now() - began) / 1000) + 's', ...words)
  let nextBrief = 0
  async function brief() {
    // Match the browser's coalesced detail query budget.
    if (Date.now() < nextBrief) await pause(nextBrief - Date.now())
    nextBrief = Date.now() + 145
    const old = p.brief
    send('brief')
    await wait(() => p.brief !== old, 4000)
    return p.brief.career
  }
  async function until(label, check, ms = 45000) {
    const end = Date.now() + ms
    while (!check()) {
      if (Date.now() > end) throw Error('Timeout ' + label)
      await pause(145)
    }
  }
  async function progress(label, check, ms = 5000) {
    const end = Date.now() + ms
    for (;;) {
      const c = await brief()
      if (check(c)) return c
      if (Date.now() > end) throw Error('Timeout ' + label)
      await pause(300)
    }
  }
  async function finish(i) {
    const mission = items.campaign[i]
    const c = await progress('mission ' + (i + 1), (v) => v.achieved === mission.qty)
    assert.equal(c.chapter, i)
    send('chapter', { item: i })
    await progress('claim ' + (i + 1), (v) => v.chapter === i + 1)
    await wait(() => p.self.credits === p.brief.career.journal.at(-1).balance, 3000, 'wallet updates')
    log(String(i + 1).padStart(2, '0'), mission.title, p.scene.sector.name, p.self.credits + ' CR')
  }
  const boost = () => {
    if (!p.self.boost && p.self.energy >= 40) send('boost')
  }
  const undock = async () => {
    send('undock')
    await wait(() => !p.self.docked)
  }
  const dock = async () => {
    send('dock')
    boost()
    await until('dock', () => p.self.docked)
  }
  const jump = async (value) => {
    send('jump', { value })
    boost()
    await until('jump', () => p.scene.sector.id === value)
  }
  async function recover() {
    const beacon = near('echo')
    assert.ok(beacon)
    send('recover', { target: beacon.id })
    boost()
    await until('reach echo', () => p.self.signal)
    for (let index = 0; index < 3 && find(beacon.id); index++) {
      await until(
        'signal ready',
        () => p.self.signal && (p.self.sync || 0) === index && p.self.energy >= 4,
        8500,
      )
      send('tune', { target: beacon.id, slot: index, value: p.self.signal })
      await until('decode echo', () => !find(beacon.id) || p.self.sync === index + 1, 2500)
    }
    assert.ok(!find(beacon.id))
  }
  async function fight(e) {
    assert.ok(e, 'hostile target must be present')
    send('attack', { target: e.id })
    if (distance(e) > p.self.reach + 8) boost()
    let repaired = 0
    await until(
      'engage ' + e.name,
      () => {
        assert.ok(!p.self.docked, 'pilot was rescued during battle')
        if (!find(e.id)) return true
        if (
          p.self.shield < p.self.maxShield * 0.57 &&
          p.self.energy >= 51 &&
          Date.now() > repaired + 2000
        ) {
          send('repair')
          repaired = Date.now()
        }
        return false
      },
      52000,
    )
  }
  try {
    assert.equal((await brief()).chapter, 0)
    const rock=await belt(p,14)
    send('mine', { target: rock.id })
    boost()
    await until('mine', () => p.self.cargo >= 20)
    send('claim')
    await finish(0)
    // Keep a second batch on board for the market chapter.
    await until('cargo', () => p.self.cargo >= 50)
    await dock()
    await finish(1)
    send('produce', { item: 0, value: 1 })
    const job = (await progress('production', (c) => c.jobs?.[0]?.ready, 20000)).jobs[0]
    send('collect', { ref: job.id })
    await finish(2)
    if (process.argv[2] !== undefined) {
      return await playBranch(process.argv[2], {
        pilot: () => p,
        restore: async () => {
          const { id, token } = p.welcome
          await restart()
          p = await connect('', { token })
          assert.equal(p.welcome.id, id)
        },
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
      })
    }
    await undock()
    send('scan')
    await until('scan', () => all('echo').length === 2)
    await finish(3)
    await recover()
    await finish(4)
    await fight(await findContact(p))
    await finish(5)
    const destination = p.scene.neighbors.find((s) => s.security >= 0.5) || p.scene.neighbors[0]
    await jump(destination.id)
    await finish(6)
    await dock()
    send('sell', { value: 30 })
    await finish(7)
    await undock()
    await fight(await findContact(p))
    const wreck = near('wreck')
    assert.ok(wreck)
    send('salvage', { target: wreck.id })
    boost()
    await until('salvage', () => !find(wreck.id))
    await finish(8)
    await dock()
    assert.ok(p.self.credits >= items.hulls[4].price)
    send('purchase', { item: 4 })
    send('board', { item: 4 })
    await wait(() => p.self.class === 4)
    await finish(9)
    await brief()
    send('contract', { item: 0, ref: Math.floor(p.brief.time / 1200), value: p.scene.sector.id })
    const contract = (await progress('take courier', (c) => c.task.event === 'deliver')).task
    assert.ok(p.brief.offers.some((o) => o.dest === contract.dest))
    await undock()
    await jump(contract.dest)
    await dock()
    send('deliver', { ref: contract.until })
    await finish(10)
    // Persist a hull, new equipment, the ledger and progress in mid-flight.
    for (const [slot, item] of [4, 6].entries()) {
      send('device', { item })
      send('install', { slot, item })
    }
    await progress('fit', (c) => c.installed[4][1] === 6)
    const { id, token } = p.welcome
    await restart()
    p = await connect('', { token })
    assert.equal(p.welcome.id, id)
    assert.equal((await brief()).chapter, 11)
    assert.equal(p.self.class, 4)
    await undock()
    send('scan')
    await until('second survey', () => all('echo').length === 2)
    await recover()
    await recover()
    await finish(11)
    // Counting the first three kills and closing this same rift are
    // successive chapters. Keep the live encounter across the claim.
    const waves = new Set()
    for (let k = 0; k < 3; k++) {
      const target=await findContact(p)
      assert.ok(p.scene.rift)
      waves.add(p.scene.rift.wave)
      await fight(all('raider').sort((a,b)=>b.variant-a.variant)[0] || target)
    }
    await finish(12)
    while (p.scene.rift) {
      const target = near('warden') || all('raider').sort((a, b) => b.variant - a.variant)[0]
      if (!target) {
        await pause(200)
        continue
      }
      const wave = p.scene.rift.wave
      waves.add(wave)
      await fight(target)
      log('wave', wave, target.name, 'shield', p.self.shield, 'hull', p.self.hull)
    }
    assert.deepEqual([...waves], [1, 2, 3])
    await finish(13)
    await dock()
    await finish(14)
    const completed = await brief()
    assert.equal(completed.title, 6)
    assert.equal(completed.history.battles, 1)
    assert.equal(completed.history.losses, 0)
    assert.ok(completed.items[16] > 0 || completed.reserve > 0)
    await restart()
    p = await connect('', { token })
    assert.deepEqual(await brief(), completed)
    log('PASS live campaign and two restarts', completed.history)
  } catch (e) {
    console.error(p.notices.slice(-12), p.scene.sector, p.self)
    throw e
  }
})
