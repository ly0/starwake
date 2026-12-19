import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const b = await charter(pilot, 1)
    const read = (u) => u.read(() => messages.locations)
    const press = async (u, text, mode, scope = '#content') => {
      await u.p
        .locator(scope + ' [data-cmd="location"]')
        .filter({ hasText: text })
        .first()
        .click()
      if (mode) await u.wait((k) => messages.locations?.done === k || messages.locations?.problem, mode)
      assert.equal((await read(u)).problem, undefined)
    }
    for (const x of [a, b]) {
      await x.wait(() => messages.scene?.sector?.name === '沉舟海')
      await x.p.keyboard.press('Shift+l')
      await x.wait(() => document.querySelector('.ct-directory .ct-library'))
    }
    const initial = await read(a)
    const point = initial.entries[0].point
    assert.equal(initial.entries[0].author, 'ua111111111111111')
    assert.equal((await read(b)).folders, undefined)
    await a.stable('locations')
    await a.set('设置')
    await a.input('userId', 'ub222222222222222')
    await a.pick('rank', 2)
    await press(a, '授予权限', 'grant')
    await a.stable('granted')
    await b.set('连接')
    await b.input('connectCode', '#' + initial.selected)
    await press(b, '连接共享文件夹', 'connect')
    await b.wait(() => document.querySelector('.ct-bookdetail'))
    assert.equal((await read(b)).entries[0].point.orbit, point.orbit)
    await b.stable('connected')
    await a.set('列表')
    await a.set('保存位置')
    await a.input('placeLabel', '返航检查')
    await a.input('placeNote', '3 小时内复核')
    await a.pick('expires', 10800)
    await press(a, '保存航标', 'here')
    await b.wait(() => messages.locations?.total === 2)
    await b.p.locator('.ct-entry').filter({ hasText: '返航检查' }).click()
    assert.equal(
      await b.p.locator('.ct-bookdetail [data-cmd=location]').filter({ hasText: '跃迁至航标' }).isDisabled(),
      true,
    )
    await b.stable('cooling')
    await b.p.locator('.ct-entry').filter({ hasText: '远岸 01' }).click()
    await press(b, '跃迁至航标')
    await b.wait((o) => messages.scene?.sector?.orbit === o, point.orbit, 150000)
    await b.p.waitForTimeout(1800)
    await b.snapshot('rejoined')
    await b.p.keyboard.press('Shift+l')
    await b.wait(() => document.querySelector('.ct-directory .ct-library'))
    await a.set('设置')
    await press(a, '撤销', null, '.ct-grantee')
    await a.click('#checkAction [data-do=yes]')
    await b.wait(() => messages.locations?.folders?.[0]?.level === 0)
    assert.equal((await read(b)).entries, undefined)
    await b.stable('revoked')
    await a.set('列表')
    for (const [width, height] of [
      [320, 644],
      [390, 844],
      [820, 575],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('layout' + width)
    }
    assert.deepEqual(errors, [])
    console.log('shared address', initial.selected, point, 'PASS')
  },
  await chartworld('bookroom'),
)
