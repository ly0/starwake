import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const flag = (name) => process.argv.includes('--' + name)
const stage = flag('strike') ? 'strike' : flag('cargo') ? 'cargo' : 'ready'
const sustain = flag('sustain') || flag('long')
const friendly = !flag('long')
const which = stage === 'ready' && friendly ? 1 : 0
const seed = await chartworld('silo-' + stage)
const row = (a, id) =>
  a.p.locator('#rows :is([data-select="' + id + '"],[data-entity="' + id + '"])').first()
const selected = (a) => a.read(() => messages.scene.entities.find((e) => e.kind === 'silo'))
const read = async (a) =>
  a.read(() => ({
    loc: messages.scene?.sector?.id,
    notice: messages.notice,
    sensor: messages.self?.reagent,
    command: messages.self?.action,
    silo: messages.scene?.entities.find((e) => e.silo)?.silo,
    brief: document.querySelector('#content')?.innerText.slice(-312),
    hud: document.querySelector('#claim-readout')?.innerText,
    focus: document.querySelector('#subject')?.innerText,
    menu: document.querySelector('#context')?.innerText.slice(0, 110),
    confirm: document.querySelector('#silo-consent')?.innerText?.slice(0, 180),
  }))
const link = async (a, id, first) => {
  await row(a, id).click({ button: 'right' })
  await a.wait(() => document.querySelector('#context [data-context=siloLink]'))
  if (first) await a.snapshot('silo-orders')
  await a.click('#context [data-context=siloLink]')
  await a.wait(() => document.querySelector('#silo-consent')?.open)
}
const claim = '#claim-readout button'
const issue = '#silo-consent [value=issue]'
const aim = async (a) => {
  await a.p.keyboard.press('v')
  await a.p.mouse.move(498, 379)
  await a.p.waitForTimeout(1600)
  await a.snapshot('silo-surface')
  await a.p.mouse.wheel(0, -460)
  await a.p.waitForTimeout(800)
  await a.snapshot('silo-detail')
}
const raid = async (a, e, pilot) => {
  assert.equal(e.silo.shield, 2500)
  const m = await a.read(() => messages.self.reagent)
  assert.equal(!!m?.friendly, friendly)
  assert(m.capable)
  await link(a, e.id, true)
  assert((await a.p.locator(issue).innerText()).includes(friendly ? '5 分钟' : '10 分钟'))
  await a.snapshot('silo-confirm')
  await a.click(issue)
  await a.wait(() => messages.self.reagent?.port && messages.scene.entities.some((e) => e.silo?.beam))
  const run = (await selected(a)).silo.beam
  assert.equal(run.end - run.start, friendly ? 300 : 600)
  await a.wait(() => document.querySelector('canvas[data-operation-signals="1/0"]'))
  console.log('LINK', run.end - run.start)
  await a.snapshot('silo-connected')
  const b = await charter(pilot, friendly ? 0 : 1, 1440, 920)
  await b.wait(() => messages.scene.entities.some((e) => e.silo?.beam))
  await link(b, e.id, false)
  assert.equal(await b.p.locator(issue).count(), 0)
  await b.snapshot('silo-race')
  await b.click('#silo-consent footer [value=cancel]')
  await aim(a)
  if (!sustain) {
    await a.click(claim)
    await a.wait(() => document.querySelector('#silo-consent')?.open)
    await a.snapshot('silo-break')
    await a.click(issue)
    await a.wait(() => messages.self.reagent?.until && !messages.self.reagent.port)
    await b.wait(() => !messages.scene.entities.find((e) => e.silo)?.silo?.beam)
    await a.snapshot('silo-release')
    return
  }
  await a.wait(
    () => messages.scene.entities.some((e) => e.name?.includes('试剂货柜')),
    null,
    (run.end - run.start + 25) * 1000,
  )
  const changed = await selected(a)
  assert(changed.immortal && !changed.silo.beam && changed.silo.open > run.end)
  await b.wait(() => messages.scene.entities.some((e) => e.name?.includes('试剂货柜')))
  await a.snapshot('silo-return')
  console.log('DELIVERED', run.end - run.start, changed.silo.open - run.end)
}
const guns = async (a, e) => {
  assert.equal(e.silo.shield, 30000)
  await link(a, e.id)
  assert.equal(await a.p.locator(issue).count(), 0)
  await a.snapshot('silo-guard')
  await a.click('#silo-consent footer [value=cancel]')
  await a.click('#commands [data-act=attack]')
  await a.p.waitForTimeout(950)
  await a.snapshot('silo-gun-lock')
  await a.wait(() => messages.scene.entities.some((e) => e.silo?.shield < 30000), null, 45000)
  await a.snapshot('silo-armed')
  const after = await selected(a)
  console.log('HIT', after.silo.shield)
}
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, which, 1600, 1000)
    a.p.on('console', (v) => {
      if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(v.text())) errors.push(v.text())
    })
    try {
      const e = await selected(a)
      assert(e?.silo?.open > 0)
      await row(a, e.id).click()
      await a.wait(() => document.querySelector('#claim-readout .sw-handoff'))
      await a.snapshot('silo-selected')
      if (stage === 'strike') await guns(a, e)
      else if (stage === 'cargo') await cargo(a, e)
      else if (flag('take')) await secured(a, e)
      else if (flag('board')) await board(a)
      else if (flag('desk')) await desk(a, e, pilot)
      else await raid(a, e, pilot)
      assert.deepEqual(errors, [])
      console.log('PASS', stage, 'sustain', sustain)
    } catch (err) {
      console.log(await read(a), errors)
      await a.snapshot('silo-fail')
      throw err
    }
  },
  { ...seed, pilotNames: ['云帆', '临川', '北岛'], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function desk(a, e, pilot) {
  const guide = async (face, id) => {
    await row(face, id).click({ button: 'right' })
    await face.click('#context [data-context=siloGuide]')
    await face.wait(() => document.querySelector('.rs-board .rs-detail'))
    await face.p.waitForTimeout(400)
  }
  await guide(a, e.id)
  const page = async () => (await a.peek()).pages.stead
  const checkDesk = async (face, label) => {
    await face.p.waitForTimeout(390)
    await face.snapshot(label)
    const bad = await face.read(() =>
      [
        ...document.querySelectorAll(
          '.rs-board,.rs-sheet,.rs-filter,.rs-detail,.rs-row button,.rs-image,.rs-board .ct-pads,.rs-holds,.rs-brief,.rs-grid,.rs-open,.ct-top,.ct-posthead,.rs-stock',
        ),
      ]
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.clientWidth, n.scrollWidth]),
    )
    assert.deepEqual(bad, [], label)
  }
  await checkDesk(a, 'silo-public')
  const data = await page()
  assert(data.silo?.authorized && data.settings?.secured > 0 && data.settings.surplus > 0)
  assert(data.schedules.length >= 2 && data.raids.length >= 2)
  assert.equal(await a.qFor('yardGather').count(), 1)
  const rows = a.p.locator('.rs-row')
  const n = await rows.count()
  assert(n > 1)
  await a.p.locator('.rs-sheet .btn').filter({ hasText: '开放中' }).click()
  assert.equal(await rows.count(), 1)
  await a.p.locator('.rs-sheet .btn').filter({ hasText: '开放中' }).click()
  await a.input('siloFind', '火星冰蝉无此地')
  await a.p.waitForTimeout(230)
  assert.equal(await rows.count(), 0)
  await a.input('siloFind', '蒲苇坞')
  await a.p.waitForTimeout(230)
  assert.equal(await rows.count(), n)
  await a.input('siloFind', '')
  await a.p.locator('.rs-sheet .btn').filter({ hasText: '管理排期' }).click()
  await a.wait(() => document.querySelector('[data-silo-list=own]'))
  await rows.nth(1).locator('button').click()
  await a.wait((key) => messages.workshop?.pages.stead.current?.id !== key, e.silo.port)
  await checkDesk(a, 'silo-schedules')
  await rows.first().locator('button').click()
  await a.wait((key) => messages.workshop?.pages.stead.current?.id === key, e.silo.port)
  for (const [w, h] of [
    [1280, 800],
    [960, 650],
    [720, 708],
    [375, 812],
    [340, 620],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width: w, height: h })
    await checkDesk(a, 'silo-book-' + w)
  }
  if (flag('map')) await star(a, e)
  await a.close()
  const b = await charter(pilot, 0, 1440, 900)
  await guide(b, e.id)
  const other = (await b.peek()).pages.stead
  assert(
    !other.silo?.authorized &&
      !other.settings?.secured &&
      !other.settings?.surplus &&
      !other.schedules?.length,
  )
  assert.equal(await b.qFor('yardGather').count(), 0)
  await checkDesk(b, 'silo-visitor')
  await b.p.locator('.rs-detail [data-cmd=siloSelect]').first().click()
  await b.wait(
    () =>
      !document.querySelector('#dialog')?.open && document.querySelector('#claim-readout .sw-handoff'),
  )
}

async function star(a, e) {
  await a.click('.rs-sheet [data-go=map]')
  await a.wait(
    () =>
      messages.atlas?.raids?.length > 1 &&
      document.querySelector('.route-controls select')?.value === 'raids',
  )
  await a.wait(() => document.querySelector('.rs-alert [data-nav=silo]'))
  await a.p.waitForTimeout(1600)
  await a.snapshot('silo-map')
  assert((await a.p.locator('.rs-alert').count()) >= 2)
  await a.p.locator('.rs-alert [data-nav=silo]').first().click()
  await a.wait(
    (id) => Number(document.querySelector('.rs-detail')?.dataset?.siloPort) === id,
    e.silo.port,
  )
}
async function cargo(a, e) {
  assert(e.immortal && !e.silo.beam)
  const box = await a.read(() => messages.scene.entities.find((x) => x.name.includes('试剂货柜')))
  assert(box)
  await row(a, box.id).click()
  await a.snapshot('silo-can')
  await a.click('#commands [data-act=salvage]')
  await a.wait(() => document.querySelector('.ls-stack'))
  const entry = async () => a.read(() => messages.survey.recovery.entries.find((x) => x.reagent))
  const before = await entry()
  assert(before.inside && before.items?.length === 1 && before.items[0].count > 1)
  await a.snapshot('silo-shared')
  await a.click('.ls-stack button[data-cmd=set]')
  await a.p.locator('.ls-split input').fill('2')
  await a.p.waitForTimeout(290)
  await a.snapshot('silo-split')
  await a.click('.ls-split [data-cmd=signal]')
  await a.wait(() => messages.survey?.recovery?.entries.some((q) => q.reagent && q.rev === 2))
  const after = await entry()
  assert.equal(before.items[0].count - after.items[0].count, 2)
  await a.snapshot('silo-taken')
}

async function secured(a, e) {
  await row(a, e.id).click({ button: 'right' })
  await a.click('#context [data-context=siloGuide]')
  await a.wait(() => document.querySelector('.rs-holds'))
  assert(await a.qFor('yardGather').isDisabled())
  await a.snapshot('silo-pilot')
  await a.p.locator('.rs-holds .btn').filter({ hasText: '接近吊港本体' }).click()
  await a.wait(
    () => messages.survey?.done === 'yard' || messages.self.speed > 0 || messages.self.action !== 'idle',
  )
  await a.p.waitForTimeout(2200)
  await a.snapshot('silo-inward')
  if (!(await a.p.locator('.rs-sheet').isVisible())) {
    await row(a, e.id).click({ button: 'right' })
    await a.click('#context [data-context=siloGuide]')
  }
  await a.wait(() => document.querySelector('.rs-holds [data-cmd=quote]:not(:disabled)'), null, 95000)
  await a.input('securedUnits', 3)
  const before = (await a.peek()).pages.stead.settings
  await a.p.waitForTimeout(320)
  const q = await a.quote('yardGather')
  assert(!q.blocked && q.key)
  await a.snapshot('silo-seal')
  await a.sign('yardGather')
  await a.wait((count) => messages.workshop.pages.stead.settings.secured === count - 3, before.secured)
  const after = (await a.peek()).pages.stead.settings
  assert.equal(after.surplus, before.surplus)
  await a.snapshot('silo-secured')
}

async function board(a) {
  await a.p.keyboard.press('Shift+y')
  await a.wait(() => document.querySelector('.op-center .op-silos'))
  for (const [w, h] of [
    [1600, 1000],
    [1024, 768],
    [733, 730],
    [390, 844],
    [340, 703],
  ]) {
    await a.p.setViewportSize({ width: w, height: h })
    await a.p.waitForTimeout(330)
    await a.snapshot('office-' + w)
    assert(
      await a.read(() => {
        const e = document.querySelector('.op-silos')
        const b = e.getBoundingClientRect()
        return (
          b.width > 1 && b.right <= innerWidth + 2 && b.left >= 0 && e.scrollWidth <= e.clientWidth + 2
        )
      }),
      'unreachable link ' + w,
    )
  }
  await a.click('.op-center .op-silos')
  await a.wait(() => document.querySelector('.rs-row'))
  await a.snapshot('silo-list')
  await a.p.locator('.rs-grid button').first().click()
  await a.wait(() => document.querySelector('.rs-holds'))
  await a.snapshot('office-selection')
}
