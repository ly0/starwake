import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const scene = await chartworld('workforce')
scene.pilotNames = ['青岚', '泽河', '云川']
await game(async (pilot, errors) => {
  const open = async (i) => {
    const user = await charter(pilot, i, 1600, 1000)
    await user.shortcut('stead', 'o')
    user.readYard = async () => (await user.peek()).pages.stead
    const site = (await user.readYard()).list.find((d) => d.item === 5129 && d.admin)
    assert.ok(site)
    user.hubID = site.id
    await user.p.click('[data-cmd=choosePost][data-site="' + site.id + '"]')
    await user.wait((n) => messages.workshop.pages.stead.current?.id === n, site.id)
    await user.hit('postTab', '人力运输')
    await user.p.waitForSelector('.labor')
    return user
  }
  const snap = async (user, name) => {
    await user.p.waitForFunction(() => !document.querySelector('#panelNotice > div'))
    await user.p.waitForTimeout(380)
    await user.snapshot(name)
    const issues = await user.read(() =>
      [
        ...document.querySelectorAll(
          '.ct-top,.ct-window,.ct-sheet,.labor,.labor-banner,.labor-balances,.labor-balances .ct-stat,.labor-peer,.labor-editor,.labor-list,.labor-route,.labor-modes',
        ),
      ]
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
    )
    assert.deepEqual(issues, [], name)
  }
  const src = await open(0)
  const mid = await open(1)
  const sink = await open(2)
  const refresh = async (user, fn) => {
    await user.hit('refresh')
    await user.wait(fn)
  }
  const pick = (u, v) => u.click('[data-peer="' + v.hubID + '"]')
  await src.hit('crewMode', '输出')
  await pick(src, sink)
  await src.input('crewQuota', 999999)
  assert(await src.qFor('yardWorkforce').isDisabled())
  await src.input('crewQuota', 2300)
  await snap(src, '01-route')
  await src.trade('yardWorkforce')
  await refresh(sink, () => messages.workshop.pages.stead.workforce?.lines?.length === 1)
  const offer = await sink.readYard()
  assert.equal(offer.workforce.lines[0].sent, 0)
  await sink.hit('crewMode', '输入')
  await pick(sink, src)
  await snap(sink, '02-offer')
  const bill = await sink.quote('yardWorkforce')
  assert.equal(bill.connections[0].sent, 2300)
  assert.equal(bill.connections[0].path.length, 3)
  await snap(sink, '03-approve')
  await sink.sign('yardWorkforce')
  await sink.wait(() => messages.workshop.pages.stead.budget?.incoming === 2300)
  await refresh(src, () => messages.workshop.pages.stead.budget?.outgoing === 2300)
  await refresh(mid, () =>
    messages.workshop.pages.stead.workforce?.nodes?.some((n) => n.passing === 2300),
  )
  const y = await mid.readYard()
  assert.equal(y.budget.labor, 0)
  assert.equal(y.budget.incoming, 0)
  assert.equal(y.budget.outgoing, 0)
  const b = await src.readYard()
  assert.equal(b.budget.local - b.budget.labor, 2300)
  await snap(mid, '04-transit')
  for (const width of [1010, 745, 390]) {
    await sink.p.setViewportSize({ width, height: 860 })
    await snap(sink, 'width-' + width)
  }
  await sink.hit('crewBrowse')
  await sink.wait(() => document.querySelector('.labor-list').getBoundingClientRect().top < innerHeight)
  await pick(sink, src)
  await sink.wait(
    () => document.querySelector('.labor-editor').getBoundingClientRect().top < innerHeight,
  )
  await sink.hit('crewRevert')
  await sink.p.setViewportSize({ width: 1600, height: 1000 })
  await sink.hit('postTab', '装配与供能')
  await sink.p.waitForSelector('[data-service="5083"]')
  await sink.trade('yardEnable')
  await sink.wait(() => messages.workshop.pages.stead.budget?.active === 1)
  await mid.click('.labor-banner [data-go="map"]')
  await mid.wait(
    () =>
      document.querySelector('.route-controls select')?.value === 'workforce' &&
      messages.atlas?.workforce?.lines?.length,
  )
  await mid.wait(() => document.querySelector('[data-labor-star]')?.innerText.includes('2,300'))
  await mid.p.waitForTimeout(770)
  await mid.snapshot('05-atlas')
  await mid.close()
  await mid.shortcut('stead', 'o')
  await mid.p.click('[data-cmd=choosePost][data-site="' + mid.hubID + '"]')
  await mid.wait((n) => messages.workshop.pages.stead.current?.id === n, mid.hubID)
  await mid.hit('postTab', '人力运输')
  await mid.hit('crewMode', '仅本地')
  await mid.trade('yardWorkforce')
  await refresh(sink, () => messages.workshop.pages.stead.settings?.parts?.[0].cut === 'people')
  assert.equal((await sink.readYard()).budget.labor, 0)
  await snap(sink, '06-hold')
  await mid.hit('crewMode', '中转')
  await mid.trade('yardWorkforce')
  await refresh(sink, () => messages.workshop.pages.stead.settings?.parts?.[0].on)
  assert.equal((await sink.readYard()).budget.labor, 2300)
  await snap(sink, '07-restored')
  assert.deepEqual(errors, [])
  console.log(
    'PASS three corporate officers, two gates, labor balance, interruption, restoration, map and mobile',
    bill.connections[0].path,
  )
}, scene)
