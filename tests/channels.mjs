import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const ids = ['u0000000000012891', 'u0000000000012892']
const row = (id) => '#rows [data-select="' + id + '"]'
const card = (n) => '#locks [data-channel-slot="' + n + '"]'
const station = 'o14-port'
const actor = ids[1]
const mobile = process.argv.includes('--touch')
await game(
  async (pilot, errors, companion) => {
    const partner = await companion(1)
    const { p, click, wait, snapshot } = await pilot(mobile ? 390 : 1600, mobile ? 844 : 960, 0)
    const bank = () =>
      p
        .locator('#locks > div')
        .evaluateAll((nodes) =>
          nodes.map((n) => [Number(n.dataset.channelSlot), n.dataset.contact]),
        )
    const choose = async (number, id) => {
      await p.keyboard.press('Shift+' + number)
      await wait((id) => document.querySelector('#locks .chosen')?.dataset.contact === id, id)
      assert.equal(await p.locator(card(number) + ' .subject').getAttribute('aria-pressed'), 'true')
    }
    if (mobile) await click('[data-act=collapseList]')
    await click(row(actor))
    await click('#commands [data-act=lock]')
    await wait(() => document.querySelector('#locks [data-acquiring]'))
    const raw = await p.evaluate(
      (id) => [
        messages.self.sensors.tracks[0],
        document.querySelector('[data-entity="' + id + '"]')?.dataset.scan,
      ],
      actor,
    )
    assert(raw[0].left > 0 && raw[0].id === actor)
    if (!mobile) {
      await wait(
        (id) => document.querySelector('[data-entity="' + id + '"]')?.dataset.scan?.includes('s'),
        actor,
      )
    }
    await snapshot(mobile ? 'pair-hand' : 'pair')
    for (const id of ['o14-a3', 'o14-a2', 'o14-g1']) {
      if (mobile) {
        await p.locator(row(id)).tap()
        await p.locator('#commands [data-act=lock]').tap()
      } else await p.locator(row(id)).click({ modifiers: ['Shift'] })
      await wait(
        (id) => [...document.querySelectorAll('#locks>div')].some((n) => n.dataset.contact === id),
        id,
      )
    }
    if (mobile) await click('[data-act=collapseList]')
    await choose(2, 'o14-a3')
    await snapshot(mobile ? 'bank-hand' : 'bank')
    await wait(() => document.querySelectorAll('#locks [data-locked]').length === 4)
    assert.deepEqual(await bank(), [
      [1, actor],
      [2, 'o14-a3'],
      [3, 'o14-a2'],
      [4, 'o14-g1'],
    ])
    const start = await p.evaluate(() => [messages.self.speed, messages.self.action])
    assert.deepEqual(start, [0, 'idle'])
    const widths = mobile
      ? [
          [320, 568],
          [360, 740],
          [390, 844],
          [430, 932],
          [844, 390],
          [768, 1024],
        ]
      : [
          [900, 650],
          [1024, 768],
          [1170, 870],
          [1280, 720],
          [1366, 768],
          [1440, 900],
          [1536, 900],
          [1728, 1096],
        ]
    for (const [width, height] of widths) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(125)
      const boxes = await p.evaluate(() => {
        const list = document.querySelector('#locks')
        const b = list.getBoundingClientRect(),
          next = document.querySelector('#overview').getBoundingClientRect()
        return [
          list.scrollWidth - list.clientWidth,
          innerWidth < 900 || b.right < next.left,
          [...list.children].every((el) => {
            const r = el.getBoundingClientRect(),
              btn = el.querySelector('[data-unlock]'),
              c = btn.getBoundingClientRect()
            return (
              r.width >= 56 &&
              r.left >= b.left - 0.5 &&
              r.right <= b.right + 0.5 &&
              document
                .elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)
                ?.closest('[data-unlock]') === btn
            )
          }),
        ]
      })
      assert.deepEqual(boxes, [0, true, true], 'layout ' + width + ' ' + JSON.stringify(boxes))
    }
    await p.setViewportSize({ width: mobile ? 390 : 1600, height: mobile ? 844 : 960 })
    await click(card(3) + ' [data-unlock]')
    await wait(() => document.querySelectorAll('#locks [data-contact]').length === 3)
    assert.deepEqual(await bank(), [
      [1, actor],
      [2, 'o14-a3'],
      [4, 'o14-g1'],
    ])
    await choose(4, 'o14-g1')
    await p.keyboard.press('Shift+3')
    assert.equal(await p.locator('#locks .chosen').getAttribute('data-contact'), 'o14-g1')
    if (mobile) await click('[data-act=collapseList]')
    await click(row(station))
    await p.keyboard.press('l')
    await wait(() => document.querySelector('#locks [data-locked="o14-port"]'))
    assert.deepEqual(await bank(), [
      [1, actor],
      [2, 'o14-a3'],
      [3, station],
      [4, 'o14-g1'],
    ])
    if (mobile) await click('[data-act=collapseList]')
    await choose(1, actor)
    await p.keyboard.press('Shift+g')
    await wait(
      () =>
        !document.querySelector('#range-console').hidden &&
        document.querySelector('#range-console [data-rd="lift"]').textContent === '+4 km',
    )
    await p.keyboard.press('Shift+g')
    await wait(() => document.querySelector('#range-console').hidden)
    await choose(2, 'o14-a3')
    await p.keyboard.press('F2')
    await wait(() => messages.self.action === 'mine' && messages.self.speed > 270)
    await choose(1, actor)
    await wait(
      () => document.querySelector('#locks [data-channel-slot="2"]')?.dataset.job === '采集待命',
    )
    assert.equal(await p.evaluate(() => messages.self.target), 'o14-a3')
    assert.equal(await p.locator('#locks .chosen').getAttribute('data-contact'), actor)
    await snapshot(mobile ? 'working-hand' : 'working')
    await p.keyboard.press('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
    await p.keyboard.press('Enter')
    await p.keyboard.press('Shift+2')
    assert.equal(await p.locator('#locks .chosen').getAttribute('data-contact'), actor)
    await p.keyboard.press('Escape')
    await p.keyboard.press('Shift+4')
    await wait(() => document.querySelector('#locks .chosen')?.dataset.contact === 'o14-g1')
    await p.keyboard.press('Shift+g')
    await wait(() => !document.querySelector('#range-console').hidden)
    await choose(1, actor)
    // The pilot is still coasting after cancelling extraction. Check the
    // live vertical separation for this frame, including any drift in Z.
    await wait((id) => {
      const mine = messages.scene.entities.find((e) => e.id === messages.self.id)
      const other = messages.scene.entities.find((e) => e.id === id)
      if (!mine || !other) return false
      const dz = (other.z || 0) - (mine.z || 0)
      const lift = document.querySelector('#range-console [data-rd="lift"]').textContent
      return dz > 3 && dz < 5 && lift === '+' + Number(dz.toFixed(2)) + ' km'
    }, actor)
    await choose(3, station)
    await wait(
      ()=>{
         const mine = messages.scene.entities.find(e=>e.id===messages.self.id)
         const site = messages.scene.entities.find(e=>e.id==='o14-port')
         const dz = Math.round(((site.z||0)-(mine.z||0))*1000)
         const actual = document.querySelector('#range-console [data-rd="lift"]').textContent
         return actual === (dz>0?'+':dz<0?'−':'')+Math.abs(dz)+' m'
       },
    )
    await p.keyboard.press('Shift+g')
    partner.close()
    await wait(
      (id) =>
        ![...document.querySelectorAll('#locks [data-contact]')].some(
          (n) => n.dataset.contact === id,
        ),
      actor,
      18000,
    )
    assert.deepEqual(await bank(), [
      [2, 'o14-a3'],
      [3, station],
      [4, 'o14-g1'],
    ])
    console.log(
      'PASS server channels, independent jobs, reuse, recall, departure and',
      widths.length,
      'screen widths',
      errors,
    )
  },
  { states: [{Orbit:14}, { Orbit:14, X: 6, Y: 1, Z: 4 }], pilotIds: ids, touch: mobile },
)

if (!mobile) {
  // Distance and scan updates can arrive between the down and up events.
  // Keep the pressed control for the same contact and discard it on a retarget.
  await game(
    async (pilot, errors, companion) => {
      const partner = await companion(1)
      partner.send('cruise', { origin: 1, x: 0.48, y: -0.64, z: 0.6, value: 32, mode: 'along' })
      const { p, click, wait } = await pilot(1536, 910, 0)
      const approach = '#commands [data-act="approach"]'
      const readout = '#subject > div > small'
      const press = async (selector) => {
        const control = p.locator(selector)
        const box = await control.boundingBox()
        assert(box)
        await control.focus()
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await p.mouse.down()
        const held = await control.elementHandle()
        return async () => {
          const kept = await held.evaluate(
            (node, key) => node.isConnected && node === document.querySelector(key),
            selector,
          )
          await p.mouse.up()
          await held.dispose()
          return kept
        }
      }

      await click(row(actor))
      const releaseLink = await press('.meet-link')
      const distance = await p.locator(readout).textContent()
      await wait((old) => document.querySelector('#subject > div > small')?.textContent !== old, distance)
      assert(await releaseLink(), 'moving contact should retain the parallel control')
      await click('#pass-back')

      await click(row('beacon'))
      await click('#commands [data-act="lock"]')
      await wait(() => document.querySelector('#locks [data-acquiring="beacon"]'))
      const releaseApproach = await press(approach)
      await wait(() => document.querySelector('#locks [data-locked="beacon"]'))
      assert(await releaseApproach(), 'completing the scan should retain the approach button')
      await wait(() => messages.self.action === 'approach' && messages.self.target === 'beacon')
      await p.keyboard.press('Space')
      await wait(() => messages.self.action === 'idle')

      await click(row('t1'))
      await click('#commands [data-act="lock"]')
      await wait(() => document.querySelector('#locks [data-locked="t1"]'))
      await p.keyboard.press('Shift+1')
      await wait(() => document.querySelector('#locks .chosen')?.dataset.contact === 'beacon')
      const releaseOld = await press(approach)
      await p.keyboard.press('Shift+2')
      await wait(() => document.querySelector('#locks .chosen')?.dataset.contact === 't1')
      assert.equal(await releaseOld(), false, 'switching contact should cancel the old click')
      await p.waitForTimeout(530)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      partner.close()
      assert.deepEqual(errors, [])
      console.log('PASS held controls through distance, lock completion and target change')
    },
    { states: [{ X: 10, Y: 35, Z: 13 }, { X: 4, Y: 40, Z: 9 }], pilotIds: ids },
  )
}
