// One new test account, captured through the visible controls. The two
// pallets belong to the same private receipt. Production runs on station
// time while the pilot watches the previous move. No change to the clock.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'

const folder = process.env.SW_STOW_FILM
const buffers = []
const states = [
  { Docked: true, Cargo: 30, Career: { chapter: 3, items: [0, 78, 12, ...Array(15).fill(0)] } },
]
await game(
  async (pilot, errors) => {
    const { p, wait, open, close, action, click, snapshot } = await pilot(1760, 1000, 0)
    const q = (s) => p.locator(s)
    const pause = (ms) => p.waitForTimeout(folder ? ms : Math.min(160, ms))
    const clear = () => p.mouse.move(1610, 944)
    const photo = async (id, ms = 1300) => {
      await clear()
      await pause(ms)
      await snapshot('stow-' + id)
    }
    const confirm = () => click('#holdConfirm [type=submit]')
    const openLift = () => click('#services [data-act=bay-lift]')
    const camera = () => click('[data-hoist=wide]')
    const until = async (seconds) => {
      await wait((s) => Number(document.querySelector('#liftDesk input').value) >= s, seconds, 12000)
      const state = await p.evaluate(() => [
        document.querySelector('#liftDesk input').value,
        document.querySelector('.lift-line').innerText.replaceAll('\n', ' '),
      ])
      console.log('replay', ...state)
    }
    const leave = () => click('[data-hoist=close]')
    // Warm the hangar, its metal shader and the audio bus before the take.
    await openLift()
    await p.waitForTimeout(510)
    await leave()
    await clear()
    await p.waitForTimeout(2120)
    const story = async (mark) => {
      mark('岚港 · 满舱返站')
      await pause(1750)
      await p.keyboard.press('Alt+c')
      await wait(() => messages.stores?.used === 120 && document.querySelector('.hold-stack'))
      await photo('hold', 1420)
      const ore = q('[data-bin=ship] [data-item="0"]')
      await ore.click()
      await q('[data-bin=ship] [data-item="2"]').click({ modifiers: ['Meta'] })
      await pause(590)
      const a = await ore.boundingBox(),
        b = await q('[data-bin=vault] .hold-rack').boundingBox()
      await p.mouse.move(a.x + a.width * 0.47, a.y + a.height * 0.48)
      await p.mouse.down()
      for (let i = 1; i <= 42; i++) {
        const t = i / 42,
          u = t * t * (3 - 2 * t)
        await p.mouse.move(
          a.x + a.width * 0.47 + (b.x + b.width * 0.59 - a.x - a.width * 0.47) * u,
          a.y + a.height * 0.48 + (b.y + b.height * 0.61 - a.y - a.height * 0.48) * u,
        )
        if (folder) await pause(8)
      }
      await pause(440)
      await snapshot('stow-drag')
      await p.mouse.up()
      await q('#holdConfirm[open]').waitFor()
      await photo('list', 1480)
      await confirm()
      await wait(() => messages.stores.used === 78 && messages.stores.vault[2] === 12)
      await photo('two', 970)
      mark('市场 · 购入钛辉石')
      await close()
      await open('market')
      await p.locator('.broker .shelf-item').nth(1).click()
      await p.fill('#quantity', '42')
      await action('inventory')
      await q('#holdWindow[open] #moveQty').waitFor()
      await photo('quote', 1730)
      await action('buy')
      await wait(() => messages.stores?.ship[1] === 120 && messages.self.freight === 120)
      const credits = await p.evaluate(() => messages.self.credits)
      await photo('market', 1440)
      mark('蓝图 · 双向配货')
      await close()
      await open('industry')
      const shelf = q('#content .shelf-item').nth(6)
      await shelf.click()
      await p.fill('#batch', '2')
      await photo('design', 1560)
      await action('loadRecipe')
      await q('#holdConfirm[open]').waitFor()
      assert.match(await p.innerText('#holdConfirm'), /还需 42 m³/)
      await photo('need', 1430)
      await click('#returnSurplus')
      await photo('swap', 2120)
      await confirm()
      await wait(
        () =>
          messages.stores.used === 42 &&
          messages.stores.vault[1] === 120 &&
          messages.self.cargo === 30 &&
          messages.brief.career.items[2] === 12 &&
          !document.querySelector('[data-do=produce]').disabled,
      )
      assert.equal(await p.evaluate(() => messages.self.credits), credits)
      await photo('ready', 1620)
      mark('制造 · 启动两批晶格电池')
      await action('produce')
      await wait(() => messages.brief.career.jobs?.[0]?.recipe === 6)
      assert.equal(await p.evaluate(() => messages.self.credits), credits - 560)
      await photo('job', 1380)
      await click('[data-frame=close]')
      await close()
      await pause(670)
      mark('泊位货梯 · 从舰腹接货')
      await openLift()
      await clear()
      await until(3.48)
      await photo('hoist', 0)
      await until(6.18)
      mark('横移 · 进入港仓')
      await camera()
      await clear()
      await until(8.84)
      await snapshot('stow-bridge')
      await until(10.61)
      await camera()
      await clear()
      await until(13.19)
      await snapshot('stow-inbound')
      await until(15.54)
      mark('返程 · 装载星砂矿与蓝冰')
      await until(18.72)
      await snapshot('stow-up')
      await until(20.93)
      await p.mouse.move(920, 503)
      await p.mouse.down()
      for (let j = 1; j <= 81; j++) {
        const t = j / 81,
          u = t * t * (3 - 2 * t)
        await p.mouse.move(920 + 68 * u, 503 - 24 * u)
        await p.waitForTimeout(10)
      }
      await p.mouse.up()
      await clear()
      await until(23.45)
      await snapshot('stow-rail')
      await until(25.63)
      mark('全景 · 货箱入舰')
      await camera()
      await clear()
      await until(27.61)
      await snapshot('stow-wide')
      await q('#liftDesk[data-phase=done]').waitFor()
      assert.equal(await p.evaluate(() => messages.self.credits), credits - 560)
      await pause(810)
      await leave()
      await pause(890)
      mark('交付 · 十二份成品')
      await open('industry')
      await p.locator('#content .shelf-item').nth(6).click()
      await wait(() => messages.brief.career.jobs?.[0]?.ready)
      await photo('collect', 1050)
      await action('collect')
      await wait(() => messages.brief.career.items[14] === 12)
      await close()
      await open('cargo')
      await wait(() => messages.stores?.ship[14] === 12 && messages.stores.vault[1] === 120)
      await photo('result', 2810)
      await close()
      await photo('port', 1540)
      assert.deepEqual(errors, [])
      console.log('PASS same two batches, receipt, two-way review, 12 cells delivered')
    }
    if (folder) await record(p, resolve(folder), story, buffers)
    else await story(console.log)
  },
  { states, pilotIds: ['u000000000000131a'], pilotNames: ['穗汐'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'capture.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, resolve(folder, 'Starwake-131.mp4'), '星潮 · 岚港换装')
}
