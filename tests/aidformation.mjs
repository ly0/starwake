// One instrumented Chrome pilot and eleven independent protocol clients.
// The training endpoint is not involved. All positions are in kilometres.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const world = await chartworld('ship-system/aid')
const team = '极光航道'
const names = ['霁川', '雁回', '飞霜', '凌烟', '远志', '砚山', '千帆', '轻舟', '夏至', '原野', '月湖', '昭明']
const arcs = [
  [-21, 34, 8],
  [-36, 21, -5],
  [-52, 27, 3],
  [-89, 53, 15],
  [-110, 33, 9],
  [-125, 58, -22],
  [-94, 94, -11],
  [-31, 92, 17],
  [-5, 101, -29],
]
for (const [j, [X, Y, Z]] of arcs.entries()) {
  const seed = structuredClone(world.states[2 - (j % 2)])
  world.states.push({ ...seed, X, Y, Z })
  world.pilotIds.push('uf' + (j + 1).toString().padStart(15, '0'))
}
world.pilotNames = names
const ids = world.pilotIds
const group = '#aidwatch [data-aw=group]'
const btn = (n, key) => '#aidwatch .aw-people [data-wingman="' + ids[n] + '"] [data-aw="' + key + '"]'
await game(
  async (pilot, errors, companion) => {
    const a = await pilot(1712, 1040, 0)
    const { p, click, wait, snapshot } = a
    await p.keyboard.press('f')
    await p.fill('#fleetName', team)
    await p.locator('#fleetName').press('Enter')
    await click('#content [data-do=aidWatch]')
    const others = []
    for (let i = 1; i < 12; i++) {
      const x = await companion(i)
      others.push(x)
      x.send('fleet', { text: team })
      await wait((n) => messages.fleet?.members.length === n, i + 1)
    }
    await wait(() => messages.fleetVitals?.ships?.length === 11)
    await click(btn(1, 'focus'))
    await click(group)
    const frame = async (count, tag, extra = false) => {
      await wait(
        (n) => document.querySelector('#world').dataset.supportEye?.split(' / ').length === n,
        count,
      )
      await p.waitForTimeout(1490)
      const check = await p.evaluate(() => {
        const rect = document.querySelector('#aidwatch').getBoundingClientRect()
        const group = document
          .querySelector('#world')
          .dataset.supportEye.split(' / ')
          .map((v) => v.split(' ').map(Number))
        const clips = group.filter(
          ([x, y, z]) =>
            x < 0 ||
            y < 0 ||
            x >= innerWidth ||
            y >= innerHeight ||
            z < -1 ||
            z > 1 ||
            (x > rect.left && y > rect.top && x < rect.right && y < rect.bottom),
        )
        const labels = [...document.querySelectorAll('.aw-labels span:not([hidden])')].map(
          (el) => el.textContent,
        )
        return {
          clips,
          labels,
          heading: document.querySelector('.local-pair strong')?.textContent,
          tracks: messages.self.sensors?.tracks?.length || 0,
        }
      })
      assert.equal(check.tracks, 0)
      if (count >= 11) assert(await p.isVisible('.aw-labels i'))
      assert.deepEqual(check.clips, [])
      assert(check.heading.includes(count + ' 艘'))
      if (count > 2) assert(check.labels.length >= Math.min(2, count - 1))
      if (extra) assert(check.labels.some((x) => x.includes('雁回')))
      console.log(tag, count, check.labels.length)
      await snapshot('fleet-' + tag)
    }
    await frame(12, 'total', true)
    // Drag the watch panel while remaining on the same subject.
    const bar = await p.locator('#aidwatch .aw-head strong').boundingBox()
    await p.mouse.move(bar.x + 6, bar.y + 6)
    await p.mouse.down()
    await p.mouse.move(1095, 175, { steps: 11 })
    await p.mouse.up()
    await frame(12, 'starboard')
    await p.setViewportSize({ width: 1280, height: 800 })
    await frame(12, 'compact')
    await p.setViewportSize({ width: 1712, height: 1040 })
    others[10].send('fleet', { text: '' })
    await wait(() => messages.fleet?.members.length === 11)
    await frame(11, 'departure')
    others[10].send('fleet', { text: team })
    await wait(() => messages.fleet?.members.length === 12)
    await frame(11, 'rejoined')
    await click(group)
    await wait(() => !document.querySelector('#world').dataset.supportEye)
    await click(btn(1, 'star'))
    await click(btn(2, 'star'))
    await click('#aidwatch [data-aw=priority]')
    await click(group)
    await frame(3, 'favourites', true)
    others[0].send('fleet', { text: '' })
    await wait(
      () => messages.fleet?.members.length === 11 && !document.querySelector('#world').dataset.supportEye,
    )
    await wait(() => !document.querySelector('.aw-labels span'))
    assert(await p.isVisible(group))
    assert.deepEqual(errors, [])
    console.log(
      'PASS twelve seats, live fleet, resize, drag, leave/rejoin, two stars, release and zero locks',
    )
  },
  { ...world, serverBinary: process.env.SW_SYSTEM_SERVER },
)
