import assert from 'node:assert/strict'

// A real receiver can only measure a fleet after its pilots choose to
// rendezvous in the open. The masked and unmasked frames must both occur.
export async function gatherAtReceiver({ p, wait }, clients, snap, system = 0) {
  const count = clients.length
  await p.evaluate(() => {
    window.receiverFlashes = new Map()
    window.testOnSnapshot = (s) => {
      for (const flash of s.flashes || []) receiverFlashes.set(flash.frame,flash)
    }
  })
  for (const seat of clients) seat.send('jump', { value: system })
  await wait(n => messages.scene.local?.length === n + 1, count, 35000)
  const scene = await p.evaluate(() => messages.scene)
  assert.equal(Object.keys(scene.reception || {}).length, 0)
  assert.equal(scene.entities.filter(e => e.kind === 'player').length, 1)
  assert.equal(new Set(scene.local.map(e=>e.id)).size, count+1)
  for (const member of scene.local) assert.deepEqual(Object.keys(member).sort(), ['id','name'])
  const signals = await p.evaluate(() => [...receiverFlashes.values()])
  for (const flash of signals) assert.deepEqual(Object.keys(flash).sort(), ['at','count','frame'])
  assert.equal(signals.reduce((total,q)=>total+q.count,0), count)
  await snap('flash', 190)
  const deadline = Date.now()+7000
  while (clients.some(q => q.scene.sector.id!==system || q.scene.local?.length!==count+1)) {
    if (Date.now()>deadline) throw Error('Delayed receiving dictionary')
    await p.waitForTimeout(35)
  }
  for (const q of clients) {
    assert.deepEqual(Object.keys(q.scene.reception), [q.self.id])
    assert.ok(q.scene.reception[q.self.id]>0)
    const ships = q.scene.entities.filter(e=>e.kind==='player')
    assert.equal(ships.length,2)
    assert.ok(ships.some(e=>e.id===q.self.id))
    assert.deepEqual(q.scene.local,scene.local)
  }
  for (const seat of clients) {
    const hub = seat.scene.entities.find(e=>e.kind==='gate')
    seat.send('revealAtGate',{
      target:hub.id,
      ref:seat.scene.frame,
      origin:system+1,
      item:seat.scene.sector.orbit,
    })
  }
  await wait(n=>messages.scene.entities.filter(e=>e.kind==='player').length===n+1, count)
  console.log('PASS anonymous reception, self-only transponders, simultaneous release',count)
}
