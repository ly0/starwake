import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { sceneDecoder } from '../web/stream.js'
const tape = []
const prepare = async (p) =>
  p.on('websocket', (ws) => {
    const decode = sceneDecoder()
    ws.on('framereceived', ({ payload: v }) => {
      const m = decode(
        typeof v === 'string' ? v : v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength),
      )
      if (m?.owner)
        tape.push({
          frame: m.frame,
          to: m.sector.orbit || 0,
          action: m.owner.action,
          energy: m.owner.energy,
          ticks: m.owner.inbound?.ticks,
        })
    })
  })
import { gateKey } from '../web/galaxy.js'
const small = process.argv.includes('--small'),
  legacy = process.argv.includes('--legacy')
const box = '#drive-check'
const states = [{ Energy: 0 }]
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(small ? [390, 844] : [1640, 955]), 0)
    const snap = async (name) => {
      await p.mouse.move(5, 4)
      await p.waitForTimeout(260)
      await snapshot('drive-' + (small ? 'small-' : '') + name)
    }
    const choose = (n) => click('#rows [data-hop="' + gateKey(0, n) + '"]')
    const meter = () => click('#subject .dc-chip')
    const open = (cost) =>
      wait((k) => document.querySelector('#drive-check[open]')?.dataset.draw === String(k), cost)
    const shut = async () => {
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('#drive-check').open)
    }
    const clean = async () => {
      const result = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '#drive-check,#drive-check article,#drive-check section,#drive-check button,#subject,#commands,#subject button',
          ),
        ]
          .filter((v) => v.offsetWidth > 0 && v.scrollWidth > v.clientWidth + 1)
          .map((v) => [v.id, v.className, v.tagName, v.scrollWidth, v.clientWidth]),
      )
      assert.deepEqual(result, [])
    }
    if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    await choose(224)
    if (legacy) {
      assert.equal(await p.locator('.dc-chip').count(), 0)
      await click('.fp-quick')
      await wait(() => document.querySelector('.fp-cost')?.textContent.includes('28'))
      console.log('PASS legacy cost')
      return
    }
    await meter()
    await open(54)
    await snap('low')
    console.log('plan', await p.locator('.dc-stats b,.dc-times b').allTextContents())
    await clean()
    assert.equal(await p.locator(box).getAttribute('data-short'), 'true')
    assert.equal(await p.locator('[data-dc=cost]').textContent(), '−54')
    assert.match(await p.locator('[data-dc=commit]').textContent(), /充能后折航/)
    await shut()
    await snap('chip')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await choose(16)
    assert.equal(await p.locator('#subject .dc-chip').getAttribute('data-draw'), '28')
    await meter()
    await open(28)
    await snap('near')
    await clean()
    await shut()
    await choose(224)
    await meter()
    await open(54)
    if (small) {
      for (const [width, height] of [
        [320, 583],
        [850, 372],
        [569, 352],
        [957, 647],
      ]) {
        await p.setViewportSize({ width, height })
        await snap('width' + width)
        await clean()
      }
      await shut()
      console.log('PASS compact charge windows')
      return
    }
    await click('[data-dc=commit]')
    await wait(() => document.querySelector('#banner')?.textContent.includes('等待电容'))
    await snap('queued')
    await wait(() => messages.self.action === 'spool')
    await snap('spool')
    await wait(() => messages.self.action === 'cross')
    const [energy, ticks] = await p.evaluate(() => [messages.self.energy,messages.self.inbound?.ticks])
    assert.ok(ticks > 0)
    console.log('entry', energy)
    assert(energy >= 13 && energy < 30)
    await wait(
      () => messages.scene.sector.orbit === 35 && messages.self.action === 'idle',
      null,
      ticks * 200 + 5000,
    )
    const landed = await p.evaluate(() => messages.self.energy)
    assert.equal(landed,Math.min(100,energy + ticks))
    const last = tape.find((e) => e.to === 35),
      first = tape.find((e) => e.action === 'cross')
    assert(first && last)
    console.log('wire', first, last)
    const samples = tape.filter((e) => e.frame >= first.frame && e.frame <= last.frame)
    for (const row of samples) assert.equal(row.energy, Math.min(100, first.energy + row.frame - first.frame))
    assert.equal(ticks,first.ticks)
    assert.ok(Math.abs(last.frame-first.frame-ticks)<=2)
    assert(landed >= last.energy)
    console.log('arrival', landed)
    await click('#rows [data-hop="port"]')
    await meter()
    await open(0)
    await snap('return')
    assert.equal(await p.locator('[data-dc=cost]').textContent(), '免耗')
    await click('[data-dc=map]')
    await wait(() => document.querySelector('.orbit-ruler')?.textContent.includes('39.71 AU'))
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 35)
    const read = async () => {
      await wait(() => messages.brief?.career?.travel?.legs?.[0]?.charge?.v === 1)
      return p.evaluate(() => messages.brief.career.travel.legs[0].charge)
    }
    const bill = await read()
    assert.equal(bill.spent, 54)
    assert(bill.reserve >= 13 && bill.reserve <= first.energy)
    assert.equal(bill.arrival, Math.min(100,bill.reserve+ticks))
    assert(bill.arrival <= last.energy)
    await click('#dialog [data-do=close]')
    await p.reload()
    // The ledger can arrive with the first brief before the helm is mounted.
    await wait(
      () =>
        messages.self?.action === 'idle' &&
        messages.scene?.sector?.orbit === 35 &&
        document.querySelector('#dossier button') &&
        document.querySelector('#rows [data-hop="port"]'),
    )
    assert.deepEqual(await read(), bill)
    await p.keyboard.press('Alt+m')
    await wait(() => document.querySelector('.tl-focus[data-mode=flown] .tl-draw'))
    assert.equal(
      (await p.locator('.tl-draw').innerText()).trim().replace(/\s+/g, ' '),
      `电容 · 实扣 54 扣后 ${bill.reserve} 抵达 ${bill.arrival}`,
    )
    for (const [width, height] of [
      [1640, 955],
      [390, 844],
      [320, 640],
      [1000, 640],
      [1280, 640],
    ]) {
      await p.setViewportSize({ width, height })
      await snap(width === 1640 ? 'log' : 'log-' + width)
      const clipped = await p.locator('.tl-draw').evaluate((target) => {
        const box = target.getBoundingClientRect(),
          panel = target.closest('.tl-focus')
        return (
          box.width < 1 ||
          box.x < 0 ||
          box.right > innerWidth ||
          panel.scrollWidth > panel.clientWidth + 1
        )
      })
      assert(!clipped, `receipt clipped at ${width}`)
    }
    await click('#dialog [data-do=tReview]')
    await wait(() => document.querySelector('.tr-summary')?.innerText.includes('实扣 54 点'))
    await snap('review')
    assert.deepEqual(errors, [])
    console.log(
      'PASS live wake-up, paid flight, free return quote, chart handoff, receipt after rejoin',
      bill,
    )
  },
  { states, prepare, touch: small, serverBinary: legacy ? process.argv.at(-1) : undefined },
)
