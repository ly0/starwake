import { shipModel } from '../web/shipkeys.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const d = await chartworld('pioneer')
await game(async (pilot, errors) => {
  for (let k = 0; k < 2; k++) {
    const { p, wait, click, open, tab, close, action, snapshot } = await pilot(1440, 900, k)
    const shelf = p.locator('.berth-track .shelf-item')
    const filter = (kind) => p.locator('[data-hull-filter=hull' + kind + ']')
    const choice = async (type, value, n) => {
      await filter(type).selectOption(value)
      const total = await shelf.count()
      assert.equal(total, n, type + ' ' + value + ' count')
    }
    const view = async (i) => {
      await click('[data-berth="' + i + '"]')
      const key = shipModel(i)
      await wait(
        (key) =>
          document.querySelector('.model-holder canvas') &&
          document.querySelector('.model-holder')?.dataset.model === String(key) &&
          performance
            .getEntriesByType('resource')
            .some((r) => r.name.endsWith('/media/hulls/' + key + '.bin')),
        key,
      )
      await p.waitForFunction(async () => !(await import('/hulls.js')).modelUsage().pending)
      await p.waitForTimeout(240)
    }
    const report = async (name) => {
      console.log(
        name,
        await p.evaluate(() => [
          document.querySelector('.yard-heading')?.innerText,
          document.querySelector('.berth-destination')?.innerText,
          document.querySelector('.berth-features')?.innerText,
        ]),
      )
      await snapshot(name)
    }
    const tourLink = async () => {
      const link = p.locator('#dialog .titan-look')
      assert.ok(await link.isVisible())
      assert.match(
        await link.getAttribute('href'),
        /^\/showroom\.html#XT-74\/5334\/ship\/[012]\/\d+\/tour$/,
      )
      assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
      const visible = await link.evaluate((el) => {
        const b = el.getBoundingClientRect()
        const hits = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
        return b.left >= 0 && b.right <= innerWidth && hits?.closest('.titan-look') === el
      })
      assert.ok(visible, 'obstructed tour link ' + JSON.stringify(p.viewportSize()))
    }
    await open('ship')
    await tab('fleet')
    await wait(() => document.querySelector('.berth-track'))
    assert.equal(await shelf.count(), 214)
    assert.equal(await p.evaluate(() => messages.brief.career.equipment.ships.length), 214)
    await choice('Location', 'own', 214)
    if (!k) {
      await view(10)
      const compare = p.locator('.titan-look')
      assert.equal(await compare.getAttribute('href'), '/flightline.html#KF')
      assert.equal(await compare.innerText(), '同级')
      const [line] = await Promise.all([p.context().waitForEvent('page'), compare.click()])
      await line.waitForSelector('body[data-ready="yes"] .tile[data-model="24"]')
      assert.equal(await line.evaluate(() => !!window.opener), false)
      assert.equal(await line.locator('.spinfield[data-metres]').count(), 4)
      await line.close()
      assert(await p.evaluate(() => messages.self.docked))
      await choice('Location', 'local', 166)
      await choice('Location', 'away', 48)
      await choice('Type', 'titans', 8)
      await view(199)
      await report('titans-remote')
      await tourLink()
      const [guest] = await Promise.all([p.context().waitForEvent('page'), p.click('.titan-look')])
      await guest.waitForSelector('#space[data-ready="XT-74"]')
      assert.equal(await guest.inputValue('#view'), 'tour')
      assert.equal(await guest.evaluate(() => !!window.opener), false)
      await guest.close()
      assert.equal(await p.evaluate(() => messages.self.docked), true)
      assert.equal(await p.locator('.fitcard [data-do=board]').count(), 0)
      assert.ok((await p.locator('.berth-destination').innerText()).includes('白鹿径'))
      await click('.fitcard [data-go=map]')
      await wait(() => document.querySelector('#planner'))
      await snapshot('route')
      await close()
      await open('ship')
      await tab('fleet')
      await choice('Type', '战列', 29)
      await filter('Text').fill('天阙')
      assert.equal(await shelf.count(), 1)
      await view(100)
      await report('battleship')
      assert.equal(await compare.getAttribute('href'), '/flightline.html#BS')
      assert.equal(await compare.innerText(), '同级')
      const [battleships] = await Promise.all([p.context().waitForEvent('page'), compare.click()])
      await battleships.waitForSelector('body[data-ready="yes"] .tile[data-model="114"]')
      assert.deepEqual(
        await battleships
          .locator('.tile[data-model]')
          .evaluateAll((cells) => cells.map((c) => Number(c.dataset.model))),
        [100, 101, 102, 103].map(shipModel),
      )
      assert.equal(await battleships.evaluate(() => !!window.opener), false)
      await battleships.close()
      assert(await p.evaluate(() => messages.self.docked))
      assert.equal(await filter('Text').inputValue(), '天阙')
      await filter('Text').fill('')
      await choice('Type', 'all', 214)
      await filter('Text').fill('白鹿径')
      assert.equal(await shelf.count(), 48)
      await filter('Text').fill('初始奇点')
      await view(199)
      await click('.open-loft')
      await wait(() => document.querySelector('dialog.loft')?.dataset.ready === 's213 s6')
      const lists = await p
        .locator('dialog.loft select')
        .evaluateAll((els) =>
          els.map((sel) =>
            [...sel.querySelectorAll('optgroup')].map((g) => [
              g.label,
              [...g.children].map((o) => o.value),
            ]),
          ),
        )
      assert.equal(lists.length, 2)
      for (const list of lists) {
        const hulls = list.filter(([label]) => label.endsWith('系列')).flatMap(([, items]) => items)
        assert.deepEqual(hulls.sort(), Array.from({ length: 214 }, (_, i) => 's' + shipModel(i)).sort())
        assert.deepEqual(list.find(([name]) => name === '其他舰型')[1], [
          's214',
          ...Array.from({ length: 14 }, (_, i) => 's' + (i + 8)),
          's7615',
          's7616',
          's7617',
          's7618',
        ])
      }
      await p.waitForTimeout(450)
      await snapshot('ruler')
      await p.keyboard.press('Escape')
      await filter('Text').fill('天阙')
      await view(100)
    } else {
      await choice('Type', 'titans', 8)
      await view(199)
      await report('capital')
      for (const w of [320, 390, 768, 1030, 1440]) {
        await p.setViewportSize({ width: w, height: w < 450 ? 797 : 900 })
        await p.waitForTimeout(300)
        const tooWide = await p.evaluate(() =>
          [...document.querySelectorAll('.workbench,.ship-filters,.fitcard,#content')]
            .filter((e) => e.scrollWidth > e.clientWidth + 2)
            .map((e) => e.className || e.id),
        )
        await tourLink()
        await snapshot('capital-' + w)
        assert.deepEqual(tooWide, [], w + ' overflow: ' + tooWide)
      }
    }
    const n = k ? 199 : 100,
      model = n + 14
    const start = await p.evaluate(() => messages.self.credits)
    await action('board')
    await wait((i) => messages.brief.career.active === i, n)
    assert.equal(await p.evaluate(() => messages.self.credits), start)
    await close()
    await wait((m) => document.querySelector('canvas[data-hull="' + m + '"]'), model)
    await p.waitForTimeout(800)
    assert.match(await p.locator('.bay-fit').innerText(), k ? /全长 17460 m/ : /全长 [0-9]+ m/)
    const stamp = await p.locator('.slipShip .bay-fit').innerText()
    assert.match(stamp, k ? /全长 17460 m\s+泊位 17460 m/ : /全长 1180 m\s+泊位 1180 m/)
    await snapshot(k ? 'dry-titan' : 'dry-battleship')
    await open('ship')
    await wait((m) => document.querySelector('[data-model="' + m + '"]'), model)
    await p.waitForTimeout(420)
    if (k) await tourLink()
    await snapshot(k ? 'capital-fit' : 'bs-fit')
    await close()
    await p.keyboard.press('d')
    await wait((n) => !messages.self.docked && messages.self.class === n, n)
    await p.waitForTimeout(3400)
    await snapshot(k ? 'titan-flight' : 'bs-flight')
    await p.keyboard.press('Shift+x')
    await wait(() => messages.survey?.type === 'survey' && document.querySelector('.ct-window'))
    assert.equal(await p.evaluate(() => messages.survey.seats), 0)
    await p.locator('#content [data-cmd="set"]').filter({ hasText: '深渊' }).first().click()
    await wait(() => document.querySelector('#content')?.textContent.includes('此舰型无深渊通行资质'))
    assert.equal(
      await p.locator('#content').getByText('当前舰型不能进入', { exact: true }).isDisabled(),
      true,
    )
    await snapshot(k ? 'titan-survey' : 'bs-survey')
    assert.deepEqual(errors, [])
    console.log('PASS board and undock', n, model)
    await p.close()
  }
}, d)
