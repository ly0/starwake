// Run an actual single 5-minute commitment. Neither pilot modifies time,
// ship state, the WebGL renderer or WebSocket traffic during this test.
import assert from 'node:assert/strict'
import { charter } from './chartpilot.mjs'
import { scene, show, mount } from './systempilot.mjs'

const once = process.argv.includes('--quick')
const triage = process.argv.includes('--triage')
const production = process.argv.includes('--industry')
assert(!(production && triage))
const mode = production ? 'core' : triage ? 'triage' : 'fortify'
const name = production ? '工业' : triage ? '分诊' : '会战'
const command = production ? 7627 : triage ? 7621 : 7619
const key = production ? 'kilns' : triage ? 'projectors' : 'radiators'
const watch = async (face, subject) => {
  await face.p
    .locator('#rows [data-select="' + subject + '"]')
    .first()
    .click()
  await face.p.keyboard.press('v')
  await face.wait(k => document.querySelector('#world').dataset[k]?.startsWith('inspect/'), key)
}
const see = async (face, view, percent, timeout = 14200) =>
  face.wait(
    ([x, n, k]) => document.getElementById('world').dataset[k] === x + '/' + n,
    [view === 'observer' ? 'pilot' : view, percent, view === 'observer' ? 'radiators' : key],
    timeout,
  )
const sample = async (face) =>
  face.p.evaluate(([k, id]) => ({
    wing: document.getElementById('world').dataset[k],
    next: messages.self.systems?.runs?.find((r) => r.id === id)?.left,
    me: messages.self.class,
    ship: messages.self.systems?.hull,
    motion: document.getElementById('motion').textContent,
    public: document.querySelector('#subject .capital-mode')?.textContent,
    note: document.querySelector('#subject')?.title,
    fields: messages.scene.fields?.map((f) => [f.kind, Object.keys(f)]),
  }),[key, command])
const startSampling = async (face) =>
  face.p.evaluate(k => {
    window.strokes = []
    const el = document.getElementById('world')
    window.strokeSampler = new MutationObserver(() => {
      const x = el.dataset[k]
      if (x && x !== window.strokes.at(-1)?.[0]) window.strokes.push([x, performance.now()])
    })
    window.strokeSampler.observe(el, { attributes: true, attributeFilter: ['data-'+k] })
  }, key)
const path = async (face, view, open) => {
  const samples = await face.read(() => {
    window.strokeSampler.disconnect()
    return window.strokes
  })
  const percentages = samples.map(([k]) => {
    assert(k.startsWith(view + '/'))
    return Number(k.split('/')[1])
  })
  assert(percentages.length >= 6, JSON.stringify(percentages))
  for (let i = 1; i < percentages.length; i++)
    assert(
      open ? percentages[i] > percentages[i - 1] : percentages[i] < percentages[i - 1],
      JSON.stringify(percentages),
    )
  const seconds = (samples.at(-1)[1] - samples[0][1]) / 1000
  assert(seconds > 2.9 && seconds < 6.5, JSON.stringify(samples))
  console.log(view, open ? 'extend' : 'stow', percentages.join(' '), seconds.toFixed(2), 's')
}
await scene(production ? 'kilns' : triage ? 'aid' : 'lance', async (a, seed, pilot) => {
  let observer = await charter(pilot, 1, 1520, 936)
  const [id] = seed.pilotIds
  try {
    await see(a, 'pilot', 0)
    await see(observer, 'observer', 0)
    await watch(observer, id)
    await see(observer, 'inspect', 0)
    await observer.snapshot('observer-closed')
    await show(a)
    await mount(a, production || triage ? 0 : 1)
    const launch = a.cmd('fire').filter({ hasText: '启动一轮' }).first()
    await launch.click()
    await Promise.all([startSampling(a), startSampling(observer)])
    const begin = Date.now()
    await a.click('#dialog [data-do=yes]')
    await a.wait(id => messages.self.systems?.runs?.some((r) => r.id === id && r.left && !r.cold),command)
    await a.close()
    await observer.wait(([id, mode]) => messages.scene.fields?.some((f) => f.kind === mode && f.ship === id), [id,mode])
    console.log('start', await sample(a), await sample(observer))
    await Promise.all([see(a, 'pilot', 100), see(observer, 'inspect', 100)])
    for (const [face, role] of [
      [a, 'pilot'],
      [observer, 'inspect'],
    ])
      await path(face, role, true)
    const own = await sample(a),
      other = await sample(observer)
    assert.match(own.motion, new RegExp('^'+name+' 4:5[0-9]$'))
    assert(own.next > 1410 && own.next < 1500)
    assert.equal(other.public, name)
    assert(other.note.includes('推进锁定') && other.note.includes('滑行'))
    assert.equal(other.next, undefined)
    for (const [kind, info] of other.fields)
      if (kind === mode) assert.deepEqual(info.sort(), ['kind', 'ship'])
    assert.equal(await observer.read(() => messages.self.sensors?.tracks?.length || 0), 0)
    await Promise.all([a.snapshot('pilot-open'), observer.snapshot('observer-open')])
    await observer.p.keyboard.press('v')
    await see(observer, 'observer', 0)
    await observer.p.keyboard.press('v')
    await see(observer, 'inspect', 100)
    // A newly connected observer sees a steady deployed ship without
    // replaying the activation, even when the pilot changes camera.
    await observer.p.close()
    observer = await charter(pilot, 1, 1472, 884)
    await see(observer, 'observer', 0)
    await watch(observer, id)
    await see(observer, 'inspect', 100, 3000)
    await observer.snapshot('joined-open')
    await observer.wait(x => document.querySelector('#subject .capital-mode')?.textContent === x,name)
    await a.p
      .locator('#rows [data-select="' + seed.pilotIds[1] + '"]')
      .first()
      .click()
    await a.p.keyboard.press('q')
    await a.p.waitForTimeout(650)
    assert.equal(await a.read(() => messages.self.speed), 0)
    await a.snapshot('hold')
    if (once) return
    console.log('waiting on real sector clock', await sample(a))
    await a.wait(
      id => messages.self.systems?.runs?.some((r) => r.id === id && r.left > 0 && r.left <= 68),
      command,
      328000,
    )
    await Promise.all([startSampling(a), startSampling(observer)])
    await a.snapshot('last-seconds')
    await a.wait(
      id => !messages.self.systems?.runs?.some((r) => r.id === id && r.left && !r.cold),
      command,
      24000,
    )
    const elapsed = (Date.now() - begin) / 1000
    await Promise.all([see(a, 'pilot', 0), see(observer, 'inspect', 0)])
    for (const [face, role] of [
      [a, 'pilot'],
      [observer, 'inspect'],
    ])
      await path(face, role, false)
    const end = await sample(observer)
    assert.equal(end.public, undefined)
    assert.equal((await sample(a)).next, undefined)
    assert(!(await sample(a)).motion.includes(name))
    await Promise.all([a.snapshot('released'), observer.snapshot('observer-released')])
    assert(elapsed >= 297 && elapsed < 333, elapsed)
    console.log('PASS real clock', elapsed, 's. Both rigs retracted. No remote lock or private data.')
  } catch (err) {
    console.log('pilot', await sample(a))
    if (!observer.p.isClosed()) console.log('observer', await sample(observer))
    throw err
  }
})
