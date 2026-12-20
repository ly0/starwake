import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { bench, ctl } from './pressdesk.mjs'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const dims = [
  [320, 568],
  [359, 770],
  [393, 852],
  [425, 915],
  [544, 408],
  [568, 320],
  [672, 390],
  [712, 740],
  [742, 640],
  [768, 1024],
  [812, 375],
  [860, 625],
  [916, 768],
  [960, 665],
  [1024, 728],
  [1080, 740],
  [1100, 650],
  [1195, 759],
  [1240, 704],
  [1280, 720],
  [1366, 768],
  [1440, 888],
  [1920, 1080],
  [2560, 1440],
]
const errors = []
const state = { Docked: true, Credits: 300000, Career: { ranks: catalog.skills.map(() => 5) } }
await game(
  async (pilot) => {
    const seat = await pilot(1520, 912, 0)
    const { p, wait, snapshot, close } = seat
    const { act, open, point, submit, state, enabled } = bench(seat)
    const check = async (mode, sizes = dims) => {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        const bad = await p.evaluate(async (mode) => {
          const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          const $ = (s) => document.querySelector(s)
          const all = (s) => [...document.querySelectorAll(s)].filter((el) => el.getClientRects().length)
          const r = (el) => el.getBoundingClientRect()
          const name = (el) => el.dataset.task || el.className || el.tagName
          const bad = []
          const hit = async (el) => {
            el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
            await frame()
            const { x, y, width, height } = r(el)
            const item = document.elementFromPoint(x + width * 0.5, y + height * 0.5)
            if (!el.contains(item)) bad.push(['obstruction', name(el), item && name(item)])
          }
          await frame()
          if (mode === 'invoice') {
            await hit($('#checkAction [data-do=yes]'))
            if (!$('.pb-invoice')) bad.push(['lost invoice'])
            return bad
          }
          const boxes =
            '.pb,.pb-main,.pb-port,.pb-sub,.pb-archive,.pb-family,.pb-camera,.pb-work,.pb-detail,.pb-pay,.pb-usage,.pb-queue,.pb-centre,.pb-materials,.pb-table,.pb-ident,.pb-activities,.pb-step,.pb-tools,.pb-required,.pb-required b,.pb-watch,.pb-value,.pb-output,.pb-columns,.pb-ingredient,.pb-delivery,.pb-handoff,.pb-cross,.pb-btn,.pb-link,.pb-stage,.pb-row.chosen,.pm-scope,.pm-blueprint'
          for (const el of all(boxes)) {
            const style = getComputedStyle(el)
            if (el.scrollWidth > el.clientWidth + 2 && !['auto', 'scroll'].includes(style.overflowX))
              bad.push(['width', name(el), el.scrollWidth, el.clientWidth])
            if (el.scrollHeight > el.clientHeight + 4 && !['auto', 'scroll'].includes(style.overflowY))
              bad.push(['height', name(el), el.scrollHeight, el.clientHeight])
          }
          for (const list of [
            '.pb-activities',
            '.pb-tools',
            '.pb-port',
            '.pb-camera',
            '.pb-family',
            '.pb-tabs',
            '.pb-cross',
            '.pb-sub',
            '.pb-queue',
            '.pb-bearings',
            '.pm-scope',
          ]) {
            const nodes = all(list + ' > *')
              .map(r)
              .filter((b) => b.width && b.height)
            for (const [i, a] of nodes.entries())
              for (const b of nodes.slice(i + 1)) {
                if (
                  Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
                  Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
                )
                  bad.push(['overlap', list])
              }
          }
          const controls =
            mode === 'shelf'
              ? ['.pb-row[data-arg="124"]', '[data-pb=needle]']
              : mode === 'inspect'
                ? ['[data-task=inspect]', '[data-task=unfold]']
                : mode === 'market'
                  ? ['.pm-blueprint']
                  : ['[data-task=inspect]', '[data-task=sign]', '[data-task=buyMissing]']
          for (const key of controls) {
            const el = $(key)
            if (!el || !el.getClientRects().length) bad.push(['not visible', key])
            else await hit(el)
          }
          if ($('.pb-main')) $('.pb-main').scrollTop = 0
          return bad
        }, mode)
        if (bad.length) {
          errors.push({ width, height, mode, bad })
          console.log(JSON.stringify(errors.at(-1)))
          if (errors.length <= 8) await snapshot('problem-' + mode + width)
        }
      }
    }
    await open()
    await submit('buy')
    await state('make')
    await act('buyMissing')
    await enabled('make')
    await check('batch')
    await act('sign')
    await p.locator('.pb-invoice').waitFor()
    await check('invoice', dims.slice(0, 12))
    await point('#checkAction [data-do=no]')
    await act('inspect')
    await check('inspect', dims.slice(0, 12))
    await act('inspect')
    await p.setViewportSize({ width: 370, height: 722 })
    await act('view')
    await check('shelf', dims.slice(0, 12))
    const input = p.locator('[data-pb=needle]')
    await input.fill('导流')
    await wait(() => document.querySelectorAll('.pb-row').length === 6)
    await act('clear')
    assert.equal(await input.inputValue(), '')
    const designs = catalog.pressPlans.filter(Boolean).length
    assert.equal(designs, 120)
    await wait((n) => document.querySelectorAll('.pb-row').length === n, designs + 32)
    await act('entry', 77)
    await point('.pb-cross [data-do=go][data-go=market]')
    await p.locator('.pm-blueprint').waitFor()
    await check('market')
    await close()
    assert.deepEqual(errors, [])
    console.log(
      'PASS workbench and market',
      dims.length,
      'viewports plus 36 compact invoice, inspect and catalog layouts',
    )
  },
  { states: [state], gpu: false },
)
