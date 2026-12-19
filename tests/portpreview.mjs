// In-flight station intelligence must never be interpreted as an order.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const sent = []
const prepare = async p => {
  p.on('websocket', ws => ws.on('framesent', ({payload}) => {
    if (typeof payload === 'string') sent.push(JSON.parse(payload).op)
  }))
}
const states = [
  {Sector:0, Orbit:6, X:-1.65, Y:-6.16, Z:14, Docked:false},
  {Sector:0, Orbit:6, Docked:true},
]
await game(async (pilot, errors) => {
  for (let i = 0; i < 2; i++) {
    const {p, wait, click, snapshot} = await pilot(...(i ? [1024, 750] : [1472, 907]), i)
    const closeLoft = async () => {
      await click('.loft [data-bench=close]')
      await wait(() => !document.querySelector('.loft'))
    }
    await wait(docked => messages.scene?.sector?.orbit === 6 && !!messages.self.docked === docked, !!i)
    assert(sent.includes('join'))
    sent.length = 0
    if (i) {
      await wait(() => document.querySelector('#services .stationInsignia .st-portrait')?.naturalWidth > 0)
      assert.match(await p.locator('.stationInsignia').getAttribute('title'), /经纬学宫 · 跨度 30\.7 km/)
      assert.match(await p.locator('#services [data-act=stationSection]').getAttribute('title'), /30,681 m/)
      await click('[data-act=stationSection]')
      await wait(() => document.querySelector('.loft')?.dataset.section === 'long')
      await closeLoft()
      await p.close()
    } else {
      const local = '#rows [data-select="o6-port"]'
      await click(local)
      await wait(() => document.querySelector('#subject .st-portrait')?.naturalWidth > 0)
      const text = await p.locator('#subject small').innerText()
      assert.match(text, /距引航标 .*跨 30\.7 km/)
      await p.locator(local).click({button:'right'})
      await click('#context [data-context=compareSites]')
      await wait(() => document.querySelector('.yardview[data-site=port13]')?.dataset.peer === 'port0')
      await click('.yardview [data-read=close]')
      const remote = p.locator('#rows [data-hop="o18-port"]')
      await remote.click({button:'right'})
      const card = p.locator('#context .st-card')
      assert.match(await card.innerText(), /航程 .*AU/)
      assert.match(await card.innerText(), /月面炉场/)
      assert.match(await card.innerText(), /47,028 m/)
      assert.doesNotMatch(await card.innerText(), /30,681 m/)
      assert.match(await p.locator('#subject').getAttribute('title'), /月面炉场/)
      await snapshot('satellite-remote')
      await click('#context [data-flyto=dockProfile]')
      await wait(() => document.querySelector('.loft')?.dataset.section === 'long')
      assert.match(await p.locator('.loft').innerText(), /月面精炼所/)
      await closeLoft()
      await remote.click({button:'right'})
      await click('#context [data-flyto=compareSites]')
      await wait(() => document.querySelector('.yardview[data-site=port15]')?.dataset.peer === 'port0')
      await click('.yardview [data-read=close]')
      await p.setViewportSize({width:1024, height:720})
      await p.locator('#rows [data-hop="o12-port"]').click({button:'right'})
      await wait(() => document.querySelector('#context .st-card img')?.naturalWidth > 0)
      assert.match(await card.innerText(), /34,871 m/)
      const fit = await p.locator('#context').evaluate(el => {
        const action = el.querySelector('[data-flyto=dockProfile]').getBoundingClientRect()
        return el.scrollWidth <= el.clientWidth && action.bottom <= el.getBoundingClientRect().bottom &&
          action.bottom <= innerHeight && action.right <= innerWidth
      })
      assert(fit)
      await click('#context [data-flyto=dockScale]')
      await wait(() => document.querySelector('.loft[open]'))
      assert.match(await p.locator('.loft').innerText(), /远洋船坞/)
      await closeLoft()
      assert(await p.evaluate(() => messages.scene.sector.orbit === 6 && !messages.self.docked))
      await p.close()
    }
    assert.deepEqual(sent.filter(x => /dock|approach|move|warp|pilot|slip|attack|jump|fly|travel|thrust/i.test(x)), [])
    assert.deepEqual(errors, [])
  }
  console.log('PASS local and remote port readouts, two different previews, hangar cutaway and no flight orders')
}, {states, prepare, serverBinary:process.env.SW_SYSTEM_SERVER})
