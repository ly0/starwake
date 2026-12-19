import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, open } = await pilot(...(small ? [390, 844] : [1920, 1080]))
    const q = (s) => p.locator('dialog.loft ' + s)
    const click = (q) => p.locator(q).first()[small ? 'tap' : 'click']()
    const press = (op) => click('[data-bench=' + op + ']')
    const choose = (row, value) => q('[data-row="' + row + '"] select').selectOption(value)
    const scan = process.argv.includes('--sizes')
    async function layout(msg) {
      await wait(() => {
        const d = document.querySelector('dialog.loft'),
          box = d.querySelector('.lf-glass')
        return d.dataset.bounds === box.clientWidth + 'x' + box.clientHeight
      })
      await p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      const data = await p.evaluate(() => {
        const dlg = document.querySelector('dialog.loft')
        const crossings = []
        const keys = [
          ...dlg.querySelectorAll(
            'button,select,.lf-info>*,.lf-extent,.lf-foot>*,header strong, .lf-slot small',
          ),
        ].filter((k) => k.offsetWidth)
        if (dlg.scrollWidth > innerWidth + 1 || dlg.scrollHeight > innerHeight + 1)
          crossings.push(['root', dlg.scrollWidth, dlg.scrollHeight])
        const touched = []
        for (const field of keys) {
          const r = field.getBoundingClientRect()
          const name = field.dataset.bench || field.className || field.tagName
          if (
            r.left < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.top < -0.5 ||
            r.bottom > innerHeight + 0.5
          )
            crossings.push([name, r.x, r.y, r.width, r.height])
          if (
            field.matches('button,select') &&
            !field.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
            crossings.push(['covered', name])
          if (field.matches('button,select')) touched.push([name, r])
        }
        for (let i = 0; i < touched.length; i++)
          for (let j = 0; j < i; j++) {
            const [a, r] = touched[i],
              [b, s] = touched[j]
            if (
              Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 &&
              Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1
            )
              crossings.push([a, b])
          }
        return { size: [innerWidth, innerHeight], crossings }
      })
      if (data.crossings.length) console.log('CLIP', msg, JSON.stringify(data))
      return data.crossings.length
    }
    const ready = (ids) =>
      wait((ids) => document.querySelector('dialog.loft')?.dataset.ready === ids, ids, 10000)
    async function shot(tag) {
      await p.waitForTimeout(600)
      assert.deepEqual(errors, [])
      await snapshot('loft-' + (small ? 'small-' : '') + tag)
      console.log(
        tag,
        await p
          .locator('.loft')
          .evaluate((d) => [
            d.dataset.ready,
            d.dataset.pxKm,
            d.querySelector('.lf-info').innerText,
            ...[...d.querySelectorAll('.lf-slot:not([hidden])')].map((r) => r.dataset.width),
          ]),
      )
    }
    await open('ship')
    await wait(() => document.querySelector('.model-holder canvas'))
    await snapshot('loft-' + (small ? 'small-' : '') + 'fitting')
    await click('.open-loft')
    await ready('s0 s7')
    await shot('pair')
    const widths = () =>
      q('[data-row]:not([hidden])').evaluateAll((nodes) => nodes.map((n) => +n.dataset.width))
    assert.deepEqual(await widths(), [0.164, 0.694])
    await press('solo1')
    await ready('s7')
    await press('angled')
    await shot('solo')
    await press('bow')
    await shot('front')
    await press('solo0')
    await ready('s0 s7')
    await press('fit')
    await wait(() => !document.querySelector('.loft').dataset.transition)
    await press('port')
    await ready('p0 p34')
    await shot('port')
    assert.ok(await q('[data-bench=power]').isDisabled())
    assert.equal(await layout('port'), 0)
    await choose(0, 'p18')
    await ready('p18 p34')
    await choose(1, 'p0')
    await ready('p18 p0')
    assert.match(await q('.lf-info').innerText(), /179,311 km/)
    await shot('moon')
    await press('port')
    await ready('p0 p34')
    assert.match(await q('.lf-info').innerText(), /1,727,292,779 km/)
    if (scan) {
      const old = p.viewportSize()
      let clip = 0
      const sizes = [
        [320, 460],
        [344, 740],
        [360, 740],
        [375, 580],
        [390, 844],
        [430, 880],
        [568, 320],
        [620, 480],
        [621, 430],
        [640, 610],
        [667, 375],
        [740, 310],
        [768, 1024],
        [812, 375],
        [844, 390],
        [896, 414],
        [920, 688],
        [942, 578],
        [1024, 720],
        [1180, 820],
        [1280, 900],
        [1440, 870],
        [1920, 1080],
      ]
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        clip += await layout('port')
        if ([320, 390, 621, 844, 942].includes(width)) await snapshot('loft-fit-' + width)
      }
      console.log('Checked', sizes.length, 'sizes', clip)
      await p.setViewportSize(old)
      await layout('original')
      assert.equal(clip, 0)
    }
    await choose(0, 's0')
    await ready('s0 p34')
    await shot('mixed')
    assert.match(await q('.lf-info').innerText(), /16\.20/)
    await press('in')
    assert.equal(await q('[data-bench=fit]').innerText(), '1.3×')
    await press('spin')
    await p.waitForTimeout(350)
    assert.equal(await q('[data-bench=spin]').getAttribute('aria-pressed'), 'true')
    await press('fit')
    await press('marks')
    assert.equal(await q('[data-bench=marks]').getAttribute('aria-pressed'), 'false')
    await press('marks')
    await choose(0, 's17')
    await ready('s17 p34')
    await choose(1, 's8')
    await ready('s17 s8')
    await press('side')
    await shot('npc')
    assert.deepEqual(await widths(), [0.128, 1.46])
    await choose(0, 's8')
    await ready('s8 s8')
    assert.deepEqual(await widths(), [1.46, 1.46])
    await press('pair')
    await ready('s0 s7')
    await press('stern')
    await shot('stern')
    await press('power')
    await shot('boost')
    await press('one')
    await ready('s0')
    await shot('one')
    assert.equal(await layout('one'), 0)
    if (!small) {
      await p.keyboard.press('1')
      await wait(
        () =>
          document.querySelector('.loft').dataset.pose === 'side' &&
          !document.querySelector('.loft').dataset.transition,
      )
      await shot('broadside')
      await p.keyboard.press('Escape')
      await wait(
        () =>
          !document.querySelector('.loft') &&
          document.querySelector('#dialog[open] .model-holder canvas'),
      )
      await click('.open-loft')
      await ready('s0 s7')
    }
    await press('close')
    await wait(
      () =>
        !document.querySelector('.loft') &&
        document.querySelector('#dialog[open] .model-holder canvas'),
    )
    await click('.open-loft')
    await ready('s0 s7')
    await press('port')
    await ready('p0 p34')
    await press('chart')
    await wait(
      () =>
        document.querySelector('.orbital-row.chosen')?.dataset.way === '34' &&
        document.querySelector('[data-observe="0"]')?.dataset.station === '0',
    )
    assert.match(await p.locator('#dialog').innerText(), /11\.55 AU/)
    await p.waitForTimeout(740)
    await snapshot('loft-' + (small ? 'small-' : '') + 'chart')
    assert.deepEqual(errors, [])
    console.log('PASS real model comparison and station-gate anchor preserved')
  },
  { touch: small },
)
