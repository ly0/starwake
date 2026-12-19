import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { fieldAt, framing, lens } from '../web/parallax.js'

await game(async (pilot) => {
  const { p, click, wait, snapshot, close, open } = await pilot(1640, 980)
  const key = (k) => p.keyboard.press(k)
  const root = p.locator('#observatory')
  const read = () => root.locator('.ob-right').innerText()
  const at = (place, q) =>
    wait(
      ([a, b]) => {
        const d = document.querySelector('#observatory')
        return (
          d.open &&
          d.dataset.way === String(a) &&
          d.dataset.object === b &&
          d.querySelector('canvas').width > 300
        )
      },
      [place, q],
    )
  const snap = async (name) => {
    await p.mouse.move(5, 2)
    await p.waitForTimeout(710)
    await snapshot('glass-' + name)
  }
  const select = (q) => click('.ob-specimens [data-object="' + q + '"]')
  const op = (k) => click('[data-opt="' + k + '"]')
  const from = (i) => p.selectOption('.ob-origin select', String(i))
  const checkLayout = async () => {
    const broken = await root.evaluate((e) =>
      [
        ...e.querySelectorAll(
          '.ob-tools,.ob-head,.ob-id,.ob-data,.ob-right,.ob-index,.ob-left,.ob-target,.ob-actions,.ob-view',
        ),
      ]
        .filter((k) => k.clientWidth && k.scrollWidth > k.clientWidth + 2)
        .map((k) => k.className),
    )
    assert.deepEqual(broken, [])
  }
  const initial = await p.evaluate(() => messages.scene.sector.id)
  assert.equal(initial, 0)
  await key('/')
  await at(0, 'b7')
  assert.match(await read(), /37,765 km/)
  assert.match(await read(), /17.25°/)
  assert.match(await read(), /3.2 %/)
  await checkLayout()
  await snap('home')
  await key('h')
  await wait(
    () => document.querySelector('[data-opt=mark]').getAttribute('aria-pressed') === 'false',
  )
  await key('h')
  await op('wide')
  await snap('wide')
  await select('sun')
  await snap('sun')
  await select('b18')
  await snap('moon')
  await select('w18')
  assert.match(await read(), /完全遮挡/)
  assert.match(await read(), /179,311 km/)
  await snap('block')
  await op('visit')
  await at(18, 'w0')
  assert.match(await read(), /完全遮挡/)
  await snap('back')
  await op('origin')
  await at(0, 'b7')
  await select('b10')
  await op('pin')
  await select('w34')
  await at(0, 'w34')
  assert.match(await read(), /15.15″/)
  assert.match(await read(), /201,128 km/)
  await snap('pair')
  await op('pin')
  await snap('gate')
  await key('h')
  await wait(
    () => document.querySelector('[data-opt=mark]').getAttribute('aria-pressed') === 'false',
  )
  await p.waitForTimeout(200)
  // The actual GPU colour image should contain the limb at the predicted
  // position even at 7680x. No access to the application's renderer.
  const plane = p.locator('.ob-film')
  const { width, height, x, y } = await plane.boundingBox()
  const image = await plane.screenshot({ type: 'png' })
  const chart = fieldAt(0, 0)
  const pos = framing(chart, chart.byKey.get('w34'))
  const view = lens(pos.yaw, pos.pitch, pos.cone, width, height)
  const parent = chart.byKey.get('b10')
  const center = view.project(parent.n)
  const expectedRadius = view.focal * Math.tan(parent.half)
  const result = await p.evaluate(
    async ({ png, center, expectedRadius }) => {
      const im = await createImageBitmap(
        new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
      )
      const c = document.createElement('canvas')
      c.width = im.width
      c.height = im.height
      const ctx = c.getContext('2d')
      ctx.drawImage(im, 0, 0)
      const buf = ctx.getImageData(0, 0, c.width, c.height).data
      const values = []
      for (
        let x = Math.floor(center.x - 1.28 * expectedRadius);
        x < center.x + 1.28 * expectedRadius;
        x++
      ) {
        const off = 4 * (Math.floor(center.y) * c.width + x)
        if (buf[off + 1] > 47 && buf[off + 2] > 41) values.push(x)
      }
      im.close()
      return { first: values[0], last: values.at(-1), n: values.length }
    },
    { png: image.toString('base64'), center, expectedRadius },
  )
  console.log('GPU horizontal chord', result, 'projected', center, expectedRadius)
  assert(Math.abs((result.first + result.last + 1) / 2 - center.x) < 6)
  assert(Math.abs(result.n / 2 - expectedRadius) < 7)
  await key('h')
  await p.mouse.move(x + width / 2, y + height / 2)
  const before = await root.locator('.ob-range').innerText()
  await p.mouse.wheel(0, -148)
  await wait((text) => document.querySelector('.ob-range').innerText !== text, before)
  await p.mouse.down()
  await p.mouse.move(x + width * 0.7, y + height * 0.32, { steps: 6 })
  await p.mouse.up()
  await key('r')
  await wait((text) => document.querySelector('.ob-range').innerText === text, before)
  await key('f')
  await wait(() => document.querySelector('.ob-full'))
  await snap('full')
  await key('f')
  await op('visit')
  await at(34, 'w0')
  await snap('reverse')
  await from(7)
  await select('w35')
  assert.match(await read(), /完全遮挡/)
  await snap('eclipse')
  for (const k of ['w', 'q', 's', 'e', 'd', 't', 'm', '1']) await key(k)
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  await op('chart')
  await wait(
    () =>
      !document.querySelector('#observatory').open &&
      document.querySelector('.orbit-ruler').innerText.includes('长夜之冠'),
  )
  await snap('chart')
  await click('[data-observe]')
  await at(7, 'w35')
  await key('Escape')
  assert(await p.locator('#dialog').isVisible())
  await close()
  await open('map')
  const find = p.locator('.route-find input')
  await find.fill('#30')
  await find.press('Enter')
  await click('[data-nav=inspect][data-id="30"]')
  await click('[data-observe="30"]')
  await at(0, fieldAt(30, 0).home)
  await select('b10')
  assert.match(await read(), /遮挡/)
  await snap('transit')
  await op('origin')
  await at(0, 'b7')
  for (const [width, height] of [
    [1280, 725],
    [1000, 580],
    [764, 485],
    [390, 835],
    [360, 680],
  ]) {
    await p.setViewportSize({ width, height })
    await checkLayout()
    if (width <= 390) {
      await p.selectOption('.ob-target select', 'w34')
      await snap('phone')
      await op('readout')
      await checkLayout()
      await snap('read')
      await op('readout')
    }
  }
  await key('Escape')
  await close()
  await p.setViewportSize({ width: 1450, height: 865 })
  await click('.viewtools [data-act=optical]')
  await at(0, 'b7')
  await op('out')
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  console.log(
    'PASS sight lines, parallax, travel guard, navigation, telescope, zoom, touch layout and modal focus',
  )
})

await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1290, 792)
    await p.keyboard.press('/')
    await wait(
      () =>
        document.querySelector('#observatory').open &&
        !document.querySelector('.ob-unavailable').hidden,
    )
    await click('.ob-specimens [data-object=w34]')
    await wait(() => document.querySelector('.ob-data').textContent.includes('201,128 km'))
    await p.waitForTimeout(160)
    await snapshot('glass-fallback')
    await p.keyboard.press('Escape')
    assert(await p.locator('#observatory').isHidden())
    console.log('PASS CPU projection and bearings with WebGL disabled')
  },
  { gpu: false },
)
