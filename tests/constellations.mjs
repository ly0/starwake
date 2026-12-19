import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p, wait, click, snapshot, open } = await pilot(1770, 990)
  p.on('pageerror', (error) => console.log(error.message))
  const key = (k) => p.keyboard.press(k)
  const lens = p.locator('#observatory')
  const solar = (r) => lens.locator('[data-solar=' + r + ']').innerText()
  const target = (t) =>
    wait((t) => document.querySelector('#observatory[open]')?.dataset.object === 'r' + t, t)
  const stat = async (label, ms = 380) => {
    await p.mouse.move(3, 4)
    await p.waitForTimeout(ms)
    const rec = await p.evaluate(() => {
      const source = document.querySelector('#observatory')
      return [
        source.dataset.observer,
        source.dataset.way,
        source.dataset.object,
        ...Array.from(
          document.querySelectorAll(
            '.ob-status,.ob-stellar h2,.ob-link dd,.ob-pair dd,.ob-acquire b',
          ),
        ).map((x) => x.textContent),
      ]
    })
    console.log(label, rec.join(' '))
    await snapshot('sun-' + label)
  }
  const closeUp = () => wait(() => document.querySelector('.ob-acquire').dataset.focus === 'close')
  const normal = () => wait(() => document.querySelector('.ob-acquire').dataset.focus === 'normal')
  const layout = async () => {
    assert.deepEqual(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '#observatory,.ob-right,.ob-tools,.ob-specimens,.ob-limb,.ob-head,.ob-id,.ob-index,.ob-actions,.ob-parallax,.ob-pair,.ob-target,.ob-data,.ob-acquire,#finder .finder-info',
          ),
        ]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
          .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
      ),
      [],
    )
  }
  await key(',')
  await click('.finder-group [data-star="16"]')
  await layout()
  await stat('finder', 1490)
  await click('[data-find=glass]')
  await target(16)
  await stat('paired', 1540)
  await layout()
  assert.equal(await solar('gap'), '41.03°')
  assert.equal(await solar('door'), '11.55 AU')
  assert.equal(await solar('stars'), '0.893900 ly')
  await click('.ob-link button')
  assert.equal(await lens.getAttribute('data-object'), 'w34')
  assert.equal(await solar('gap'), '41.03°')
  assert.equal(await solar('remote'), '0.893905 ly')
  await stat('door')
  await click('.ob-link button')
  await target(16)
  await key('b')
  await closeUp()
  await stat('disc')
  await key('b')
  await normal()
  await key('p')
  await key('l')
  assert.equal(await solar('parallax'), '3.96″')
  await stat('dawn')
  await p.selectOption('.ob-pair select', '35')
  assert.equal(await solar('baseline'), '39.71 AU')
  assert.equal(await solar('difference'), '−1.3355 AU')
  assert.equal(await solar('parallax'), '2.41′')
  await stat('baseline')
  const windows = () =>
    p.locator('.ob-plates button').evaluateAll((list) =>
      list.map((b) => {
        const canvas = b.querySelector('canvas')
        const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
        let flux = 0
        for (let i = 0; i < rgba.length; i += 4) flux += rgba[i] + rgba[i + 1] + rgba[i + 2]
        return [
          b.dataset.way,
          b.dataset.visibility,
          flux / rgba.length > 3,
          b.scrollWidth <= b.clientWidth + 1,
        ]
      }),
    )
  assert.deepEqual(await windows(), [
    ['0', 'clear', true, true],
    ['35', 'clear', true, true],
  ])
  await p.locator('.ob-film').focus()
  await key('r')
  await click('.ob-actions [data-opt=visit]')
  await target(16)
  assert.equal(await lens.getAttribute('data-way'), '34')
  await stat('local')
  assert.equal(await lens.locator('.ob-link button').count(), 0)
  await p.selectOption('.ob-origin select', '35')
  await stat('outer')
  await p.selectOption('.ob-pair select', '0')
  assert.equal(await solar('difference'), '+1.3355 AU')
  await stat('reverse')
  assert.deepEqual(await windows(), [
    ['35', 'clear', true, true],
    ['0', 'clear', true, true],
  ])
  await click('.ob-plates [data-opt=there]')
  assert.equal(await lens.getAttribute('data-way'), '0')
  await key('l')
  await wait(
    () => document.querySelector('.ob-plates:not([hidden]) [data-opt=there]')?.dataset.way === '35',
  )
  assert.equal(await solar('difference'), '−1.3355 AU')
  await click('.ob-plates [data-opt=here]')
  await wait(() => document.querySelector('.ob-plates').hidden)
  await click('[data-opt=origin]')
  await click('.ob-specimens [data-object=r64]')
  await target(64)
  await stat('void')
  await key('b')
  await closeUp()
  await stat('hole')
  await key('Escape')
  await open('map')
  const input = p.locator('.route-find input')
  await input.fill('#26')
  await input.press('Enter')
  await click('[data-nav=sight]')
  await wait(() => document.querySelector('#finder')?.dataset.target === '26')
  await key('/')
  await target(26)
  await stat('occult', 780)
  assert.match(await lens.locator('.ob-status').innerText(), /完全遮挡/)
  await click('.ob-acquire [data-opt=elsewhere]')
  await stat('visible')
  assert.notEqual(await lens.getAttribute('data-way'), '0')
  await p.selectOption('.ob-pair select', '0')
  await stat('two-skies', 880)
  assert.deepEqual(await windows(), [
    ['5', 'clear', true, true],
    ['0', 'hidden', true, true],
  ])
  await p.locator('.ob-film').focus()
  await key('b')
  await closeUp()
  await stat('transit')
  for (const [w, h] of [
    [1150, 623],
    [975, 549],
    [720, 470],
    [395, 822],
    [320, 655],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    if (w <= 970) await click('.ob-target [data-opt=readout]')
    await stat('mini' + w)
    await layout()
    if (w <= 970) await click('.ob-target [data-opt=readout]')
  }
  await key('Escape')
  await key(',')
  await wait(() => !document.querySelector('#finder').hidden)
  await layout()
  await stat('tiny')
  await click('[data-find=glass]')
  await lens.waitFor({ state: 'visible' })
  await click('.ob-target [data-opt=readout]')
  await click('[data-opt=pilot]')
  assert(await p.locator('#finder').isVisible())
  assert.deepEqual(
    await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
    ]),
    [0, 0, 'idle'],
  )
  console.log(
    'PASS actual adjacent star, local gate, remote star and reference parallax, return to finder on phone, no flight',
  )
})
