import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'

// Keep the controls usable even after a pilot has saved a very narrow
// overview window, or enters from one of the four personal watch lists.
const ids = ['u0000000000003090', 'u0000000000003091']
const sizes = [
  [1572, 927],
  [900, 540],
  [980, 592],
  [1256, 720],
  [1116, 655],
  [1764, 1024],
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 896],
  [768, 1024],
  [820, 540],
  [844, 390],
  [775, 345],
  [720, 405],
  [568, 320],
  [640, 360],
  [540, 420],
  [1510, 902],
]
const errors = []
let count = 0
const check = async (p, stage, key) => {
  const result = await p.evaluate((stage) => {
    const center = (el) => el.getBoundingClientRect()
    const panel = document.querySelector('#overview'),
      root = stage === 'list' ? panel : panel.querySelector('#passing')
    const bad = [],
      rect = center(panel)
    let count = 0
    const report = (name, el, more = '') =>
      bad.push([name, el.id || el.dataset.pass || el.className || el.innerText?.slice(0, 14), more])
    if (
      rect.left < -0.51 ||
      rect.top < -0.51 ||
      rect.right > innerWidth + 0.51 ||
      rect.bottom > innerHeight + 0.51
    )
      report('outside', panel, [rect.left, rect.top, rect.right, rect.bottom])
    const nodes =
      stage === 'list'
        ? '#subject,.meet-link,#commands button'
        : 'button,#pass-second,.pass-helm,.pass-status,.pass-note,.pass-rows span,.pass-data b,.pass-data small,.pass-graph > div'
    const list = [panel, root, ...root.querySelectorAll(nodes)]
    if (stage !== 'list') list.push(panel.querySelector('#pass-back'))
    for (const el of list) {
      if (!el.checkVisibility() || !el.offsetWidth || !el.offsetHeight) continue
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        report('overflow', el, el.scrollWidth - el.clientWidth)
      if (
        el.matches('button,.pass-rows span,.pass-data b,.pass-data small') &&
        el.scrollHeight > el.clientHeight + 1
      )
        report('tall', el, el.scrollHeight - el.clientHeight)
      if (el.matches('button,input')) {
        const box = center(el),
          x = box.left + box.width * 0.5,
          y = box.top + box.height * 0.5
        const hit = document.elementFromPoint(x, y)
        if (!el.contains(hit)) report('covered', el, (hit?.id || hit?.tagName || 'window') + ' ' + Math.round(y))
        count++
      }
      count++
    }
    return { bad, count }
  }, stage)
  count += result.count
  if (result.bad.length) {
    console.log(key, stage, JSON.stringify(result.bad.slice(0, 8)))
    errors.push(key + '-' + stage)
  }
  return result.bad.length
}
await game(
  async (pilot, issues, companion) => {
    const peer = await companion(1)
    peer.send('cruise', { origin: 1, x: 0.48, y: -0.64, z: 0.6, value: 32, mode: 'along' })
    const { p, click, wait, snapshot } = await pilot(1572, 927, 0)
    const row = '#rows [data-select="' + ids[1] + '"]'
    const slide = '#pass-second'
    await wait((id) => document.querySelector('[data-select="' + id + '"]'), ids[1])
    await click(row)
    await wait(() => document.querySelector('.meet-link'))
    for (const [width, height] of sizes) {
      const key = width + '-' + height
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(150)
      if (width === 1510) {
        const w = await p.locator('#overview [data-resize=w]').boundingBox()
        await p.mouse.move(w.x + 2, w.y + w.height * 0.5)
        await p.mouse.down()
        await p.mouse.move(w.x + 360, w.y + w.height * 0.5, { steps: 5 })
        await p.mouse.up()
        assert((await p.locator('#overview').boundingBox()).width < 247)
      }
      if (await p.locator('#overview.collapsed').count()) await click('#overview [data-act=collapseList]')
      if (await check(p, 'list', key)) await snapshot('pass-fit-list-' + key)
      await click('.meet-link')
      await wait(() => document.querySelector('#passing:not([hidden]) [data-pass=match]:enabled'))
      await p.waitForTimeout(103)
      if ((await check(p, 'desk', key)) || [320, 390, 720, 900, 1572, 1510, 568].includes(width))
        await snapshot('pass-fit-' + key)
      await click('[data-path=matched]')
      const box = await p.locator(slide).boundingBox()
      if (width < 900) await p.touchscreen.tap(box.x + box.width * 0.43, box.y + box.height * 0.5)
      else await p.mouse.click(box.x + box.width * 0.43, box.y + box.height * 0.5)
      const predicted = Number(await p.locator(slide).inputValue())
      if (predicted < 2.2 || predicted > 2.8) errors.push(key + ' slider ' + predicted)
      await click('[data-path=brake]')
      await click('#pass-back')
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    }
    await peer.close()
    assert.deepEqual(issues, [])
    console.log(
      'checked',
      count,
      'across',
      sizes.length,
      'viewport sizes, touch, dockable panels and slider scrubbing',
    )
    assert.deepEqual(errors, [])
  },
  {
    states: [
      { X: 10, Y: 35, Z: 13 },
      { X: 4, Y: 40, Z: 9 },
    ],
    pilotIds: ids,
    gpu: true,
    touch: true,
  },
)
