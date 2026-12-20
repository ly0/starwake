import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const mode = process.argv[2] || 'hub'
const hub = mode === 'hub'
const fixture = await chartworld('recon-' + mode)
fixture.pilotNames = ['听澜', '遥山', '溪桥']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const b = await charter(pilot, 1, 1600, 1000)
    const scan = () => a.read(() => messages.survey?.recon)
    const read = async () => (await b.peek()).pages.stead
    const take = async (u, k) => {
      await u.p.waitForTimeout(160)
      await u.snapshot(k)
      const errors = await u.read(() =>
        [
          ...document.querySelectorAll(
            '.ct-window,.ct-top,.wi-desk,.wi-desk .ct-card,.wi-working,.wi-hours,.wi-clock,.wi-item,.wi-module,.wi-report,.wi-row,.ct-hex,.ct-belt',
          ),
        ]
          .filter(
            (e) =>
              e.clientWidth &&
              e.scrollWidth > e.clientWidth + 3 &&
              window.getComputedStyle(e).overflowX !== 'auto',
          )
          .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
      )
      assert.deepEqual(errors, [], k)
    }
    const shots = async (u, k) => {
      for (const [width, height] of [
        [1280, 800],
        [860, 720],
        [390, 844],
        [340, 760],
        [1600, 1000],
      ]) {
        await u.p.setViewportSize({ width, height })
        await u.p.waitForTimeout(80)
        await take(u, k + '-' + width)
      }
    }
    const start = async () => {
      await a.p.locator('.wi-module .btn').first().click()
      await a.wait(
        () => messages.survey?.recon?.board?.rev === 1 && document.querySelector('.wi-working'),
      )
    }
    // Choose from visible, reachable nodes only. A loss takes a fresh connection.
    const observe = async (index) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        await start()
        for (let move = 0; move < 120; move++) {
          const board = (await scan()).board
          if (!board) break
          const score = (kind, i) => {
            const d = 5 - (i % 6) + Math.floor(i / 6)
            if (kind === 'core') return -50
            if (kind === 'edge') return d
            if (['restore', 'hush', 'drain', 'wall'].includes(kind))
              return 20 + board.board[i].value * 0.01 + d
            return 10000
          }
          const cell = board.board
            .map((o, i) => ({ i, cost: score(o.kind, i) }))
            .sort((u, v) => u.cost - v.cost)[0]
          assert(cell.cost < 10000)
          if (move === 6 && !attempt && !index) await take(a, 'nodes')
          if (!move && !attempt && !index && !hub) await shots(a, 'decode')
          const button = a.p
            .locator('.ct-hex>div')
            .nth(Math.floor(cell.i / 6))
            .locator('button:nth-child(' + ((cell.i % 6) + 1) + ')')
          await button.click()
          await a.wait(
            (rev) => !messages.survey.recon?.board || messages.survey.recon.board.rev > rev,
            board.rev,
            4000,
          )
        }
        const result = await scan()
        if (result.records?.length === index + 1) return result.records[0]
      }
      assert.fail('no saved observation')
    }
    try {
      await b.shortcut('stead', 'o')
      const data = await read()
      const post = data.list.find(
        (o) => o.admin && o.item === (hub ? 5129 : 5349) && o.realm === data.system,
      )
      assert(post)
      if (data.current?.id !== post.id) await b.pick('chooseYard', post.id)
      await b.wait((id) => messages.workshop.pages.stead.current?.id === id, post.id)
      if (hub) {
        await b.hit('postTab', '装配与供能')
        await b.p.locator('[data-upgrade="5126"]').click()
      } else {
        await b.hit('postTab', '管理')
        await b.input('clock', 18)
        const quote = await b.quote('yardPermit', '保存访问策略')
        assert.match(quote.warning, /30 天/)
        await b.sign('yardPermit')
        await b.wait(() => messages.workshop?.pages?.stead?.settings?.hourChange?.hour === 18)
        await shots(b, 'plan')
      }
      if (hub) {
        const row = a.p.locator('#rows [data-select="yard-' + post.id.toString(16) + '"]')
        await row.click({ button: 'right' })
        await a.click('#context [data-context=postIntel]')
        await a.arrive('survey')
      } else {
        await a.shortcut('survey', 'x')
        await a.set('建筑侦察')
      }
      await a.wait(
        (id) =>
          messages.survey.recon?.sites?.some((o) => o.ref === id) &&
          document.querySelector('.wi-target'),
        post.id,
      )
      assert.equal((await scan()).records, undefined)
      await a.hit('siteAction', '锁定建筑')
      await a.wait(() => messages.survey?.recon?.sites?.[0].locked)
      if (hub) await shots(a, 'prepare')
      const first = await observe(0)
      assert(first.ref === post.id && first.tool === 7091)
      await take(a, 'report')
      if (hub) {
        assert.deepEqual(
          first.upgrades.map((o) => o.item),
          [5127, 5126, 5125, 5128],
        )
        assert.deepEqual(
          first.upgrades.map((o) => o.on),
          [true, false, false, false],
        )
        await b.trade('yardPrioritize', '置顶')
        await b.wait(() => messages.workshop.pages.stead.settings.parts[0].item === 5126)
      } else {
        assert.equal(first.hour, 0)
        assert.equal(first.change.hour, 18)
        await b.trade('yardPermit', '撤销排期')
        await b.wait(() => !messages.workshop.pages.stead.settings.hourChange)
      }
      await a.hit('refresh')
      assert.deepEqual((await scan()).records[0], first)
      const second = await observe(1)
      assert.deepEqual((await scan()).records[1], first)
      if (hub) {
        assert.deepEqual(
          second.upgrades.map((o) => o.item),
          [5126, 5127, 5125, 5128],
        )
        assert.match(await a.p.locator('.wi-report').innerText(), /原 #2/)
      } else {
        assert(!second.change && second.hour === first.hour)
      }
      await shots(a, 'archive')
      await a.p.locator('.wi-row').last().click()
      if (hub) assert.match(await a.p.locator('.wi-item').first().innerText(), /白沙/)
      else assert.match(await a.p.locator('.wi-report').innerText(), /18:00/)
      await a.close()
      await a.shortcut('survey', 'x')
      await a.set('建筑侦察')
      assert.deepEqual((await scan()).records, [second, first])
      await start()
      await a.hit('signal', '断开连接')
      await a.p.getByRole('button', { name: '继续', exact: true }).last().click()
      await a.wait(() => !messages.survey.recon?.active)
      assert.deepEqual((await scan()).records, [second, first])
      assert.deepEqual(errors, [])
      console.log('PASS', mode, 'two pilots, archive, recheck, abandon, screen sizes')
    } catch (e) {
      for (const [u, label] of [
        [a, 'scout'],
        [b, 'officer'],
      ]) {
        console.log(
          label,
          await u.read(() => [
            messages.workshop?.request,
            messages.survey?.status,
            document.querySelector('.ct-window')?.innerText.slice(0, 580),
          ]),
        )
        await u.snapshot('error-' + label)
      }
      console.log(errors)
      throw e
    }
  },
  { ...fixture, gpu: process.argv.includes('--gl') },
)
