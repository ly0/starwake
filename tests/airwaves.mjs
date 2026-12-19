import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
const catalog = JSON.parse(await readFile('internal/sim/catalog.json'))
const voyage = process.argv.includes('--voyage')
const flat = process.argv.includes('--flat')
const narrow = process.argv.includes('--touch')
const trail = []
await game(
  async (pilot, errors) => {
    const { p, click, open, close, wait, snapshot, action } = await pilot(
      ...(narrow ? [390, 844] : [1536, 920]),
    )
    const button = '#air-live [data-air="0"]'
    const book = '#content [data-air="0"]'
    const shot = async (key) => snapshot('air-' + (narrow ? 'phone' : flat ? 'flat' : 'view') + '-' + key)
    const bridge = async () => {
      if (await p.locator('#dialog').isVisible()) await close()
      if (await p.locator('#mission.collapsed').isVisible()) await click('[data-act=collapseMission]')
    }
    const choice = async (text) => {
      await bridge()
      if (!(await p.locator('#air-live').isVisible())) await open('tasks')
      const handle = p.locator((await p.locator('#dialog').isVisible()) ? book : button)
      await handle.waitFor({ state: 'visible' })
      assert.ok((await handle.innerText()).includes(text), (await handle.innerText()) + ' not ' + text)
      return handle
    }
    const use = async (text) => (await choice(text)).click()
    const claim = async (idx) => {
      await wait(
        (i) =>
          messages.brief.career.chapter === i &&
          document.querySelector('#air-live')?.dataset.stage === 'ready',
        idx,
        40000,
      )
      const ctl = await choice('领取')
      const id = await p.evaluate(() => messages.self.id)
      const before = await p.evaluate(() => messages.self.credits)
      const baseline = await p.evaluate(() => messages.self.action)
      await ctl.evaluate((b) => {
        b.click()
        b.click()
      })
      await wait((j) => messages.brief.career.chapter === j + 1, idx)
      await wait((v) => messages.self.credits === v, before + catalog.campaign[idx].reward)
      if (idx === 1 || idx === 2) assert.ok(await p.evaluate(() => messages.self.docked))
      const report = await p.evaluate(() => ({
        i: messages.brief.career.chapter,
        balance: messages.self.credits,
        action: messages.self.action,
        orders: window.airOrders.filter((c) => c.op === 'chapter').map((c) => c.item),
      }))
      assert.equal(id, await p.evaluate(() => messages.self.id))
      assert.deepEqual(
        report.orders,
        Array.from({ length: idx + 1 }, (_, i) => i),
      )
      trail.push([idx + 1, baseline, report.action, report.balance])
      await p.waitForTimeout(870)
    }
    assert.equal(await p.getAttribute('#air-call', 'aria-pressed'), 'false')
    const owner = await p.evaluate(() => messages.self.id)
    await p.evaluate(() => {
      window.airOrders = []
      const raw = WebSocket.prototype.send
      WebSocket.prototype.send = function (msg) {
        if (typeof msg === 'string') {
          const { op, item } = JSON.parse(msg)
          if (op && op !== 'hello') window.airOrders.push({ op, item })
        }
        return raw.call(this, msg)
      }
    })
    if (narrow) {
      await bridge()
      await p.tap('#air-call')
    } else {
      await p.keyboard.press('Alt+x')
    }
    await wait(() => document.querySelector('#air-live [data-air]'))
    await p.waitForTimeout(500)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    assert.equal(
      (
        await p.evaluate(() =>
          airOrders.filter((c) =>
            ['mine', 'dock', 'chapter', 'scan', 'boost', 'stop', 'tune', 'buy', 'produce', 'refit'].includes(
              c.op,
            ),
          ),
        )
      ).length,
      0,
    )
    await shot('01')
    assert.equal(await p.locator('#air-live .air-signal').count(), 0)
    await use('折航至星砂矿带')
    await wait(() => messages.self.action === 'cross')
    await wait(() => messages.scene.sector.orbit === 30 && messages.self.action === 'idle', null, 45000)
    await click('#air-live .air-signal')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await use('采集')
    await wait(() => messages.self.action === 'mine' && messages.self.speed >= 750)
    await wait(
      () => document.querySelector('.air-plot path[stroke-dasharray]')?.getAttribute('d')?.length > 30,
    )
    await p.waitForTimeout(790)
    await shot('02')
    await p.keyboard.press('Space')
    await wait(
      () =>
        messages.self.action === 'idle' &&
        messages.self.speed > 0 &&
        document.querySelector('#air-live').innerText.includes('滑行剩余'),
    )
    await shot('03')
    await p.waitForTimeout(650)
    await use('采集')
    await wait(() => messages.self.cargo >= 20, null, 30000)
    if (voyage) await wait(() => messages.self.cargo >= 55, null, 22000)
    await shot('04')
    await claim(0)
    assert.equal(await p.evaluate(() => messages.self.docked), false)
    await use('折航回主港')
    await wait(() => messages.self.action === 'cross')
    await wait(() => messages.self.action === 'dock' || messages.self.docked, null, 40000)
    await shot('05')
    await wait(() => messages.self.docked, null, 45000)
    await claim(1)
    await use('玻璃蓝图')
    await action('produce')
    await wait(() => messages.brief.career.jobs?.length === 1)
    await close()
    await choice('生产队列')
    await shot('06')
    await use('生产队列')
    await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 24000)
    await action('collect')
    await wait(() => messages.brief.career.items[6] === 5)
    await close()
    await claim(2)
    await use('离港')
    await wait(() => !messages.self.docked)
    await p.waitForTimeout(510)
    await use('发射探针')
    await wait(() => messages.self.sectorScan)
    await shot('07')
    await wait(() => messages.scene.entities.filter((e) => e.kind === 'echo').length === 2)
    await claim(3)
    await use('接近解码')
    await p.keyboard.press('3')
    await wait(() => messages.self.signal, null, 45000)
    await shot('08')
    for (let stage = 0; stage < 3; stage++) {
      await wait(
        (n) =>
          (messages.self.sync || 0) === n &&
          document.querySelector('.tones button')?.dataset.index === String(n),
        stage,
      )
      const j = await p.evaluate(() => {
        const line = document.querySelector('.wave polyline').getAttribute('points')
        return [...document.querySelectorAll('.tones polyline')].findIndex(
          (x) => x.getAttribute('points') === line,
        )
      })
      assert.ok(j >= 0)
      await p.locator('.tones button').nth(j).click()
    }
    await wait(() => messages.brief.career.items[5] >= 1 && messages.self.action === 'idle')
    await claim(4)
    await shot('09')
    if (voyage) {
      const { airVoyage } = await import('./airvoyage.mjs')
      await airVoyage({ p, click, open, close, action, wait, shot, use, claim, owner })
      assert.deepEqual(errors, [])
      return
    }
    await p.reload()
    await wait(
      (id) =>
        messages.self?.id === id &&
        messages.brief?.career?.chapter === 5 &&
        document.querySelector('#air-call')?.getAttribute('aria-pressed') === 'true',
      owner,
    )
    await bridge()
    await wait(() => document.querySelector('#air-live')?.dataset.stage === 'kill')
    await click('#air-call')
    await wait(() => !document.querySelector('#air-live')?.firstChild)
    await p.reload()
    await wait(
      () =>
        messages.brief?.career?.chapter === 5 &&
        document.querySelector('#dossier button') &&
        !document.querySelector('#air-call')?.hidden,
    )
    assert.equal(await p.getAttribute('#air-call', 'aria-pressed'), 'false')
    assert.deepEqual(errors, [])
    console.log(
      'PASS guided live flight, no order on open, manual stop, lossless double click, five rewards, nine scenes, persisted preference',
      JSON.stringify(trail),
    )
  },
  { touch: narrow, gpu: !flat },
)
