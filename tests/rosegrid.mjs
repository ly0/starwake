// Isolated layout probe. Exercise wrapping beyond the mount count of the
// training ship without mutating a live encounter or sending any orders.
import assert from 'node:assert/strict'
export async function measureGroups(p, split = false) {
  const css = await p.evaluate(() =>
    [...document.querySelectorAll('link[rel=stylesheet]')].map((el) => el.outerHTML).join(''),
  )
  const page = await p.context().browser().newPage()
  try {
    await page.route('**/__sensor-grid', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><html><head>' +
          css +
          '</head><body class="tracking"><div id="locks"></div><div id="banner"><div class="fire-summary"><b>交战中</b><button>全部停火</button></div></div></body></html>',
      }),
    )
    await page.goto(new URL('/__sensor-grid', p.url()).href)
    await page.evaluate(async () => {
      const { instrument, readInstrument, positionControls } = await import('/lockscope.js')
      const { dialOrder } = await import('/lockorder.js')
      const { setBands } = await import('/plating.js')
      const t = { layers: { max: [100, 100, 100], left: [41, 60, 99] } }
      const box = document.getElementById('locks')
      const groups = Array.from({ length: 16 }, (_, i) => ({
        slot: i,
        key: i < 8 ? 'F' + (i + 1) : '中' + (i - 7),
        serial: i < 8 ? 0 : 100 + i,
        name: '测试',
        graphic: '<i class="fit-pic"></i>',
        within: true,
        range: 90,
        state: { label: '循环中', fraction: 0.57, remaining: 4 },
      }))
      for (let i = 1; i <= 6; i++) {
        const node = document.createElement('div')
        const e = { id: 'slot-' + i, kind: 'raider', class: 52, livery: 72, name: '目标 ' + i }
        node.dataset.contact = e.id
        node.dataset.locked = e.id
        node.dataset.channelSlot = i
        node.innerHTML = instrument(e)
        box.append(node)
        node.querySelector('b').textContent = e.name
        node.querySelector('small').textContent = '13.2 km'
        setBands(node.querySelector('.contact-bands'), t.layers)
      }
      const order = dialOrder(
        {},
        box,
        () => {},
        () => false,
      )
      positionControls(box, order.reset)
      order.sync()
      window.mount = (counts) => {
        let count = 0
        for (const node of box.children) {
          const n = counts[count++] || 0
          readInstrument(node, t, 1, groups.slice(0, n))
        }
      }
    })
    let cases = 0,
      checked = 0,
      wrapped = 0
    const sizes = [
      [900, 600],
      [1024, 640],
      [1152, 710],
      [1296, 744],
      [1366, 768],
      [1536, 920],
      [1920, 1080],
      [2560, 1440],
    ]
    for (const second of split ? [1, 3, 4] : [0]) {
      if (second) {
        await page.setViewportSize({ width: 1600, height: 950 })
        await page.locator('#locks .sight-handle:visible').press('Home')
        for (let i = 6; i > 6 - second; i--)
          await page.locator('[data-channel-slot="' + i + '"] .subject').press('Shift+ArrowDown')
      }
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        for (const counts of [[1, 1, 1, 1, 1, 1], [1, 4, 3, 1, 1, 2], [16], [0]]) {
          const res = await page.evaluate(
            async ({ counts, second }) => {
              window.mount(counts)
              for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
              const issues = []
              const rect = (el) => el.getBoundingClientRect()
              const names = []
              const hit = (el) => {
                const b = rect(el)
                return (
                  b.width &&
                  b.height &&
                  el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))
                )
              }
              let bottom = 0,
                amount = 0,
                rows = 0
              const handles = [...document.querySelectorAll('#locks .sight-handle')].filter(
                (n) => rect(n).width,
              )
              if (handles.length !== 1 || !hit(handles[0])) issues.push(['handle', handles.length])
              const stacked = second && innerHeight >= 670
              const positions = []
              for (const node of document.querySelectorAll('#locks [data-contact]')) {
                const select = node.querySelector('.subject')
                const prev = positions.at(-1)
                const next = rect(select)
                if (
                  prev &&
                  (stacked && positions.length === 6 - second
                    ? next.y < prev.bottom || Math.abs(next.right - positions[0].right) > 1
                    : next.y !== prev.y || next.right > prev.x + 0.5)
                )
                  issues.push(['position', node.dataset.contact, prev.x, prev.y, next.x, next.y])
                positions.push(next)
                bottom = Math.max(bottom, next.bottom)
                const band = rect(node.querySelector('.contact-bands'))
                if (!hit(select)) issues.push(['selection', node.dataset.contact, rect(select).x])
                if (band.bottom > rect(select).bottom)
                  issues.push(['layers', band.bottom, rect(select).bottom])
                const lines = new Set()
                for (const b of node.querySelectorAll('[data-stop-group]')) {
                  amount++
                  const r = rect(b)
                  if (!hit(b) || r.top < rect(select).bottom)
                    issues.push(['group', node.dataset.contact, b.dataset.stopGroup, r.x, r.y])
                  bottom = Math.max(bottom, r.bottom)
                  lines.add(r.y)
                }
                rows = Math.max(lines.size, rows)
                names.push(rect(select).width)
              }
              const banner = rect(document.querySelector('#banner'))
              if (banner.width && banner.top < bottom) issues.push(['controls', bottom, banner.top])
              return { issues, amount, rows, names }
            },
            { counts, second },
          )
          if (res.issues.length) console.error({ second, width, height, counts, ...res })
          assert.deepEqual(res.issues, [])
          cases++
          assert.equal(
            res.amount,
            counts.reduce((a, b) => a + b, 0),
          )
          checked += res.amount
          if (res.rows > 1) wrapped++
        }
      }
    }
    assert(wrapped > 0)
    console.log('PASS six portrait centres, individual stop controls and banner', {
      cases,
      checked,
      wrapped,
    })
  } finally {
    await page.close()
  }
}
