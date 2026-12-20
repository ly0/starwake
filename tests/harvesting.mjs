import assert from 'node:assert/strict'
import { scenario, shot } from './watchbench.mjs'

const room = (a) => a.read(() => messages.survey?.room)
const center = (el) => el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
const get = async (a) => {
  await a.wait(
    () =>
      messages.survey?.room?.clouds?.length &&
      document.querySelector('#commands [data-act="fieldVisit"]'),
  )
  await a.click('#commands [data-act="fieldVisit"]')
  await a.arrive('survey')
  const list = a.p.locator('.dg-node')
  await list.first().waitFor()
  const survey = await room(a)
  assert.equal(await list.count(), survey.clouds.length)
  assert.equal(
    survey.clouds.reduce((v, q) => v + q.units, 0),
    survey.ore,
  )
  return list
}
const scale = async (a, node, label) => {
  for (const [width, height] of [
    [375, 812],
    [875, 740],
    [1600, 1000],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(180)
    await center(node)
    const bad = await a.read(() =>
      Array.from(
        document.querySelectorAll(
          '.dg-node,.dg-node li,.dg-node div,.dg-node span,.dg-pair,.dg-stack,.dg-lines',
        ),
      )
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(bad, [])
    await shot(a, label + width)
  }
}

await scenario('dewglass', async (a, b) => {
  const [one, two] = await Promise.all([get(a), get(b)])
  const front = one.first()
  assert.equal(await front.getAttribute('data-cloud'), '8481')
  const quantities = await room(a)
  const start = front.getByText('开始采集', { exact: true })
  assert.ok(await start.isDisabled())
  await front.getByText('锁定目标', { exact: true }).click()
  await a.wait(() => messages.survey.room.clouds[0].locked)
  await start.click()
  await a.wait(() => messages.survey.room.collectors[0].target === messages.survey.room.clouds[0].object)
  await scale(a, front, 'pump')
  const other = two.nth(1)
  const target = quantities.clouds[1].object
  await other.getByText('选中', { exact: true }).click()
  await other.getByText('锁定目标', { exact: true }).click()
  await b.wait(() => messages.survey.room.clouds[1].locked)
  await b.wait(() => document.querySelector('#deep-card')?.textContent.includes('伴云'))
  assert.ok(await other.getByText('启动', { exact: true }).isDisabled())
  await center(other)
  await shot(b, 'companion')
  await front.getByText('停止', { exact: true }).click()
  await a.wait(() => !messages.survey.room.drift)
  assert.equal((await room(a)).ore, quantities.ore)
  await front.getByText('启动', { exact: true }).click()
  await a.wait(() => !!messages.survey.room.drift)
  await other.getByText('跟随镜头', { exact: true }).click()
  await b.wait(() => !document.querySelector('#dialog[open]'))
  await shot(b, 'gas', 1500)
  await a.wait((n) => messages.survey?.room?.ore < n, quantities.ore, 44000)
  await front.getByText('停止采集', { exact: true }).click()
  await a.wait(() => !messages.survey.room.drift && messages.workshop?.cargo?.[8481] === 10)
  await b.wait((n) => messages.survey.room.ore < n, quantities.ore)
  const check = await room(b)
  assert.equal(check.clouds[0].units, 11990)
  assert.equal(check.clouds[1].object, target)
  assert.equal(check.clouds[1].units, 6000)
  await shot(a, 'hold')
  await front.getByText('行情', { exact: true }).click()
  await a.arrive('market')
  await a.wait(() => messages.workshop?.item === 8481)
  await a.set('属性')
  const raw = a.p.locator('[data-gas="8481"]')
  await raw.waitFor()
  await scale(a, raw, 'feed')
  assert.match(await raw.innerText(), /100 m³/)
  assert.match(await raw.innerText(), /10 m³/)
  await raw.getByText('查看压缩气').click()
  await a.wait(() => messages.workshop?.item === 8506)
  const stack = a.p.locator('[data-gas="8506"]')
  await stack.waitFor()
  await center(stack)
  await shot(a, 'pack')
  await stack.getByText('前往解压').click()
  await a.wait(() => messages.systemReadings?.crates?.some((q) => q.item === 8481 && q.result === 8506))
  console.log('Secondary target locked, gas shared, 10 units at 1 m³; inspected both forms')
})

await scenario('firedamp', async (a) => {
  const front = (await get(a)).first()
  const s = await room(a)
  assert.equal(s.clouds[0].flash, 1000)
  assert.equal(s.clouds[0].radius, 6)
  assert.match(await front.innerText(), /闪燃风险/)
  await center(front)
  await shot(a, 'flare')
  await front.getByText('行情', { exact: true }).click()
  await a.arrive('market')
  await a.set('属性')
  const sheet = a.p.locator('[data-gas]')
  await sheet.waitFor()
  await center(sheet)
  assert.doesNotMatch(await sheet.innerText(), /undefined|NaN/)
  assert.match(await sheet.innerText(), /低安与零安/)
  await shot(a, 'markets')
})
