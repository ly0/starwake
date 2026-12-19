import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'

const together = async (desk, viaLog = false) => {
  const { p, wait, click } = desk
  if (viaLog) {
    await p.keyboard.press('Shift+K')
    await click('#battle [data-war=records]')
  } else {
    await click('#life-support [data-act=casualties]')
  }
  await wait(() => document.querySelector('#casualties[open] .ls-entry[aria-current=true]'))
  await wait(() => document.querySelector('#casualties .ls-preview.ready canvas'))
}
const checked = async (desk, label) => {
  const { p, snapshot } = desk
  await p.waitForFunction(() =>
    Array.from(document.querySelectorAll('#casualties img'))
      .filter((i) => i.offsetWidth && i.getBoundingClientRect().top < innerHeight)
      .every((i) => i.naturalWidth > 0),
  )
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '#casualties, .ls-main, .ls-page, .ls-show, .ls-list, .ls-line, .ls-account, .ls-salvage, .ls-person, .ls-chips',
      ),
    ]
      .filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => e.className + ' ' + e.scrollWidth + ' / ' + e.clientWidth),
  )
  assert.deepEqual(overflow, [], label + ' overflow ' + JSON.stringify(overflow))
  await snapshot(label)
}
const inspect = async (d) => {
  await d.click('[data-ls=inspect]')
  await d.wait(() => document.querySelector('.ct-salvage .ls-intake .ls-stack'))
}
const entry = (d) => d.read(() => messages.survey.recovery.entries.find((t) => t.player))
const mode = await chartworld('casualty')
await game(
  async (pilot, errors) => {
    const [a, b] = await Promise.all([charter(pilot, 0, 1536, 960), charter(pilot, 1, 1280, 800)])
    await a.wait(
      () => messages.self.class > 190 && document.querySelector('#life-support [data-act=casualties]'),
    )
    await a.snapshot('pod')
    await together(a)
    const q = await a.read(() => messages.casualties)
    assert.equal(q.entries.length, 1)
    assert(q.local && q.live && q.detail.hull === 192 && q.detail.owner === mode.pilotIds[0])
    assert(q.detail.sources[0].final && q.detail.sources[0].pilot === mode.pilotIds[1])
    assert.equal(
      q.detail.sources.reduce((t, n) => t + n.applied, 0),
      q.detail.damage,
    )
    assert.equal(await a.p.locator('.ls-person').count(), 2)
    await checked(a, 'owner')
    const canvas = a.p.locator('.ls-preview canvas')
    await canvas.press('ArrowRight')
    await a.click('[data-ls=reset]')
    await a.click('[data-ls=model]')
    await a.wait(
      () =>
        document.querySelector('[data-ls=model]')?.textContent === '查看残骸' &&
        document.querySelector('.ls-preview.ready'),
    )
    await checked(a, 'intact')
    await a.click('[data-ls=choose][data-key=space]')
    assert.equal(await a.p.locator('.ls-line:not(.ls-label)').count(), 2)
    assert.equal(await a.p.locator('.ls-line.space').count(), 2)
    const [file] = await Promise.all([a.p.waitForEvent('download'), a.click('[data-ls=export]')])
    const saved = JSON.parse(await readFile(await file.path(), 'utf8'))
    assert.deepEqual(saved.record, q.detail)
    assert.deepEqual(saved.items, q.items)
    assert.equal(saved.estimate, q.entries[0].estimate)
    await file.delete()
    await inspect(a)
    const source = await entry(a)
    assert(source.inside && source.access === 'own' && source.gap > 0 && source.gap < 0.1)
    assert(source.player && source.items.every((g) => !g.fits))
    assert.equal(await a.p.locator('.ls-intake button[data-cmd=signal]').count(), 1)
    assert.equal(await a.p.locator('.ct-operators').count(), 0)
    await a.stable('pod-inspection')
    await together(b, true)
    assert.equal(await b.p.locator('.ls-entry.kill').count(), 1)
    await b.click('[data-ls=filter][data-key=loss]')
    assert.equal(await b.p.locator('.ls-entry').count(), 0)
    await b.click('[data-ls=filter][data-key=kill]')
    await b.wait(() => document.querySelector('.ls-preview.ready'))
    assert.deepEqual(await b.read(() => messages.casualties.detail), q.detail)
    await checked(b, 'finisher')
    await inspect(b)
    const third = await entry(b)
    assert(third.inside && third.access === 'other' && third.risk === 'suspect' && third.rev === source.rev)
    const ore = '.ls-stack[data-kind="0"]'
    assert(
      await b.p
        .locator(ore + ' button')
        .first()
        .isDisabled(),
    )
    await b.stable('protected')
    await b.close()
    await b.click('#safety-button')
    await b.p.locator('#safety-settings label').nth(1).click()
    await b.click('#safety-settings [data-safety-apply]')
    await b.wait(() => messages.self.safety === 1)
    await b.p.keyboard.press('a')
    await b.wait(() => document.querySelector('.ct-salvage .ls-intake .ls-stack'))
    await b.click(ore + ' [data-cmd=set]')
    await b.p.locator(ore + ' input').fill('5')
    await b.wait(() =>
      document.querySelector('.ls-split [data-cmd=signal]')?.dataset.meta.includes('"price":5'),
    )
    await b.stable('split')
    await b.click('.ls-split [data-cmd=signal]')
    await b.click('#checkAction [data-do=no]')
    assert.equal((await entry(b)).rev, third.rev)
    assert.equal(await b.read(() => !!messages.self.law?.suspect), false)
    await b.click('.ls-split [data-cmd=signal]')
    await b.snapshot('confirm')
    await b.click('#checkAction [data-do=yes]')
    await b.wait(() => messages.self.cargo === 5 && messages.self.law?.suspect)
    await a.wait(() => messages.survey?.recovery?.entries[0]?.items?.[0]?.count === 31)
    assert((await entry(a)).rev > source.rev)
    await b.stable('suspect')
    await a.hit('signal', '放弃货权')
    await a.click('#checkAction [data-do=yes]')
    await b.wait(() => messages.survey?.recovery?.entries[0]?.access === 'shared')
    const before = await b.read(() => messages.self.law.suspect)
    await b.hit('signal', '全部取走')
    await b.wait(() => messages.self.cargo === 36 && !messages.survey?.recovery?.entries[0]?.full)
    assert.equal(before, await b.read(() => messages.self.law.suspect))
    await a.wait(() => !messages.survey?.recovery?.entries[0]?.full)
    await b.stable('empty')
    await a.hit('siteAction', '保存残骸位置')
    await a.wait(() => document.querySelector('.ct-directory .ct-bookmake'))
    await a.input('folderTitle', '救援坐标')
    await a.hit('location', '创建文件夹')
    await a.wait(() => document.querySelector('.ct-directory .ct-bookedit'))
    assert.equal(await a.ct('pickQuick').inputValue(), '-2')
    await a.stable('bookmark')
    await a.hit('location', '保存航标')
    await a.wait(() => messages.locations?.done === 'wreck')
    const fix = await a.read(() => messages.locations.entries[0].point)
    assert.deepEqual([fix.x, fix.y, fix.z], [44, 28, 7])
    await a.close()
    const row = a.p.locator('#rows [data-select="' + q.live + '"]')
    await row.click({ button: 'right' })
    assert(await a.p.locator('[data-context=markWreck]').isVisible())
    assert(await a.p.locator('[data-context=salvage]').isVisible())
    await a.click('[data-context=focusTarget]')
    await a.p.waitForTimeout(1450)
    await a.snapshot('close-up')
    await a.p.keyboard.press('r')
    assert.deepEqual(errors, [])
    console.log(
      'PASS owner and finisher, report, export, 3D, partial take, safety, suspect, shared and empty',
    )
  },
  { ...mode, gpu: true },
)

const ward = await chartworld('resurrection')
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1100, 680)
    const { p, wait, click, read } = a
    assert(await read(() => messages.self.docked))
    assert.match(await p.locator('#life-support').innerText(), /医疗克隆已激活/)
    await a.snapshot('medical')
    await together(a)
    const q = await read(() => messages.casualties)
    assert(q.entries.length === 2 && q.detail.mode === 'medical' && !q.live)
    assert.equal(await p.locator('[data-ls=inspect]').count(), 0)
    await checked(a, 'medical-report')
    await p.locator('.ls-entry').last().click()
    await wait(
      () => messages.casualties?.detail.mode === 'loss' && document.querySelector('.ls-preview.ready'),
    )
    assert(await read(() => !!messages.casualties.live && !messages.casualties.local))
    assert.equal(await p.locator('[data-ls=find]').count(), 0)
    await checked(a, 'docked')
    for (const [width, height] of [
      [840, 720],
      [390, 844],
      [360, 740],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(140)
      await checked(a, 'compact-' + width)
    }
    await click('[data-ls=close]')
    assert.equal(await p.locator('#casualties[open]').count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS clinical record, two consecutive losses and compact layouts')
  },
  { ...ward, gpu: true },
)

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 1, 1170, 730)
    await a.p.keyboard.press('Shift+K')
    await a.click('#battle [data-war=records]')
    await a.wait(
      () => document.querySelector('#casualties[open] .ls-entry') && !document.querySelector('.ls-rotate'),
    )
    assert.equal(await a.p.locator('.ls-preview canvas').count(), 0)
    assert(await a.p.locator('.ls-preview img').isVisible())
    await checked(a, 'fallback')
    await a.p.keyboard.press('Escape')
    await a.wait(() => !document.querySelector('#casualties[open]'))
    assert.deepEqual(errors, [])
    console.log('PASS Chrome without WebGL retains report and responsive portrait')
  },
  { ...ward, gpu: false },
)
