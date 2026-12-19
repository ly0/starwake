// Exercise split-second previews over real controls and the live hull,
// including an abort, a held proposal and the server's first contact.
import { inbound } from './apronfix.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const tag = small ? 'phone' : flat ? 'tactical' : 'bridge'
const states = [inbound(7), inbound(7)]
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(small ? [390, 844] : [1640, 984]), 0)
    const shot = (k) => snapshot('burn-' + tag + '-' + k)
    const choose = (q) => (small ? p.tap(q) : click(q))
    const requests = []
    p.on('request', (r) => {
      if (r.url().includes('/fairways/')) requests.push(r.url().split('/').pop())
    })
    await wait(() => !document.querySelector('#drive-tab')?.hidden && messages.brief.stats.drive)
    await choose('#drive-tab')
    await choose('[data-forecast]')
    const info = (label) =>
      p.evaluate((l) => {
        const q = document.querySelector('#drive-console')
        const get = (k) => q.querySelector('[data-helm=' + k + ']').textContent
        const m = messages.self
        return {
          label: l,
          frame: messages.scene.frame,
          speed: m.speed,
          action: m.action,
          forecast: get('forecast'),
          notice: get('advice'),
          hit: m.helm?.contact,
          drift: m.helm?.strike?.until,
          warning: q.classList.contains('burn-strike'),
          cut: q.querySelector('.d-terminal').getAttribute('d'),
          problems: [q, ...q.querySelectorAll('.helm-advice,.helm-scale,.helm-heading,header')]
            .filter(
              (e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 0.5,
            )
            .map((e) => e.className),
        }
      }, label)
    const read = async (l) => {
      const r = await info(l)
      console.log(tag, r)
      assert.deepEqual(r.problems, [])
      return r
    }
    const slider = await p.locator('#drive-slider').boundingBox()
    const x = slider.x + slider.width - 1,
      y = slider.y + slider.height * 0.5
    const touch = small ? await p.context().newCDPSession(p) : null
    if (touch) {
      const at = async (type, x) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y }] })
      await at('touchStart', slider.x + 12)
      for (let n = 1; n <= 10; n++) await at('touchMove', slider.x + 12 + ((x - slider.x - 12) * n) / 10)
    } else {
      await p.mouse.move(slider.x + 12, y)
      await p.mouse.down()
      await p.mouse.move(x, y, { steps: 10 })
    }
    await p.waitForTimeout(600)
    const draft = await read('draft')
    assert.equal(draft.speed, 0)
    assert.equal(draft.action, 'idle')
    assert(draft.warning && draft.notice.includes('试调') && draft.cut.includes('V49'))
    assert.deepEqual(requests, ['site-0.bin'])
    await shot('proposal')
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await p.mouse.up()
    await wait(
      () => messages.self.action === 'cruise' && messages.self.helm?.percent === 100 && messages.self.speed > 550,
    )
    const start = await read('launched')
    assert(start.warning && start.notice.includes('断推可避开'))
    const contact = start.frame + Math.round(parseFloat(start.forecast) * 5)
    await shot('warning')
    await wait(() => !!messages.self.helm?.strike && messages.self.action === 'cruise')
    const late = await read('late')
    assert.equal(contact, late.frame + Math.round(parseFloat(late.forecast) * 5))
    assert(late.warning && late.notice.includes('仍可能'))
    await shot('incoming')
    await wait(() => messages.self.action === 'idle' && !!messages.self.helm?.contact)
    const stop = await read('contact')
    assert.equal(stop.frame, contact)
    assert(!stop.warning)
    await shot('contact')
    await p.close()
    if (!small && !flat) {
      const alternate = await pilot(1330, 858, 1)
      const { p: page } = alternate
      await page.route('**/fairways/site-0.bin', (r) =>
        r.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'incomplete data' }),
      )
      await alternate.click('#drive-tab')
      await alternate.click('[data-forecast]')
      await alternate.click('[data-thrust="100"]')
      await alternate.wait(
        () =>
          document.querySelector('[data-helm=forecast]').textContent.includes('不可用') &&
          messages.self.speed > 200,
      )
      assert.equal(await page.locator('.helm-trace.forecasting').count(), 0)
      await alternate.snapshot('burn-bridge-unavailable')
      await page.keyboard.press('Space')
      await alternate.wait(
        () =>
          messages.self.action === 'idle' &&
          messages.self.speed > 0 &&
          document.querySelector('[data-helm=forecast]').textContent.startsWith('+6 s'),
      )
    }
    assert.deepEqual(errors, [])
    console.log('PASS', tag, 'held proposal, power, drift warning and first contact at frame', contact)
  },
  { states, touch: small, gpu: !flat },
)
