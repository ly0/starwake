// Real-time in-game capture using the same controls as the live HUD.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_CIRCLE_FILM
if (!folder) throw Error('Choose an empty directory with SW_CIRCLE_FILM')
await game(
  async (pilot, errors) => {
    const { p, wait, click } = await pilot(1920, 1080, 0)
    const pause = (n) => p.waitForTimeout(n)
    const key = (k) => p.keyboard.press(k)
    const leave = () => p.mouse.move(1532, 959)
    const hit = async (sel) => {
      await click(sel)
      await leave()
    }
    const cap = (n) => hit('[data-thrust="' + n + '"]')
    const note = async (name) => {
      const value = await p.evaluate(() => {
        const m = messages.self
        const sample = (k) => document.querySelector('[data-helm=' + k + ']').textContent
        return {
          frame: messages.scene.frame,
          order: m.action,
          position: m.helm?.position,
          contact: m.helm?.contact,
          strike: m.helm?.strike,
          v: m.speed,
          km: m.orbitKm,
          pct: m.helm?.percent,
          radial: sample('radial'),
          side: sample('cross'),
          omega: sample('angular'),
          remaining: sample('distance'),
        }
      })
      console.log(name, JSON.stringify(value))
      return value
    }
    await wait(() => messages.brief?.stats?.drive && document.querySelector('#rows [data-select="port"]'))
    await pause(2350)
    await record(p, resolve(folder), async (mark) => {
      mark('岚港 · 选择径向读数')
      await hit('#rows [data-select="port"]')
      await pause(880)
      await hit('#rate-select')
      await pause(1550)
      await hit('[data-rate="radial"]')
      await key('Alt+a')
      await pause(1030)
      mark('环绕五公里 · 沿轨道加速')
      await key('w')
      await wait(() => messages.self.action === 'orbit')
      await pause(3000)
      const high = await note('entry')
      assert(high.v > 850)
      mark('限速调到 25% · 保留轨道')
      await cap(25)
      await pause(2700)
      await hit('#rate-select')
      await pause(1250)
      await hit('[data-rate="angular"]')
      await pause(2150)
      mark('同一艘船 · 改变试算半径')
      await hit('#drive-console #bearing button')
      await pause(2150)
      await hit('[data-try="1"]')
      await pause(1650)
      await hit('[data-try="10"]')
      await pause(1650)
      await hit('[data-try="5"]')
      await pause(1150)
      await key('Escape')
      await wait(() => messages.self.speed <= 429 && messages.self.speed >= 425, null, 9000)
      const cruise = await note('settled')
      assert.equal(cruise.km, 5)
      assert.equal(cruise.pct, 25)
      mark('稳态环绕 · 约 427 m/s')
      await pause(2360)
      mark('恢复 75% 推力 · 转向保持距离')
      await cap(75)
      await pause(3750)
      await key('e')
      await wait(() => messages.self.action === 'hold')
      await pause(4650)
      const holding = await note('holding')
      assert.equal(holding.pct, 75)
      await pause(1530)
      mark('转向接近 · 逐步消除横向速度')
      await key('q')
      await wait(() => messages.self.action === 'approach')
      await pause(1770)
      await note('close')
      await pause(2100)
      mark('切断推力 · 继续滑行')
      await key('Space')
      await wait(() => messages.self.action === 'idle')
      const glide = await note('drift')
      assert(glide.v > 300)
      await pause(3980)
      await note('slow')
      await key('Alt+a')
      mark('近港滑行 · 查看本舰与栈桥间距')
      await pause(2350)
      await note('port')
      await key('h')
      await pause(1850)
      await key('h')
      await pause(1620)
      mark('转动镜头 · 收油后停船')
      await p.mouse.move(920, 485)
      await p.mouse.down()
      await p.mouse.move(1308, 612, { steps: 43 })
      await p.mouse.up()
      await leave()
      await wait(() => !messages.self.speed, null, 14500)
      await pause(1500)
      await note('stopped')
      assert.deepEqual(errors, [])
    })
  },
  { states: [{}], prepare },
)
const raw = resolve(folder, 'raw.mp4')
encode(folder, raw, true)
chapters(folder, raw, 'docs/helm-orbit.mp4', '星潮 · 岚港环绕与收油')
