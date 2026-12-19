import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { wait, p, hit, pick, shortcut, stable, read } = a
    await shortcut('wing', 'a')
    await hit('wing', /^放飞/)
    await wait(() => messages.wingStatus?.crew?.[0]?.vessel)
    await hit('wing', /^突进/)
    await wait(() => messages.wingStatus?.crew?.[0]?.driveLeft > 0)
    const u = await read(() => messages.wingStatus.crew[0])
    assert(u.burst > 250 && u.driveLeft <= 100)
    assert.equal(u.curve.special, 10)
    await wait(() => document.querySelector('[data-ct=wingAim] option[value*=unit]'))
    const id = await p.locator('[data-ct=wingAim] option[value*=unit]').first().getAttribute('value')
    await pick('wingAim', id)
    await hit('acquire', '锁定目标')
    await wait(() => document.querySelector('[data-cmd=dispatch]:enabled'), null, 56000)
    await hit('dispatch', '派出交战')
    await wait(() => messages.wingStatus?.crew?.[0]?.order === 'engage')
    await wait(() => messages.wingStatus?.crew?.[0]?.linkGap < 10, null, 38000)
    await stable('watch')
    await hit('wing', '聚能脉冲')
    await wait(() => messages.wingStatus?.crew?.[0]?.relay > 0)
    const x = await read(() => messages.wingStatus)
    assert(x.crew[0].relay - x.at >= 36)
    assert(await a.cmd('wing').filter({ hasText: '聚能脉冲' }).isDisabled())
    await stable('relay')
    await hit('wing', '全体召回')
    await wait(() => messages.wingStatus?.load.tubes === 0, null, 52000)
    await stable('rest')
    assert.deepEqual(errors, [])
    console.log('PASS carrier, thrusters, mark, order, range, timed second ability, recall')
  },
  await chartworld('squad'),
)
