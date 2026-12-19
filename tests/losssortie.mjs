import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const seed = await chartworld('operation-3')
const flat = process.argv.includes('--flat')
const crew = process.argv.includes('--crew')
const compact = process.argv.includes('--compact')
const other = structuredClone(seed.states[0])
other.X += 0.8
const quiet = process.argv.includes('--reduced')
const watch = async (u) =>
  u.p.evaluate(() => {
    window.hits = []
    window.testOnSnapshot = (m) => {
      if (m.type === 'battle')
        for (const r of m.rows) if (r.way === 1) window.hits.push({ peer: r.peer, hp: r.hp })
    }
  })
const capture = async (who, id) => {
  const { p } = who
  return p.evaluate((id) => {
    const node = document.querySelector('.lost-contact')
    const tab = node?.lastChild
    const r = tab?.getBoundingClientRect()
    const row = document.querySelector('#hit-strip [data-destroyed]')
    const bad = r
      ? [
          ...document.querySelectorAll(
            '#incident .op-hud,#locks,#overview,#underfire,#radio,#toasts,#hit-strip,#banner,#mission',
          ),
        ]
          .filter((el) => {
            const b = el.getBoundingClientRect()
            return (
              b.width > 0 &&
              b.height > 0 &&
              b.left < r.right &&
              b.top < r.bottom &&
              b.right > r.left &&
              b.bottom > r.top
            )
          })
          .map((el) => el.id)
      : null
    return {
      bounds: r && [r.left, r.top, r.right, r.bottom],
      title: node?.getAttribute('aria-label'),
      declared: node?.getAttribute('role'),
      text: node?.textContent,
      rank: tab?.querySelector('i')?.textContent,
      tags: [...document.querySelectorAll('.lost-contact [data-layer]')].map((el) => [
        Number(el.dataset.layer),
        Number(el.querySelector('b').textContent),
      ]),
      badges: document.querySelectorAll('#hit-strip [data-destroyed]').length,
      impact: row?.textContent,
      damage: row?.querySelector('strong')?.textContent,
      held: !!messages.self.sensors?.tracks?.some((t) => t.id === id),
      present: messages.scene.entities?.some((e) => e.id === id),
      active: !!document.querySelector(
        '#locks [data-contact="' +
          id +
          '"],#rows [data-select="' +
          id +
          '"],#markers [data-entity="' +
          id +
          '"]',
      ),
      caught: r && !!document.elementFromPoint(r.x + 13, r.y + 8)?.closest('.lost-contact'),
      motion: node && getComputedStyle(node.firstChild).animationName,
      bad,
      hits: window.hits.filter((r) => r.peer === id).map((r) => r.hp),
    }
  }, id)
}
await game(
  async (pilot, errors) => {
    const a = await pilot(compact ? 1030 : 1680, compact ? 720 : 990, 0)
    const b = crew ? await pilot(1430, 896, 1) : null
    const { p, wait } = a
    const all = b ? [a, b] : [a]
    try {
      await Promise.all(all.map(watch))
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      const { id, next } = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        return {
          id: marks.find((m) => m.role === 'medic').id,
          next: marks.find((m) => m.role === 'node').id,
        }
      })
      const row = (pilot, id) => pilot.p.locator(`#rows [data-select="${id}"]`)
      for (const u of all) {
        if (!flat) await u.click('#incident [data-op-camera=field]')
        await row(u, id).click({ modifiers: ['Control'] })
        await u.wait((id) => document.querySelector('#locks [data-contact="' + id + '"]'), id)
        await u.p.mouse.move(470, 212)
      }
      // We retain a second lock and explicitly choose it after the first ends.
      await row(a, next).click({ modifiers: ['Control'] })
      for (const u of all)
        await u.wait((id) => document.querySelector('#locks [data-locked="' + id + '"]'), id)
      await wait((id) => document.querySelector('#locks [data-contact="' + id + '"][data-directed]'), id)
      await p.keyboard.press('F1')
      await wait(
        (id) => messages.scene.effects?.some((v) => v.effect === 'shatter' && v.victim === id),
        id,
      )
      await Promise.all(
        all.map((u) =>
          u.wait(
            () => document.querySelector('.lost-contact')?.style.visibility === 'visible',
            null,
            2800,
          ),
        ),
      )
      await p.waitForTimeout(201)
      const samples = await Promise.all(all.map((u) => capture(u, id)))
      await Promise.all(all.map((u, i) => u.snapshot(i ? 'other-pilot' : 'broken-track')))
      console.log(flat, crew, compact, quiet, samples)
      for (const [i, r] of samples.entries()) {
        assert.match(r.title, /远程维修舰已毁/)
        assert.equal(r.declared, 'status')
        assert.equal(r.rank, '01')
        assert(!r.held && !r.present && !r.active && !r.caught)
        assert.deepEqual(r.bad, [])
        assert(
          r.bounds[0] > 0 &&
            r.bounds[1] > 0 &&
            r.bounds[2] <= all[i].p.viewportSize().width &&
            r.bounds[3] <= all[i].p.viewportSize().height,
        )
        if (quiet) assert.equal(r.motion, 'none')
        if (i) {
          assert.deepEqual(r.hits, [])
          assert.deepEqual(r.tags, [])
          assert.equal(r.badges, 0)
          assert.doesNotMatch(r.text, /本舰/)
        } else {
          const last = r.hits.at(-1)
          assert(last?.some(Boolean))
          assert.deepEqual(
            r.tags,
            last.map((x, i) => [i, x]).filter(([, v]) => v),
          )
          if (!compact) {
            assert.equal(r.badges, 1)
            assert.match(r.impact, /远程维修舰[\s\S]*已毁/)
            assert.equal(r.damage, '−' + last.reduce((x, y) => x + y, 0))
          }
        }
      }
      await p.locator(`#locks [data-contact="${next}"] .subject`).click()
      await wait((id) => document.querySelector('#locks [data-directed]')?.dataset.contact === id, next)
      assert(
        !(await p.evaluate(
          () =>
            messages.self.fire ||
            messages.self.sensors?.fire ||
            messages.self.sensors?.runs?.some(Boolean),
        )),
      )
      const wreck = p.locator('#rows .row.wreck').filter({ hasText: '残骸 · 远程维修舰' }).first()
      assert.match(await wreck.getAttribute('title'), /远程维修舰 · 残骸/)
      assert.notEqual(await wreck.getAttribute('data-select'), id)
      await wait(() => !document.querySelector('.lost-contact'), null, 4000)
      await wait(() => !document.querySelector('#hit-strip [data-destroyed]'), null, 5600)
      assert.deepEqual(errors, [])
      console.log('PASS loss, private volley, handover, expiry', flat, crew, compact, quiet)
    } catch (e) {
      for (const u of all) {
        console.log(
          await u.p.evaluate(() => [
            document.querySelector('#locks').innerText,
            document.querySelector('#hit-strip')?.innerText,
            document.querySelector('.lost-contact')?.innerText,
            window.hits?.map((r) => r.hp),
          ]),
        )
        await u.snapshot(u === a ? 'error' : 'error-crew')
      }
      throw e
    }
  },
  {
    ...seed,
    states: crew ? [...seed.states, other] : seed.states,
    pilotNames: crew ? ['弦月', '静沙'] : ['弦月'],
    gpu: !flat,
    serverBinary: process.env.SW_SYSTEM_SERVER,
    prepare: quiet ? (p) => p.emulateMedia({ reducedMotion: 'reduce' }) : undefined,
  },
)
