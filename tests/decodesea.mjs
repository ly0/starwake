import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

for (const stage of process.env.SW_WALK?.split(',') || ['archive', 'cloud']) {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot)
      const { p, read, wait, click, hit, arrive, stable } = a
      const room = () => read(() => messages.survey?.room)
      await wait(
        () =>
          messages.survey?.room &&
          document.querySelector('#commands [data-act="fieldVisit"]') &&
          !document.querySelector('#deep-card').hidden,
      )
      await click('#commands [data-act=fieldVisit]')
      await arrive('survey')
      assert(!(await room()).locked)
      const start = Date.now()
      await hit('siteAction', '锁定目标')
      await wait(() => messages.survey?.room?.locked)
      console.log(stage, 'lock acquired after', Date.now() - start)
      if (stage === 'cloud') {
        const ore = (await room()).ore
        assert((await room()).gap > 1.5)
        await hit('siteAction', '接近')
        await wait(() => messages.survey?.room?.gap <= 1.5, null, 60000)
        await hit('signal', '开始采集')
        await wait(() => messages.survey?.room?.drift > 0)
        await stable('extracting')
        await wait((n) => messages.survey?.room?.ore < n, ore, 42000)
        await hit('signal', '停止采集')
        await wait(() => !messages.survey?.room?.drift && messages.workshop?.cargo?.[7073])
        const harvested = ore - (await room()).ore
        assert.equal(harvested, 10)
        assert.equal((await a.peek()).cargo[7073], harvested)
        console.log('gas', harvested)
      } else {
        const caches = (await room()).caches
        await hit('signal', '解析 01')
        await wait(() => messages.survey?.room?.decode?.rev)
        await stable('lattice')
        let core = false
        for (let move = 0; move < 72; move++) {
          const d = (await room())?.decode
          if (!d) break
          const tool = d.belt.findIndex((o) => o.kind === 'patch' || o.kind === 'guard')
          if (tool !== -1) {
            await p.keyboard.press(String(tool + 1))
            await wait((t) => messages.survey?.room?.decode?.rev !== t, d.rev, 5000)
            continue
          }
          const empty = d.belt.find((o) => !o.kind)
          const values = {
            core: 2000,
            guard: empty ? 1000 : 0,
            lens: empty ? 900 : 0,
            edge: 500,
            wall: 200,
            drain: 150,
            patch: empty ? 700 : 0,
            hush: 650,
            restore: 630,
            wave: empty ? 870 : 0,
            sealed: 80,
          }
          const options = d.board
            .map((cell, i) => ({
              cell,
              i,
              score: (values[cell.kind] || 0) + 10 * (i % 6) - Math.floor(i / 6),
            }))
            .filter((x) => values[x.cell.kind])
            .sort((a, b) => b.score - a.score)
          assert(options.length)
          const { cell, i } = options[0]
          if (cell.kind === 'core' && !core) {
            core = true
            await stable('core')
            const arm = d.belt.findIndex((o) => o.kind === 'wave' || o.kind === 'lens')
            if (arm >= 0) await p.keyboard.press(String(arm + 1))
          }
          const slot = await p
            .locator('#content .ct-cell')
            .evaluateAll((a, k) => a.findIndex((b) => JSON.parse(b.dataset.meta).args.slot === k), i)
          assert(slot >= 0, 'visible tile')
          await p.locator('#content .ct-cell').nth(slot).click()
          await wait((t) => messages.survey?.room?.decode?.rev !== t, d.rev, 5000)
        }
        assert(core)
        await wait(() => messages.survey?.room?.vaults?.find((o) => o.open))
        assert.equal((await a.peek()).cargo?.[7076] || 0, 0)
        await stable('open')
        await p.locator('.ct-cache[data-cache="0"] button').filter({ hasText: '接近' }).click()
        await wait(() => messages.survey.room.vaults.some((o) => o.index === 0 && o.gap < 2.47), null, 45000)
        await hit('signal', '提取物资')
        await wait(() => messages.workshop?.cargo?.[7076])
        assert.equal((await a.peek()).cargo[7076], 1)
        assert.equal((await room())?.caches || 0, caches - 1)
        await stable('decoded')
        console.log('data core recovered')
      }
      assert.deepEqual(errors, [])
    },
    await chartworld(stage),
  )
}
