import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { surveyFrame } from '../web/surveyframe.js'

function geometry() {
  for (const realm of [0, 35, 5614]) {
    for (const cell of [[0, 0], [10000, 10000], [5000, 5000], [5120, 5510], [2604, 3365]]) {
      const m = surveyFrame(realm, 7, cell)
      const [x, y] = m.project(cell, 100, 100, 86)
      assert(Math.hypot(x - 100, y - 100) < 1e-8)
      assert.equal(m.project([(cell[0] + 5000) % 10000, 10000 - cell[1]], 0, 0, 1), undefined)
      const [a, c, b] = m.frame.toward
      const key = realm * 73 + 7 * 51, tilt = .4 * Math.cos(key)
      const lon = Math.atan2(a * Math.cos(tilt) - b * Math.sin(tilt), -c)
      const lat = Math.asin(Math.max(-1, Math.min(1, a * Math.sin(tilt) + b * Math.cos(tilt))))
      if (cell[1] > 0 && cell[1] < 10000) {
        const d = lon / (2 * Math.PI) + key * .2147188 - cell[0] / 10000
        assert(Math.abs(d - Math.round(d)) < 1e-8)
      }
      assert(Math.abs(lat / Math.PI + cell[1] / 10000 - .5) < 1e-7)
    }
  }
  const { project } = surveyFrame(0, 7, [5000,5000])
  assert(project([5200, 5000], 0, 0, 100)[0] > 0)
  assert(project([5000, 5200], 0, 0, 100)[1] > 0)
  const a = project([0,5000],0,0,1)
  assert.equal(a,undefined)
}

// Both saved exercises include two charted ruins alongside built assets.
// Keep the ordering and district address testable as well as the count.
const ruins = ['A-01 / 01 深海蒸馏塔 · 遗迹', 'C-03 / 01 深海蒸馏塔 · 遗迹']
geometry()
const dir = await mkdtemp(join(tmpdir(), 'starwake-globe-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'charter']))
  await game(async pilot => {
    const { p, wait, pick, hit, shortcut, stable, snapshot, trade } = await charter(pilot, 0, 1512, 1000)
    // Collect labels from the actual drawn disc. Normalized coordinates
    // also work at high device pixel ratios and on rotated touch screens.
    await p.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype
      const rect = proto.fillRect, draw = proto.fillText
      proto.fillRect = function(x, y, w, h) {
        if (x === 0 && y === 0 && w > 100 && h > 100) this.canvas.chartLabels = []
        return rect.call(this, x, y, w, h)
      }
      proto.fillText = function(name, x, y, ...rest) {
        if (this.canvas.matches?.('.ct-terrain') && this.canvas.chartLabels) {
          const at = new DOMPoint(x, y).matrixTransform(this.getTransform())
          this.canvas.chartLabels.push({ name, x: at.x / this.canvas.width, y: at.y / this.canvas.height })
        }
        return draw.call(this, name, x, y, ...rest)
      }
    })
    const selector = '.ct-landplot .ct-terrain'
    const canvas = p.locator(selector), choices = p.locator('[data-ct=globeTarget]')
    const plot = () => p.locator('.ct-landplot [data-cmd=set]').filter({ hasText: /^轨道$/ }).first().click()
    const labeled = async name => {
      await wait(t => document.querySelector('.ct-landplot .ct-terrain')?.chartLabels?.some(a=>a.name.includes(t)), name)
      return canvas.evaluate((el, t) => el.chartLabels.find(a=>a.name.includes(t)), name)
    }
    const tap = async name => {
      const tag = await labeled(name), area = await canvas.boundingBox()
      assert(tag.x > 0 && tag.x < 1 && tag.y > 0 && tag.y < 1)
      await p.touchscreen.tap(area.x + area.width * tag.x, area.y + area.height * tag.y)
    }
    const control = k => p.locator('.ct-landplot [data-cmd=' + k + ']').first()
    const select = async part => {
      const options = await choices.locator('option').allTextContents()
      const index = options.findIndex(x => x.includes(part))
      assert(index >= 0, String(options))
      await choices.selectOption({index})
      await labeled(part)
    }
    try {
      await shortcut('planet','p')
      await pick('chooseBody', 3)
      await wait(() => messages.workshop?.pages.planet.planet === 3)
      await hit('landTab', '设施')
      await hit('landNode', '初级加工厂')
      await plot()
      await labeled('初级加工厂 #3')
      const personal = await choices.locator('option').allTextContents()
      assert.deepEqual(personal.slice(0, 3), ['指挥中心 #1', '开采控制单元 #2', '初级加工厂 #3'])
      assert.match(personal[3], /^A-01 厂区/)
      assert.deepEqual(personal.slice(4), ruins)
      await stable('personal')
      const area = await canvas.boundingBox(), x = area.x + area.width / 2, y = area.y + area.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + 100, y + 55, {steps: 9})
      await p.waitForTimeout(170)
      await p.mouse.move(x + 252, y, {steps: 13})
      await p.mouse.up()
      await labeled('目标在背面')
      await stable('far')
      await hit('set','居中')
      await labeled('初级加工厂 #3')
      await tap('初级加工厂 #3')
      await control('landVisit').waitFor()
      assert.equal(await p.locator('[data-ct=facility]').first().inputValue(),'3')
      await stable('flat')
      await plot()
      await select('A-01 厂区')
      await stable('factory')
      for (const [width, height] of [[390,844],[844,390],[1512,1000]]) {
        await p.setViewportSize({width, height})
        await canvas.scrollIntoViewIfNeeded()
        await p.waitForTimeout(420)
        await labeled('A-01 厂区')
        await snapshot('factory-' + width)
        assert(await choices.evaluate(el => el.clientWidth > 80 && el.getBoundingClientRect().right <= innerWidth + 1))
        if (width === 390) {
          await tap('A-01 厂区')
          await p.waitForSelector('[data-cmd=millVisit]')
          await plot()
          await labeled('A-01 厂区')
        }
      }
      await control('globeOpen').click()
      await hit('landTab','所有权')
      await trade('planetClaim')
      await hit('estatePick','园区')
      await wait(()=>messages.workshop.pages.planet.estate>0)
      await plot()
      await select('初级加工厂 #3')
      const current = await choices.locator('option:checked').innerText()
      assert(current.includes('园区'))
      await stable('transferred')
      await control('globeOpen').click()
      await control('landVisit').waitFor()
      console.log('PASS surface coordinates, far side, touch, corp factory and estate')
    } catch(e) {
      await snapshot('failure')
      console.error(await canvas.evaluate(el=>el.chartLabels?.map(a=>a.name).slice(-7)).catch(()=>[]))
      throw e
    }
  }, { ...data, touch:true, serverBinary })

  const quarry = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'quarry']))
  await game(async pilot => {
    const { p, wait, pick, hit, shortcut, stable, trade } = await charter(pilot, 0, 1512, 1000)
    const globe = () => p.locator('.ct-landplot [data-cmd=set]').filter({hasText:/^轨道$/}).click()
    const choices = p.locator('[data-ct=globeTarget]')
    await shortcut('planet','p')
    await pick('chooseBody',3)
    await wait(() => messages.workshop?.pages.planet.planet === 3)
    await hit('landTab','军团产线')
    await globe()
    await choices.waitFor()
    assert.deepEqual(await choices.locator('option').allTextContents(), ['A-01 登陆站', ...ruins])
    await stable('station')
    await hit('set','地表')
    await wait(()=>document.querySelector('.ct-ore-profile'))
    const canvas = p.locator('.ct-landplot .ct-terrain')
    const area = await canvas.boundingBox()
    await p.mouse.click(area.x + area.width*.63, area.y + area.height*.58)
    await wait(()=>messages.workshop.pages.planet.district.works[0].flow.km > 0)
    await trade('plantBuild')
    await globe()
    await choices.waitFor()
    const list = await choices.locator('option').allTextContents()
    assert.deepEqual(list.slice(2), ruins)
    assert.match(list[0], /A-01 厂区/)
    assert.match(list[1], /矿点/)
    await stable('new')
    await choices.selectOption({index:1})
    await stable('mine')
    await hit('globeOpen')
    await p.waitForSelector('[data-cmd=millMine]')
    await stable('mine-chart')
    console.log('PASS open port, construction, mill and distant extraction site')
  }, { ...quarry, touch:true, serverBinary })
} finally {
  await rm(dir, { recursive:true, force:true })
}
