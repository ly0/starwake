import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const flat = process.argv.includes('--flat'),
  touch = true
const sizes = [
  [320, 568],
  [344, 756],
  [360, 640],
  [375, 812],
  [390, 844],
  [412, 915],
  [430, 932],
  [480, 750],
  [540, 720],
  [536, 300],
  [550, 320],
  [568, 320],
  [600, 400],
  [620, 375],
  [621, 373],
  [640, 360],
  [667, 375],
  [699, 532],
  [701, 550],
  [720, 405],
  [768, 1024],
  [780, 360],
  [805, 420],
  [806, 380],
  [812, 375],
  [820, 490],
  [844, 390],
  [896, 414],
  [899, 540],
  [900, 540],
  [915, 412],
  [932, 430],
  [940, 530],
  [941, 710],
  [980, 550],
  [1024, 576],
  [1024, 768],
  [1100, 640],
  [1180, 720],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1920, 1080],
  [2440, 1380],
  [2560, 1080],
]
await game(
  async (pilot) => {
    const { p, wait, snapshot } = await pilot(390, 844, 0)
    const issue = [],
      metrics = []
    const key = (k) => p.keyboard.press(k),
      tap = (q) => p.locator(q).first().tap({ timeout: 3000 })
    const settle = () =>
      p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
    const live = () => p.evaluate(() => document.querySelector('#pan-search').open)
    const classify = async (w, h, stage) => {
      const problems = await p.evaluate(
        ({ stage }) => {
          const elm = (q) => document.querySelector(q),
            r = elm('#pan-search')
          const bad = []
          const inside = (l, t, w, h) => l >= -1 && t >= -1 && l + w <= innerWidth + 1 && t + h <= innerHeight + 1
          if (!r.open || !/./.test(r.innerText) || /undefined|NaN|Infinity|\[object Object\]/.test(r.innerText))
            bad.push('text')
          const b = r.getBoundingClientRect()
          if (!inside(b.left, b.top, b.width, b.height)) bad.push('bounds')
          for (const n of r.querySelectorAll(
            '.pan-shell,.pan-rail,.pan-status,.pan-foot,.pan-viewport,.pan-paper,.pan-top,.pan-names,.pan-fields,.pan-choices,.pan-journey,.pan-journey>div,.pan-examples,#pan-help,.pan-copy,button:not([hidden])',
          )) {
            const q = n.getBoundingClientRect()
            if (!q.width || !q.height) continue
            const name = n.className || n.textContent.trim() || n.getAttribute('aria-label')
            if (n.scrollWidth > n.clientWidth + 2)
              bad.push('width ' + name + ' ' + n.scrollWidth + '>' + n.clientWidth)
            if (n.tagName === 'BUTTON' && Math.min(q.width, q.height) < 26) bad.push('small ' + name)
          }
          for (const sel of [
            '.pan-query input',
            '.pan-top [data-pan=close]',
            '.pan-top [data-pan=help]',
            '.pan-choices button',
            '.pan-back',
            '.pan-foot button',
          ]) {
            for (const n of r.querySelectorAll(sel)) {
              const b = n.getBoundingClientRect()
              if (!b.width || !b.height || n.disabled) continue
              if (
                !inside(b.left, b.top, b.width, b.height) ||
                !n.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
              )
                bad.push('occluded ' + sel)
            }
          }
          const list = elm('#pan-list')
          if (!list.children.length) bad.push('blank')
          if (stage !== 'detail' && elm('.pan-viewport').getBoundingClientRect().height < 65) bad.push('list')
          if ((innerWidth > 620 || stage === 'detail') && !elm('.pan-paper h3')?.innerText) bad.push('paper')
          if (stage === 'detail' && elm('.pan-paper').getBoundingClientRect().height < 62) bad.push('paper space')
          return [...new Set(bad)]
        },
        { stage },
      )
      if (problems.length) issue.push([w, h, stage, problems])
    }
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await settle()
      const b = await p.evaluate(() => {
        const e = document.querySelector('#pan-launch'),
          q = e.getBoundingClientRect()
        const others = [
          ...document.querySelectorAll(
            'body > header .brand, body > header #pilot,body > header .tools >button,body>header nav',
          ),
        ]
        const intersects = others.filter((v) => {
          const a = v.getBoundingClientRect()
          return (
            a.width &&
            a.height &&
            a.left < q.right - 1 &&
            a.right > q.left + 1 &&
            a.top < q.bottom - 1 &&
            a.bottom > q.top + 1
          )
        })
        return {
          width: q.width,
          height: q.height,
          conflict: intersects.map((n) => n.id || n.className),
          hit: e.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)),
        }
      })
      if (!b.hit || b.conflict.length || Math.min(b.width, b.height) < 29) issue.push([width, height, 'rail', b])
      if (!b.hit) continue
      await tap('#pan-launch')
      assert.ok(await live())
      await p.locator('#pan-query').fill('星系:黑洞')
      await wait(() => document.querySelector('.pan-status b').textContent.includes('90'))
      await settle()
      await classify(width, height, 'list')
      if (width <= 620) await tap('.pan-result')
      await settle()
      await classify(width, height, 'detail')
      if ([320, 568, 621, 844, 1024, 1366].includes(width))
        await snapshot('search-fit-' + (flat ? 'flat' : 'gl') + '-' + width + 'x' + height)
      if (width <= 620) await tap('.pan-back')
      await p.locator('#pan-query').fill('曙光星系 → 白鹿径')
      await wait(() => document.querySelector('.pan-result')?.dataset.code === 'w0-32')
      if (width <= 620) await tap('.pan-result')
      await settle()
      await classify(width, height, 'detail')
      const t = await p.evaluate(() => {
        const field = document.querySelector('#pan-query')
        const t0 = performance.now()
        field.value = '类型:卫星'
        field.dispatchEvent(new InputEvent('input', { bubbles: true }))
        return new Promise((ok) => requestAnimationFrame(() => ok(performance.now() - t0)))
      })
      metrics.push(t)
      await wait(() => document.querySelector('.pan-status b').textContent.includes('55,011'))
      await key('Escape')
      assert.ok(!(await live()))
    }
    if (issue.length) console.warn(JSON.stringify(issue).slice(0, 4500))
    assert.equal(issue.length, 0)
    metrics.sort((a, b) => a - b)
    console.log(
      'PASS',
      flat ? '2D' : 'WebGL',
      sizes.length,
      'cockpit shortcuts, responsive heights, touch layers, chart and gate details. Query-to-DOM ms p50 / p95 / peak',
      ...[0.5, 0.95, 1].map((t) => metrics[Math.ceil(t * metrics.length) - 1].toFixed(1)),
    )
  },
  { touch, gpu: !flat, states: [{ Sector: 0, Orbit: 0 }] },
)
