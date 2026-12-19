// One live flight from the first spaceport through the nearest gate to
// the closest station on the other side. No transport commands are injected.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateDest, gateKey, gateWay, stars, edgeLength } from '../web/galaxy.js'
import { sightline } from '../web/altitudeindex.js'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.SW_FOUNDRY_FILM
const from = 0,
  dock = 0
const first = sightline(from, dock).other[0],
  west = first.way
const to = gateDest(stars[from], west),
  east = gateWay(to, from)
const last = sightline(to, east).other[0],
  pier = last.way
const crossing = edgeLength(stars[from], stars[to])
assert.deepEqual([west, to, east, pier], [34, 16, 28, 18])
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = async (ms, tag) => {
      await p.mouse.move(4, 4)
      await p.waitForTimeout(dir ? ms : Math.min(tag ? 900 : 240, ms))
      if (!dir && tag) await snapshot('foundry-' + tag)
    }
    async function real(id, way, folds, jumps, docked) {
      await wait(
        ([id, way, folds, jumps, docked]) => {
          const ship = messages.scene.sector,
            t = messages.brief.career?.travel
          return (
            ship.id === id &&
            (ship.orbit || 0) === way &&
            messages.self.action !== 'cross' &&
            !!messages.self.docked === docked &&
            (t?.folds || 0) === folds &&
            (t?.jumps || 0) === jumps
          )
        },
        [id, way, folds, jumps, docked],
        48000,
      )
      const actual = await p.evaluate(() => {
        const list = messages.scene.entities
        const own = list.find((e) => e.id === messages.self.id)
        return list
          .filter((e) => ['station', 'gate'].includes(e.kind))
          .map((e) => {
            const d = window.testGap(e, own)
            return [e.kind, +d.toFixed(1)]
          })
      })
      console.log(id, way, folds, jumps, actual)
      assert.equal(actual.length, 1)
      assert.equal(actual[0][0], docked ? 'station' : 'gate')
      return actual[0][1]
    }
    async function lens(id, i, leg) {
      await wait(
        ([name, length]) => {
          const el = document.querySelector('#vista')
          return (
            el.open &&
            el.dataset.site === name &&
            el.querySelector('[data-aperture]')?.textContent !== '—' &&
            el.querySelector('.vista-leg strong')?.textContent === length
          )
        },
        [id + '/' + i, leg.au.toFixed(4) + ' AU'],
        8200,
      )
      const v = await p.locator('.vista-leg span').innerText()
      assert.equal(v, Math.round(leg.km).toLocaleString('en-US') + ' km')
    }
    async function closer(tag) {
      await key('f')
      await wait(() =>
        document.querySelector('#vista.vista-focused [data-depth]')?.textContent.includes(' m'),
      )
      const numbers = () =>
        p.evaluate(() =>
          ['depth', 'beacon'].map((k) => document.querySelector('[data-' + k + ']').textContent),
        )
      const a = await numbers()
      await pause(3160, tag)
      await key('h')
      if (dir) await p.waitForTimeout(300)
      for (let i = 0; i < 21; i++) {
        const y = -Math.sin(((i + 0.5) * Math.PI) / 21) * 45
        await p.mouse.wheel(0, y)
        if (dir) await p.waitForTimeout(32)
      }
      await pause(1680, tag + '-lit')
      await key('h')
      await wait(() => parseFloat(document.querySelector('[data-optical]').textContent) > 14)
      assert.deepEqual(await numbers(), a)
      console.log('Range stable', tag, a)
      await pause(1790, tag + '-read')
      await key('f')
      await wait(() => !document.querySelector('#vista.vista-focused'))
    }
    async function route(mode, row, tag) {
      await key('m')
      await wait(
        (au) => document.querySelector('.orbit-separation.measured')?.innerText.includes(au),
        row.au.toFixed(2) + ' AU',
      )
      const b = '.orbit-actions [data-do=' + mode + ']'
      assert.equal(await p.locator(b).getAttribute('data-way'), String(row.way))
      await pause(3380, tag)
      await click(b)
      await wait(() => messages.self.action === 'cross', null, 21000)
    }
    const run = async (mark) => {
      mark('曙光 III · 岚港空间站')
      await real(from, dock, 0, 0, true)
      await pause(2260, 'hangar')
      await click('#services [data-vista-id="0"]')
      await lens(from, dock, first)
      await pause(2960, 'sighting')
      mark('岚港 · 从镜头到窗带，从窗带到接驳标')
      await closer('hull')
      await pause(1410)
      mark('信风门 · 与港口相隔 11.5462 AU')
      await key('Space')
      await lens(from, west, first)
      await pause(2830, 'port-view')
      await closer('stator')
      await real(from, dock, 0, 0, true)
      mark('轨道图 · 实际离港折航')
      await route('setOrbit', first, 'departure')
      await pause(1740, 'leaving')
      const at = await real(from, west, 1, 0, false)
      assert.equal(at, 7.8)
      await pause(2760, 'approach')
      mark('门前 · 距门缘 7.8 km')
      await click('#rows [data-select="' + gateKey(from, to) + '"]')
      await pause(2580, 'arrival')
      mark('跨过星门 · 主星间距 0.8939 光年')
      await key('d')
      const reception = await real(to, east, 1, 1, false)
      assert.equal(reception, 12)
      await pause(3390, 'receiving')
      mark('信风 IX · 最近的空间站还有 30.2930 AU')
      await key('.')
      const sel = '.orbit-target [data-vista-id="' + to + '"][data-vista-way="' + east + '"]'
      await p.locator(sel).waitFor({ timeout: 5100 })
      await click(sel)
      await lens(to, east, last)
      await pause(2630, 'destination')
      await key('Space')
      await lens(to, pier, last)
      await pause(2310, 'ice')
      await real(to, east, 1, 1, false)
      mark('凝霜冰库 · 卫星上空的泊位')
      await closer('icewall')
      mark('接收门至卫星 · 折航并停靠')
      await route('mooring', last, 'incoming')
      await pause(3920, 'flight')
      await real(to, pier, 2, 1, true)
      await pause(2680, 'landed')
      mark('航迹簿 · 两次折航，一次跳跃')
      await key('Alt+m')
      await p.locator('.travel-book').waitFor({ timeout: 8000 })
      await pause(3890, 'journal')
      const summary = await p.evaluate(() => messages.brief.career.travel)
      assert.ok(Math.abs(first.au + last.au - summary.au) < 1e-8)
      assert.ok(Math.abs(crossing - summary.ly) < 1e-8)
      assert.deepEqual(errors, [])
      console.log(
        'PASS two-grid transfer, jump and second transfer',
        summary.au,
        'AU',
        summary.ly,
        'ly',
      )
    }
    try {
      await p.waitForTimeout(2060)
      if (dir) await record(p, resolve(dir), run)
      else await run(() => {})
    } catch (e) {
      console.log(errors.slice(0, 4))
      await snapshot('foundry-trial')
      throw e
    }
  },
  { prepare: dir ? prepare : undefined, states: [{ Sector: from, Orbit: dock, Docked: true }] },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/foundry.mp4', '星潮 · 从岚港的窗带到信风的月港')
}
