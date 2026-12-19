import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot),
      b = await charter(pilot, 1)
    for (const who of [a, b]) {
      await who.shortcut('stead', 'o')
      await who.wait(() => messages.workshop?.pages.stead?.list?.some((x) => x.attached))
      const { list, current } = (await who.peek()).pages.stead
      const target = list.find((x) => x.attached)
      if (current?.id !== target.id) await who.pick('chooseYard', target.id)
      await who.wait(() => messages.workshop?.pages?.stead?.current?.attached)
    }
    const view = (await a.peek()).pages.stead
    const current = view.current
    const row = view.lease.tasks[0]
    assert.ok(row?.serial > 0 && view.lease.loss >= 10)
    assert.ok(current.distance <= 2.5)
    assert.equal((await b.peek()).pages.stead.lease, undefined)
    assert.equal(await b.qFor('yardTake').count(), 0)
    await a.stable('pier')
    await b.stable('other')
    await b.close()
    await b.shortcut('survey', 'x')
    const hasCase = () => messages.survey?.rows?.some((v) => v.group === '边卫委托')
    assert.ok(!(await b.read(hasCase)))
    await a.input('keyLots', 5)
    await a.trade('yardTake')
    assert.equal((await a.peek()).cargo[7164], 5)
    await a.hit('choosePost', '查看吊港')
    await a.wait(() => messages.workshop?.pages?.stead?.current?.item === 6833)
    assert.equal((await a.peek()).pages.stead.disorder, view.lease.loss)
    await a.stable('hook')
    await a.pick('chooseYard', current.id)
    await a.wait(() => messages.workshop?.pages?.stead?.current?.attached)
    for (const [width, height] of [
      [390, 844],
      [320, 628],
      [800, 580],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('permit' + width)
    }
    await a.hit('signal', '前往委托')
    await a.click('#checkAction [data-do=no]')
    assert.ok(!(await b.read(hasCase)))
    await a.hit('signal', '前往委托')
    await a.click('#checkAction [data-do=yes]')
    await a.arrive('survey')
    await b.wait(hasCase, null, 34000)
    const mark = await b.read(() => messages.survey.rows.find((v) => v.group === '边卫委托'))
    assert.ok(mark.public && mark.known && mark.title === row.title)
    await b.click('[data-signal="' + mark.code + '"]')
    await b.stable('beacon')
    await a.wait(() => messages.survey?.room?.kind === 'deadspace', null, 85000)
    await a.wait(() => document.querySelector('[data-cmd=signal][data-meta*=step]'))
    await a.stable('entry')
    await a.click('[data-cmd=signal][data-meta*=step]')
    await a.wait(() => messages.survey?.room?.stage === 1, null, 75000)
    await a.stable('case')
    const field = await a.read(() => messages.survey.room)
    assert.equal(field.ward.banner, row.lineage)
    assert.equal(field.maxClass, 2)
    assert.deepEqual(errors, [])
    console.log('Officer, guest, payout, hook impact and shared case PASS', mark.title)
  },
  await chartworld('pier'),
)
