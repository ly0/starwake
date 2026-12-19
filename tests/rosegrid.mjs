// Isolated layout probe. Exercise wrapping beyond the mount count of the
// training ship without mutating a live encounter or sending any orders.
import assert from 'node:assert/strict'
export async function measureGroups(p) {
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
      positionControls(box)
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
    for (const [width, height] of [
      [900, 600],
      [1024, 640],
      [1152, 710],
      [1296, 744],
      [1366, 768],
      [1536, 920],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height })
      for (const counts of [[1, 1, 1, 1, 1, 1], [1, 4, 3, 1, 1, 2], [16], [0]]) {
        const res = await page.evaluate(async (counts) => {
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
          for (const node of document.querySelectorAll('#locks [data-contact]')) {
            const select = node.querySelector('.subject')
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
        }, counts)
        if (res.issues.length) console.error({ width, height, counts, ...res })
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
