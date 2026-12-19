import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p, open, click, snapshot, wait } = await pilot(1560, 945)
  await open('map')
  const see = async (name) => {
    await p.mouse.move(25, 800)
    await p.waitForTimeout(750)
    await snapshot('atlas-' + name)
  }
  const level = (k) => click('[data-nav=scope][data-id=' + k + ']')
  const query = async (q) => {
    const input = p.locator('.route-find input')
    await input.fill(q)
    await input.press('Enter')
  }
  await see('galaxy')
  const theme = p.locator('.route-controls select')
  await theme.selectOption('geography')
  await see('landscape')
  await level('region')
  await see('landscape-region')
  await theme.selectOption('security')
  await level('region')
  await see('region')
  await level('group')
  await see('group')
  await level('diagram')
  await see('diagram')
  await level('galaxy')
  await query('永夜尖塔')
  await see('journey')
  assert.ok((await p.locator('.route-hop').count()) > 1)
  await query('钛湾')
  await see('unsafe')
  await click('.route-controls input[type=checkbox]')
  await see('customs')
  await wait(() => document.querySelectorAll('.route-hop').length === 6)
  await click('[data-nav=orient]')
  await see('relief')
  await query('曙光环区')
  await see('home')
  await query('风筝座')
  await see('birth')
  console.log(
    'PASS region, group, schematic and physical layouts, strict route and tilted projection',
  )
})
