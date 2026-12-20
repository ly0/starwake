import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const fixture = await chartworld('yard')
fixture.pilotNames = ['韩星', '柳南']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const b = await charter(pilot, 1)
    const get = () => a.read(() => messages.social.permits)
    const check = async (label) => {
      await a.p.locator('.seal-board').waitFor()
      await a.p.waitForFunction(() => !document.querySelector('#panelNotice > div'))
      await a.snapshot(label)
      const over = await a.read(() =>
        [
          ...document.querySelectorAll(
            '.seal-board,.seal-files,.seal-main,.seal-main form,.seal-service,.seal-tabs,.seal-bar,#dialog .paneTabs',
          ),
        ]
          .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 4)
          .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
      )
      assert.deepEqual(over, [], label)
    }
    const enter = async (actor) => {
      await actor.open('guild')
      await actor.tab('access')
      await actor.wait(() => messages.social?.origin === 4 && !!document.querySelector('.seal-board'))
    }
    const turn = async (k) => {
      const button = a.p.locator('.seal-board [data-do="gateTab"][data-slot="' + k + '"]').first()
      await button.click()
      await a.wait(
        (k) => messages.social?.permits?.slot === k && !!document.querySelector('.seal-board'),
        k,
      )
    }
    const yes = () => a.click('#checkAction [data-do=yes]')
    const submit = async (form, spot = '') => {
      await a.p
        .locator('.seal-board ' + spot + ' form[data-form="' + form + '"] [type=submit]')
        .first()
        .click()
      await yes()
    }
    const find = async (query) => {
      await a.p.fill('form[data-form=gateSearch] input', query)
      await a.click('[data-form=gateSearch] [type=submit]')
      await a.wait(
        (q) => messages.social.query === q && !!messages.social.permits?.entries?.length,
        query,
      )
    }
    await enter(a)
    await enter(b)
    assert.equal((await get()).canEdit, true)
    await a.p.fill('[data-form=gateNew] input', '外环联运 · 港口')
    await submit('gateNew')
    await a.wait(() => messages.social.permits?.selected?.count === 1)
    await turn(2)
    await a.click('[data-do=gateEveryone]')
    await yes()
    await a.wait(() => messages.social.permits?.selected?.count === 2)
    await turn(2)
    await find('柳南')
    await a.p.selectOption('[data-form=gateRole] select', '-1')
    await submit('gateRole')
    await a.wait(() => messages.social.permits?.selected?.count === 3)
    await check('list')
    await b.click('[data-do=reload]')
    assert.equal(await b.read(() => messages.social.permits?.lists?.length || 0), 0)
    const list = (await get()).selected.id
    console.log('PASS list privacy', list)
    await turn(4)
    await a.p.fill('[data-form=gateNew] input', '望舒 · 联运协定')
    await submit('gateNew')
    await a.wait(() => messages.social.permits?.selected?.count === 17)
    const profile = (await get()).selected.id
    const expand = (k) => a.click('[data-do="gateService"][data-key="' + k + '"]')
    await expand('dock')
    await submit('gateGrant')
    await a.wait(() => messages.social.permits.services?.[0].matches.length === 2)
    await expand('exchange')
    await a.p.fill('form[data-form=gateGrant] input[name=price]', '1.75')
    await submit('gateGrant')
    await a.wait(() =>
      messages.social.permits.services
        ?.find((x) => x.key === 'exchange')
        ?.matches?.some((x) => x.rate === 175),
    )
    await check('rates')
    await turn(5)
    await a.p.check('.seal-batch input[name=selected]')
    await check('assign')
    await submit('gateAssign')
    await a.wait(() => messages.social.permits?.selected?.uses === 1)
    await turn(6)
    await find('柳南')
    await a.click('.seal-person [data-do=gatePreview]')
    await a.wait(() => messages.social.permits?.preview === '柳南')
    assert.equal((await get()).services[0].result.granted, false)
    await expand('dock')
    await check('blocked')
    console.log('PASS profile assigned, denial by pilot', profile)
    await turn(1)
    const row = a.p.locator('.seal-person').filter({ hasText: '柳南' })
    await row.locator('select').selectOption('2')
    await row.locator('button').click()
    await yes()
    await a.wait(() => messages.social.permits?.entries?.some((x) => x.name === '柳南' && x.rank === 2))
    await b.click('.seal-board [data-do=reload]')
    await b.wait(() => messages.social.permits?.selected?.rank === 2)
    assert.equal(
      await b.p.locator('.seal-person').filter({ hasText: '韩星' }).locator('select').count(),
      0,
    )
    await turn(4)
    await turn(6)
    await find('柳南')
    await a.click('.seal-person [data-do=gatePreview]')
    await a.wait(
      () =>
        messages.social.permits?.preview === '柳南' &&
        messages.social.permits?.services[0].result.granted,
    )
    const ss = (await get()).services
    assert.equal(ss.find((x) => x.key === 'forge').result.granted, false)
    assert.equal(ss.find((x) => x.key === 'exchange').result.basis, 175)
    await expand('exchange')
    await check('preview')
    await turn(7)
    await check('history')
    for (const [width, height] of [
      [1280, 800],
      [860, 760],
      [620, 820],
      [375, 844],
    ]) {
      await a.p.setViewportSize({ width, height })
      await turn(4)
      await expand('exchange')
      await check('services-' + width)
      await turn(1)
      await check('people-' + width)
    }
    console.log('PASS delegated authority and selective fees at four widths')
    await a.p.setViewportSize({ width: 1600, height: 1000 })
    await a.close()
    await b.close()
    for (const actor of [a, b]) {
      await actor.shortcut('stead', 'o')
      await actor.wait(() => messages.workshop.pages?.stead?.list?.length)
      const row = (await actor.peek()).pages.stead.list.find((x) => x.item === 5333)
      assert(row?.allowed)
      await actor.click('[data-cmd=choosePost][data-site="' + row.id + '"]')
      await actor.wait(() => messages.workshop.pages?.stead?.decisions?.exchange?.granted)
    }
    const guest = (await b.peek()).pages.stead
    assert.equal(guest.current.policy, 'profile')
    assert(!guest.settings.profile && !guest.profiles && !guest.settings.guests)
    assert.equal(guest.decisions.exchange.basis, 175)
    assert.equal(guest.decisions.forge.granted, false)
    await b.hit('postTab', '交易')
    await b.wait(() => document.querySelector('.ct-window')?.innerText.includes('1.75%'))
    await b.stable('guest')
    await a.hit('postTab', '管理')
    await a.wait(() => !!document.querySelector('[data-ct=clock]'))
    const originalHour = (await a.peek()).pages.stead.settings.timer || 0
    const requested = (originalHour + 9) % 24
    await a.input('clock', requested)
    const started = Math.floor(Date.now()/1000)
    await a.trade('yardClock')
    await a.wait(hour => messages.workshop.pages.stead.settings.hourChange?.hour === hour, requested)
    const pending = (await a.peek()).pages.stead.settings
    assert.equal(pending.timer || 0, originalHour)
    assert.ok(pending.hourChange.due >= started + 30 * 86400 - 1)
    assert.ok(pending.hourChange.due <= Math.ceil(Date.now()/1000) + 30 * 86400)
    await a.stable('clock')
    await a.hit('postTab', '部署')
    await a.pick('base:select', 5341)
    await a.pick('deployProfile', profile)
    await a.wait(() => document.querySelector('#content')?.innerText.includes('使用军团配置'))
    await a.p.waitForFunction(() => !document.querySelector('#panelNotice > div'))
    await a.p.locator('[data-ct=deployProfile]').evaluate(el => el.scrollIntoView({ block: 'center' }))
    assert.equal(await a.p.locator('[data-ct=deployProfile]').inputValue(),String(profile))
    await a.stable('deployment')
    const q = await a.quote('yardDeploy')
    assert(q.key && !q.blocked && q.warning.includes('联运协定'), JSON.stringify(q))
    await a.sign('yardDeploy')
    await a.wait(() => messages.workshop.pages.stead.current?.item === 5341)
    assert.equal((await a.peek()).pages.stead.current.profile, profile)
    await a.hit('postTab', '管理')
    await a.click('#content [data-go=guild][data-options*=gateSlot]')
    await a.wait(
      (id) =>
        messages.social.permits?.selected?.id === id && messages.social.permits?.selected?.uses === 2,
      profile,
    )
    await check('attached')
    console.log('PASS guest access, independent timer and deployment with active profile')
    assert.deepEqual(errors, [])
  },
  { gpu: false, ...fixture },
)
