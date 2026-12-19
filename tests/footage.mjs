import { game } from './harness.mjs'
import { record, prepare, encode } from './capture.mjs'
import { join } from 'node:path'
const out = process.env.SW_TEST_ARTIFACTS
if (!out) throw Error('Set SW_TEST_ARTIFACTS to an empty recording directory')
const width = Number(process.env.SW_FILM_WIDTH) || 1600,
  height = (width * 9) / 16
const shots = [
  { Sector: 0, Orbit: 0 },
  { Sector: 0, Orbit: 3 },
  { Sector: 64, Orbit: 4 },
  { Sector: 0, Orbit: 20 },
  { Sector: 17, Orbit: 0 },
]
const take = +(process.argv[2] || 0)
const brief = take < 0
const key = brief ? 'trial' : ['transit', 'pilgrim', 'event', 'dunes', 'orchid'][take]
const dir = join(out, key)
await game(
  async (pilot) => {
    const { p, wait, click, open } = await pilot(width, height, 0)
    const press = (k) => p.keyboard.press(k)
    const rest = (ms) => p.waitForTimeout(ms)
    const pan = async (dx, dy, ms) => {
      const x = width * 0.525,
        y = height * 0.457
      await p.mouse.move(x, y)
      await p.mouse.down()
      const start = performance.now()
      for (;;) {
        const k = Math.min(1, (performance.now() - start) / ms)
        const t = k * k * (3 - 2 * k)
        await p.mouse.move(x + t * dx, y + dy * t)
        if (k >= 1) break
        await rest(8)
      }
      await p.mouse.up()
    }
    await rest(1900)
    await press('h')
    await rest(850)
    await record(p, dir, async (mark) => {
      mark(key)
      if (take > 0) {
        await pan(...[[0], [-64, 2, 5200], [43, -16, 5400], [-57, 4, 4800], [35, 12, 4300]][take])
        await rest(690)
        return
      }
      await pan(44, 6, brief ? 1600 : 2800)
      await press('h')
      await press('r')
      await rest(1000)
      mark('chart')
      await open('map')
      const theme = p.locator('.route-controls select')
      await theme.selectOption('geography')
      await rest(brief ? 780 : 1900)
      await click('[data-nav=scope][data-id=region]')
      await rest(brief ? 800 : 1600)
      await click('[data-nav=scope][data-id=group]')
      await rest(brief ? 950 : 1750)
      if (brief) return
      const find = async (text) => {
        const input = p.locator('.route-find input')
        await input.fill(text)
        await input.press('Enter')
      }
      await theme.selectOption('security')
      mark('ruler')
      await find('信风')
      await rest(900)
      await click('.sky-tools [data-nav=measure]')
      await rest(520)
      await find('落帆')
      await rest(1950)
      await click('[data-nav=orient]')
      await rest(2100)
      await click('[data-nav=orient]')
      await click('.star-ruler [data-nav=measure]')
      mark('security')
      await find('钛湾')
      await rest(1600)
      await click('.route-controls input[type=checkbox]')
      await rest(2050)
      mark('timing')
      await find('#110')
      await rest(1610)
      await p.locator('.landing-select select').selectOption('0')
      await rest(2300)
      await click('[data-nav=policy][data-id=quick]')
      await rest(2350)
      mark('doors')
      await click('.route-hop [data-nav=preview][data-id="2"]')
      await rest(2660)
      await click('#dialog [data-do=back]')
      await rest(780)
      await click('.route-berth [data-nav=preview]')
      await rest(2480)
      await click('#dialog [data-do=back]')
      await rest(760)
      await find('长夜之冠')
      await rest(1220)
      await press('Escape')
      await rest(320)
      await press('.')
      mark('orbital view')
      await rest(1160)
      await click('[data-lens="range"]')
      await click('.sky-filter [data-changes*="ports"]')
      await click('.orbital-row[data-way="18"]')
      await rest(1260)
      await click('[data-lens="linear"]')
      await rest(790)
      await click('[data-lens="center"]')
      await rest(2350)
      await click('[data-lens="reset"]')
      await rest(860)
      await click('.sky-filter [data-changes*="gates"]')
      await click('.orbital-row[data-exit="224"]')
      await rest(2350)
      await press('Escape')
      await rest(330)
      await open('map')
      await find('长夜之冠')
      await rest(1200)
      mark('auto')
      await click('.route-summary .btn')
      await wait(() => messages.self.action === 'cross')
      mark('cross')
      await wait(() => messages.self.action === 'jump', null, 20000)
      mark('approach')
      await rest(1220)
      await press('h')
      await wait(() => messages.scene.sector.id === 224, null, 39000)
      mark('arrival')
      await rest(2100)
      await press('h')
      await rest(1950)
    })
  },
  { prepare, states: [shots[Math.max(0, take)]] },
)
encode(dir, dir + '.mp4')
