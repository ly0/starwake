import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, portList, stationName, gateWay } from '../web/galaxy.js'
const touch = process.argv.includes('--touch'),
  flat = process.argv.includes('--flat')
const items = Array(18).fill(0)
items[2] = 15
items[12] = 32
const start = { Docked: true, Career: { items } }
const q = '#pan-query',
  shell = '#pan-search',
  result = '.pan-result',
  paper = '.pan-paper',
  dlg = '#dialog'
const tap = async (l) => (touch ? l.tap() : l.click())
const label = touch ? 'phone' : flat ? 'canvas' : 'desktop'
await game(
  async (pilot, errors) => {
    const u = await pilot(touch ? 390 : 1592, touch ? 844 : 956, 0)
    const { p, wait, snapshot } = u,
      loc = (t) => p.locator(t)
    p.on('pageerror', (e) => console.error(e.message, e.stack?.slice(0, 500)))
    const shot = (name) => snapshot('search-' + label + '-' + name)
    const key = (t) => p.keyboard.press(t)
    const inspect = async () =>
      p.evaluate(() => [
        messages.self.docked,
        messages.self.action,
        messages.self.credits,
        messages.self.class,
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.self.cargo,
      ])
    const original = await inspect()
    await p.evaluate(() => {
      // Only record command names. No command arguments or identity material.
      window.ops = []
      const send = WebSocket.prototype.send
      WebSocket.prototype.send = function (payload) {
        if (typeof payload === 'string') window.ops.push(JSON.parse(payload).op)
        return send.call(this, payload)
      }
    })
    const launch = async () => {
      if (touch) await tap(loc('#pan-launch'))
      else await key('Control+k')
      await loc(shell + '[open]').waitFor({ timeout: 2500 })
      await wait(() => document.activeElement === document.querySelector('#pan-query'))
      await wait(() => !!messages.exchange)
    }
    const look = async (word, code) => {
      await loc(q).fill(word)
      await wait(
        ([word, code]) =>
          document.querySelector('#pan-query').value === word &&
          document.querySelector('#pan-list [role=option][aria-selected=true]')?.dataset.code === code,
        [word, code],
        4800,
      )
      if (touch) await tap(loc('.pan-result[aria-selected=true]'))
      await loc('.pan-choices button').first().waitFor()
      assert.ok((await loc(paper).innerText()).length > 0, word)
    }
    const view = async (page, tab, n = 0, enter = false) => {
      if (enter) await key('Enter')
      else await tap(loc('[data-action-index="' + n + '"]'))
      await wait(
        ([page, tab]) => {
          const d = document.querySelector('#dialog')
          return (
            d.open &&
            d.dataset.page === page &&
            d.dataset.tab === tab &&
            !document.querySelector('#pan-search').open
          )
        },
        [page, tab],
        5400,
      )
    }
    const release = async () => {
      await u.close()
      await loc(dlg + '[open]').waitFor({ state: 'detached' })
    }
    const use = async (word, code, page, tab, n = 0, enter = false) => {
      console.log(label, word, code, page, tab, n)
      await launch()
      await look(word, code)
      await view(page, tab, n, enter)
    }
    await shot('home')
    await launch()
    assert.equal(await loc('[aria-selected=true].pan-result').count(), 1)
    await shot('overview')
    await tap(loc('[data-pan=help]'))
    assert.ok(await loc('#pan-help').isVisible())
    await tap(loc('#pan-help [data-term="跳数≤2 空间站"]'))
    await wait(() => document.querySelector('.pan-status b').textContent.includes('113'))
    assert.equal(await loc(result).count(), 48)
    await tap(loc('[data-pan=next]'))
    assert.equal(await loc(result).first().getAttribute('aria-posinset'), '49')
    await tap(loc('[data-pan=next]'))
    assert.equal(await loc(result).count(), 17)
    if (!touch) {
      await loc(q).focus()
      await key('PageUp')
      await key('ArrowUp')
      assert.equal(await loc('.pan-result[aria-selected=true]').getAttribute('aria-posinset'), '48')
      await key('Control+k')
      assert.equal(
        await p.evaluate(
          () =>
            document.getSelection()?.toString() ||
            document.activeElement.value.slice(
              document.activeElement.selectionStart,
              document.activeElement.selectionEnd,
            ),
        ),
        '跳数≤2 空间站',
      )
    }
    await tap(loc('[data-pan=clear]'))
    await loc(q).fill('没有这个物品<>')
    await wait(() => !!document.querySelector('#pan-list .pan-empty'))
    await shot('none')
    await loc(q).focus()
    await key('Enter')
    assert.ok(await loc(shell).isVisible())
    await loc(q).fill('星系:黑洞')
    await wait(() => document.querySelector('.pan-status b').textContent.includes('90'))
    await shot('holes')
    if (!touch) {
      await loc(q).dispatchEvent('compositionstart')
      await key('Enter')
      assert.ok(await loc(shell).isVisible(), 'IME should not submit')
      await loc(q).dispatchEvent('compositionend')
      await key('ArrowDown')
      await key('ArrowUp')
      await p.waitForTimeout(130)
    }
    await look('TT-41', 'npc10')
    await shot('whale')
    await view('scan', 'signals')
    await loc('#content [data-model="18"]').waitFor({ state: 'attached' })
    await release()
    await use('惯性调节鳍', 'mod17', 'ship', 'outfit', 0, !touch)
    assert.match(await loc('#content .ft-part[data-part="17"]').first().innerText(), /惯性调节鳍/)
    await release()
    await use('yu yan', 'hull1', 'ship', 'fleet')
    await loc('#content [data-model="1"]').waitFor({ state: 'attached', timeout: 2000 })
    await release()
    await use('类型:技能 深舱', 'skill1', 'skills', 'queue')
    assert.match(await loc('#content .ed-row.selected[data-i="1"]').first().textContent(), /深舱设计/)
    await release()
    await use('蓝冰', 'cargo2', 'market', 'desk')
    await wait(
      () =>
        messages.exchange.item === 2 &&
        document.querySelector('#content .shelf-item.chosen')?.innerText.includes('蓝冰'),
    )
    await release()
    await use('货舱:蓝冰', 'hold-2', 'cargo', 'hold')
    await loc('#content .store-tile.chosen[data-item="2"]').waitFor({ state: 'attached' })
    await release()
    await use('装配', 'p-ship-outfit', 'ship', 'outfit')
    await release()
    await use('整套配装', 'p-ship-bluefit', 'ship', 'bluefit')
    await loc('#content .bf-stamp').waitFor({ state: 'attached' })
    await release()
    await use('鲸灯搜救', 'p-tasks-rescue', 'tasks', 'rescue')
    await release()
    const star = 64
    await use('#0064', 's64', 'map', 'planner')
    await wait(() => document.querySelector('#planner')?._routeState?.()?.destination === 64)
    await release()
    const way = portList(star).at(-1),
      name = stationName(star, way)
    await use(name, 'w64-' + way, 'map', 'orbits')
    await wait(
      (i) =>
        document.querySelector('.orbital-row.chosen')?.dataset.way === String(i) &&
        document.querySelector('.local-label h3')?.innerText.includes('烬海'),
      way,
    )
    await shot('orbit')
    await release()
    await use(name, 'w64-' + way, 'map', 'planner', 1)
    await wait((i) => {
      const a = document.querySelector('#planner')?._routeState?.()
      return a?.destination === 64 && a.arrival === i
    }, way)
    await shot('destination')
    await release()
    const way0 = gateWay(0, 1),
      way1 = gateWay(1, 0)
    await use('曙光星系 → 白鹿径', 'w0-' + way0, 'map', 'orbits')
    await wait((i) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(i), way0)
    await release()
    await launch()
    await look('1 -> 0', 'w1-' + way1)
    await shot('gate')
    await view('map', 'planner', 1)
    await wait((i) => {
      const a = document.querySelector('#planner')?._routeState?.()
      return a?.destination === 1 && a.arrival?.orbit === i
    }, way1)
    await release()
    await launch()
    await look('鲸灯', 'npc10')
    if (touch) await tap(loc('.pan-back'))
    await key('Escape')
    await loc(shell + '[open]').waitFor({ state: 'detached' })
    assert.deepEqual(await inspect(), original)
    const ops = await p.evaluate(() => Array.from(new Set(window.ops)))
    console.log('operations', ops)
    assert.deepEqual(
      ops.filter((n) => !['brief', 'ping', 'roster'].includes(n)),
      [],
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS search desk',
      label,
      'physical addressing, private hold, NPC file, fitting, training, charts, no flight or purchase',
      way,
      way0,
      way1,
    )
  },
  { touch, gpu: !flat, states: [start] },
)
