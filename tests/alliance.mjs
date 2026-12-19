import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const scene = async (stage, run) => {
  if (process.argv[2] && process.argv[2] !== stage) return
  const fixture = await chartworld('treaty-' + stage)
  fixture.pilotNames = ['韩星', '柳南', '丁澜', '沈青']
  console.log('Opening', stage)
  await game(
    async (pilot, errors) => {
      const enter = async (i, width = 1440, height = 900) => {
        const p = await charter(pilot, i, width, height)
        const yes = () => p.click('#checkAction [data-do=yes]')
        const get = () => p.read(() => messages.social.treaty)
        const jump = async (k) => {
          await p.click('.pact-board [data-kind="' + k + '"]')
          await p.wait(
            (k) => messages.social?.treaty?.kind === k && !!document.querySelector('.pact-board'),
            k,
          )
        }
        const approve = async (mode, id = null) => {
          await p.click('.pact-board [data-mode="' + mode + '"]' + (id ? '[data-id="' + id + '"]' : ''))
          await yes()
        }
        const open = async () => {
          await p.open('guild')
          await p.tab('alliance')
          await p.wait(() => messages.social?.origin === 3 && !!document.querySelector('.pact-board'))
        }
        await open()
        return Object.assign(p, { yes, get, jump, approve, openDesk: open })
      }
      await run(enter)
      assert.deepEqual(errors, [])
    },
    { gpu: false, ...fixture },
  )
}
await scene('register', async (enter) => {
  const a = await enter(0, 1600, 1000)
  const b = await enter(1)
  await a.jump(7)
  await a.p.fill('[name=name]', '北纬航务协约')
  await a.p.fill('[name=tag]', 'POL')
  await a.snapshot('formation')
  await a.click('[data-form=pactFound] button.primary')
  await a.yes()
  await a.wait(() => messages.social?.treaty?.tag === 'POL')
  assert.equal(await a.read(() => messages.social.guild.bank), 1500000000)
  await a.jump(8)
  await a.p.fill('[name=about]', '每周五外环补给，欢迎新成员。')
  await a.click('[data-form=pactAbout] button.primary')
  await a.yes()
  await a.wait(() => messages.social?.treaty?.about?.includes('外环补给'))
  await b.jump(0)
  await b.wait(() => messages.social?.treaty?.matched === 1)
  await b.action('pactCompose')
  await b.p.fill('[name=note]', '申请加入北纬联盟 <img> & 领航组')
  await b.snapshot('request')
  await b.click('[data-form=pactJoin] button')
  await b.yes()
  await a.wait(() => messages.social?.treaty?.petitions === 1)
  await a.jump(2)
  await a.p.locator('.pact-row').filter({ hasText: '领航组' }).waitFor()
  assert.equal(await a.p.locator('.pact-row img').count(), 0)
  await a.snapshot('review')
  await a.approve('accept')
  await b.wait(() => messages.social?.treaty?.applicant?.offer?.effective > 0)
  assert.equal(await b.read(() => messages.social?.guild?.alliance), undefined)
  const x = (await b.get()).applicant.offer
  assert.equal(x.effective - x.ratified, 86400)
  assert(!(await b.p.locator('#radio [data-channel=coalition]').isVisible()))
  await b.snapshot('approved')
  await a.wait(() => messages.social?.treaty?.kind === 3 && messages.social?.treaty?.rows?.length === 1)
  await a.approve('revoke')
  await b.wait(() => !messages.social?.treaty?.applicant)
  await b.action('pactCompose')
  await b.click('[data-form=pactJoin] button')
  await b.yes()
  await b.wait(() => !!messages.social?.treaty?.applicant)
  await b.approve('withdraw')
  await b.wait(() => !messages.social?.treaty?.applicant)
  console.log(
    'PASS formation, introduction, petition, escaped text, ratification, cooling off, revocation and withdrawal',
  )
})
await scene('chamber', async (enter) => {
  const a = await enter(0, 1600, 1000)
  const b = await enter(1)
  const original = await a.get()
  assert.equal(original.count, 3)
  assert.equal(original.petitions, 1)
  const [one, two] = await Promise.all([
    a.read(() => messages.social.guild.id),
    b.read(() => messages.social.guild.id),
  ])
  await a.jump(1)
  await a.snapshot('mandate')
  await a.approve('endorse', two)
  await a.wait(() => messages.social?.treaty?.chosen !== messages.social?.guild?.id)
  await a.jump(4)
  await a.approve('debit')
  await b.wait(() => messages.social?.treaty?.auto)
  await b.jump(1)
  await b.approve('endorse', two)
  await a.wait((id) => messages.social?.treaty?.executor === id, two)
  await b.wait(() => messages.social?.treaty?.executive)
  assert(!(await b.get()).auto)
  assert.equal((await a.get()).petitions, undefined)
  await b.jump(4)
  await b.approve('pay')
  await a.wait(() => messages.social?.treaty?.paidAt)
  assert.equal(await b.read(() => messages.social.guild.bank), 2498000000)
  await b.snapshot('ledger')
  await b.jump(6)
  await b.p.selectOption('.pact-standing select', '-1')
  await b.click('.pact-standing button')
  await b.yes()
  await b.wait(() => messages.social?.treaty?.rows?.[0]?.standing === -1)
  await a.jump(5)
  await a.p.locator('.pact-grade').filter({ hasText: '不友好' }).waitFor()
  await a.snapshot('diplomacy')
  await b.jump(1)
  for (const [width, height] of [
    [375, 810],
    [680, 470],
    [830, 820],
    [1280, 800],
  ]) {
    await b.p.setViewportSize({ width, height })
    await b.p.waitForTimeout(280)
    const bad = await b.read(() =>
      [
        ...document.querySelectorAll(
          '.pact-board,.pact-row,.pact-head,.pact-tabs,#content,#dialog,#radio .tabs,.paneTabs',
        ),
      ]
        .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 3)
        .map((e) => [e.id || e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(bad, [], width + 'px overflow ' + JSON.stringify(bad))
    await b.snapshot('council-' + width)
  }
  for (const q of [a, b]) {
    await q.close()
    await q.click('#radio [data-channel=coalition]')
  }
  await a.p.fill('#say input', '准备前往外环')
  await a.p.press('#say input', 'Enter')
  await b.wait(() => document.querySelector('#messages').innerText.includes('准备前往外环'))
  await b.snapshot('voice')
  await b.openDesk()
  await b.jump(1)
  await b.approve('expel', one)
  await a.wait(() => !messages.social?.guild?.alliance)
  assert(!(await a.p.locator('#radio [data-channel=coalition]').isVisible()))
  assert(
    !(await a.p
      .locator('#messages')
      .innerText()
      .then((x) => x.includes('准备前往外环'))),
  )
  await b.p.reload()
  await b.wait(() => !!messages.social?.guild?.alliance)
  await b.openDesk()
  assert.equal((await b.get()).count, 2)
  console.log(
    'PASS successor, debit consent reset, payment, diplomatic notice, 4 widths, shared channel isolation and kick',
  )
})
await scene('waiting', async (enter) => {
  const b = await enter(1)
  await b.wait(() => messages.social?.treaty?.applicant?.offer?.effective)
  assert(!(await b.p.locator('#radio [data-channel=coalition]').isVisible()))
  await b.wait(() => !!messages.social?.guild?.alliance, null, 35000)
  assert(await b.p.locator('#radio [data-channel=coalition]').isVisible())
  await b.jump(1)
  await b.snapshot('arrival')
  console.log('PASS real-time promotion of a pending corporation')
})
