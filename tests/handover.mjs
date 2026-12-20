// Two independent sessions race for one slot on a temporary team.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const seed = await chartworld('berthwatch')
const [a, b] = seed.pilotIds
const at = (n) => '.seat-node[data-seat="' + n + '"]'
const confirm = '[data-do="changeSeat"]'
const leave = '[data-do="leave"]'
const undock = '#services .portbuttons [data-act="undock"]'
const popup = '#mooring-detail:popover-open'
const read = (p) =>
  p.evaluate(() => [
    messages.fleet?.code,
    messages.fleet?.members?.map((m) => m.seat),
    messages.self?.change,
    messages.self?.portClock,
    document.querySelector('.seat-limit')?.innerText,
    document.querySelector('#toasts')?.innerText,
  ])
await game(
  async (pilot, errors) => {
    const [first, second] = await Promise.all([pilot(1600, 1000, 0), pilot(1280, 800, 1)])
    const { p, click, wait, snapshot } = first
    const team = [first, second]
    const ready = (u) =>
      u.wait(
        () =>
          messages.self &&
          !messages.self.change &&
          !document.querySelector('[data-do="changeSeat"]')?.disabled,
      )
    const join = async (u) => {
      await u.p.keyboard.press('f')
      await u.p.fill('#fleetName', '南十字测绘队')
      await u.p.locator('#fleetName').press('Enter')
      await u.wait(
        () =>
          messages.self.change?.cause === 'join' &&
          document.querySelectorAll('.seat-node').length === 12,
      )
    }
    const layout = async (u) =>
      u.p.evaluate(() => {
        const root = document.querySelector('.seat-map')
        const box = root.getBoundingClientRect()
        const cells = [...root.querySelectorAll('.seat-node')].map((e) => e.getBoundingClientRect())
        return [
          root.scrollWidth <= root.clientWidth + 1,
          box.left >= 0 && box.right <= innerWidth,
          cells.every((r, i) =>
            cells.every(
              (m, j) =>
                i === j ||
                m.left >= r.right ||
                m.top >= r.bottom ||
                m.bottom <= r.top ||
                m.right <= r.left,
            ),
          ),
          cells[0].x > cells[6].x && cells[3].y < cells[9].y,
        ]
      })
    try {
      const start = Date.now()
      await join(first)
      await join(second)
      await wait(
        () =>
          messages.fleet?.members.length === 2 &&
          document.querySelectorAll('.seat-node.occupied').length === 2,
      )
      await click(at(2))
      assert.ok(await p.isDisabled(confirm))
      await click(at(7))
      await second.click(at(7))
      for (const u of team) {
        assert.ok(await u.p.isDisabled(confirm))
        assert.ok(await u.p.isDisabled(leave))
        assert.match(await u.p.locator('.seat-bearing').innerText(), /180°/)
        assert.deepEqual(await layout(u), [true, true, true, true])
      }
      assert.ok(await p.isDisabled(undock))
      await click('[data-do=roster]')
      await wait(
        () =>
          document.querySelector('.seat-node[data-seat="7"]')?.getAttribute('aria-pressed') === 'true',
      )
      await snapshot('request')
      await second.snapshot('wingman')
      await first.close()
      await click('#mooring-seal')
      await wait(
        () =>
          document.querySelector('#mooring-detail:popover-open [data-origin]')?.textContent ===
          '加入舰队',
      )
      assert.equal(await p.locator(popup + ' [data-guard]').isVisible(), false)
      await snapshot('acceptance')
      await p.keyboard.press('Escape')
      await p.keyboard.press('f')
      await click(at(7))
      await Promise.all(team.map(ready))
      assert.ok(Date.now() - start >= 9500)
      await snapshot('unlocked')
      // Both pilots aim while the slot is still free. The losing button
      // may already be disabled when the second pointer arrives.
      const points = await Promise.all(team.map((u) => u.p.locator(confirm).boundingBox()))
      const t = Date.now()
      await Promise.all(
        team.map((u, i) => {
          const box = points[i]
          return u.p.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        }),
      )
      for (const u of team)
        await u.wait(() => messages.fleet?.members.filter((x) => x.seat === 7).length === 1)
      const winner = await p.evaluate(() => messages.fleet.members.find((m) => m.seat === 7).id)
      const x = winner === a ? first : second,
        y = x === first ? second : first
      assert.ok([a, b].includes(winner))
      await x.wait(
        () =>
          messages.self.change?.cause === 'seat' &&
          document.querySelector('.seat-node.mine[data-seat="7"]'),
      )
      await y.wait(() => document.querySelector('.seat-node.occupied:not(.mine)[data-seat="7"]'))
      assert.equal(await y.p.evaluate(() => !!messages.self.change), false)
      await y.click(at(7))
      assert.ok(await y.p.isDisabled(confirm))
      await x.snapshot('handover')
      await y.snapshot('reserved')
      await x.close()
      await x.click('#mooring-seal')
      await x.wait(
        () =>
          document.querySelector('#mooring-detail:popover-open [data-origin]')?.textContent ===
          '变更会合席位',
      )
      await x.snapshot('transfer')
      const normal = y.p.viewportSize()
      for (const [width, height] of [
        [1024, 768],
        [840, 610],
        [650, 400],
        [598, 776],
        [430, 920],
        [360, 820],
        [320, 640],
        [1920, 1080],
      ]) {
        await y.p.setViewportSize({ width, height })
        await y.p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        )
        assert.deepEqual(await layout(y), [true, true, true, true], width + ' / ' + height)
        if (width === 430) {
          await y.p.locator('.seat-map').scrollIntoViewIfNeeded()
          await y.snapshot('narrow')
        }
      }
      await y.p.setViewportSize(normal)
      await x.wait(
        () => !messages.self.change && !document.querySelector('#mooring-detail:popover-open'),
      )
      const duration = Date.now() - t
      assert.ok(duration > 9300 && duration < 16000)
      await y.click(leave)
      await y.wait(
        () =>
          messages.self.change?.cause === 'leave' &&
          !messages.fleet.code &&
          document.querySelector('#fleetName'),
      )
      await x.wait(() => messages.fleet.members.length === 1 && messages.fleet.members[0].seat === 7)
      assert.ok(await y.p.isDisabled('[data-form=fleet] button'))
      await y.snapshot('depart')
      if (x === first) {
        await wait(() => !document.querySelector('#services .portbuttons [data-act=undock]').disabled)
        await click(undock)
        await wait(() => messages.self.portClock?.hold && !messages.self.docked)
        await click('#mooring-seal')
        await wait(
          () =>
            document.querySelector('#mooring-detail:popover-open [data-origin]')?.textContent ===
            '泊位交接',
        )
      }
      console.log(
        'PASS two browsers, roster refresh, seat reservation, occupied, timer, leave, remaining seats',
        duration,
        'ms',
        x === first ? 'in port' : 'in flight',
      )
    } catch (e) {
      console.log('orders', await Promise.all(team.map((x) => read(x.p))), errors.slice(0, 4))
      await Promise.all(team.map((u, i) => u.snapshot('failure' + i)))
      throw e
    }
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER },
)
