import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'

// Public controls only. This captain and their save files live in the
// disposable directory owned by the harness, including on a browser reload.
const narrow = process.argv.includes('--compact')
const tag = narrow ? 'small-' : ''
const cargo = narrow ? 7 : 0
await game(
  async (pilot, errors) => {
    const { p, wait, click, close, snapshot } = await pilot(...(narrow ? [1100, 680] : [1500, 920]), 0)
    p.setDefaultTimeout(7600)
    const shot = async (id) => {
      await p.waitForTimeout(340)
      await snapshot(tag + id)
    }
    const accept = '#capsule-confirm [data-accept]'
    const leave = '#services .pod-service[data-act="leaveShip"]'
    const menu = async (action) => {
      await p.locator('button.speed').click({ button: 'right' })
      await click('#context [data-context="' + action + '"]')
    }
    const busy = () => wait(() => document.querySelector('#services [data-act="undock"]:enabled'))
    const state = async () =>
      p.evaluate(() => [
        messages.self.docked,
        messages.self.class || 0,
        messages.self.cargo || 0,
        messages.self.credits,
      ])
    const reload = async () => {
      await p.reload()
      await wait(
        () => window.messages?.self && messages.brief && document.querySelector('#dossier button'),
      )
    }
    try {
      const pre = await state()
      assert.deepEqual(pre, [true, 0, cargo, 28500])
      await click(leave)
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('#capsule-confirm'))
      assert.deepEqual(await state(), pre)
      await click(leave)
      if (cargo) assert.match(await p.locator('#pod-description').innerText(), /7 m³/)
      await click(accept)
      await wait(
        () =>
          messages.self.class === 214 &&
          document.querySelector('#services [data-act=returnShip]:disabled'),
      )
      await p.keyboard.press('d')
      await shot('safe')
      assert.deepEqual(await state(), [true, 214, 0, 28500])
      await click('#modules [data-act=podWard]')
      await wait(() => document.querySelector('#content [data-ward-home]'))
      await shot('ward')
      await close()
      await reload()
      assert.deepEqual(await state(), [true, 214, 0, 28500])
      assert(
        await p.evaluate(
          () =>
            messages.brief.career.transferUntil <= messages.brief.time ||
            (!!document.querySelector('#services [data-act=returnShip]:disabled') &&
              !!document.querySelector('#services [data-act=undock]:disabled')),
        ),
      )
      if (cargo) assert.equal(await p.evaluate(() => messages.brief.berthReceipts?.[0].space), cargo)
      await busy()
      await click('#services [data-act="returnShip"]')
      await wait(
        () =>
          messages.self.class !== 214 &&
          !messages.brief.career.lastShip &&
          document.querySelector('#services [data-act="undock"]:disabled'),
      )
      assert.deepEqual(await state(), pre)
      await busy()
      await click('#services [data-act="undock"]')
      await wait(() => !messages.self.docked && messages.self.portClock?.hold)
      await menu('eject')
      assert.equal(await p.locator('#capsule-confirm').count(), 0)
      assert.deepEqual(await state(), [false, 0, cargo, 28500])
      await wait(() => !messages.self.portClock?.hold)
      await menu('eject')
      assert.match(await p.locator('#pod-description').innerText(), /开走/)
      await click('#capsule-confirm [data-cancel]')
      await wait(() => !document.querySelector('#capsule-confirm'))
      assert.deepEqual(await state(), [false, 0, cargo, 28500])
      await menu('eject')
      await click(accept)
      await wait(
        () =>
          messages.self.class === 214 &&
          messages.brief.career.escape?.mode === 'eject' &&
          document.querySelector('#life-support [data-empty]:disabled'),
      )
      const ref = await p.evaluate(() => messages.brief.career.escape.hullRef)
      assert.match(ref, /^vacant-/)
      await shot('separated')
      await reload()
      await wait(
        (id) =>
          messages.self.class === 214 &&
          messages.brief.career.escape?.hullRef === id &&
          document.querySelector('#life-support [data-empty]'),
        ref,
      )
      await menu('podDestruct')
      assert.match(await p.locator('#pod-description').innerText(), /取消/)
      await click(accept)
      await wait(
        () =>
          messages.self.podDeadline &&
          document.querySelector('#life-support [data-act=cancelDestruct]'),
      )
      await shot('countdown')
      await click('#life-support [data-act=cancelDestruct]')
      await wait(
        () => !messages.self.podDeadline && document.querySelector('#life-support [data-empty]'),
      )
      await click('#life-support [data-act=locateShip]')
      await wait(() => document.querySelector('#commands [data-act=takeShip]'))
      await wait(() => document.querySelector('#life-support [data-empty]:enabled'))
      await click('#life-support [data-empty]')
      await wait(
        () =>
          messages.self.class !== 214 &&
          !messages.brief.career.noStarter &&
          !document.querySelector('#life-support'),
      )
      await shot('aboard')
      assert.deepEqual(await state(), [false, 0, cargo, 28500])
      assert.equal(
        await p.evaluate((id) => messages.scene.entities?.some((e) => e.id === id), ref),
        false,
      )
      assert.deepEqual(errors, [])
      console.log(
        'PASS hangar, ward, transfer lock, ejection, capsule reconnection, destruct cancellation, reboarding',
        tag,
      )
    } catch (err) {
      await shot('error')
      console.error(await state(), errors.slice(-3))
      throw err
    }
  },
  { states: [{ Docked: true, Sector: 1, Cargo: cargo }], gpu: !narrow },
)
