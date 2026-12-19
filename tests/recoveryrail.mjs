// One real combatant, one observer. Nobody shares a receipt or a pilot
// profile. Every weapon and recovery command goes through the controls.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const field = await chartworld('operation-3')
const partner = structuredClone(field.states[0])
partner.X += 2.4
const compact = process.argv.includes('--flat')
const layout = async (p) =>
  p.evaluate(() => {
    const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect()
    const sheet = rect('#incident .complete'),
      chat = rect('#radio'),
      overview = rect('#overview')
    const errors = []
    const overlap = (a, b) =>
      a?.width &&
      b?.width &&
      Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
      Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
    if (
      !sheet?.width ||
      sheet.left < 0 ||
      sheet.top < 0 ||
      sheet.bottom > innerHeight ||
      sheet.right > innerWidth
    )
      errors.push('offscreen')
    for (const [id, r] of [
      ['chat', chat],
      ['overview', overview],
        ['controls', rect('.vitals')],
        ['safety', rect('#safety-button')],
    ])
      if (overlap(sheet, r)) errors.push(id)
    for (const el of document.querySelectorAll(
      '#incident .complete .op-act, #incident .complete .op-personal, #incident .complete .debrief-result',
    )) {
      const r = el.getBoundingClientRect()
      if (el.scrollWidth > el.clientWidth + 1) errors.push('clipped ' + el.className)
      if (
        el.matches('button') &&
        !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      )
        errors.push('unreachable ' + el.dataset.opAction)
    }
    return errors
  })
const observe = async (p) =>
  p.evaluate(() => {
    window.recoveryMessages = []
    window.recoveryCards = []
    const notice = /^(行动完成|行动结算|增援加酬|行动失败) · /
    window.testOnSnapshot = (m) => {
      if (m.type === 'notice' && notice.test(m.text)) recoveryMessages.push(m.text)
    }
    new MutationObserver((records) => {
      for (const r of records)
        for (const el of r.addedNodes)
          if (notice.test(el.textContent)) recoveryCards.push(el.textContent)
    }).observe(document.querySelector('#toasts'), { childList: true, subtree: true })
  })
await game(
  async (pilot, errors) => {
    const a = await pilot(1728, 1012, 0),
      b = await pilot(1366, 768, 1)
    const { p, click, wait, snapshot } = a
    try {
      for (const buddy of [a, b]) {
        await buddy.wait(() => document.querySelector('#incident .op-pins'))
        await observe(buddy.p)
      }
      const start = await p.evaluate(() => messages.self.credits)
      const desk = (id) => '#incident .op-pins [data-op-target="' + id + '"]:not(.op-cycle)'
      for (const role of ['medic', 'node', 'node', 'core']) {
        const id = await p.evaluate(
          (role) => messages.scene.rift?.objective?.marks?.find((m) => m.role === role)?.id,
          role,
        )
        assert(id, role)
        await click(desk(id))
        if (role === 'core' && !compact) {
          await p.keyboard.press('v')
          await p.waitForTimeout(780)
        }
        await click('#incident .op-quick [data-op-target="' + id + '"][data-op-action=attack]:enabled')
        await wait((id) => !messages.scene.rift?.objective?.marks?.some((m) => m.id === id), id, 50000)
      }
      await wait(() => document.querySelector('#incident .complete'))
      await p.mouse.move(550, 215)
      await p.waitForTimeout(320)
      await snapshot('discharge')
      await wait(
        () =>
          messages.operationStatus?.settled &&
          document.querySelector('#incident .op-personal[data-record=paid]'),
      )
      await b.wait(
        () =>
          messages.operationStatus?.settled &&
          document.querySelector('#incident .op-personal[data-record=absent]'),
      )
      await p.waitForTimeout(850)
      const r = await p.evaluate(() => messages.operationStatus.receipt)
      const read = await p.locator('#incident .complete').innerText()
      assert(r.income > 0 && r.lp > 0 && r.points > 0)
      assert.equal(await p.evaluate(() => messages.self.credits), start + r.income)
      assert(read.includes(r.income.toLocaleString('en-US') + ' CR'))
      assert(read.includes('+' + r.lp + ' LP'))
      assert(read.includes('贡献 ' + r.points.toLocaleString('en-US')))
      assert(!/\bCR\b|\bLP\b/.test(await b.p.locator('#incident .op-personal').innerText()))
      assert.match(await b.p.locator('#incident .op-personal').innerText(), /未参与本次结算/)
      await snapshot('reward')
      await b.snapshot('bystander')
      for (const buddy of [a, b]) {
        const { msg, shown } = await buddy.p.evaluate(() => ({
          msg: recoveryMessages,
          shown: recoveryCards,
        }))
        assert(msg.length >= (buddy === a ? 2 : 1))
        assert.deepEqual(shown, [])
        await buddy.click('#radio [data-channel=log]')
        const journal = await buddy.p.locator('#radio').innerText()
        for (const text of msg) assert(journal.includes(text), text)
        await buddy.click('#radio [data-channel=chat]')
        assert(!(await buddy.p.locator('#deep-card').isVisible()))
      }
      await click('#mission .op-dock')
      await wait(() => document.querySelector('#incident:not([data-rail]) .complete'))
      assert.deepEqual(await layout(p), [])
      await snapshot('bottom-receipt')
      await click('#mission .op-dock')
      await wait(() => document.querySelector('#incident[data-rail] .complete'))
      const sizes = [
        [1920, 1080],
        [1440, 900],
        [1280, 720],
        [1100, 680],
        [1090, 740],
        [980, 700],
        [900, 660],
        [1024, 575],
        [996, 515],
        [899, 493],
        [860, 660],
        [740, 500],
        [680, 382],
        [650, 430],
        [640, 360],
        [606, 320],
        [595, 420],
        [568, 320],
        [428, 926],
        [414, 736],
        [390, 844],
        [320, 614],
        [1728, 1012],
      ]
      const bad = []
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(235)
        const defects = await layout(p)
        if (defects.length) bad.push({ width, height, defects })
        if ([568, 1090, 1280, 390].includes(width) || defects.length) await snapshot('report-' + width)
      }
      assert.deepEqual(bad, [])
      await click('#incident [data-op-action=mark]')
      await wait(() =>
        document.querySelector('#incident [data-op-action=mark]')?.innerText.includes('打开航标'),
      )
      await click('#incident [data-op-action=salvage]')
      await wait(() => document.querySelector('.ct-salvage'))
      assert.deepEqual(errors, [])
      console.log(
        'PASS pilot, spectator, two account states, both log entries, marker, salvage, layouts',
        sizes.length,
      )
    } catch (e) {
      await snapshot('rail-failure')
      console.error(
        await p.evaluate(() => [
          document.querySelector('#incident')?.innerText,
          window.recoveryMessages,
          window.recoveryCards,
        ]),
      )
      console.error(await b.p.locator('#incident').innerText())
      throw e
    }
  },
  {
    ...field,
    states: [...field.states, partner],
    pilotNames: ['临潮', '折光'],
    gpu: !compact,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
