import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const { p, click, snapshot, wait } = await pilot(390, 844, 0)
    const key = (k) => p.keyboard.press(k)
    const check = async (tag) => {
      await p.waitForTimeout(250)
      const bad = await p.evaluate(() => {
        const root = document.getElementById('flightStrip')
        const nodes = Array.from(
          root.querySelectorAll('[data-label],button,.strip-actions,.strip-trace,.strip-panel'),
        )
        const area = root.getBoundingClientRect()
        return nodes
          .filter((n) => {
            const b = n.getBoundingClientRect()
            return (
              b.top < area.top - 1 ||
              b.left < area.left - 1 ||
              b.bottom > area.bottom + 1 ||
              b.right > area.right + 1 ||
              n.scrollWidth > n.clientWidth + 1
            )
          })
          .map((n) => [n.dataset.label || n.className, n.clientWidth, n.scrollWidth])
      })
      console.log(tag, JSON.stringify(bad))
      await snapshot('st-' + tag)
      assert.deepEqual(bad, [])
    }
    await key('h')
    await click('[data-act=flightStrip]')
    await check('phone')
    await key('Escape')
    assert.equal(await p.locator('#flightStrip').isVisible(), false)
    await key('Shift+h')
    await click('[data-strip=next]')
    await wait(() => messages.self.action === 'spool')
    await check('ready')
    await click('[data-strip=brake]')
    await wait(() => messages.self.action === 'idle')
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
    await p.setViewportSize({ width: 320, height: 568 })
    await check('tiny')
    // A disposable second strip exercises capacitor changes without altering the pilot.
    const charging = await p.evaluate(async () => {
      const { flightStrip, counterpart } = await import('/flightstrip.js')
      const { gateDest, stars } = await import('/galaxy.js')
      const copy = document.getElementById('flightStrip').cloneNode(true)
      copy.style.visibility = 'hidden'
      document.getElementById('flightStrip').parentNode.append(copy)
      try {
        const strip = flightStrip(copy)
        const state = {
          self: { action: 'idle', energy: 27.92 },
          scene: { sector: { id: 0, orbit: 0 } },
          me: {},
          entities: [],
          route: { active: () => false },
        }
        const read = (t) => {
          strip.render(state, t)
          const c = copy.querySelector('[data-strip=next]')
          return [c.disabled, c.textContent]
        }
        const answer = [read(1)]
        state.self.energy = 28
        answer.push(read(2))
        state.self.energy = 3
        state.entities = [{ kind: 'gate', distance: 12 }]
        let t = 3
        for (const a of stars) {
          const way = a.gates.find((w) => {
            const dest = stars[gateDest(a, w)]
            return dest.name.length === 4 && dest.security < 0.5 && counterpart(a.id, w)?.other
          })
          if (way === undefined) continue
          state.scene.sector = { id: a.id, orbit: way }
          answer.push(read(t++))
          const bar = copy.querySelector('.strip-actions')
          answer.push(bar.scrollWidth - bar.clientWidth)
          const link = bar.querySelector('[data-strip=link]')
          state.self.energy = 15
          read(t++)
          answer.push(link === bar.querySelector('[data-strip=link]') && !link.disabled)
          break
        }
        return answer
      } finally {
        copy.remove()
      }
    })
    assert.deepEqual(charging, [
      [true, '电容 27/28'],
      [false, '只到门前'],
      [true, '电容 3/28'],
      0,
      true,
    ])
    await click('[data-strip=next]')
    await wait(() => messages.self.action === 'cross')
    await check('speed')
    await wait(() => messages.self.phase > 0.27)
    await check('cruise')
    await p.setViewportSize({ width: 678, height: 328 })
    await check('short')
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle')
    await check('gate')
    await click('[data-strip=link]')
    await wait(() => messages.self.action === 'jump')
    await check('leaving')
    await click('[data-strip=brake]')
    await wait(() => messages.self.action === 'idle')
    await check('stopped')
    assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
    await click('[data-act=flightStrip]')
    assert.equal(await p.locator('#flightStrip').isVisible(), false)
    assert.equal(
      await p
        .locator('body')
        .getAttribute('class')
        .then((x) => x.includes('cinema')),
      true,
    )
    await key('h')
    await key('h')
    assert.equal(await p.locator('#flightStrip').isVisible(), false)
    await key('h')
    console.log(
      'PASS phone launch, shift+H, escape, two cancellations, strip controls and photography',
    )
  },
  { states: [{}] },
)
