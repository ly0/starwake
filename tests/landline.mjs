import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const a = await charter(pilot)
    const { p, click, shortcut, stable, wait, trade, peek, hit, arrive, pick, close, set, input, ct, quote } =
      a
    const data = async () => (await peek()).pages.planet
    const section = (key) => hit('landTab', key)
    await shortcut('course', 'k')
    await click('.ct-lesson[data-course="54"]')
    await wait(() => messages.workshop?.request.course === 54)
    await trade('dealer')
    await trade('inject')
    await trade('award')
    await close()
    await shortcut('planet', 'p')
    await pick('chooseBody', 2)
    await wait(() => messages.workshop?.pages.planet?.planet === 2)
    await wait(() => document.querySelector('.ct-landbar strong')?.textContent.endsWith(' II'))
    await stable('colony')
    const q = await data()
    assert.equal(q.field.length, 640)
    const centerLink=p.locator('.ct-rightland .ct-fieldbook')
    const checkLink=async()=>{
      assert.equal(await centerLink.getAttribute('href'), 'fieldbook.html#' + q.center)
      assert.equal(await centerLink.getAttribute('rel'), 'noopener noreferrer')
    }
    await checkLink()
    await pick('resource', q.resources[2])
    await wait((i) => messages.workshop?.pages.planet?.raw === i, q.resources[2])
    await set('轨道')
    await p.waitForTimeout(450)
    await stable('globe')
    await set('地表')
    await trade('dealer')
    await trade('piStart')
    await checkLink()
    await stable('center')
    await trade('piUpgrade')
    await trade('piPreset')
    const farm = (await data()).colony
    assert.equal(farm.routes.length, 3)
    assert.equal(farm.pins.length, 3)
    assert.equal(farm.pins[1].item, q.resources[2])
    await p.waitForTimeout(350)
    for (const selector of ['.ct-terrain', '.ct-bodydisc']) {
      const visible = await p.locator(selector).evaluate((c) =>
        c
          .getContext('2d')
          .getImageData(0, 0, c.width, c.height)
          .data.some((n) => n),
      )
      assert.ok(visible, 'canvas cleared after DOM update ' + selector)
    }
    await stable('preset')
    await pick('facility', 2)
    await input('heads2', 3)
    await set('手动放置')
    await p.locator('.ct-terrain').click({ position: { x: 245, y: 144 } })
    await trade('piExtract')
    assert.equal((await data()).colony.pins[1].heads.length, 3)
    await stable('extract')
    await section('建造')
    await pick('kind', 'pad')
    await input('placeX', 4510)
    await input('placeY', 4900)
    await pick('splice', 1)
    await stable('construct')
    await trade('piBuild')
    await section('物流')
    await stable('logistics')
    await trade('piWiden')
    await trade('piEndRoute', 2)
    await pick('facility', 3)
    await trade('piRoute')
    assert.equal((await data()).colony.routes.length, 3)
    await section('进出口')
    await stable('orbital')
    await set('殖民地')
    await stable('territories')
    await input('sky', '1')
    await hit('landPick', '本地星系')
    await wait(() => messages.workshop?.pages.planet?.planet === 1)
    await pick('chooseHolding', '0-2')
    await wait(() => messages.workshop?.pages.planet?.planet === 2)
    assert.match((await quote('piRemove')).warning, /永久销毁/)
    await hit('abort')
    for (const width of [945, 820, 390, 320]) {
      await p.setViewportSize({ width, height: 858 })
      await section('设施')
      await stable('here' + width)
      await section('物流')
      await stable('log' + width)
      await section('建造')
      await stable('build' + width)
    }
    console.log(
      'PASS planetary survey, deployment, upgrading, production, link upgrade, routing and holdings',
    )
  },
  { school: true, states: [{ Docked: true, Credits: 1000000000 }] },
)
