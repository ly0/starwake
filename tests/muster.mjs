// Drive separate, disposable Chrome pilots. Observe decoded acknowledgements
// without authoring commands or manufacturing a queue in the browser.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'

const board = process.argv.includes('--finder')
const compact = process.argv.includes('--small')
const gpu = !process.argv.includes('--flat')
const names = ['九渊', '流光', '云棠']
const base = 1
const scene = board
  ? [base, stars[base].links[0]].map((Sector) => ({ Sector, Docked: true, Credits: 1e6 }))
  : [
      { X: 0, Y: -0.12 },
      { X: 1, Y: 0.24 },
      { X: -1, Y: -0.63 },
    ]
const confirm = (u, send = true) => u.click(`[role=alertdialog] [data-do=${send ? 'yes' : 'no'}]`)
const active = (u, mode) => u.click(`.ms-desk [data-muster=${mode}]`)
const tab = (u, key) => u.click(`.ms-nav [data-view=${key}]`)
const receipt = (u) => u.p.evaluate(() => messages.muster)
const person = (u, name, mode) =>
  u.p.locator('.ms-person').filter({ hasText: name }).locator(`[data-muster=${mode}]`).click()
const ready = (u, n) =>
  u.wait((n) => messages.fleet?.members.length === n && messages.muster?.code === messages.fleet.code, n)
const save = async (u, title) => {
  await u.p.waitForTimeout(160)
  await u.snapshot('muster-' + title)
}
const open = async (u) => {
  await u.p.keyboard.press('f')
  await u.p.waitForSelector('#dialog[open][data-page=fleet]')
  if (!(await u.p.locator('.ms-desk').count())) await u.tab('muster')
  await u.p.waitForSelector('.ms-desk')
}
const phone = async (u, size) => {
  await u.p.setViewportSize({ width: size, height: size < 620 ? 839 : 869 })
  await u.p.waitForTimeout(150)
  const clipped = await u.p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '#content,.ms-desk,.ms-columns,.ms-config,.ms-papers,.ms-paper,.ms-submit,.ms-head,.ms-person,.ms-links,.ms-policy,.ms-notice,.ms-apply,.ms-nav,.ms-log,.ms-people,.or-card,.or-lobby',
      ),
    ]
      .filter((q) => q.clientWidth > 0 && q.scrollWidth > q.clientWidth + 1)
      .map((q) => [q.className, q.clientWidth, q.scrollWidth]),
  )
  assert.deepEqual(clipped, [], String(size) + ': ' + JSON.stringify(clipped))
}
const arrive = async (u, kind) => {
  await u.wait(
    (kind) =>
      messages.muster?.pending?.some((q) => q.kind === kind) &&
      !!document.querySelector('nav [data-page=fleet] .ms-badge'),
    kind,
  )
  const r = await receipt(u)
  assert.ok(!r.code && !r.chiefId && !r.log && !r.deputies && !r.notice && !r.excluded)
  assert.equal(r.pending.length, 1)
  const p = r.pending[0]
  assert.ok(!p.code && p.ref > 0 && p.until > r.now && p.until - r.now <= 120000 && !p.orbit && !p.members)
  return p
}
const found = async (u, rule, cap = 4) => {
  const config = u.p.locator('.ms-config')
  await config.locator('[name=code]').fill('夜渡')
  await config.locator('[name=limit]').selectOption(String(cap))
  await config.locator(`[value="${rule}"]`).check()
  await config.locator('[name=notice]').fill('全员在航标处编队。维修舰请先报到，待副队长确认后出航。')
  await save(u, 'charter')
  await config.locator('button[type=submit]').click()
  await confirm(u)
  await ready(u, 1)
  const state = await receipt(u)
  assert.equal(state.policy, rule)
  assert.equal(state.limit, cap)
  assert.equal(state.code, '夜渡')
  assert.ok(state.notice.includes('维修舰'))
}
const join = async (u, n) => {
  await active(u, 'accept')
  assert.match(await u.p.innerText('#checkBody'), /残骸/)
  await confirm(u)
  await ready(u, n)
  assert.equal(await u.p.locator('nav .ms-badge').count(), 0)
  assert.equal(await u.p.locator('[data-view=settings]').count(), 0)
}
const send = async (u, name) => {
  await person(u, name, 'invite')
  await confirm(u)
}
const search = async (u, name) => {
  await u.p.fill('#searchPeople', name)
  await u.p.press('#searchPeople', 'Enter')
  await u.p.locator('.ms-person').filter({ hasText: name }).waitFor()
}

async function membership(a, b, c) {
  const id = await b.p.evaluate(() => messages.self.id)
  const target = await a.p.locator('#rows [data-select="' + id + '"]').first()
  await target.click({ button: 'right' })
  await a.click('[data-context=crewInvite]')
  await a.p.waitForSelector('.ms-config')
  assert.equal(await a.p.inputValue('.ms-config [name=code]'), '九渊小队')
  assert.equal(await a.p.locator('[value=invite]').isChecked(), true)
  if (compact) for (const w of [320, 390, 548, 821, 1026]) await phone(a, w)
  await found(a, 'invite', 3)
  await a.p.waitForSelector('.ms-people')
  await send(a, names[1])
  const paper = await arrive(b, 'invite')
  assert.equal(paper.name, names[0])
  await open(b)
  assert.equal(await b.p.locator('.ms-letters .ms-paper[data-kind=invite]').count(), 1)
  await active(b, 'accept')
  await confirm(b, false)
  assert.ok(!(await b.p.evaluate(() => messages.fleet?.code)))
  await save(b, 'incoming')
  if (compact) for (const w of [320, 390, 819, 1026]) await phone(b, w)
  await join(b, 2)
  await ready(a, 2)
  await tab(a, 'crew')
  await person(a, names[1], 'promote')
  await confirm(a)
  await b.p.waitForSelector('[data-view=invite]')
  assert.deepEqual((await receipt(b)).deputies, [id])
  assert.equal(await b.p.locator('[data-muster=remove],[data-view=settings]').count(), 0)
  await b.close()
  await b.click('#local-open')
  await b.p.locator('.veil-member').filter({ hasText: names[2] }).locator('[data-veil=invite]').click()
  await b.p.waitForSelector('.ms-people')
  await search(b, names[2])
  await send(b, names[2])
  const first = await arrive(c, 'invite')
  assert.equal(first.name, names[1])
  assert.equal(first.chief, names[0])
  await open(c)
  await active(c, 'quiet')
  await confirm(c)
  await c.wait(() => messages.muster?.quiet && !messages.muster.pending)
  await b.wait(() => !messages.muster?.pending)
  await active(c, 'listen')
  await c.wait(() => messages.muster && !messages.muster.quiet)
  await b.p.waitForTimeout(1080)
  await send(b, names[2])
  const second = await arrive(c, 'invite')
  assert.notEqual(first.ref, second.ref)
  await join(c, 3)
  await ready(a, 3)
  await ready(b, 3)
  assert.equal((await receipt(c)).policy, 'invite')
  assert.equal(await c.p.locator('[data-view=invite]').count(), 0)
  assert.equal(await a.p.locator('.ms-person').count(), 3)
  await save(a, 'command')
  if (compact) for (const w of [320, 390, 505, 650, 811, 835, 1026]) await phone(a, w)
  await tab(a, 'settings')
  await a.p.locator('.ms-config [name=limit]').selectOption('5')
  await a.p.locator('.ms-config [name=notice]').fill('告知各舰 <东侧> 集合 & 补给')
  await a.p.locator('.ms-config [value=review]').check()
  // Retain a dirty select, radio and text field while a roster poll arrives.
  await a.p.waitForTimeout(5250)
  assert.equal(await a.p.inputValue('.ms-config [name=limit]'), '5')
  assert.ok(await a.p.locator('.ms-config [value=review]').isChecked())
  await a.click('.ms-config button[type=submit]')
  await confirm(a)
  await b.wait(() => messages.muster?.limit === 5 && messages.muster?.policy === 'review')
  assert.ok((await b.p.innerText('.ms-notice')).includes('<东侧> 集合 & 补给'))
  await tab(a, 'crew')
  await person(a, names[1], 'hand')
  await confirm(a)
  await b.wait(() => messages.muster?.chiefId === messages.self.id)
  await a.wait(() => messages.muster?.chiefId !== messages.self.id)
  assert.equal(await a.p.locator('[data-view=settings],[data-view=invite]').count(), 0)
  await tab(b, 'crew')
  await c.wait(() => !messages.self.change?.left)
  await person(b, names[2], 'remove')
  await confirm(b)
  await c.wait(() => !messages.fleet?.code && !messages.muster?.code)
  await ready(b, 2)
  assert.equal((await receipt(b)).excluded[0].name, names[2])
  await save(b, 'restrictions')
  await active(b, 'restore')
  await b.wait(() => !messages.muster.excluded)
  await tab(b, 'log')
  assert.ok((await b.p.innerText('.ms-page')).includes('解除入队限制'))
  await b.p.close()
  await a.wait(() => messages.muster?.chiefId === messages.self.id && messages.fleet?.members?.length === 1)
  await a.p.waitForSelector('[data-view=settings]')
}

async function finder(a, b) {
  await open(a)
  await found(a, 'review', 6)
  await a.click('.ms-links [data-go=tasks]')
  await a.p.waitForSelector('.or-lobby')
  await a.click('.op-wide-title [data-cmd=rallyToggle]')
  await a.click('.or-plan')
  await a.click('.or-picker [data-meta*="12"]')
  await a.p.locator('.or-draft [data-cmd=rallySelect]').nth(1).click()
  await a.click('.or-draft [data-cmd=rallySend]')
  assert.match(await a.p.innerText('#checkBody'), /审批/)
  await confirm(a)
  await a.wait(() => messages.rally?.records?.[0]?.mine && messages.rally.records[0].review)
  await open(b)
  await b.click('.ms-links [data-go=tasks]')
  await b.wait(() => messages.rally?.records?.[0]?.review && document.querySelector('.or-card'))
  const ad = await b.p.evaluate(() => messages.rally.records[0])
  assert.equal(ad.limit, 6)
  assert.ok(ad.jumps === 1 && !ad.code && !ad.chiefId && !ad.orbit)
  await b.p.locator('.or-intro [data-cmd=rallySelect]').nth(1).click()
  await save(b, 'finder')
  if (compact) for (const w of [320, 390, 674, 1026]) await phone(b, w)
  await b.click('.or-card [data-cmd=rallySend]')
  assert.match(await b.p.innerText('#checkBody'), /维修/)
  await confirm(b)
  await b.wait(
    () => messages.muster?.pending?.[0]?.kind === 'request' && messages.rally?.records?.[0].applied,
  )
  assert.equal(await b.p.evaluate(() => messages.fleet?.code || ''), '')
  await b.click('.or-card [data-go=fleet]')
  await b.p.waitForSelector('[data-muster=withdraw]')
  await a.close()
  await open(a)
  const q = (await receipt(a)).pending[0]
  assert.equal(q.role, 2)
  assert.equal(q.origin, base + 1)
  await save(a, 'review')
  await active(a, 'approve')
  await confirm(a)
  const offer = await arrive(b, 'approved')
  assert.equal(offer.listing, ad.id)
  assert.notEqual(offer.ref, q.ref)
  assert.equal(offer.role, 2)
  await save(b, 'approved')
  await join(b, 2)
  await ready(a, 2)
  await a.click('.ms-links [data-go=tasks]')
  await a.wait(() => messages.rally?.records?.[0].roles[1] === 1)
  await save(a, 'positions')
  await a.click('.or-card [data-cmd=rallySend]')
  await a.wait(() => messages.rally?.records?.length === 0)
  assert.equal(await a.p.evaluate(() => messages.fleet.members.length), 2)
}

await game(
  async (pilot, errors) => {
    const users = []
    try {
      for (let i = 0; i < scene.length; i++) {
        const u = await pilot(...(compact ? [1026, 660] : [1512, 916]), i)
        u.p.setDefaultTimeout(5500)
        users.push(u)
      }
      await (board ? finder : membership)(...users)
      assert.deepEqual(errors, [])
      console.log(
        'PASS Chrome',
        compact ? 'compact' : 'desktop',
        gpu ? '3D' : 'flat',
        board
          ? 'one jump, private terms, approval, duty, close listing'
          : 'overview, local, search, quiet, ranks, handover, removal, restore, succession',
      )
    } catch (err) {
      for (const [i, u] of users.entries())
        if (!u.p.isClosed()) {
          await u.snapshot('muster-failure-' + i)
          console.error(
            'bridge',
            i,
            await u.p.evaluate(() => [
              document.querySelector('#dialog')?.dataset.tab,
              messages.muster?.done,
              messages.muster?.message,
              messages.error?.text,
              messages.rally?.message,
              document.querySelector('#content')?.innerText?.slice(0, 55),
            ]),
          )
        }
      if (errors.length) console.error(errors[0])
      throw err
    }
  },
  { gpu, states: scene, pilotNames: names, serverBinary: process.env.SW_SYSTEM_SERVER },
)
