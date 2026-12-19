import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const a = await charter(pilot),
      { p, shortcut, stable, wait, trade, peek, click, hit, set, sign, quote, ct, input, close } = a
    const lesson = async (i) => {
      await click('.ct-lesson[data-course="' + i + '"]')
      await wait((i) => messages.workshop?.request.course === i && document.querySelector('.ct-course'), i)
    }
    const learn = async (i) => {
      await lesson(i)
      await trade('dealer')
      await trade('inject')
      await trade('award')
      await wait((i) => messages.workshop?.ranks[i] === 1, i)
    }
    await shortcut('course', 'k')
    await stable('library')
    await learn(25)
    assert.equal((await peek()).pages.academic.file.bank, 4750)
    await trade('train')
    await wait(() => messages.workshop?.pages.academic.file.queue?.length === 1)
    await stable('training')
    await trade('pause')
    const paused = await peek()
    assert.equal(paused.pages.academic.file.paused, true)
    await trade('study')
    await trade('remove')
    await learn(65)
    await learn(5)
    await close()
    await shortcut('clinic', 'n')
    await trade('dealer')
    await trade('implant')
    assert.equal((await peek()).pages.academic.file.implants[9], 5599)
    await stable('socket')
    assert.match((await quote('extract')).warning, /销毁/)
    await hit('abort')
    await set('备用克隆')
    await trade('clone')
    await wait(() => messages.workshop.pages.academic.file.clones?.length === 1)
    await stable('body')
    await trade('swap')
    const swap = (await peek()).pages.academic.file
    assert.equal(swap.clones[0].implants[9], 5599)
    assert.equal(swap.implants[9], 0)
    await trade('swap')
    await set('增效剂与属性')
    await hit('jump', /^增效剂$/)
    await a.arrive('market')
    await wait(() => messages.workshop?.item === 6446)
    await trade('dealer')
    const q = await quote('dose')
    assert.match(q.warning, /分别判定/)
    assert.equal(q.wait, 2160)
    await stable('risk')
    await sign('dose')
    await hit('jump', '克隆中心')
    await a.arrive('clinic')
    await set('增效剂与属性')
    await wait(() => messages.workshop.pages.academic.file.doses?.length === 1)
    await stable('active')
    await hit('jump', '学习加速剂')
    await a.arrive('market')
    await wait(() => messages.workshop?.item === 6581)
    await trade('dealer')
    await trade('dose')
    const active = (await peek()).pages.academic
    assert.deepEqual(active.attributes, [29, 30, 30, 30, 30])
    await close()
    await shortcut('clinic', 'n')
    await set('备用克隆')
    await trade('swap')
    const final = (await peek()).pages.academic
    assert.equal(final.file.doses.length, 1)
    assert.equal(final.file.doses[0].item, 6581)
    for (const width of [938, 788, 390, 320]) {
      await p.setViewportSize({ width, height: 825 })
      await stable('body' + width)
      await set('植入体')
      await stable('socket' + width)
      await a.tab('specialty')
      await a.arrive('course')
      await stable('study' + width)
      await a.tab('clinic')
      await a.arrive('clinic')
      await set('备用克隆')
    }
    console.log('PASS skillbook acquisition, progress, pause, injection, doses and clone switching')
  },
  { states: [{ Docked: true, Credits: 1000000000 }] },
)
