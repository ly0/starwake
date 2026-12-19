import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, wait, set, hit, shortcut, stable, read, pick, input, ct } = await charter(pilot)
    const trigger = async (key) =>
      p
        .locator('.tube-drawer [data-meta*="' + key + '"]')
        .first()
        .click()
    await shortcut('survey', 'x')
    await wait(() => messages.survey?.feed?.unit === 7096 && messages.survey.feed.count === 8)
    await set('探针装填')
    await pick('probe', 7107)
    await trigger('launchProbes')
    await wait(() => messages.survey?.feed?.out === 8 && messages.survey.feed.count === 8)
    let f = await read(() => messages.survey.feed)
    assert(!f.free?.[7107] && f.free?.[7105] === 80)
    assert(f.readyMs > f.timeMs && f.arriveMs >= f.moveMs)
    await trigger('autoProbes')
    await wait(() => messages.survey.feed.manual)
    for (const width of [1440, 920, 600, 375, 320]) {
      await p.setViewportSize({ width, height: 816 })
      await p.locator('.tube-drawer').scrollIntoViewIfNeeded()
      await stable('tubes' + width)
      assert.equal(
        await read(() =>
          [...document.querySelectorAll('.probe-rail,.tube-drawer,.tube-ident,.tube-bins')]
            .filter((el) => el.scrollWidth > el.clientWidth + 3)
            .map((el) => el.className)
            .join(),
        ),
        '',
      )
    }
    await p.setViewportSize({ width: 1340, height: 856 })
    await hit('signal', '收回')
    await wait(() => !messages.survey.expires && messages.survey.feed.free?.[7107] === 8)
    await pick('probe', 7105)
    await input('salvo7105', 80)
    await ct('salvo7105').blur()
    await wait(() => document.querySelector('.tube-drawer [data-meta*="chargeProbes"]:enabled'), null, 22000)
    await trigger('chargeProbes')
    await wait(() => messages.survey?.feed?.count === 80 && messages.survey.feed.free?.[7107] === 16)
    await trigger('launchProbes')
    await wait(() => messages.survey.feed.queued === 8)
    await stable('queue')
    await wait(() => messages.survey.feed.out === 8 && messages.survey.feed.count === 72, null, 22000)
    await hit('signal', '收回')
    await wait(() => !messages.survey.expires && messages.survey.feed.free?.[7105] === 8)
    await trigger('unloadProbes')
    await wait(() => !messages.survey.feed.count && messages.survey.feed.free?.[7105] === 80)
    await stable('emptied')
    assert.deepEqual(errors, [])
    console.log('PASS deep launcher, timed charge and launch, manual and automatic reload, recall and unload')
  },
  await chartworld('tubes'),
)
