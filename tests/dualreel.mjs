// The two hulls in the rehearsal use the same actual clock and controls
// as the standard client. A disposable server supplies the final flight.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const film = process.env.SW_TWIN_FILM
if (!film) throw Error('Choose a temporary directory with SW_TWIN_FILM')
await game(
  async (pilot, errors) => {
    const { p, click, wait, open, tab, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = (ms) => p.waitForTimeout(ms)
    const clear = () => p.mouse.move(1602, 987)
    const hit = async (s) => {
      await click(s)
      await clear()
    }
    const note = async (name) =>
      console.log(
        name,
        await p.evaluate(() => [
          messages.self.action,
          messages.self.speed,
          document.querySelector('.db-diff b')?.innerText,
          Array.from(document.querySelectorAll('.db-velocity'), (n) => n.innerText),
        ]),
      )
    const choose = (mode) => hit('#trial-desk [data-mode=' + mode + ']')
    const camera = async (x, y, dx, dy, n) => {
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: n })
      await p.mouse.up()
      await clear()
    }
    await wait(() => messages.brief?.stats?.drive)
    await pause(1920)
    await key('Alt+a')
    await hit('[data-thrust="100"]')
    await wait(() => messages.self.speed > 1070)
    await key('Alt+a')
    await camera(1060, 480, -280, 27, 22)
    await p.mouse.move(980, 510)
    await p.mouse.wheel(0, -196)
    await clear()
    await pause(1250)
    await record(p, resolve(film), async (mark) => {
      mark('全推力 · 巡光者')
      await pause(1300)
      await key('Alt+a')
      await pause(1420)
      mark('反推 · 舰艏喷口点亮')
      await hit('[data-aim=reverse]')
      await wait(() => messages.self.speed < 1400)
      await key('Alt+a')
      await note('reverse')
      await pause(3910)
      mark('增压 · 六秒加力')
      await key('3')
      await wait(() => messages.self.boost > 0)
      await camera(975, 491, 75, -28, 38)
      await pause(3700)
      await note('burn')
      mark('收油 · 舰船继续滑行')
      await key('Space')
      await wait(() => messages.self.action === 'idle')
      await pause(1630)
      await note('glide')
      await pause(1440)
      mark('动力试航 · 分段装甲')
      await open('ship')
      await p.locator('.paneTabs [data-tab=fitting]').click()
      await pause(840)
      await p.locator('.yard .shelf-item').nth(4).click()
      await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '3.4')
      await pause(1440)
      await hit('.db-open')
      await pause(2170)
      mark('同一艘船 · 加装装甲前后')
      await hit('[data-lab=lanes]')
      await wait(() => document.querySelector('.db-deck')?.getAttribute('aria-busy') === 'false')
      await pause(2600)
      await note('start')
      await pause(2030)
      mark('反向全推 · 比较掉头')
      await choose('reverse')
      await pause(2900)
      await note('reverse rehearsal')
      await pause(2060)
      mark('转向九十度 · 侧推与惯性')
      await choose('corner')
      await pause(2710)
      await camera(716, 522, 71, 34, 54)
      await pause(1260)
      await hit('[data-lab=reset]')
      await key('Escape')
      await tab('fleet')
      await p.locator('.fleet-yard .shelf-item').nth(7).click()
      await wait(() => document.querySelector('.db-open')?.dataset.trialHull === '7')
      mark('同一比例尺 · 巡光者与焚星')
      await hit('.db-open')
      await hit('#trial-desk [data-mode=start]')
      await pause(1570)
      await hit('[data-lab=lanes]')
      await wait(() => document.querySelector('.db-deck')?.getAttribute('aria-busy') === 'false')
      await pause(3380)
      await note('heavy')
      await pause(2440)
      await key('Space')
      await pause(1170)
      await key('Escape')
      await close()
      await pause(1440)
      assert.equal((await p.evaluate(() => messages.self)).action, 'idle')
      assert.deepEqual(errors, [])
    })
  },
  { states: [{}], prepare },
)
const raw = resolve(film, 'raw.mp4')
encode(film, raw, true)
chapters(film, raw, 'docs/helm-twins.mp4', '星潮 · 反推与双舰试飞')
