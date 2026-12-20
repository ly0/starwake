import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { check, observe } from './systempilot.mjs'

const seedFor = async (what) => {
  const s = await chartworld('campaign-' + what)
  return { ...s, pilotNames: ['云帆', '临川', '北岛'], serverBinary: process.env.SW_SYSTEM_SERVER }
}
const deck = async (a) => {
  await a.open('guild')
  await a.tab('campaign')
  await a.wait(() => document.querySelector('.wc-main'))
}
const get = (a) =>
  a.read(() => messages.scene.entities.find((e) => e.kind === 'signalNode' || e.variant === 5129))
const ready = async (a, label) => {
  const e = await get(a)
  await a.click('[data-do=warAim]')
  await a.wait(() => document.querySelector('#claim-readout:not([hidden])'))
  await a.wait((id) => document.querySelector('#locks [data-contact="' + id + '"] [data-unlock]'), e.id)
  await a.click('#claim-readout button')
  await a.wait(() => document.querySelector('.ss-top') && messages.systemReadings)
  if ((await a.read(() => messages.systemReadings.target)) !== e.id) await a.pick('aimSystem', e.id)
  await a.wait(() => document.querySelector('.ss-control [data-cmd=fire]:enabled'))
  await check(a, label + '-prepare')
  await a.hit('fire', '校准并' + label)
  await a.wait(() => document.querySelector('#dialog [data-do=yes]'))
  await a.snapshot(label + '-cost')
  await a.click('#dialog [data-do=yes]')
  await a.wait(() => messages.self?.systems?.runs?.some((r) => r.id === 8112 && r.delay && !r.tuned))
  await check(a, label + '-warmup')
  await a.close()
  await observe(a, 'mandate', label + '-space', 1100)
}
const localRow = (a, id) =>
  a.p.locator('#rows :is([data-select="' + id + '"],[data-entity="' + id + '"])').first()
const resize = async (a, name, w, h) => {
  await a.p.setViewportSize({ width: w, height: h })
  await a.p.waitForTimeout(340)
  await a.snapshot(name + '-' + w)
  const bad = await a.read(() =>
    [
      ...document.querySelectorAll(
        '.wc,.wc-hero,.wc-stage,.wc-line,.wc-top,.wc-page,.wc-main,.wc-node,.wc-node > div,.wc-constellation,.wc-counter,.wc-tape,.wc-foot,.wc-status',
      ),
    ]
      .filter((d) => d.clientWidth && d.clientWidth + 3 < d.scrollWidth)
      .map((d) => [d.className, d.clientWidth, d.scrollWidth]),
  )
  assert.deepEqual(bad, [], name + ' ' + w)
}
const nodeBoard = async (a, e) => {
  await a.p.locator('.wc-hit').first().click()
  assert((await a.p.locator('.wc-node').count()) < 4)
  await a.click('.wc-switch .btn')
  assert.equal(await a.p.locator('.wc-node').count(), 4)
  await a.p.locator('.wc-node [data-go=map]').first().click()
  await a.wait(
    () =>
      messages.atlas?.campaigns?.length === 3 &&
      document.querySelector('.route-controls select')?.value === 'sovereignty',
  )
  await a.wait(() => document.querySelector('#planner [data-nav=campaign]'))
  await a.p.waitForTimeout(1450)
  await a.snapshot('galaxy')
  await a.click('#planner [data-nav=campaign]')
  await a.wait(() => document.querySelector('.wc-counter'))
  assert.equal(await a.p.locator('.wc-node').count(), 1)
  await a.click('.wc-switch .btn')
  await resize(a, 'map', 1024, 768)
  await resize(a, 'map', 844, 390)
  await resize(a, 'map', 390, 844)
  await a.click('.wc-expand')
  await resize(a, 'chart', 390, 844)
  await resize(a, 'chart', 340, 810)
  await resize(a, 'map', 1600, 1000)
  await a.close()
  const row = localRow(a, e.id)
  await row.click({ button: 'right' })
  await a.wait(() => document.querySelector('#context [data-context=battle]'))
  await a.snapshot('orders')
  await a.click('#context [data-context=battle]')
  await a.wait(() => document.querySelector('.wc-counter'))
  await a.close()
  await row.click()
  await a.p.keyboard.press('v')
  await a.p.mouse.move(406, 413)
  await a.p.waitForTimeout(1700)
  await a.snapshot('close-array')
  await a.p.mouse.wheel(0, -412)
  await a.p.waitForTimeout(720)
  await a.snapshot('array')
  await deck(a)
}
const owner = async (a, e, pilot) => {
  await a.close()
  await localRow(a, e.id).click({ button: 'right' })
  await a.click('#context [data-context=commandHub]')
  await a.wait(() => document.querySelector('.wc-status'))
  await a.stable('control')
  await a.hit('postTab', '管理')
  for (const key of ['yardScuttle', 'yardRecall']) {
    const invoice = await a.quote(key)
    assert(!invoice.blocked && invoice.key, key + ' ' + invoice.blocked)
    await a.snapshot(key)
    await a.sign(key)
    await a.p.waitForTimeout(500)
    await a.snapshot(key + '-signed')
    const d = (await a.peek()).pages.stead.list.find((p) => p.item === 5129)
    assert.equal(!!d.scuttle, key === 'yardScuttle')
  }
  await a.close()
  const b = await charter(pilot, 1, 1440, 900)
  await deck(b)
  await b.snapshot('intruder')
  await ready(b, '进攻')
  await a.wait(() => messages.scene.entities.some((e) => e.chain?.tuning))
  await a.snapshot('intrusion')
}
const fly = async (a, e, pilot) => {
  const c = await charter(pilot, 2, 1440, 900)
  const hop = '#rows [data-hop="signal-' + e.chain.war.node + '"]'
  await c.p.locator(hop).click({ button: 'right' })
  await c.wait(() => document.querySelector('#context [data-flyto=battle]'))
  await c.snapshot('node-menu')
  await c.click('#context [data-flyto=battle]')
  await c.wait(() => document.querySelector('.wc-counter'))
  assert.equal(await c.p.locator('.wc-node.here').count(), 0)
  await c.close()
  await c.p.locator(hop).click({ button: 'right' })
  await c.click('#context [data-flyto=warp10]')
  await c.wait(() => messages.self.action === 'spool')
  await c.snapshot('transit')
  await c.wait((id) => messages.scene?.entities?.some((q) => q.id === id && q.chain?.war), e.id, 68000)
  await c.p.waitForTimeout(1150)
  await c.snapshot('arrived')
  await deck(c)
  await c.wait(() => document.querySelector('.wc-node.here'))
  await c.snapshot('station')
  await a.click('.wc-node [data-do=warHop]')
  await a.wait(() => messages.self.action === 'spool')
  await a.wait(
    (id) =>
      messages.scene?.entities?.some((q) => q.id !== id && q.kind === 'signalNode' && q.chain?.war),
    e.id,
    68000,
  )
  await a.snapshot('direct')
  console.log('PASS tracking from a third pilot, arrival via overview and via campaign')
}

const hopping = process.argv.includes('--hop')
const sustained = process.argv.includes('--sustain')
const modes = process.argv.includes('--end')
  ? ['end']
  : process.argv.includes('--hub')
    ? ['hub']
    : process.argv.includes('--nodes') || sustained || hopping
      ? ['nodes']
      : ['nodes', 'hub', 'end']
for (const mode of modes)
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1600, 1000)
      a.p.on('console', (entry) => {
        if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(entry.text()))
          errors.push(entry.text())
      })
      let active = a
      try {
        if (mode === 'end') {
          await deck(a)
          await a.wait(() => document.querySelector('.wc-bulletin'), null, 30000)
          await a.click('.wc-bulletin')
          await a.wait(() => document.querySelector('.wc-moments'))
          assert.match(await a.p.locator('.wc-record .wc-main').innerText(), /守住指挥网络/)
          assert.match(await a.p.locator('.wc-record .wc-main').innerText(), /守方控制 100%/)
          await resize(a, 'verdict', 1600, 1000)
          await resize(a, 'verdict', 390, 844)
          await a.click('.wc-bulletin')
          await a.wait(() => document.querySelector('.wc-stage .wc-signal'))
          assert.equal(await a.p.locator('.wc-node').count(), 0)
          assert.deepEqual(errors, [])
          console.log('PASS end, feed replacement, protected window and battle resolution report')
          return
        }
        await a.wait(() => messages.scene?.entities?.some((e) => e.chain?.war))
        const e = await get(a)
        console.log('system', e.id, e.chain?.war)
        await deck(a)
        await a.snapshot(mode + '-map')
        if (mode === 'nodes') {
          assert.equal(await a.p.locator('.wc-node').count(), 4)
          if (hopping) await fly(a, e, pilot)
          else {
            if (!sustained) await nodeBoard(a, e)
            await ready(a, '防守')
          }
          if (sustained) {
            const b = (active = await charter(pilot, 1, 1440, 900))
            await deck(b)
            await ready(b, '进攻')
            active = a
            await a.wait(() => messages.scene.fields?.filter((x) => x.kind === 'mandate').length === 2)
            await a.snapshot('dual')
            console.log('Two pilots on station')
            await deck(a)
            await a.snapshot('coordinating')
            await a.wait(() => messages.scene.entities.some((e) => e.chain?.war?.guard), null, 170000)
            await a.wait(() => messages.scene.entities.some((e) => e.chain?.factions === 2), null, 75000)
            const n = (await get(a)).chain.war.bias
            await a.p.waitForTimeout(1600)
            assert.equal((await get(a)).chain.war.bias, n)
            console.log('Freeze at', n)
            await a.snapshot('opposed')
            await b.snapshot('opposed-field')
            await b.click('#locks [data-contact="' + e.id + '"] [data-unlock]')
            await a.wait(
              (n) =>
                messages.scene.entities.some(
                  (e) => e.chain?.war?.guard && !e.chain?.war?.attack && e.chain.war.bias < n,
                ),
              n,
            )
            await a.p.waitForTimeout(1900)
            await a.snapshot('recapture')
            console.log('Waiting for node completion')
            await a.wait((id) => !messages.scene.entities.some((e) => e.id === id), e.id, 320000)
            await a.wait(() => document.querySelector('.wc-counter em')?.textContent === '60%')
            await a.snapshot('replacement')
            assert.equal(await a.p.locator('.wc-node.here').count(), 0)
            console.log(
              'PASS real 120 second calibration, contest, ejection, resolution and system update',
            )
          }
        } else await owner(a, e, pilot)
        assert.deepEqual(errors, [])
        console.log('PASS', mode)
      } catch (err) {
        console.error(
          'campaign',
          mode,
          await active.read(() => ({
            loc: messages.scene?.sector?.id,
            notice: messages.notice,
            node: messages.scene?.nodes?.length,
            brief: document.querySelector('#content')?.innerText.slice(-390),
            hud: document.querySelector('#claim-readout')?.innerText,
            aiming: messages.systemReadings?.target,
            focus: document.querySelector('#subject')?.innerText,
            dialog: document.querySelector('#dialog')?.open,
          })),
          errors.slice(-3),
        )
        await active.snapshot(mode + '-failure')
        throw err
      }
    },
    await seedFor(mode),
  )
