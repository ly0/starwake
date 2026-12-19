// Exercise receipt privacy and all three layers from two real Chrome contexts.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const world = await chartworld('gunner')
world.pilotNames = ['南汐', '迟砚']
const [leader, other] = world.pilotIds
const marker = '#locks [data-locked] .contact-bands:not([hidden])'
const lock = (id) => '#rows [data-select="' + id + '"]'
const capture = async (u) =>
  u.p.evaluate(() => {
    const shot = messages.battle?.rows?.at(-1)
    return {
      hp: [messages.self?.shield, messages.self?.hull, messages.self?.breach],
      subject: document.querySelector('#subject')?.innerText,
      panel: document.querySelector('#battle')?.innerText?.slice(0, 230),
      shot,
      track: messages.self?.sensors?.tracks?.[0],
      notice: document.getElementById('messages')?.innerText?.slice(-180),
      rules: document.getElementById('consequences').open,
      detail: document.getElementById('locks')?.innerText,
    }
  })
const panel = '#battle:not([hidden])'
const paper = (p, action) => p.locator(panel + ' [data-war="' + action + '"]')
async function test(pilot, errors) {
  const [a, b] = await Promise.all([pilot(1600, 960, 0), pilot(1366, 768, 1)])
  const fire = (k) => a.p.keyboard.press('F' + k)
  try {
    await Promise.all([
      a.wait((i) => document.querySelector('#rows [data-select="' + i + '"]'), other),
      b.wait((i) => document.querySelector('#rows [data-select="' + i + '"]'), leader),
    ])
    // Show the incoming strip for the receiver only. Observe both screens
    // before either player opens the log.
    for (const user of [a, b]) {
      await user.p.locator('#battle-open').click({ button: 'right' })
      await user.p.keyboard.press('ArrowRight')
      if (user === b) await user.click('#hit-editor [data-incoming]')
      await user.click('#hit-editor [data-save]')
    }
    await a.p.locator(lock(other)).first().click()
    await a.p.keyboard.press('l')
    await a.wait(() => document.querySelector('#locks [data-acquiring]'))
    const acquiring = await capture(a)
    assert(!acquiring.track?.layers)
    assert.equal(await a.p.locator(marker).count(), 0)
    await a.snapshot('acquiring')
    await a.p.locator(marker).waitFor({ state: 'visible', timeout: 16000 })
    assert.equal(await a.p.locator(marker + ' em').count(), 3)
    const title = await a.p.locator('#locks .subject').first().getAttribute('title')
    assert.match(title, /护盾.*装甲.*结构/)
    await a.snapshot('locked')
    await fire(1)
    await a.wait(() => messages.battle?.rows?.some((r) => r.fire?.group === 1), null, 7000)
    await fire(1)
    await b.wait(() => messages.battle?.rows?.some((r) => r.way === -1))
    const sent = await capture(a),
      received = await capture(b)
    console.log('first return', sent.shot, received.shot)
    assert.equal(received.shot.fire, undefined)
    assert.equal(sent.shot.n, received.shot.n)
    assert.deepEqual(sent.shot.hp, received.shot.hp)
    assert.equal(sent.shot.peer, other)
    assert.equal(received.shot.peer, leader)
    assert.equal(sent.shot.fire.emitter, 0)
    assert.equal(sent.shot.way, 1)
    const rowA = a.p.locator('#hit-strip [data-flow=out]').last()
    const rowB = b.p.locator('#hit-strip [data-flow=into]').last()
    assert.equal(await rowA.locator('bdi').first().textContent(), 'F1')
    assert.equal(await rowB.locator('bdi').first().textContent(), '来袭')
    assert.doesNotMatch(await rowB.textContent(), /F1/)
    assert.equal(await rowA.locator('strong').textContent(), await rowB.locator('strong').textContent())
    assert.equal(
      await rowB.locator('strong').textContent(),
      '−' + sent.shot.hp.reduce((n, h) => n + h, 0),
    )
    await b.p.locator('#battle-open').click()
    await b.p
      .locator(panel + ' .war-into[data-hit]')
      .first()
      .click()
    assert.doesNotMatch(await b.p.locator('#battle .war-facts').innerText(), /F1|命中效率|均衡/)
    await b.snapshot('received')
    await b.p.keyboard.press('Escape')
    await fire(2)
    await a.wait(() => messages.battle?.rows?.some((r) => r.fire?.group === 2), null, 11000)
    await fire(2)
    const slow = await capture(a)
    console.log('delayed return', slow.shot)
    assert.equal(slow.shot.fire.emitter, 2)
    assert(slow.shot.fire.delay >= 800)
    await a.p.keyboard.press('Shift+k')
    const hits = a.p.locator(panel + ' button.war-hit')
    await hits.first().click()
    const facts = await a.p.locator('#battle .war-facts').innerText()
    assert.match(facts, /F2.*飞行/)
    assert.match(facts, /装甲|结构/)
    await a.snapshot('salvos')
    await a.p.locator('#battle input[type=search]').fill('F1')
    assert.equal(await hits.count(), 1)
    await a.p.keyboard.press('Escape')
    assert((await hits.count()) >= 2)
    const [download] = await Promise.all([a.p.waitForEvent('download'), paper(a.p, 'export').click()])
    const record = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(record.pilot, leader)
    assert(record.events.some((x) => x.hp[0]))
    assert(record.events.some((x) => x.hp[1]))
    assert(record.events.some((x) => x.hp[2]))
    assert(record.events.some((x) => x.fire?.delay))
    assert.equal(record.events.length, await hits.count())
    await b.wait(() => messages.self?.breach > 0)
    await b.snapshot('breach')
    await b.p.keyboard.press('Control+F1')
    await b.wait(() => messages.self?.rack?.switches?.repair > 0)
    const pending = await capture(b)
    assert.equal(pending.hp[1], slow.track.layers.left[1] + slow.track.layers.left[2])
    assert.notEqual(pending.shot.effect, 'link')
    await b.wait(
      () => messages.battle?.rows?.some((r) => r.way === 0 && r.effect === 'link'),
      null,
      8000,
    )
    const patch = await capture(b)
    console.log('armor cycle', patch.shot, patch.hp)
    assert(patch.hp[2] > 0 && !patch.shot.hp[0] && patch.shot.hp[1] > 0 && !patch.shot.hp[2])
    await b.p.locator('#battle-open').click()
    await b.snapshot('mending')
    await paper(a.p, 'mini').click()
    await a.snapshot('monitor')
    await paper(a.p, 'mini').click()
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1100, 720],
      [900, 600],
      [721, 438],
      [390, 844],
      [320, 568],
      [568, 320],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.p.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
      const lost = await a.p.evaluate(() => {
        const lost = []
        for (const el of document.querySelectorAll(
          '#battle,#battle button,#battle select,#battle input',
        )) {
          if (!el.checkVisibility() || el.disabled || el.closest('.war-scroll')) continue
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) continue
          if (
            r.x < 0 ||
            r.right > innerWidth ||
            r.y < 0 ||
            r.bottom > innerHeight ||
            !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
            lost.push([el.tagName, el.className, el.dataset.war, r.toJSON()])
        }
        return lost
      })
      assert.deepEqual(lost, [], width + 'x' + height + ' ' + JSON.stringify(lost))
      if (width === 390) await a.snapshot('phone')
    }
    await a.p.setViewportSize({ width: 1440, height: 850 })
    await a.p.reload({ waitUntil: 'domcontentloaded' })
    await a.wait(() => messages.self && !messages.self.class && messages.self.maxHull === 100)
    await a.p.keyboard.press('Shift+k')
    assert.equal(await hits.count(), record.events.length)
    await paper(a.p, 'clear').click()
    await paper(a.p, 'cancel').click()
    assert.equal(await hits.count(), record.events.length)
    await paper(a.p, 'clear').click()
    await paper(a.p, 'erase').click()
    assert.equal(await hits.count(), 0)
    assert.match(await a.p.locator('#battle').innerText(), /尚无交战记录/)
    assert((await b.p.locator('#battle button.war-hit').count()) > 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS acquisition, split layers, delayed F2, per-client privacy, pause, export, viewport, reload, erase',
    )
  } catch (error) {
    for (const [i, u] of [a, b].entries()) {
      console.error('pilot', i, await capture(u))
      await u.snapshot('failure-' + i)
    }
    console.error(errors.slice(0, 4))
    throw error
  }
}
await game(test, world)
