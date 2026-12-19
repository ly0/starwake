// A real two-pilot flight through the same controls as a new player.
// Supply SW_PASS_FILM for a chaptered recording. Does not use a live save.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_PASS_FILM
const ids = ['u0000000000000040', 'u0000000000000041']
const states = [
  { X: 3, Y: 12, Z: 0 },
  { X: 9.8, Y: 13, Z: 0, Career: { active: 7, owned: 254, chapter: 3 } },
]
await game(
  async (pilot, errors, companion) => {
    const partner = await companion(1)
    const { p, click, snapshot, wait } = await pilot(1760, 1000, 0)
    const press = (k) => p.keyboard.press(k)
    const hold = (n) => p.waitForTimeout(n)
    const clear = () => p.mouse.move(1288, 866)
    const shot = async (n) => {
      await clear()
      await snapshot('parallel-' + n)
      const report = await p.evaluate(() => {
        const row = document.querySelector('#passing [data-path][aria-pressed=true]')
        return [
          messages.scene.frame,
          messages.self.action,
          messages.self.speed,
          document.querySelector('#pass-now')?.textContent,
          row?.innerText.replaceAll('\n', ' '),
        ]
      })
      console.log(n, ...report)
    }
    await p.locator('#rows [data-select="' + ids[1] + '"]').waitFor()
    await clear()
    await hold(1560)
    async function show(mark) {
      mark('从总览挑出行进中的舰船')
      partner.send('cruise', { origin: 1, value: 62, x: -0.88, y: 0, z: 0.12, mode: 'along' })
      await hold(1450)
      await click('#open-watch')
      await hold(900)
      await click('#watch-pages [data-section=fields]')
      await hold(860)
      await click('#watch-editor [data-field=passRange]')
      await hold(450)
      await p.locator('#watch-name').fill('近点监视')
      await hold(780)
      await shot('watch')
      await hold(1390)
      await click('#watch-editor [data-edit=commit]')
      await hold(690)
      await p.locator('#rows [data-select="' + ids[1] + '"]').click({ modifiers: ['Control'] })
      await clear()
      await hold(2020)
      await shot('lock')
      mark('六秒后的间距')
      await click('.meet-link')
      await wait(() => document.querySelector('#passing [data-pass=match]:enabled'))
      await hold(1320)
      await click('[data-path=matched]')
      await hold(900)
      await click('[data-pass=trails]')
      await wait(() => document.querySelector('#world').dataset.wing === 'true')
      await clear()
      await hold(1550)
      await shot('forecast')
      await hold(1250)
      await click('[data-path=current]')
      await hold(1160)
      await click('[data-pass=closest]')
      await clear()
      await hold(1330)
      await shot('nearest')
      await hold(1260)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      mark('一次并航指令')
      await click('[data-path=matched]')
      await hold(680)
      await click('[data-pass=match]')
      await wait(() => messages.self.action === 'cruise')
      await hold(610)
      await click('[data-pass=pair]')
      await clear()
      await hold(1430)
      await shot('cruise')
      await hold(2400)
      mark('断推后保留余速')
      await click('[data-path=brake]')
      await hold(1090)
      await click('[data-pass=brake]')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 50)
      await clear()
      await hold(1390)
      await shot('coast')
      await hold(700)
      await press('h')
      await hold(1340)
      await shot('pair')
      await hold(2650)
      await press('h')
      await hold(990)
      await click('#pass-back')
      await clear()
      await hold(1850)
      await shot('return')
    }
    if (folder) await record(p, resolve(folder), show)
    else await show(console.log)
    assert.deepEqual(errors, [])
    await partner.close()
  },
  { states, prepare, pilotIds: ids, pilotNames: ['青岚', '白榆'] },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/parallel.mp4', '星潮 · 在岚港外与焚星并航')
}
