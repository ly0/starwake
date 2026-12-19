import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, wait, set, input, pick, ct, hit, stable, read, close } = a
    const board = () => read(() => messages.locations)
    const operation = async (label, done) => {
      const prev = (await board()).seq
      await hit('location', label)
      await wait(
        ([next, mode]) =>
          messages.locations?.seq !== next &&
          (messages.locations?.done === mode || messages.locations?.problem),
        [prev, done],
      )
      const frame = await board()
      assert.ok(!frame.problem, done + ' ' + frame.problem)
      return frame
    }
    await p.keyboard.press('Shift+b')
    const old = '信风门 · 西岸'
    await p.fill('#markName', old)
    await p.locator('#markName').press('Enter')
    await wait(
      () => messages.brief?.career?.markers?.length === 1 && document.querySelector('.pin-list .markerrow'),
    )
    await p.locator('.pin-list .markerrow').first().click()
    await p.locator('.pin-bank button').click()
    await input('folderTitle', '私人航图')
    await pick('life', 10800)
    const f = await operation('创建文件夹', 'create')
    await wait(() => document.querySelector('[data-ct=pickQuick]'))
    assert.equal(await ct('pickQuick').inputValue(), '0')
    assert.equal(await ct('placeLabel').inputValue(), old)
    assert.equal(await ct('expires').inputValue(), '10800')
    await input('placeNote', '边缘 "坐标" & <记录>')
    const saved = await operation('保存航标', 'favourite')
    assert.deepEqual(saved.entries[0].point, (await read(() => messages.brief.career.markers))[0])
    assert.equal(saved.entries[0].until - saved.entries[0].at, 10800)
    await stable('imported')
    await set('设置')
    await input('sectionName', '远航')
    const sub = (await operation('添加子文件夹', 'section')).sections[0].id
    await input('sectionName', '东区')
    assert.equal((await operation('改名', 'relabel')).sections[0].name, '东区')
    await set('列表')
    await set('编辑')
    await input('placeLabel', '信风门 · 备降')
    await pick('destination', sub)
    const edit = (await operation('保存更改', 'edit')).entries[0]
    assert.equal(edit.group, sub)
    assert.equal(edit.description, '边缘 "坐标" & <记录>')
    assert.equal(edit.ref, saved.entries[0].ref)
    assert.equal(edit.point.name, '信风门 · 备降')
    await operation('永久保留', 'keep')
    await set('保存位置')
    await input('placeLabel', '船台')
    const second = await operation('保存航标', 'here')
    assert.equal(second.total, 2)
    await pick('branchPick', sub)
    await wait(() => messages.locations?.total === 1)
    assert.equal((await board()).entries[0].ref, edit.ref)
    await input('addressQuery', '备降')
    await hit('location', '搜索')
    await stable('relabel')
    await set('新建')
    await input('folderTitle', '备份')
    const copy = await operation('创建文件夹', 'create')
    await hit('folderSelect', '私人航图')
    await wait((q) => messages.locations?.selected === q, f.selected)
    await p.locator('.ct-entry').filter({ hasText: '备降' }).click()
    const dupe = await operation('复制到', 'copy')
    assert.equal(dupe.selected, copy.selected)
    assert.deepEqual(dupe.entries[0].point, edit.point)
    assert.equal(dupe.entries[0].group, undefined)
    assert.equal(dupe.entries[0].until, undefined)
    await close()
    await p.keyboard.press('Shift+F10')
    await wait(() => !document.querySelector('#sky-menu').hidden)
    const sky = p.locator('#sky-menu')
    await sky.locator('button[data-sky-op=places]').click()
    await wait(() => document.querySelectorAll('.sk-private .sk-choice').length === 4)
    assert.equal(await sky.locator('.sk-choice').filter({ hasText: '备降' }).count(), 2)
    await stable('private')
    await sky.locator('[data-place-op=back]').click()
    assert.ok(await sky.locator('button[data-sky-op=places]').isVisible())
    await p.keyboard.press('Escape')
    await wait(() => document.querySelector('#sky-menu').hidden)
    assert.deepEqual(errors, [])
    console.log('PASS individual pins, edit, branch, keep, copy, shortcuts')
  },
  { states: [{ Sector: 0, Orbit: gateWay(0, 16), X: -7.8, Y: 10.4, Z: 8 }] },
)
