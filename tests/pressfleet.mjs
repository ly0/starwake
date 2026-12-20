// Real, isolated Chrome sessions. All modules and manifests after initial
// provisioning go through their normal player controls and fleet roster.
import assert from 'node:assert/strict'
import { scene, show } from './systempilot.mjs'
import { charter } from './chartpilot.mjs'

const container = '.pr-order'
const cycle = (x, i, pulse = 1) =>
  x.p
    .locator('.pr-slot[data-slot="' + i + '"] [data-cmd="pressCycle"]')
    .filter({ hasText: pulse === 1 ? '启动一轮' : pulse === 2 ? '连续运行' : '本轮后停止' })
    .first()
const yes = (x) => x.click('#checkAction [data-do=yes]')
const no = (x) => x.click('#checkAction [data-do=no]')
const stage = (x) => x.wait(() => document.querySelector('.pr-order') && messages.systemReadings?.crates)
async function open(x) {
  await show(x)
  await x.hit('pan', '采矿与压缩')
  await stage(x)
}
async function snap(x, name) {
  await x.p.mouse.move(4, 40)
  await x.p.waitForTimeout(210)
  await x.snapshot(name)
  const issues = await x.read(() =>
    [
      ...document.querySelectorAll(
        '.ct-window,.pr-floor>div,.pr-order,.pr-yield,.pr-tabs,.pr-platform,.pr-line,.pr-slot,.pr-flow,.sb-store,.pr-list,.pr-menu',
      ),
    ]
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 3)
      .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
  )
  assert.deepEqual(issues, [], name + ' overflow')
}
async function fleet(x, n) {
  await x.p.keyboard.press('f')
  await x.p.fill('#fleetName', '黄道炉心')
  await x.p.locator('#fleetName').press('Enter')
  await x.wait((n) => messages.fleet?.members.length >= n, n)
  await x.close()
}
async function choose(x, id, slot) {
  const cell = x.p.locator('.sb-store[data-product="' + id + '"] .sb-amount').nth(slot)
  await cell.click({ button: 'right' })
  const btn = x.p.locator('[data-press-menu] [role=menuitem]').first()
  await btn.waitFor()
  return btn
}
async function runCycle(x, slot, pulse = 1) {
  await cycle(x, slot, pulse).click()
  if (slot === 0 || pulse === 2) await yes(x)
  await x.wait((i) => messages.self?.systems?.runs?.some((y) => y.slot === i && y.left && !y.cold), slot)
}
const quantities = (x) =>
  x.read(() =>
    Object.fromEntries(
      (messages.systemReadings.crates || []).map((r) => [
        r.item,
        [r.cargo || 0, r.hold || 0, r.vault || 0],
      ]),
    ),
  )

await scene('foundry', async (a, seed, pilot) => {
  const b = await charter(pilot, 1, 1440, 900)
  try {
    await fleet(a, 1)
    await fleet(b, 2)
    await open(a)
    await snap(a, 'before')
    assert.equal(
      await a.read(() => messages.systemReadings.slots.find((u) => u.unit === 7679).reach),
      216000,
    )
    assert.equal(await cycle(a, 1).isDisabled(), true)
    await cycle(a, 0).click()
    await no(a)
    assert.equal(await a.read(() => !!messages.self.systems?.runs?.length), false)
    await runCycle(a, 0)
    await runCycle(a, 1, 2)
    await runCycle(a, 2)
    await snap(a, 'active')
    await b.open('cargo')
    await b.tab('specialCargo')
    await b.p.locator('.sb-panel .sb-store').first().waitFor()
    await snap(b, 'hold')
    const btn = await choose(b, 0, 1)
    await snap(b, 'menu')
    assert.match(await btn.innerText(), /矿物舱/)
    await b.p.keyboard.press('Enter')
    await stage(b)
    await b.wait(() =>
      messages.fleetServices?.options?.some(
        (o) => o.unit === 7679 && o.limit === 216000 && o.range > 144000,
      ),
    )
    assert.equal(await b.ct('rawStack').inputValue(), 'hold0')
    await snap(b, 'client')
    assert.match(await b.p.locator(container).innerText(), /23/)
    await b.input('lotshold0', 24)
    assert(await b.cmd('mill').isDisabled())
    await b.input('lotshold0', 4)
    await b.hit('mill')
    await no(b)
    assert.deepEqual((await quantities(b))[0], [17, 23, 0])
    await b.hit('mill')
    await yes(b)
    await b.wait(() => messages.systemReadings.crates.find((x) => x.item === 0)?.hold === 19)
    const first = await quantities(b)
    assert.deepEqual(first[0], [17, 19, 0])
    assert.deepEqual(first[7708], [0, 4, 0])
    await b.hit('press', '批量压缩')
    await b.hit('press', '选择可用原料')
    await snap(b, 'bundle')
    assert.match(await b.p.locator('.pr-source').first().innerText(), /216 km/)
    const available = await b.read(() => messages.fleetServices.options.find((o) => o.unit === 7679))
    const shown = await b.p.locator('.pr-source .pr-scale svg').first().getAttribute('aria-label')
    assert.ok(
      shown.includes(
        (available.range / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' km',
      ),
      shown,
    )
    for (const [width, height] of [
      [1100, 720],
      [735, 630],
      [1440, 900],
    ]) {
      await b.p.setViewportSize({ width, height })
      await snap(b, 'offer-' + width)
    }
    const packet = await b.cmd('millBatch').evaluate((e) => JSON.parse(e.dataset.meta).data)
    assert.equal(packet.mills.length, 2)
    assert.deepEqual(
      packet.mills.flatMap((m) => m.lots).sort((a, b) => a[0] - b[0]),
      [
        [0, 19],
        [1, 23],
        [3, 23],
        [7137, 23],
        [8469, 23],
        [8488, 23],
      ],
    )
    await b.hit('millBatch')
    await yes(b)
    await b.wait(() => messages.systemReadings.crates.some((x) => x.item === 7712 && x.hold === 23))
    const after = await quantities(b)
    assert.deepEqual(after[0], [17, 0, 0])
    assert.deepEqual(after[7137], [3, 0, 0])
    assert.deepEqual(after[8494], [0, 23, 0])
    assert.deepEqual(after[8513], [0, 23, 0])
    assert.deepEqual(after[7708], [0, 23, 0])
    assert.equal(after[2][1], 23)
    await a.wait(() => messages.systemReadings.slots.find((x) => x.unit === 7679)?.mill?.batches === 2)
    await snap(a, 'meter')
    await b.hit('press', '单堆')
    assert((await b.cmd('mill').count()) === 0)
    assert.match(await b.p.locator(container).innerText(), /原舱位/)
    await b.close()
    await b.open('cargo')
    const raw = b.p.locator('[data-bin=ship] .hold-stack[data-item="0"]')
    await raw.click({ button: 'right' })
    await b.p.locator('[data-press-menu] button').first().click()
    await stage(b)
    assert.equal(await b.ct('rawStack').inputValue(), 'cargo0')
    await b.hit('mill')
    await yes(b)
    await b.wait(() => messages.systemReadings.crates.find((x) => x.item === 7708)?.cargo === 17)
    assert.deepEqual((await quantities(b))[7708], [17, 23, 0])
    await b.close()
    await b.open('cargo')
    await b.tab('reserves')
    await b.p.locator('.ct-bookaside .ct-lot').first().waitFor()
    await b.p.locator('.ct-lot[data-id="7137"]').click({ button: 'right' })
    await b.p.locator('[data-press-menu] button').first().click()
    await stage(b)
    assert.equal(await b.ct('rawStack').inputValue(), 'cargo7137')
    await snap(b, 'gas')
    await cycle(a, 1, 3).click()
    await a.wait(() => !messages.self?.systems?.runs?.find((r) => r.slot === 1)?.repeat)
  } catch (err) {
    await a.snapshot('host-error')
    await b.snapshot('crew-error')
    console.error(
      'miner',
      await b.read(() => [
        document.querySelector('#dialog[open]')?.innerText?.slice(0, 370),
        messages.notice?.text,
        messages.fleetServices?.options,
      ]),
    )
    throw err
  }
})

await scene('foundryStation', async (a) => {
  await open(a)
  assert.equal(await a.read(() => messages.systemReadings.gas), 89)
  await a.pick('rawStack', 'vault7135')
  await snap(a, 'vault')
  await a.hit('mill')
  await yes(a)
  await a.wait(() => !messages.systemReadings.crates.some((x) => x.item === 7135 && x.vault))
  assert.deepEqual((await quantities(a))[7135], [2, 0, 0])
  await a.pick('rawStack', 'vault8506')
  await a.input('lotsvault8506', 1)
  assert.ok(await a.cmd('mill').isDisabled())
  await a.hit('fullStack')
  await a.hit('mill')
  assert.match(await a.p.locator('#checkBody').innerText(), /损失 11 份气云/)
  await snap(a, 'bottle')
  await yes(a)
  await a.wait(() => !messages.systemReadings.crates.some((x) => x.item === 8506 && x.vault))
  await a.pick('rawStack', 'vault7712')
  await a.input('lotsvault7712', 1)
  assert(await a.cmd('mill').isDisabled())
  await a.hit('fullStack')
  await a.hit('mill')
  assert.match(await a.p.locator('#checkBody').innerText(), /损失 11 份气云/)
  await snap(a, 'yield')
  await yes(a)
  await a.wait(() => !messages.systemReadings.crates.some((x) => x.item === 7712 && x.vault))
  await a.pick('rawStack', 'cargo0')
  await a.hit('press', '批量压缩')
  await a.hit('press', '选择可用原料')
  await a.hit('millBatch')
  await yes(a)
  await a.wait(() => messages.systemReadings.crates.some((x) => x.item === 7708 && x.cargo === 9))
  await a.p.reload()
  await a.wait(() => messages.self?.docked && !!messages.brief)
  await open(a)
  assert.deepEqual((await quantities(a))[7708], [9, 0, 0])
})
