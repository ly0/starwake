// Real combat orders and pointer releases. Only observe the socket, never
// generate server events or drive a combat handler from inside the client.
import assert from 'node:assert/strict'
import { measureGroups } from './rosegrid.mjs'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const crew = process.argv.includes('--crew'),
  flat = process.argv.includes('--flat')
const relay = process.argv.includes('--relay')
const field = await chartworld(relay ? 'operation-14' : 'operation-3')
const partner = structuredClone(field.states[0])
partner.X += 2.4
const requests = new Map()
const prepare = (p) => {
  const sent = []
  requests.set(p, sent)
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target, slot } = JSON.parse(payload)
      if (
        [
          'lock',
          'unlock',
          'attack',
          'cycle',
          'cease',
          'stop',
          'approach',
          'orbit',
          'hold',
          'activate',
        ].includes(op)
      )
        sent.push([op, target, slot])
    }),
  )
}
await game(
  async (pilot, errors) => {
    const a = await pilot(flat ? 1296 : 1760, flat ? 744 : 1020, 0)
    const b = crew ? await pilot(1350, 790, 1) : null
    const { p, wait, click, snapshot } = a
    p.setDefaultTimeout(5100)
    const sent = requests.get(p)
    const row = (id, who = p) => who.locator('#rows [data-select="' + id + '"]').first()
    const dial = p.locator('#helm-rose')
    const button = (name) => dial.locator('[data-op="' + name + '"]')
    const channel = (id) => p.locator('#locks [data-contact="' + id + '"]')
    const key = (code) => p.keyboard.press(code)
    const ready = () => dial.waitFor({ state: 'visible' })
    const closed = () => dial.waitFor({ state: 'hidden' })
    async function show(id) {
      await row(id).click()
      await key('Backquote')
      await ready()
      assert.equal(await dial.getAttribute('data-target'), id)
    }
    async function hold(el) {
      const r = await el.boundingBox()
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
      assert(
        await el.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const bar = el.parentElement.querySelector('.sight-orders')
          return (
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) &&
            bar.getBoundingClientRect().top >= r.bottom
          )
        }),
      )
      await p.mouse.down()
      await ready()
    }
    const run = (i, id) =>
      wait(([i, id]) => (messages.self.sensors?.runs?.[i] || '') === id, [i, id], 5200)
    const marks = () => p.evaluate(() => messages.scene.rift.objective.marks)
    const selected = (id) =>
      wait((id) => document.querySelector('#rows .row.active')?.dataset.select === id, id)
    try {
      if (flat) await p.emulateMedia({ reducedMotion: 'reduce' })
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      const list = await marks()
      const core = list.find((m) => m.role === 'core').id
      const nodes = list.filter((m) => m.role === (relay ? 'relay' : 'node')).map((m) => m.id)
      const [one, two] = nodes
      assert.equal(nodes.length, 2)
      await show(core)
      assert(await button('fieldStep').isVisible())
      await key('d')
      await snapshot('guard')
      if (relay) {
        assert.match(await button('fieldStep').textContent(), /发射器/)
        await key('Enter')
        await closed()
        const choice = await p.locator('#rows .row.active').getAttribute('data-select')
        assert(nodes.includes(choice))
        await show(choice)
        assert(await button('opWatch').isVisible())
        assert.equal(await button('fieldStart').count(), 0)
        assert.deepEqual(sent, [])
        console.log('PASS relay inspection, no attack or automatic hacking')
      } else if (crew) {
        // Press the prerequisite button while protected. Release it only
        // after a different pilot has made the boss vulnerable.
        await button('fieldStep').hover()
        await p.mouse.down()
        for (const id of nodes) {
          await row(id, b.p).click()
          await b.click('#commands [data-act=attack]:enabled')
          await wait((id) => !messages.scene.rift.objective.marks.some((m) => m.id === id), id, 24500)
        }
        await wait(
          (id) => messages.scene.rift.objective.marks.some((m) => m.id === id && m.act === 'attack'),
          core,
        )
        await p.mouse.up()
        await p.waitForTimeout(330)
        assert.deepEqual(sent, [])
        assert(!(await p.evaluate(() => messages.self.sensors?.fire)))
        await snapshot('late')
        if (await dial.isVisible()) await key('Escape')
        await show(core)
        assert(await button('fieldStart').isEnabled())
        await button('fieldStart').click()
        await run(0, core)
        assert.equal(sent.length, 1)
        console.log('PASS two pilots, stale protected action, deliberate re-open')
      } else {
        await key('Enter')
        await closed()
        await selected(one)
        assert.deepEqual(sent, [])
        await p.locator('#modules [data-flight="0"]').click({ button: 'right' })
        await click('.fc-menu [data-circuit=split]')
        await wait(() => messages.brief.stats.equipment.group === 1)
        await show(one)
        assert(await button('fieldStart').isVisible())
        await key('l')
        await key('Enter')
        await closed()
        await channel(one).waitFor()
        assert.deepEqual(
          sent.map((r) => r.slice(0, 2)),
          [['lock', one]],
        )
        await key('Backquote')
        await ready()
        await wait(() => document.querySelector('#helm-rose[data-sensor=acquiring]'))
        const center = dial.locator('.cr-center')
        assert.match(await center.innerText(), /[\d.]+ s/)
        assert.equal(await dial.locator('.cr-band:visible').count(), 0)
        await p.waitForFunction(() => document.querySelector('.cr-center img')?.naturalWidth > 0)
        assert.doesNotMatch(await center.innerText(), /true|false/)
        await wait(() => parseFloat(document.querySelector('.cr-sweep').style.strokeDasharray) > 28)
        await snapshot('scanning')
        await wait(() => document.querySelector('#helm-rose[data-sensor=locked]'))
        assert((await dial.locator('.cr-band:visible').count()) > 0)
        assert.equal(sent.length, 1)
        await snapshot('ready')
        await key('d')
        await snapshot('attack')
        await key('Enter')
        await closed()
        await run(0, one)
        if (flat) {
          await show(two)
          await key('d')
        } else {
          const r = await row(two).boundingBox()
          await p.mouse.move(r.x + r.width * 0.34, r.y + r.height / 2)
          await p.mouse.down()
          await ready()
          assert.equal(await dial.getAttribute('data-mode'), 'hold')
          const to = await button('fieldShift').boundingBox()
          await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 })
        }
        assert.equal(await dial.getAttribute('data-active'), 'fieldShift')
        await snapshot('retarget')
        if (flat) await key('Enter')
        else await p.mouse.up()
        await run(0, two)
        await channel(two).waitFor()
        await channel(one).locator('.subject').click()
        await key('F2')
        await run(1, one)
        // Pull the pinned wheel up from a live lock, then stop just the
        // primary group. The secondary must stay on the other contact.
        await hold(channel(two).locator('.subject'))
        assert.equal(await dial.getAttribute('data-target'), two)
        await p.mouse.up()
        assert.equal(await dial.getAttribute('data-mode'), 'click')
        assert.equal(sent.length, 4)
        await button('fieldCease').hover()
        await snapshot('cease')
        await button('fieldCease').click()
        await run(0, '')
        await run(1, one)
        assert.equal(await p.locator('#locks [data-contact]').count(), 2)
        await snapshot('split')
        console.log('Orders', sent)
        assert.deepEqual(
          sent.map((r) => r[0]),
          ['lock', 'attack', 'attack', 'cycle', 'cease'],
        )
        assert.deepEqual(
          sent.slice(1, 4).map((r) => r[1]),
          [one, two, one],
        )
        assert.equal(sent[3][2], 2)
        assert.deepEqual(sent[4], ['cease', two, 1])
        if (!flat) await measureGroups(p)
        console.log('PASS primary, switching, channel timer, single-group stop', !flat)
      }
      assert.deepEqual(errors, [])
    } catch (e) {
      console.error(
        'Failure',
        sent,
        await dial.innerText(),
        await p.evaluate(() => [
          messages.self?.sensors?.runs,
          document.querySelector('#toasts').innerText,
        ]),
      )
      await snapshot('failed')
      throw e
    }
  },
  {
    ...field,
    prepare,
    states: crew ? [...field.states, partner] : field.states,
    pilotNames: crew ? ['临潮', '折光'] : ['临潮'],
    gpu: !flat,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
