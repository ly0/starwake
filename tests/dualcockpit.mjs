import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const tag = flat ? 'compact' : small ? 'touch' : 'bridge'
const expected = {
  start: ['2.6 s', '3.4 s'],
  coast: ['3.24 km', '4.28 km'],
  surge: ['3,292 m/s', '2,815 m/s'],
  reverse: ['3.8 s', '5.0 s'],
  corner: ['4.6 s', '6.0 s'],
}
const orders = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload === 'string') {
        const c = JSON.parse(payload)
        if (
          [
            'stop',
            'cruise',
            'move',
            'device',
            'install',
            'boost',
            'undock',
            'dock',
            'purchase',
            'board',
            'fit',
            'equip',
            'craft',
          ].includes(c.op)
        )
          orders.push(c.op)
      }
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, open, wait, snapshot, tab } = await pilot(
      ...(flat ? [335, 650] : small ? [390, 844] : [1728, 1024]),
      0,
    )
    await wait(() => messages.brief?.stats?.drive)
    const key = (k) => p.keyboard.press(k)
    const read = () =>
      p.evaluate(() => [messages.self.credits, messages.self.action, messages.brief.career.installed[0]])
    const start = await read()
    const pointer = async (sel) => (small ? p.locator(sel).tap() : p.locator(sel).click())
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await p.locator('.yard .shelf-item').nth(4).click()
    await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '3.4')
    const root = p.locator('#trial-desk')
    await pointer('.db-open')
    await root.waitFor({ timeout: 4000 })
    await pointer('[data-lab=lanes]')
    const pause = (ms) => p.waitForTimeout(ms)
    const number = async () => +(await root.getAttribute('data-frame'))
    const deck = root.locator('.db-deck canvas')
    const seek = async (n) =>
      root.locator('input').evaluate((el, n) => {
        el.value = n
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, n)
    const sample = async () =>
      p.evaluate(() =>
        Array.from(document.querySelectorAll('.db-face'), (n) => [
          n.querySelector('.db-velocity').textContent,
          n.querySelector('.db-state').textContent,
          n.querySelector('.db-metre').textContent,
        ]),
      )
    const shot = async (n) => {
      await pause(180)
      console.log(n, await number(), await sample(), await root.locator('.db-diff b').textContent())
      const labels = await sample()
      if (expected[n]) assert.deepEqual(await root.locator('.db-summary b').allTextContents(), expected[n])
      assert.equal(labels[0][2], labels[1][2])
      assert.deepEqual(
        labels.map((r) => r[0]),
        await root.locator('tbody tr td:first-of-type').allTextContents(),
      )
      await snapshot('helm-dual-' + tag + '-' + n)
      assert.deepEqual(errors, [])
    }
    await wait(() => +document.querySelector('#trial-desk').dataset.frame >= 3)
    await pause(680)
    await seek(13)
    await shot('start')
    assert.equal(await deck.getAttribute('data-lens'), flat ? 'tactical' : '3d')
    for (const [mode, t] of [
      ['reverse', 7],
      ['corner', 8],
      ['surge', 22],
      ['coast', 13],
    ]) {
      await pointer('#trial-desk [data-mode=' + mode + ']')
      await seek(t)
      await shot(mode)
    }
    await key('End')
    await shot('stopped')
    await key('Home')
    await key('Space')
    await wait(() => +document.querySelector('#trial-desk').dataset.frame >= 3)
    await key('Space')
    const t = await number()
    const b = await deck.boundingBox()
    await p.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.4)
    await p.mouse.down()
    await p.mouse.move(b.x + b.width * 0.59, b.y + b.height * 0.43, { steps: 9 })
    await p.mouse.up()
    await pointer('[data-lab=plus]')
    await shot('zoom')
    await pointer('[data-lab=reset]')
    assert.equal(await number(), t)
    const reflow = async () =>
      root.evaluate((el) =>
        Array.from(
          el.querySelectorAll(
            'button,.db-face,.db-diff,.db-tag,.db-velocity,.db-figure,article,header,table,tr,td',
          ),
        )
          .filter(
            (e) =>
              e.offsetWidth > 0 &&
              (e.scrollWidth > e.clientWidth + 2 || e.getBoundingClientRect().right > innerWidth + 1),
          )
          .map((e) => e.outerHTML.slice(0, 80)),
      )
    assert.deepEqual(await reflow(), [])
    await pointer('[data-lab=lanes]')
    assert(await root.locator('.db-plot').isVisible())
    assert.equal(await number(), t)
    await pointer('[data-lab=lanes]')
    await key('Escape')
    await pointer('.db-open')
    await pointer('[data-lab=lanes]')
    await pause(500)
    await key('Escape')
    // Run every model at the same physical scale. Pausing and seeking
    // must not send any actual commands, even on an unowned hull.
    await tab('fleet')
    await p.emulateMedia({ reducedMotion: 'reduce' })
    for (const id of small || flat ? [7] : [1, 2, 3, 4, 5, 6, 7]) {
      await p.locator('.fleet-yard .shelf-item').nth(id).click()
      await wait((id) => document.querySelector('.db-open')?.dataset.trialHull === String(id), id)
      await pointer('.db-open')
      await pointer('[data-lab=lanes]')
      await pointer('#trial-desk [data-mode=start]')
      await wait(() => document.querySelector('.db-deck')?.getAttribute('aria-busy') === 'false')
      await pause(260)
      assert.equal(await number(), 0)
      await seek(13)
      await shot('hull-' + id)
      assert.deepEqual(await reflow(), [])
      await key('Escape')
    }
    assert.deepEqual(await read(), start)
    assert.deepEqual(orders, [])
    assert.deepEqual(errors, [])
    console.log('PASS rehearsal', tag)
  },
  { states: [{}], gpu: !flat, touch: small, prepare },
)
