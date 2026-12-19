// Chrome-only, live WebSocket sessions, isolated test saves. The target has
// genuine shield, armour and frame damage before the first snapshot.
import assert from 'node:assert/strict'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const small = process.argv.includes('--small')
const triage = process.argv.includes('--triage')
const name = (small ? 'compact' : 'watch') + (triage ? '-triage' : '')
const seed = await chartworld('ship-system/aid')
seed.pilotNames = ['晨运十七', '星野弥光', '深海机动防御小队的旗舰驾驶员']
const [med, casualty, scout] = seed.pilotIds
const title = '南十字'
const row = (id) => '#aidwatch [data-wingman="' + id + '"]'
const ownAction = (k) => '#aidwatch [data-aw="' + k + '"]'
const request = (k) => '#aidwatch [data-call="' + k + '"]'
const mounted = (i) => '#aidwatch [data-socket="' + i + '"]'
const wait = async (x, q) => x.p.locator(q).first().waitFor({ state: 'visible', timeout: 11000 })
const body = (x) =>
  x.read(() => ({
    mounted: document.querySelector('#aidwatch .aw-rack')?.innerText,
    aid: document.querySelector('#aidwatch')?.innerText,
    dialog: document.querySelector('#dialog[open]')?.innerText.slice(0, 185),
    notice: messages.notice?.text,
    issue: messages.error?.text,
    flash: messages.aidCall,
    vitals: messages.fleetVitals,
  }))
async function enter(x, n) {
  await x.p.keyboard.press('f')
  await x.p.fill('#fleetName', title)
  await x.p.locator('#fleetName').press('Enter')
  await x.wait((k) => messages.fleet?.members.length >= k, n)
  await wait(x, '#content [data-do=aidWatch]')
  if (n === 1) await x.click('#content [data-do=aidWatch]')
  else {
    await x.close()
    if (n === 2 && !small) await x.click('#open-aid')
    else await x.p.keyboard.press('Shift+j')
  }
  await wait(x, '#aidwatch')
}
async function photograph(x, label) {
  await x.p.mouse.move(2, 70)
  await x.p.waitForTimeout(300)
  const result = await x.read(() => {
    const box = document.getElementById('aidwatch')
    const screens = [
      '#radio .tabs',
      '#aidwatch',
      '.aw-main',
      '.aw-tabs',
      '.aw-rack',
      '.aw-call',
      '.aw-stream',
      '.aw-signal',
    ]
    const nodes = [...document.querySelectorAll(screens.join(','))]
    const issues = nodes
      .filter((q) => q.offsetWidth && q.scrollWidth > q.clientWidth + 2)
      .map((q) => [q.className, q.scrollWidth, q.clientWidth])
    const outer = box.getBoundingClientRect()
    const test = (q) => {
      const b = q.getBoundingClientRect()
      return (
        b.width &&
        b.height &&
        b.top < outer.bottom &&
        b.bottom > outer.top &&
        b.left < outer.right &&
        b.right > outer.left
      )
    }
    for (const el of document.querySelectorAll('body > #toasts>div'))
      if (test(el)) issues.push(['notice', el.innerText])
    if (outer.left < 0 || outer.top < 0 || outer.right > innerWidth + 1 || outer.bottom > innerHeight + 1)
      issues.push(['window', outer.toJSON()])
    return issues
  })
  await x.snapshot('aid-' + name + '-' + label)
  if (!label.startsWith('issue-')) assert.deepEqual(result, [], label)
}
await game(
  async (pilot, errors) => {
    const [a, b, c] = await Promise.all([
      charter(pilot, 0, small ? 390 : 1616, small ? 844 : 1000),
      charter(pilot, 1, small ? 372 : 1366, small ? 790 : 832),
      charter(pilot, 2, small ? 430 : 1440, small ? 900 : 900),
    ])
    try {
      for (const face of [a, b, c]) {
        face.p.on('console', (entry) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(entry.text())) errors.push(entry.text())
        })
        await face.read(() => {
          window.servicePulses = []
          const canvas = document.getElementById('world')
          const observer = new MutationObserver(() => {
            if (canvas.dataset.service) window.servicePulses.push(canvas.dataset.service)
          })
          observer.observe(canvas, { attributes: true, attributeFilter: ['data-service'] })
        })
      }
      await enter(a, 1)
      await enter(b, 2)
      await enter(c, 3)
      await wait(a, row(casualty) + ' .aw-hp')
      await wait(a, mounted(4))
      await photograph(a, 'monitor')
      await photograph(b, 'requester')
      const pin = row(casualty) + ' [data-aw=star]'
      await a.click(pin)
      await a.click(ownAction('priority'))
      assert.equal(await a.p.isVisible(row(scout)), false)
      assert.equal(await a.p.isVisible(row(casualty)), true)
      await a.click(ownAction('fold'))
      assert.equal(await a.p.isVisible(mounted(1)), false)
      await a.p.keyboard.press('Shift+j')
      await wait(a, mounted(1))
      assert.equal(await a.p.locator(pin).getAttribute('aria-pressed'), 'true')
      await a.click(ownAction('priority'))
      await a.click(pin)
      await wait(a, row(scout))
      await c.click(ownAction('hide'))
      assert.equal(await c.p.isVisible('#aidwatch'), false)
      await c.p.keyboard.press('Shift+j')
      await wait(c, row(casualty))
      await a.p.locator(mounted(2)).click({ button: 'right' })
      await wait(a, '#dialog[open]')
      assert.equal(await a.read(() => !!messages.self.systems?.runs?.length), false)
      await a.close()
      if (triage) {
        await a.click(mounted(0))
        const fire = a.cmd('fire').filter({ hasText: '启动一轮' }).first()
        await fire.click()
        await a.click('#dialog [data-do=yes]')
        await a.wait(() => messages.self.systems?.runs?.some((r) => r.id === 7621 && r.left && !r.cold))
        await a.close()
        await b.wait((id) => messages.scene.fields?.some((f) => f.kind === 'triage' && f.ship === id), med)
        await b.wait((id) => messages.fleetVitals.ships.some((r) => r.id === id && r.closed), med)
        await a.click(request('shield'))
        await a.wait(() => messages.error?.text.includes('无法接收远程支援'))
        await photograph(b, 'triage')
      }
      await b.click(request('armor'))
      await wait(a, row(casualty) + ' [data-aw=answer]')
      await a.click(row(casualty) + ' [data-aw=answer]')
      await b.wait(() => messages.aidCall?.crew?.length === 1)
      await photograph(b, 'answered')
      assert.equal(await a.read(() => !!messages.self.sensors?.tracks?.some((t) => t.id)), false)
      const focus = a.p.locator(row(casualty) + ' .aw-pilot')
      await focus.click()
      if (small) await a.click(row(casualty) + ' [data-aw=lock]')
      else await focus.click({ modifiers: ['Meta'] })
      await a.wait(
        (id) =>
          messages.self.sensors?.tracks?.some(
            (t) => t.id === id && (t.left > 0 || !!messages.self.systems?.runs?.length),
          ),
        casualty,
      )
      await photograph(a, 'locking')
      await a.wait(
        (id) =>
          messages.systemReadings?.target === id &&
          messages.systemReadings?.locked &&
          messages.systemReadings?.slots.some((u) => u.slot === 2 && u.service?.applied > 0),
        casualty,
        32000,
      )
      await a.wait(() => document.querySelector('.aw-caption').innerText.includes('周期末'))
      await photograph(a, 'lock')
      if (!small) {
        await focus.click({ modifiers: ['Meta'] })
        await focus.click({ modifiers: ['Control'] })
        await a.p.waitForTimeout(460)
        assert(
          await a.p.evaluate(
            (id) => messages.self.sensors.tracks.some((t) => t.id === id && !t.left),
            casualty,
          ),
          'repeat shortcut lost the lock',
        )
        assert.equal(await a.read(() => !!messages.self.systems?.runs?.some((r) => r.slot === 2)), false)
      }
      const before = await b.read(() => messages.self.hull)
      await a.click(mounted(2))
      await a.wait(() => messages.self.systems?.runs?.some((r) => r.slot === 2))
      await photograph(a, 'repair')
      assert.equal(await b.read(() => messages.self.hull), before)
      await b.wait((h) => messages.self.hull > h, before, 35000)
      const optics = triage ? '/optics' : '/surface'
      const seen = (type) =>
        Promise.all(
          [a, b, c].map((x) => x.wait((kind) => window.servicePulses.includes(kind), type + optics, 2600)),
        )
      await seen('armor')
      await photograph(c, 'observer')
      await b.click(ownAction('clear'))
      await a.wait(() => messages.aidCall?.end === 'clear')
      if (triage) {
        for (const [kind, slot] of [
          ['power', 4],
          ['shield', 1],
          ['hull', 3],
        ]) {
          await b.click(request(kind))
          await a.wait((type) => messages.aidCall?.kind === type && !messages.aidCall.end, kind)
          await a.wait(
            (index) =>
              messages.systemReadings?.slots?.some((q) => q.slot === index && q.service?.applied > 0),
            slot,
          )
          await a.wait((type) => {
            const button = document.querySelector('.aw-rack button.matching')
            return button?.dataset.kind === type && /预计 \+[1-9]/.test(button.title)
          }, kind)
          const sample = () =>
            b.read(() => [messages.self.energy, messages.self.shield, messages.self.breach || 0])
          const prior = await sample()
          await a.click(mounted(slot))
          await a.wait((index) => messages.self.systems?.runs?.some((r) => r.slot === index), slot)
          await photograph(a, 'run-' + kind)
          if (kind === 'power') await b.wait((n) => messages.self.energy > n + 1, prior[0], 2400)
          if (kind === 'shield') await b.wait((n) => messages.self.shield > n + 10, prior[1], 1600)
          if (kind === 'hull') {
            assert.equal((await sample())[2], prior[2])
            await b.wait((n) => (messages.self.breach || 0) < n, prior[2], 23000)
          }
          await seen(kind)
          console.log(kind, prior, await sample())
          await b.click(ownAction('clear'))
          await a.wait(() => messages.aidCall?.end === 'clear')
        }
      }
      await a.click(ownAction('history'))
      await photograph(a, 'history')
      await a.click(ownAction('prune'))
      await a.wait(() => !document.querySelector('.aw-events .aw-event'))
      await a.click(ownAction('roster'))
      await wait(a, row(casualty))
      console.log('pulses', await Promise.all([a, b, c].map((x) => x.read(() => window.servicePulses))))
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log('Chrome errors', errors.slice(0, 3))
      for (const [i, x] of [a, b, c].entries()) {
        console.log(i, await body(x))
        await photograph(x, 'issue-' + i)
      }
      throw e
    }
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER },
)
console.log('passed', name)
