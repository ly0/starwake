import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
import { shelters } from '../web/reach.js'
for (const stage of (process.env.SW_NEAR || 'bookroom,abyss,night').split(',')) {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot)
      const { click, p, wait, snapshot } = a
      const root = p.locator('#sky-menu')
      const hit = async (label) =>
        root.locator('button[data-place-op]').filter({ hasText: label }).first().click()
      const show = async () => {
        await p.keyboard.press('Shift+F10')
        await wait(() => !document.querySelector('#sky-menu').hidden)
      }
      await wait(() => messages.scene?.sector && messages.self && !messages.self.docked)
      await p.waitForTimeout(1000)
      await show()
      await wait(() => document.querySelector('.sk-private .sk-choice'))
      const label = await root.innerText()
      console.log(stage, label.slice(0, 105))
      assert.doesNotMatch(label, /星门|undefined|NaN/)
      await snapshot('system-' + stage)
      if (stage === 'bookroom') {
        assert.doesNotMatch(label, /颗卫星/)
        await hit('航标')
        await wait(() => document.querySelector('#sky-menu').innerText.includes('远岸 01'))
        await snapshot('available')
        await hit('已定位')
        await p.waitForTimeout(650)
        await snapshot('signals')
        await hit('深空港')
        assert.equal(await root.locator('.sk-choice').count(), 4)
        for (const [width, height] of [
          [320, 640],
          [390, 844],
          [1440, 900],
        ]) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(480)
          const clip = await root.evaluate((root) =>
            [root, ...root.querySelectorAll('.sk-choice,header,footer')]
              .filter((e) => e.scrollWidth > e.clientWidth + 3)
              .map((n) => n.className),
          )
          assert.deepEqual(clip, [])
          await snapshot('ports' + width)
        }
        await hit('弦月标局')
        await wait((id) => messages.scene?.sector?.orbit === id, shelters[0].way, 96000)
        await wait(() => messages.self?.docked, null, 65000)
        await p.waitForTimeout(1200)
        await snapshot('arrival')
      } else if (stage === 'night') {
        const sub = root.locator('button.sk-choice').filter({ hasText: '展开轨道' })
        if (await sub.count()) {
          await sub.first().click()
          assert.match(await root.innerText(), /所有行星/)
          await snapshot('moons')
        }
        await hit('虫洞航图')
        await wait(() => document.querySelector('.ct-soundchart .ct-top'))
      } else if (stage === 'abyss') {
        assert.doesNotMatch(label, /航标|空间站|航图|扫描/)
        await hit('远征现场')
        await wait(() => document.querySelector('.ct-survey .ct-top'))
      }
      assert.deepEqual(errors, [])
      console.log(stage, 'PASS')
    },
    await chartworld(stage),
  )
}
