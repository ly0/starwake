// A live protected core and its repair ship. Watch the quiet part of every
// cycle as well as the impacts. No client-side prediction or fake contacts.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const scene = await chartworld('operation-3')
const quiet = process.argv.includes('--reduced')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(quiet ? 1040 : 1760, quiet ? 740 : 1010, 0)
    try {
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      const { id, core } = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        const id = marks.find((v) => v.role === 'medic').id
        const core = marks.find((v) => v.role === 'core').id
        const shots = [],
          stages = [],
          echoes = []
        window.incomingRecord = { shots, stages, echoes }
        const track = (id, area) => document.querySelector(area + '[data-select="' + id + '"]')
        new MutationObserver((records) => {
          for (const m of records)
            for (const el of m.addedNodes) {
              if (!el.classList?.contains('pressure-echo')) continue
              const from = el.closest('[data-select],[data-entity],[data-contact]')
              const peer = from?.dataset.select || from?.dataset.entity || from?.dataset.contact
              const root = el.closest('#rows,#locks,#markers')?.id
              if (root && peer)
                echoes.push({
                  peer,
                  root,
                  quiet: el.classList.contains('steady'),
                  pointer: getComputedStyle(el).pointerEvents,
                  animation: getComputedStyle(el).animationName,
                })
            }
        }).observe(document.body, { childList: true, subtree: true })
        window.testOnSnapshot = (m) => {
          if (m.type === 'battle')
            for (const r of m.rows)
              if (r.way === -1 && r.effect !== 'link' && r.hp.some(Boolean))
                shots.push({ peer: r.peer, frame: r.frame })
          if (m.type !== 'scene') return
          const snap = messages.scene
          requestAnimationFrame(() => {
            if (snap.frame !== messages.scene.frame) return
            for (const key of [id, core]) {
              const e = snap.entities.find((e) => e.id === key)
              if (!e || e.target !== messages.self.id) continue
              const marker = document.querySelector('#markers [data-entity="' + key + '"]:not([hidden])')
              const dial = document.querySelector('#locks [data-contact="' + key + '"]')
              const row = track(key, '#rows .row')
              stages.push({
                peer: key,
                action: e.action,
                row: row?.dataset.pressure,
                fx: !!snap.effects?.some((v) => v.source === key && v.victim === messages.self.id),
                marker: marker ? marker.dataset.pressure || '-' : null,
                dial: dial ? dial.dataset.pressure || '-' : null,
                frame: snap.frame,
              })
            }
          })
        }
        return { id, core }
      })
      const row = p.locator(`#rows .row[data-select="${id}"]`)
      const dial = p.locator(`#locks > [data-contact="${id}"]`)
      await row.click({ modifiers: ['Control'] })
      await p.mouse.move(380, 288)
      await wait(() => window.incomingRecord.stages.some((v) => v.row === 'chase'))
      await snapshot('tracking')
      await wait(() => document.querySelector('#locks [data-pressure="active"] .pressure-echo'))
      await snapshot('volley')
      await wait(() => document.querySelector('#locks [data-locked][data-pressure="active"]'))
      await wait(
        () =>
          !document.querySelector('.pressure-echo') &&
          !messages.scene.effects?.some((f) => f.victim === messages.self.id),
      )
      await snapshot('cooldown')
      assert.match(await dial.locator('.subject').getAttribute('aria-label'), /正在攻击本舰/)
      assert.equal(await dial.locator('.sight-threat').isVisible(), true)
      assert.match(await row.getAttribute('title'), /正在攻击本舰/)
      await wait(
        (args) => args.every((k) => window.incomingRecord.shots.filter((v) => v.peer === k).length >= 4),
        [id, core],
        21000,
      )
      await p.waitForTimeout(90)
      const { shots, stages, echoes } = await p.evaluate(() => window.incomingRecord)
      for (const peer of [id, core]) {
        const v = stages.filter((n) => n.peer === peer)
        const attack = v.filter((n) => n.action === 'attack')
        const scan = v.filter((n) => n.action === 'approach')
        assert(scan.some((n) => n.row === 'chase'))
        assert(attack.length > 20 && attack.filter((n) => !n.fx).length >= 10)
        assert(
          attack.every((n) => n.row === 'active'),
          JSON.stringify(attack.filter((n) => n.row !== 'active')),
        )
        assert(scan.every((n) => n.row === 'chase'))
        for (const n of [...scan, ...attack]) {
          if (n.marker) assert.equal(n.marker, n.row)
          if (n.dial) assert.equal(n.dial, n.row)
        }
        const count = shots.filter((n) => n.peer === peer).length
        const rings = echoes.filter((n) => n.peer === peer && n.root === 'rows')
        assert.equal(rings.length, count)
        console.log(
          peer === id ? 'medic' : 'core',
          'scanning',
          scan.length,
          'attacking',
          attack.length,
          'between salvos',
          attack.filter((n) => !n.fx).length,
          'hits',
          count,
        )
      }
      assert(stages.some((n) => n.marker === 'active'))
      assert(echoes.some((n) => n.root === 'markers'))
      assert(echoes.some((n) => n.root === 'locks' && n.peer === id))
      assert(
        echoes.every(
          (n) =>
            n.pointer === 'none' &&
            n.quiet === quiet &&
            n.animation === (quiet ? 'none' : 'pressure-ring'),
        ),
      )
      const totals = await p
        .locator('#underfire button')
        .evaluateAll((nodes) =>
          nodes.map((n) => [
            Number(n.querySelector('strong').innerText.slice(1)),
            parseFloat(n.style.getPropertyValue('--share')),
          ]),
        )
      if (quiet) assert.deepEqual(totals, [])
      else {
        assert.equal(totals.length, 2)
        const sum = totals.reduce((a, [hp]) => a + hp, 0)
        for (const [hp, share] of totals) assert(Math.abs(share - (100 * hp) / sum) < 0.06)
      }
      await wait(() => !document.querySelector('.pressure-echo'))
      assert.deepEqual(errors, [])
      console.log('PASS incoming fire and independent hit echoes', quiet, totals)
    } catch (e) {
      console.log(
        await p.evaluate(() => [
          window.incomingRecord?.stages?.slice(-4),
          window.incomingRecord?.echoes?.slice(-5),
          document.querySelector('#locks')?.innerText,
        ]),
        errors,
      )
      await snapshot('error')
      throw e
    }
  },
  {
    ...scene,
    pilotNames: ['暮潮'],
    gpu: !quiet,
    serverBinary: process.env.SW_SYSTEM_SERVER,
    prepare: quiet ? (p) => p.emulateMedia({ reducedMotion: 'reduce' }) : undefined,
  },
)
