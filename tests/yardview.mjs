import assert from 'node:assert/strict'
import { game } from './harness.mjs'

async function inspection(pilot, flat = false) {
  const { p, wait, click, snapshot, dock } = await pilot(1720, 980)
  p.on('pageerror', (e) => console.error(e.stack?.slice(0, 450)))
  const get = (q) => p.locator('.yardview ' + q)
  const key = (k) => p.keyboard.press(k)
  const read = (k) => click('.yardview [data-read="' + k + '"]')
  const check = async (tag, site) => {
    await wait(
      ([site, mode]) => {
        const dialog = document.querySelector('.yardview[open]')
        return (
          dialog?.dataset.site === site &&
          dialog.querySelector('.yard-size')?.textContent &&
          dialog.querySelector('canvas')?.dataset.mode === mode
        )
      },
      [site, flat ? 'plate' : 'model'],
    )
    await p.mouse.move(1, 3)
    await p.waitForTimeout(270)
    const size = await get('canvas').evaluate((e) => [
      Number(e.dataset.span),
      Number(e.dataset.meters),
      e.clientWidth,
      e.clientHeight,
    ])
    assert.equal(size[1], 164)
    assert.ok(size[0] > 1 && size[2] > 180 && size[3] > 120)
    const w = await get('.yard-size').textContent()
    const title = await get('h2').textContent()
    console.log(
      tag,
      title,
      w,
      size.map((a) => a.toFixed(1)),
    )
    const clips = await p.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '.yardview,.yardview header,.yard-side,.yard-tools,.yard-record,.yard-neighbours',
        ),
      )
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
    )
    assert.deepEqual(clips, [])
    if (tag) await snapshot('caliper-' + tag)
    return w
  }
  const select = (system, way) =>
    click('.yard-neighbours [data-system="' + system + '"][data-way="' + way + '"]')
  await key('.')
  await click('.sky-filter [data-changes*="ports"]')
  await click('.orbital-row[data-way="0"]')
  await p.waitForTimeout(380)
  if (!flat) await snapshot('caliper-chart')
  await click('[data-yard]')
  const width = await check(flat ? 'fallback' : 'dawn', 'port0')
  if (flat) {
    assert.ok(await get('[data-read=spin]').isDisabled())
    await select(0, 35)
    await check('plate35', 'gate0')
    await key('Escape')
    return
  }
  const cam = get('canvas')
  const spin = async () => Number(await cam.getAttribute('data-yaw'))
  const start = await spin()
  assert.match(await get('[data-way="34"]').innerText(), /11.55 AU/)
  assert.match(await get('[data-way="18"]').innerText(), /179,311 km/)
  await read('spin')
  await p.waitForTimeout(500)
  assert.notEqual(await spin(), start)
  await read('front')
  await read('plan')
  assert.notEqual(await check('plan', 'port0'), width)
  await read('end')
  await key('ArrowRight')
  await read('minus')
  await read('guides')
  await read('reset')
  await read('guides')
  assert.equal(await check(null, 'port0'), width)
  assert.equal(await spin(), start)
  await select(0, 34)
  await check('gate', 'gate0')
  assert.match(await get('.yard-pair').innerText(), /0\.894\d+ 光年/)
  await select(16, 28)
  await check('receiving', 'gate0')
  assert.match(await get('[data-way="0"]').innerText(), /31.94 AU/)
  await select(16, 0)
  await check('estuary', 'port5')
  await read('back')
  await check(null, 'gate0')
  await read('map')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '28')
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  await click('[data-yard]')
  await check(null, 'gate0')
  await select(0, 34)
  await select(0, 35)
  await check('deep', 'gate0')
  assert.match(await get('.yard-record').innerText(), /21.26 AU/)
  await select(0, 6)
  await check('dome', 'port13')
  await select(0, 5)
  await check('sun', 'port7')
  await select(0, 20)
  await check('ice', 'port17')
  await select(0, 12)
  await check('bridge', 'port16')
  await p.mouse.move(635, 355)
  await p.mouse.down()
  await p.mouse.move(580, 270, { steps: 8 })
  await p.mouse.up()
  await p.mouse.wheel(0, -285)
  await p.waitForTimeout(230)
  await read('plus')
  await check('bridge-detail', 'port16')
  await read('reset')
  for (const [w, h] of [
    [1210, 723],
    [994, 560],
    [736, 390],
    [590, 357],
    [425, 888],
    [320, 650],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await check('narrow' + w, 'port16')
  }
  await p.setViewportSize({ width: 1720, height: 980 })
  await key('Escape')
  await wait(
    () =>
      !document.querySelector('.yardview') &&
      document.querySelector('.orbital-row.chosen')?.dataset.way === '28',
  )
  await key('Escape')
  await dock()
  await p.waitForTimeout(540)
  await snapshot('caliper-service')
  await click('#services [data-act=inspectPort]')
  await check(null, 'port0')
  await select(0, 34)
  await read('map')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '34')
  assert.ok(await p.evaluate(() => messages.self.docked && messages.scene.sector.id === 0))
  await p.close()
}
if (!process.env.SW_SKIP_WEBGL) await game((pilot) => inspection(pilot))
if (!process.env.SW_SKIP_PLAN)
  await game((pilot) => inspection(pilot, true), {
    gpu: false,
    prepare: async (p) =>
      p.addInitScript(() => {
        const create = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (type === 'webgl2' && !this.isConnected) return null
          return create.call(this, type, ...args)
        }
      }),
  })
console.log('PASS structure inspection, scale, gate links, chart, dock and fallback')
