import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { screen, btn } from './parcelpilot.mjs'

const touch = process.env.SW_TOUCH === '1',
  gpu = process.env.SW_GPU === '1'
const states = [{ Docked: true, Credits: 1000000000 }]
const hitIndex = '.pq-depts [data-act=index]'
const tile = '.pi-results button.pi-row'
const search = '[data-pq=skuQuery]'
const toggle = (id) => '[data-act=toggle][data-id=' + id + ']'
const families = (id) => '[data-act=family][data-id=' + id + ']'
const pause = () => new Promise((resolve) => setTimeout(resolve, 260))
await game(
  async (pilot, errors) => {
    const a = await screen(pilot, 0),
      { p, hit, wait, trade, stock, pane, snapshot } = a
    p.setDefaultTimeout(11000)
    const matchRows = async (n) =>
      wait(
        (n) =>
          Number(document.querySelector('.pi-results')?.dataset.total)===n && document.querySelectorAll('.pi-results button.pi-row').length === Math.min(n,100) && !!messages.parcel?.index,
        n,
      )
    const find = async (q, n) => {
      await p.locator(search).fill(q)
      await matchRows(n)
    }
    const start = async (key) => {
      await wait(
        (k) =>
          messages.parcel?.key === k &&
          document.querySelector('.pq-hero') &&
          !document.querySelector('.pq-all'),
        key,
      )
    }
    const check = async (label) => {
      await pause()
      const result = await p.evaluate(() => {
        const box = document.querySelector('.pi-results')
        const root = document.querySelector('.pq-all')
        const width = (el) => el.scrollWidth - el.clientWidth
        return {
          vw: innerWidth,
          w: root.clientWidth,
          h: root.clientHeight,
          n: box.clientHeight,
          over: [
            root,
            box,
            ...document.querySelectorAll('.pi-body,.pi-body main,.pi-row,.pi-title,.pi-filters'),
          ]
            .filter((el) => width(el) > 2)
            .slice(0, 5)
            .map((el) => el.className + ' ' + width(el)),
          broken: [...root.querySelectorAll('img')]
            .filter((el) => el.complete && !el.naturalWidth)
            .map((el) => el.src)
            .slice(0, 5),
        }
      })
      console.log(label, result)
      await snapshot(label)
      assert.deepEqual(result.broken, [])
      assert.deepEqual(result.over, [])
      assert.ok(result.n > 56)
    }
    await p.keyboard.press('b')
    await hit('.paneTabs [data-tab=desk]')
    await p.locator('#findGoods').fill('雨燕')
    await wait(() => document.querySelector('.lot-item')?.textContent.includes('雨燕'))
    await snapshot('search')
    await hit('.pq-quick button')
    await matchRows(3565)
    await check('all')
    await hit('.pi-pages [data-num="1"]')
    await wait(()=>document.querySelector('.pi-pages b')?.textContent==='2 / 36')
    await hit('.pi-pages [data-num="0"]')
    await wait(()=>document.querySelector('.pi-pages b')?.textContent==='1 / 36')
    await hit('[data-act=guide]')
    await wait(() => document.querySelectorAll('.pi-guide-grid section').length === 7)
    assert.match(await p.locator('.pi-guide').innerText(), /副本/)
    await snapshot('guide')
    await hit('[data-act=guide]')
    await matchRows(3565)
    assert.match(await p.locator(tile).first().innerText(), /23,800/)
    assert.match(await p.locator(tile).nth(6).innerText(), /制造或转售/)
    assert.ok(await p.evaluate(() => messages.parcel.retail[1].ask > 0 && !messages.parcel.retail[5].ask))
    assert.equal(await p.locator('.pi-results button.pi-row>span:nth-child(4) small').count(), 0)
    assert.equal(
      (await p.locator('.pi-body aside b').allTextContents()).slice(1).reduce((sum, n) => sum + Number(n), 0),
      3565,
    )
    for (const [id, n] of [
      ['hull', 213],
      ['plate', 80],
      ['book', 21],
      ['high', 23], ['mid', 21], ['low', 45],
      ['shipSystem', 367], ['electronic', 30],
      ['drone', 1],
      ['pack', 3],
      ['rig', 33],
      ['goods', 4],
      ['materials', 13],
      ['wing',239],['structure',350],['service',74],['stationrig',175],['medicine',987],['colony',10],['manual',265],['supplies',496],['rift',115],
      ['all', 3565],
    ]) {
      await hit(families(id))
      await matchRows(n)
    }
    if (!touch) {
      for (const [width, height] of [
        [1280, 720],
        [1024, 768],
        [940, 645],
        [720, 544],
        [560, 720],
        [390, 844],
        [320, 640],
        [812, 375],
        [1480, 938],
      ]) {
        await p.setViewportSize({ width, height })
        await check('size-' + width)
      }
    }
    await hit(toggle('quoted'))
    await matchRows(0)
    await hit('[data-act=unfilter]')
    await matchRows(3565)
    await find('V-04', 1)
    assert.match(await p.locator(tile).innerText(), /雨燕/)
    await find('潮汐结晶', 0)
    await find('聚能理论', 1)
    await hit(tile)
    await start(14)
    await trade('dealer', 3, 0, '.pq-retail ' + btn('dealer'))
    assert.equal(await stock(14), 3)
    await trade('use', 2)
    assert.equal(await stock(14), 1)
    await trade('pack', 1)
    await trade('load')
    await wait(() => messages.parcel?.cargo[14] === 1 && messages.self.freight === 1)
    assert.equal(await stock(14), 1)
    await snapshot('aboard')
    await trade('store')
    await trade('ask', 2, 1300)
    assert.equal(await stock(14), 0)
    await hit(hitIndex)
    await wait(() =>
      messages.parcel?.index?.some((x) => x.item === 2014 && x.mine === 1 && x.stock === 1 && !x.ask),
    )
    await hit(toggle('listed'))
    await matchRows(1)
    await hit(toggle('inPort'))
    await hit('[data-field=stock]')
    await matchRows(1)
    await check('mine')
    await hit('[data-act=guide]')
    await hit('[data-act=stockOnly]')
    await matchRows(1)
    await hit(tile)
    await start(14)
    await pane('book')
    await hit('.pq-tabs [data-id=open]')
    await trade('cancel', 2)
    assert.equal(await stock(14), 2)
    await hit(hitIndex)
    await wait(() => document.querySelector('.pq-all'))
    if (await p.locator('.pi-results [data-act=unfilter]').count()) await hit('[data-act=unfilter]')
    for (const el of await p.locator('.pi-filters .on').all()) await el.click()
    await hit(families('plate'))
    await find('导流加力燃烧器 I', 1)
    await hit(tile)
    await start(177)
    await trade('dealer', 1, 0, '.pq-retail ' + btn('dealer'))
    await trade('use')
    await wait(() => messages.parcel.sellable[177] === 1)
    await snapshot('ledger')
    await trade('pack')
    assert.equal(await stock(177), 1)
    await trade('ask', 1, 5000)
    await hit(hitIndex)
    await wait(() =>
      messages.parcel?.index?.some((x) => x.item === 2177 && x.mine === 1 && !x.ask && !x.stock),
    )
    assert.equal(errors.length, 0)
    console.log(
      'PASS 3565 searchable types, exclusions, empty market, book depot, cargo, market, sealed original, listing and return',
      touch,
      gpu,
    )
  },
  { touch, gpu, states, pilotNames: ['云岸学者'] },
)
