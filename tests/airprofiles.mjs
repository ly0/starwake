import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const chapters = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
const states = chapters.map((chapter) => ({
  // Chapter 12 must start without the signals that the previous pilots
  // discovered in sector 0. Finds persist for everyone in the same grid.
  Sector: chapter === 11 ? 1 : 0,
  X: -6,
  Y: 6,
  Docked: [7, 9, 10, 14].includes(chapter),
  Cargo: 40,
  Career: { chapter, achieved: chapter === 14 ? 1 : 0 },
}))
const label = [
  '裂隙行动',
  '规划航线',
  '区域行情',
  '裂隙行动',
  '机库与采购',
  '星港委托',
  '发射探针',
  '裂隙行动',
  '裂隙行动',
  '领取',
  '星港委托',
]
const pages = {
  5: ['scan', 'rift'],
  8: ['scan', 'rift'],
  12: ['scan', 'rift'],
  6: ['map'],
  7: ['market', 'desk'],
  9: ['ship', 'fleet'],
  10: ['tasks', 'offers'],
  13: ['scan', 'rift'],
  15: ['tasks', 'offers'],
}
await game(
  async (pilot, errors) => {
    let count = 0
    for (const [i, j] of chapters.entries()) {
      const { p, click, wait, close, snapshot } = await pilot(1390, 819, i)
      try {
        assert.equal(await p.evaluate(() => messages.brief.career.chapter), j)
        assert.equal(await p.getAttribute('#air-call', 'aria-pressed'), 'false')
        if (j === 5) {
          await p.keyboard.press('Control+k')
          await p.fill('#pan-query', '随航提示')
          await click('.pan-result[data-code="v-air"]')
          await click('[data-action-index="0"]')
        } else if (j === 7) {
          await click('#dossier button')
          await click('.air-story-call')
          await close()
        } else await p.keyboard.press('Alt+x')
        const ctl = p.locator('#air-live [data-air="0"]')
        await ctl.waitFor({ state: 'visible' })
        const read = () =>
          p.evaluate(() => ({
            action: messages.self.action,
            credits: messages.self.credits,
            cargo: messages.self.cargo,
            chapter: messages.brief.career.chapter,
          }))
        const before = await read()
        // Echoes are local to the shared system. If they have expired,
        // discover them in this live zone before checking the breach link.
        if ([5, 8, 12, 13].includes(j) && (await ctl.innerText()).includes('发射探针')) {
          await ctl.click()
          await wait(() => messages.scene.entities.some((e) => e.kind === 'breach'))
        }
        await wait(
          (text) => document.querySelector('#air-live [data-air="0"]')?.textContent.includes(text),
          label[i],
        )
        const q = await p.locator('.air-id').innerText()
        assert.ok(q.includes(catalog.campaign[j]?.title || '航篇完结'), q)
        if ([6, 10, 14, 15].includes(j)) await snapshot('air-profile-' + j)
        if (j === 14) {
          await ctl.evaluate((button) => {
            button.click()
            button.click()
          })
          await wait(() => messages.brief.career.chapter === 15)
          await wait(
            (amount) => messages.self.credits === amount,
            before.credits + catalog.campaign[j].reward,
          )
          assert.equal((await read()).action, before.action)
        } else {
          await ctl.click()
          if (pages[j]) {
            await wait(([page, tab]) => {
              const d = document.querySelector('#dialog[open]')
              return d?.dataset.page === page && (!tab || d?.dataset.tab === tab)
            }, pages[j])
          } else if (j === 11) {
            await wait(() => messages.self.sectorScan)
            await wait(
              () =>
                messages.scene.entities.filter((e) => e.kind === 'echo').length === 2 &&
                !messages.self.sectorScan,
            )
            await wait(() =>
              document.querySelector('#air-live [data-air="0"]')?.textContent.includes('接近解码'),
            )
          } else assert.fail('missing expected page for chapter ' + j)
          assert.ok(!(await p.evaluate(() => messages.self.fire)))
          assert.deepEqual(await read(), before)
        }
        console.log('profile', j + 1, label[i], before.action)
        count++
      } finally {
        await p.close()
      }
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS late campaign and epilogue',
      count,
      'isolated pilot identities, exact selection, no incidental purchase or travel',
    )
  },
  { gpu: false, states },
)
