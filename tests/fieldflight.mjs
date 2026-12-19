// Chrome-only, isolated checkpoint. Exercise the actual quote and scanner
// controls. No reading the unobserved server positions or bypassing timers.
import { game } from './harness.mjs'
import { readFileSync } from 'node:fs'
const academy = JSON.parse(readFileSync('internal/sim/enrollment.json'))
const novice = process.env.BACKGROUND !== undefined
const choice = Number(process.env.BACKGROUND || '0')
async function enroll(p) {
  await p.locator('[data-faction="' + choice + '"]').click()
  await p.locator('.og-next').click()
  await p.locator('[data-blood="1"]').click()
  await p.locator('[data-school="0"]').click()
  await p.locator('[name=callsign]').fill('银河试航' + choice)
  await p.locator('.og-enter').click()
}

import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const { p, click, wait, open, tab, close, snapshot } = await pilot(1440, 900, novice ? undefined : 0)
    const cmd = (key) => '#content [data-cmd="' + key + '"]'
    const signal = async (key) =>
      p
        .locator(cmd('signal'))
        .filter({ hasNotText: '未开放' })
        .evaluateAll(
          (buttons, k) => buttons.some((n) => JSON.parse(n.dataset.meta).mode === k && !n.disabled),
          key,
        )
    const press = async (key) => {
      const b = p.locator(
        cmd('signal') +
          '[data-meta*=":' +
          String.fromCharCode(92) +
          '"' +
          key +
          String.fromCharCode(92) +
          '""]',
      )
      await b.first().click({ timeout: 12500 })
    }
    const observe = () => p.evaluate(() => messages.survey)
    await open('scan')
    await tab('signal')
    if (!novice) await wait(() => messages.survey?.rows?.length > 6)
    else {
      await wait(() => messages.survey?.rows?.length > 0 && document.querySelector('[data-cmd=outer]'))
      const start = await p.evaluate(() => [
        messages.self.credits,
        messages.scene.sector.id,
        messages.scene.sector.name,
      ])
      console.log('new', start)
      assert.ok(academy.landings.includes(start[1]))
      await snapshot('ready')
    }
    await click(cmd('quote'))
    await wait(() => messages.workshop?.quote?.action === 'supplyScan')
    const q = await p.evaluate(() => messages.workshop.quote)
    if (novice) await snapshot('kit')
    assert(!q.blocked && q.charge > 0 && Object.values(q.cargo).includes(8))
    await click(cmd('commit'))
    await wait(() => messages.survey?.powered && messages.survey.array === 8)
    if (novice) await snapshot('kitboard')
    await click(cmd('castoff'))
    await wait(() => messages.self && !messages.self.docked)
    if (novice) {
      await wait(() => document.querySelector('[data-cmd=outer]'))
      const leave = JSON.parse(await p.locator('[data-cmd=outer]').first().getAttribute('data-meta')).exit
      console.log('course', leave)
      await p.waitForTimeout(2000)
      await snapshot('exit')
      await click(cmd('outer'))
      await wait((to) => messages.scene?.sector?.id === to, leave.at(-1), 240000)
      await wait(() => !['spool', 'jump', 'cross', 'slip'].includes(messages.self?.action))
      await p.waitForTimeout(2800)
      await snapshot('beyond')
      await p.keyboard.press('Shift+x')
      await wait(
        (to) => messages.survey?.realm === to && document.querySelector('[data-cmd=signal]'),
        leave.at(-1),
      )
      console.log('exited', await p.evaluate(() => messages.scene.sector.name))
      const cloak = await p.evaluate(() => messages.scene?.reception?.[messages.self.id])
      assert(cloak <= 300 && cloak > 0)
      console.log('Arrival protection', cloak)
      await wait(() => document.querySelector('.ct-arrival [data-cmd=revealHold]'))
      assert.equal(await signal('pulse'), false)
      await snapshot('veilscan')
      await click(cmd('revealHold'))
      await click('[data-do=yes]')
      await wait(() => !messages.scene?.reception?.[messages.self?.id])
      await wait(() => !document.querySelector('.ct-arrival'))
      await p.waitForTimeout(500)
    }
    const scan = async () => {
      await press('pulse')
      await wait(() => messages.survey?.ready > 0)
      const ready = (await observe()).ready
      await wait((t) => messages.survey?.time >= t && !messages.survey.ready, ready, 21000)
      const rows = (await observe()).rows
      console.log('Progress', rows.map((r) => r.code + ' ' + (r.group || '?') + ' ' + r.percent).join(' / '))
      return rows
    }
    let rows = await scan()
    await snapshot('array')
    const guesses = []
    const skipped = new Set()
    const need = process.env.SW_SECOND_LANE === '1' ? 2 : 1
    const desired = (r) => r.group === '虫洞' && !skipped.has(r.code)
    const complete = () => rows.filter((r) => r.group === '虫洞' && r.known).length >= need
    for (let rounds = 0; rounds < 32 && !complete(); rounds++) {
      for (const r of rows) if (r.group === '虫洞' && r.known) skipped.add(r.code)
      const row =
        rows.find(desired) ||
        rows
          .filter((r) => !r.public && !r.group && !guesses.includes(r.code))
          .sort((a, b) => b.percent - a.percent)[0]
      assert.ok(row, 'there must be at least one scannable wormhole in a populated ordinary system')
      await click('[data-signal="' + row.code + '"]')
      if (!row.group) {
        await p.locator('.ct-steps .btn').filter({ hasText: /^8$/ }).click()
        guesses.push(row.code)
      } else await click(cmd('fix'))
      rows = await scan()
    }
    const row = rows.find((r) => r.known && desired(r))
    assert.ok(row)
    await click('[data-signal="' + row.code + '"]')
    await press('warp')
    await wait(() => messages.scene?.sector.orbit >= 2 ** 27, null, 52000)
    await wait(() => messages.survey?.hole && messages.scene.entities.some((e) => e.kind === 'hole'))
    const mouth = await observe()
    await snapshot('tunnel')
    await press('save')
    await wait(() => messages.brief?.career?.markers?.some((m) => m.orbit === messages.survey.site))
    const near = async () => {
      if (await signal('through')) return
      await p.locator('[data-cmd=siteAction]').filter({ hasText: '接近' }).click()
      await wait(
        () =>
          Math.hypot(
            messages.scene.entities.find((e) => e.id === messages.self.id)?.x,
            messages.scene.entities.find((e) => e.id === messages.self.id)?.y,
            messages.scene.entities.find((e) => e.id === messages.self.id)?.z || 0,
          ) < 4.98,
        null,
        75000,
      )
    }
    await near()
    await press('through')
    await click('[data-do=yes]')
    await wait(
      ([id, realm]) =>
        messages.survey?.hole?.id === id &&
        messages.survey?.realm !== realm &&
        messages.scene.sector.orbit === messages.survey.site &&
        (messages.survey.realm >= 4096 || messages.survey.realm === messages.scene.sector.id),
      [mouth.hole.id, mouth.realm],
    )
    const night = await observe()
    assert.equal(night.hole.return, true)
    const deep = !mouth.hole.to.includes('航区')
    assert.equal(night.realm >= 4096, deep)
    assert.equal(await p.evaluate(() => messages.scene.sector.security === -1), deep)
    if (!novice) assert.equal(deep, need === 2)
    console.log('Arrived', night.name, night.class, night.effect)
    await wait(() => document.querySelector('.ct-arrival') && messages.scene?.reception?.[messages.self?.id])
    const ticks = await p.evaluate(() => messages.self.gateWait)
    assert.ok(ticks > 0 && ticks <= 50)
    assert.equal(await signal('through'), false)
    await snapshot('inside')
    await press('save')
    await wait(() => messages.brief?.career?.markers?.length === 2)
    await close()
    await snapshot('night')
    await click('#veil-open')
    await wait(() => document.querySelector('#shade-panel[open]')?.innerText.includes('虫洞抵达保护'))
    await snapshot('protection')
    await click('#shade-panel [data-veil=close]')
    await wait(() => !messages.self.gateWait)
    assert.ok(await p.evaluate(() => messages.scene.reception?.[messages.self.id] > 0))
    if (deep) {
      await wait(() => messages.brief?.offers?.length === 0 && messages.scene.neighbors.length === 0)
      await open('tasks')
      await tab('offers')
      await wait(() => document.querySelector('#content').textContent.includes('没有委托站'))
      await close()
    }
    await p.keyboard.press('Shift+X')
    await wait(() => !!document.querySelector('.ct-hole'))
    await wait(() => !document.querySelector('.ct-hole')?.innerText.includes('通道交接中'))
    assert.ok(night.hole.centerM >= 4000 && night.hole.centerM <= 14000)
    const distance = await p.evaluate(() => {
      const a = messages.scene.entities.find((e) => e.id === messages.self.id)
      return Math.hypot(a.x, a.y, a.z || 0)
    })
    console.log(
      'Exit radius',
      distance.toFixed(3),
      'centre',
      night.hole.centerM,
      'in range',
      night.hole.inRange,
    )
    assert.ok(distance >= 2.49 && Math.abs(distance - night.hole.centerM / 1000) <= 5.01)
    if (!night.hole.inRange) {
      await near()
      await wait(() => !messages.scene.reception?.[messages.self.id])
      await wait(() => messages.survey?.hole?.inRange)
    } else {
      assert.ok(await p.evaluate(() => !!messages.scene.reception?.[messages.self.id]))
    }
    await press('through')
    await click('[data-do=yes]')
    await wait(
      ([id, realm]) =>
        messages.survey?.realm === realm &&
        messages.scene.sector.id === realm &&
        messages.survey?.site === id &&
        messages.scene.sector.orbit === id,
      [mouth.site, mouth.realm],
      26000,
    )
    assert.ok((await observe()).hole.lock > (await observe()).time)
    await close()
    await wait(() => messages.scene?.reception?.[messages.self.id] > 0)
    await click('#veil-open')
    await click('#shade-panel [data-veil=ask]')
    await click('#shade-panel [data-veil=reveal]')
    await wait(() => !messages.scene?.reception?.[messages.self.id])
    await open('map')
    await tab('bookmarks')
    await wait(() => document.querySelector('#content').textContent.includes('返程'))
    await snapshot('bookmarks')
    console.log('PASS measured exploration, working pin, wormhole return and polarization')
  },
  novice ? { enroll } : { states: [{ Docked: true }] },
)
