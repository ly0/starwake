import { strict as assert } from 'node:assert'
import { shipModel } from '../web/shipkeys.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

export async function inspectTerminal({ p, go, climb, width, screenshot }) {
  await width(1728, 1020)
  const open = async (code, tag, mode, way, suffix = '') => {
    const id = catalog.hulls.findIndex((h) => h.code === code)
    await go('?scale=' + mode + '&pilots=ignored#' + code + '/' + tag + '/ship/0/0/home')
    await p.waitForFunction(
      ([pair, section]) => {
        const deck = document.querySelector('.loft')
        return (
          deck?.dataset.ready === pair &&
          (deck.dataset.section || '') === section &&
          (!section || !!deck.dataset.bayStep)
        )
      },
      ['s' + shipModel(id) + ' p' + way, mode === 'face' ? 'axis' : mode === 'cut' ? 'long' : ''],
      { timeout: 16000 },
    )
    assert(!p.url().includes('ignored'))
    if (mode !== '1') {
      await p.locator('.lf-station-section input').fill('1000')
      await p.waitForFunction(() => document.querySelector('.loft').dataset.bayStep === '1000')
    }
    await screenshot('harbor-' + code + '-' + mode + suffix)
    const text = await p.locator('.loft').innerText()
    const x = +(await p.locator('.loft').getAttribute('data-bay-x'))
    await p.click('.loft [data-bench="close"]')
    await p.locator('.loft').waitFor({ state: 'detached' })
    await climb(code)
    console.log('Station view', tag, code, mode, x)
    return { text, x }
  }
  const first = await open('XD-53', 'NPC', 'cut', 0)
  assert.match(first.text, /1,158 m/)
  assert.equal(first.x, 4100)
  assert.match(await p.locator('#reason').innerText(), /1,158 m/)
  const face = await open('XD-53', 'NPC', 'face', 0)
  assert.equal(face.x, 4100)
  const denied = await open('TT-11', 'NPC', 'face', 0)
  assert(denied.x < -7000)
  assert.match(denied.text, /XL 城塞/)
  const high = await open('XD-53', 'NPC-17-0', 'cut', 0, '-high')
  assert(high.x < -2000)
  assert.match(high.text, /高安/)
  assert.match(await p.locator('#verdict').innerText(), /高安/)
  assert(p.url().includes('NPC-17-0'))
  await p.click('#pickPort')
  await climb('NPC')
  assert.equal(await p.locator('#number').textContent(), '药师')
  assert.equal(await p.locator('#metres').textContent(), '49,229')
  await screenshot('harbor-twin')
  await p.evaluate(() => {
    location.hash = '#XD-53/NPC/port/0/0/home'
  })
  await p.waitForFunction(() => document.querySelector('#number')?.textContent === '白鹿径')
  await climb('NPC')
  assert.equal(await p.locator('#metres').textContent(), '65,072')
  const nose = await p.locator('#numbers').textContent()
  assert.match(nose, /坞口内径.*6,400.*泊位净深.*8,200/)
  assert.match(await p.locator('#verdict').innerText(), /匹配/)
  await screenshot('harbor-base')
  await width(1080, 720)
  const moon = await open('XD-11', 'NPC-1-19', 'cut', 19, '-moon')
  assert.equal(moon.x, 4100)
  const gate = await open('XD-53', 'NPC-1-29', '1', 0, '-gate')
  assert.match(gate.text, /65,072 m/)
  const bad = await open('XD-53', 'NPC-9988-33', 'cut', 0, '-invalid')
  assert.equal(bad.x, 4100)
  assert(!p.url().includes('9988'))
  for (const [variant, solid, signal] of [
    ['5344', '45,000', '50,000'],
    ['5345', '45,000', '100,000'],
    ['5333', '85,000', '100,000'],
    ['5334', '150,000', '150,000'],
  ]) {
    await go('#CI-11/' + variant + '/port/0/0/home')
    await climb(variant)
    const numbers = await p.locator('#numbers').textContent()
    assert.match(numbers, new RegExp('外缘半径.*' + solid + '.*信号半径.*' + signal))
    await screenshot('signal-' + variant)
  }
  await width(393, 852)
  const small = await open('XD-53', 'NPC', 'face', 0, '-compact')
  assert.equal(small.x, 4100)
  console.log('PASS orbital links, admission, same-name ports and section camera')
}
