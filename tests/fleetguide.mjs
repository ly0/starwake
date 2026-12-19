import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey } from '../web/watchplan.js'
import { deskKey } from '../web/watchlayout.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { shipModel } from '../web/shipkeys.js'
const ids = ['u0000000000000091', 'u0000000000000092']
const titan = catalog.hulls.findIndex((h) => h.code === 'XT-74')
const model = shipModel(titan)
const eq = (a, b) => assert(Math.abs(a - b) < 0.001, JSON.stringify({ a, b }))
await game(
  async (pilot, errors, companion) => {
    await companion(1)
    const { p, click, wait, snapshot } = await pilot(1512, 935, 0)
    const at = (q) => p.locator(q).first()
    const seen = (q) => at(q).isVisible()
    const key = (k) => p.keyboard.press(k)
    const row = '#rows [data-select="' + ids[1] + '"]'
    const enter = async () => {
      await click('#overview-add')
      await click('#overview-menu [data-window-op=identify]')
      await wait(() => document.querySelector('#fleet-guide[open] canvas[data-loaded]'))
    }
    const action = (key) => click('#fleet-guide [data-identify="' + key + '"]')
    const find = (t) => at('#fleet-guide input[type=search]').fill(t)
    const item = (n) => '#fleet-guide [data-idmodel="' + n + '"]'
    const diagram = async (a, b) => {
      await wait((k) => document.querySelector('#fleet-guide canvas')?.dataset.loaded === k, [a, b].join(','))
      return p.evaluate(() => {
        const canvas = document.querySelector('#fleet-guide canvas')
        const values = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        let bright = 0
        for (let i = 0; i < values.length; i += 4) if (values[i + 1] > 123) bright++
        return { ...canvas.dataset, span: canvas.dataset.span.split(',').map(Number), bright }
      })
    }
    await at(row + ' > i[data-model="0"] .hull-symbol').hover()
    await wait(() => !document.querySelector('#fleet-hint').hidden)
    assert((await at('#fleet-hint').innerText()).includes('巡光者'))
    await snapshot('01-card')
    await click(row)
    assert(!(await seen('#fleet-hint')))
    const before = await p.evaluate(([a, b]) => [localStorage[a], localStorage[b]], [holdKey, deskKey])
    await enter()
    assert.equal(await p.locator('#fleet-guide [data-rolemark]').count(), 28)
    assert.equal(await p.locator('#fleet-guide [data-idmodel]').count(), 233)
    const paired = await diagram(0, 0)
    eq(paired.span[0], paired.span[1])
    assert(paired.bright > 400)
    await action('near')
    assert(await seen(item(0)))
    assert(!(await seen(item(model))))
    await action('all')
    await find('XT-74')
    assert.equal(await p.locator('#fleet-guide [data-idmodel]').count(), 1)
    await click(item(model))
    const side = await diagram(model, 0)
    eq(side.span[0] / side.span[1], catalog.hulls[titan].length / catalog.hulls[0].length)
    assert.equal(await p.locator('#fleet-guide .fi-grade-1').count(), 1)
    assert.equal(await p.locator('#fleet-guide .fi-grade-2').count(), 1)
    assert((await at('.fi-picture a').getAttribute('href')).includes('#XT-74/'))
    await p.waitForFunction(() => document.querySelector('.fi-picture img').naturalWidth > 0)
    await snapshot('02-titan')
    await action('pin')
    await find('')
    await click('[data-rolemark=carrier]')
    assert.equal(await p.locator('#fleet-guide [data-idmodel]').count(), 8)
    const carrier = shipModel(catalog.hulls.findIndex((h) => h.family === '航空母舰'))
    await click(item(carrier))
    await action('top')
    const top = await diagram(carrier, model)
    assert.equal(top.view, 'top')
    await snapshot('03-carrier')
    await action('npc')
    await click(item(7618))
    const npc = await diagram(7618, model)
    assert(npc.bright > 400)
    assert(!(await seen('.fi-picture a')))
    assert.equal(await p.locator('#fleet-guide [data-idmodel]').count(), 18)
    await action('fit')
    assert.equal((await diagram(7618, model)).scale, 'separate')
    await snapshot('04-npc')
    await action('pilot')
    await find('太空舱')
    await click(item(214))
    await action('match')
    const pod = await diagram(214, model)
    assert(pod.span[0] < 1)
    eq(pod.span[1] / catalog.hulls[titan].length, pod.span[0] / 4)
    await action('fit')
    assert((await diagram(214, model)).span[0] > 15)
    await action('reset')
    await diagram(214, 0)
    await action('own')
    await diagram(0, 0)
    await find('does not match')
    assert(await seen('.fi-choices [data-identify=clear]'))
    await action('clear')
    await click('#identify-tip')
    await key('Escape')
    assert(!(await seen('#fleet-guide')))
    assert.deepEqual(
      await p.evaluate(([a, b]) => [localStorage[a], localStorage[b]], [holdKey, deskKey]),
      before,
    )
    await at(row + ' > i').hover()
    await p.waitForTimeout(530)
    assert(!(await seen('#fleet-hint')))
    await key('Alt+o')
    await click('#watch-editor [data-edit=identify]')
    assert(await seen('#fleet-guide'))
    await key('Escape')
    assert(await seen('#watch-editor'))
    await click('#watch-editor [data-pattern="5"]')
    await click('#watch-editor [data-edit=commit]')
    await wait(() => document.querySelector('#rows [data-reading=family]'))
    assert.equal(await at(row + ' [data-reading=family]').innerText(), '护卫舰')
    assert.equal(await at(row + ' [data-reading=model]').innerText(), '巡光者')
    assert.equal(await at(row + ' [data-reading=length]').innerText(), String(catalog.hulls[0].length))
    await snapshot('05-overview')
    await enter()
    await action('all')
    await click(item(model))
    await diagram(model, 0)
    const problems = []
    for (const [w, h] of [
      [1920, 1080],
      [1060, 664],
      [900, 540],
      [806, 540],
      [805, 530],
      [568, 320],
      [400, 760],
      [375, 812],
      [320, 568],
    ]) {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(160)
      const issues = await p.evaluate(() => {
        const result = []
        const root = document.getElementById('fleet-guide')
        for (const box of [
          root,
          ...root.querySelectorAll(
            '.fi-command,.fi-desk,.fi-scroll,.fi-reading,.fi-compare,.fi-docks,.fi-sizebar,footer',
          ),
        ])
          if (box.scrollWidth > box.clientWidth + 2)
            result.push([box.className, box.scrollWidth, box.clientWidth])
        for (const b of root.querySelectorAll('button:not([data-idmodel],[data-rolemark]),input')) {
          const r = b.getBoundingClientRect()
          if (r.width && (r.right > innerWidth || r.left < 0 || r.width < 20))
            result.push([b.dataset.identify || b.id, r.width, r.x])
        }
        return result
      })
      if (issues.length) problems.push([w, h, issues])
      if (issues.length || w === 900 || w === 375) await snapshot('06-' + w)
    }
    console.log('Profile spans', JSON.stringify({ side, top, pod }), 'layout', JSON.stringify(problems))
    assert.deepEqual(problems, [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS contact hints, full/local catalog, classes, docking, nested modals, physical scales, telemetry and layouts',
    )
  },
  { states: [{}, { X: 4 }], pilotIds: ids },
)
