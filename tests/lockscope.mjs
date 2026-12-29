// Real clicks on live operation targets, with the player's two independent
// fitted groups. Keep the wire log limited to combat opcodes and slot numbers.
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

const scene = await chartworld('operation-3')
const quiet = process.argv.includes('--reduced')
await game(async (pilot, errors) => {
  const { p, click, wait, snapshot } = await pilot(1460, 900, 0)
  const mouse = p.mouse, key = p.keyboard
  const bar = p.locator('#locks')
  const channels = (n) => wait(n => document.querySelectorAll('#locks [data-contact]').length === n, n)
  const pin = id => p.locator('#incident .op-pins button:not(.op-cycle)[data-op-target="' + id + '"]')
  const node = id => p.locator('#locks [data-contact="' + id + '"]')
  const select = id => wait(id => document.querySelector('#incident .op-who')?.dataset.opTarget === id, id)
  const settle = async () => p.waitForFunction(n => messages.scene.frame > n + 1, await p.evaluate(() => messages.scene.frame),
    { timeout: 5000 }).catch(() => { throw Error('no new scene') })
  const commands = () => p.evaluate(() => window.orders.map(x => x[0]))
  const run = (slot, id) => wait(([slot,id]) => (messages.self.sensors.runs?.[slot] || '') === id, [slot,id])
  try {
    await wait(() => document.querySelector('#incident .op-pins button.is-active'))
    if (quiet) await click('#incident [data-op-camera="duel"]')
    const [one, two] = await p.evaluate(() => messages.scene.rift.objective.marks.filter(m => m.role === 'node').map(m => m.id).sort())
    assert(one && two)
    // The training cruiser leaves port with three mounts in one group.
    await p.locator('#modules [data-flight="0"]').click({button:'right'})
    await click('.fc-menu [data-circuit="split"]')
    await wait(() => messages.brief.stats.equipment.group === 1)
    await pin(one).click()
    await select(one)
    await p.evaluate(() => {
      const original = WebSocket.prototype.send
      window.orders = []
      WebSocket.prototype.send = function(data) {
        const {op, slot} = JSON.parse(data)
        if (['lock','unlock','attack','cycle','cease','approach','orbit'].includes(op)) orders.push([op, slot])
        return original.call(this, data)
      }
    })
    await key.press('Control')
    await channels(1)
    await pin(one).click({modifiers:['Control']})
    await pin(two).click({modifiers:['Control','Shift']})
    await pin(two).click({modifiers:['Meta']})
    await channels(2)
    assert.deepEqual(await commands(), ['lock','lock'])
    await select(one)
    const seat = i => node(i).locator('.subject')
    await seat(two).click()
    await select(two)
    await key.press('Shift+Control')
    await channels(1)
    await key.press('Control+Shift')
    await channels(1)
    assert.deepEqual(await commands(), ['lock','lock','unlock'])
    await pin(two).click({button:'right'})
    await click('#context [data-context=lock]')
    await channels(2)
    const other = await p.locator('#incident .op-pins .op-act:not(.op-cycle)').evaluateAll((nodes, ids) =>
      nodes.map(b => b.dataset.opTarget).find(id => !ids.includes(id)), [one,two])
    assert(other)
    const third = pin(other)
    await third.click({modifiers:['Control']})
    await channels(3)
    await third.click({modifiers:['Control','Shift']})
    await channels(2)
    await p.locator('#rows [data-select="' + other + '"]').click({modifiers:['Control']})
    await channels(3)
    await select(two)
    assert.deepEqual(await commands(), ['lock','lock','unlock','lock','lock','unlock','lock'])
    const chord = async (button, release) => {
      const {x,y,width,height} = await button.boundingBox()
      await mouse.move(x + width/2,y + height/2)
      await key.down('Control')
      if (release) await key.down('Shift')
      await mouse.down()
      if (release) await key.up('Shift')
      await key.up('Control')
      await mouse.up()
    }
    await chord(third,true)
    await channels(2)
    await chord(third,false)
    await channels(3)
    await select(two)
    assert.deepEqual((await commands()).slice(7), ['unlock','lock'])
    await key.press('Shift+1')
    await select(one)
    await key.press('F1')
    await run(0,one)
    await key.press('Shift+2')
    await select(two)
    await key.press('F2')
    await run(1,two)
    await wait(() => document.querySelectorAll('#locks [data-stop-group][data-state=pending]').length === 2)
    assert.equal(await node(one).locator('.sight-layer.available').count(), 0)
    assert.equal(await node(one).locator('[data-stop-group]').textContent(), 'F1')
    assert.equal(await node(two).locator('[data-stop-group]').textContent(), 'F2')
    assert.equal(await bar.locator('.chosen').getAttribute('data-contact'), two)
    await wait(() => document.querySelector('#incident .op-quick [data-op-action="attack"]')?.textContent==='主组转火')
    await snapshot('pair')
    await node(one).locator('[data-stop-group]').click()
    await run(0,'')
    await run(1,two)
    await select(two)
    await channels(3)
    assert.deepEqual(await p.evaluate(() => orders.at(-1)),['cease',1])
    await seat(one).click()
    const prior = (await commands()).length
    await key.down('F1')
    await key.down('F1')
    await key.up('F1')
    await run(0,one)
    await settle()
    await run(0,one)
    assert.deepEqual((await commands()).slice(prior), ['cycle'])
    const handle = p.locator('#locks .sight-handle:visible')
    // Once the gun controls wrap below a target the stop button and
    // warning strip need that space too. Keep the long overview uninvolved.
    const clearance = async () => bar.evaluate((box) => {
      const banner = document.querySelector('#banner')
      const notices = document.querySelector('#toasts')
      const height = box.offsetHeight - box.querySelector('.subject').offsetHeight
      const extra = (node) => getComputedStyle(node).getPropertyValue('--sight-extra')
      const top = parseFloat(getComputedStyle(box).getPropertyValue('--sight-clearance'))
      return {
        height, top,
        updated: [box, banner, notices].every(node => parseFloat(extra(node)) === height),
        global: ['--sight-x', '--sight-y', '--sight-extra'].some(key => document.body.style.getPropertyValue(key)),
      }
    })
    const active = await clearance()
    assert(active.height > 0 && active.updated && !active.global)
    const anchor = await bar.boundingBox()
    const drag = async (x,y) => {
      const pos = await handle.boundingBox()
      await mouse.move(pos.x + 8,pos.y + 10)
      await mouse.down()
      await mouse.move(pos.x + 8 + x,pos.y + 10 + y,{steps:5})
      await mouse.up()
    }
    await drag(-155,84)
    const moved = await bar.boundingBox()
    assert(Math.abs(moved.x - anchor.x + 155) < 2 && Math.abs(moved.y - anchor.y - 84) < 2)
    assert.deepEqual(await clearance(), active)
    const summary = await p.locator('#banner').evaluate((el) => [
      parseFloat(getComputedStyle(el).getPropertyValue('--sight-x')),
      parseFloat(getComputedStyle(el).getPropertyValue('--sight-y')),
    ])
    assert.deepEqual(summary, [155, 84])
    await snapshot('move')
    await handle.dblclick()
    await wait(x => Math.abs(document.querySelector('#locks').getBoundingClientRect().x - x) < 2, anchor.x)
    assert.equal(await bar.locator('[data-acquiring] .sight-hit:not([hidden])').count(), 0)
    await wait(() => document.querySelectorAll('#locks [data-locked] [data-stop-group]').length === 2,null,30000)
    await wait(() => document.querySelector('#locks [data-locked] .sight-hit[data-hit=loss]:not([hidden])'),null,14000)
    const checked = await p.evaluate(() => [...document.querySelectorAll('#locks [data-locked] .sight-hit:not([hidden])')].map(hit => {
      const id = hit.closest('[data-contact]').dataset.contact
      const row = messages.battle.rows.findLast(x => x.peer === id && x.way === 1)
      return [hit.textContent,row?.hp.reduce((a,b)=>a+b,0)]
    }))
    assert(checked.some(([label,hp]) => label === '−' + hp))
    await snapshot('impact')
    await seat(two).click()
    await select(two)
    await node(one).locator('[data-stop-group]').click()
    await run(0,'')
    await run(1,two)
    await node(two).locator('[data-stop-group]').click()
    await run(1,'')
    await channels(3)
    await wait(() => !document.querySelector('#banner [data-act=cease]'))
    await wait(() => document.querySelector('#locks').style.getPropertyValue('--sight-extra') === '0px')
    const idle = await clearance()
    assert(idle.updated && !idle.global && idle.height === 0)
    assert.equal(active.top - idle.top, active.height)
    await click('#incident .op-quick [data-op-action=release]')
    await channels(2)
    await wait(() => document.querySelector('#underfire:not([hidden]) button[data-select]'))
    const source = await p.locator('#underfire button').first().getAttribute('data-select')
    const incoming = p.locator('#underfire [data-select="' + source + '"]')
    const previous = (await commands()).length
    await incoming.click()
    await select(source)
    assert.equal((await commands()).length,previous)
    const count = await node(source).count()
    await incoming.click({modifiers:['Control']})
    await channels(count ? 2 : 3)
    assert.equal(await node(source).count(),1)
    await incoming.click({modifiers:['Control','Shift']})
    await channels(count ? 1 : 2)
    assert.equal(await node(source).count(),0)
    assert.equal((await commands()).at(-1),'unlock')
    await snapshot('return')
    assert.deepEqual(errors,[])
    console.log('PASS tap, chords, context, independent F1/F2, cancellation, positioning, damage and release', quiet)
  } catch (err) {
    await snapshot('error')
    console.error(await p.evaluate(() => [window.orders,document.querySelector('#locks').innerText,
      document.querySelector('#incident .op-quick')?.innerText,document.querySelector('#toasts')?.innerText]))
    throw err
  }
}, {...scene, pilotNames:['临潮'],gpu:true,serverBinary:process.env.SW_SYSTEM_SERVER,
  prepare:quiet ? p => p.emulateMedia({reducedMotion:'reduce'}) : undefined})
