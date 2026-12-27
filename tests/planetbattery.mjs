import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

// Two separate clients. Only the local exercise supplies the suspect tag.
// Both the real commissioning clock and the weapons interlock run in full.
const dir = await mkdtemp(join(tmpdir(), 'starwake-picket-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal','picket']))
  const home = data.stops[0]
  await game(async (pilot) => {
    const { p, wait, shortcut, stable, peek, hit, pick, qFor, trade } = await charter(pilot,0,1512,944)
    const ring = async () => (await peek()).pages.planet.district.ring
    const resize = async (width,height,label) => {
      await p.setViewportSize({width,height})
      await p.waitForTimeout(340)
      await stable(label)
    }
    await shortcut('planet','p')
    await pick('chooseBody',home.planet)
    await wait(n=>messages.workshop?.pages.planet?.planet===n,home.planet)
    await hit('landTab','近轨防御')
    await stable('orbital-screen')
    assert.ok((await ring()).link && !(await ring()).blockade)
    await p.locator('.ct-ring-slots button').nth(2).click()
    await wait(()=>document.querySelector('.ct-ring-card')?.innerText.includes('C 轨位'))
    await p.locator('.ct-ring-slots button').first().click()
    await trade('ringDeploy')
    const site = (await ring()).sites[0]
    assert.equal(site.status,'施工')
    assert.equal((await ring()).sites[1],null)
    await resize(390,844,'post-390')
    await resize(844,390,'post-844')
    await resize(1512,944,'post-building')

    const guest = await pilot(1512,944,1)
    const id = 'aegis-'+site.id
    await guest.wait(k=>messages.scene?.entities.some(e=>e.id===k && e.kind==='habitat' && e.machinery==='building'),id)
    const view = async () => {
      await guest.p.locator('#rows [data-select="'+id+'"]').first().click({timeout:8500})
      await guest.p.keyboard.press('v')
      await guest.wait(k=>document.querySelector('#world').dataset.casting===String(k), (await ring()).rack)
      await guest.p.mouse.move(680,388)
      await guest.p.waitForTimeout(1490)
    }
    await view()
    await guest.snapshot('under-construction')
    await p.bringToFront()
    await wait(()=>!!document.querySelector('.ct-ring-card .ct-ring-orders'),null,60000)
    assert.ok(await qFor('ringOrder').filter({hasText:'执法'}).isDisabled())
    await trade('ringLoad')
    const loaded = (await ring()).sites[0].ammo
    assert.equal(loaded,(await ring()).limit)
    assert.ok(await qFor('ringOrder').filter({hasText:'封锁'}).isDisabled())
    await resize(390,844,'loaded-390')
    await resize(844,390,'loaded-844')
    await resize(1512,944,'loaded')
    await guest.p.bringToFront()
    await guest.wait(k=>messages.scene?.entities.some(e=>e.id===k && e.machinery==='standby'),id)
    await guest.p.keyboard.press('Control+F9')
    await guest.wait(()=>document.body.classList.contains('clean-view'))
    await guest.p.waitForTimeout(450)
    await guest.snapshot('satellite')
    await guest.p.keyboard.press('Control+F9')
    await guest.click('#planet-call')
    await guest.click('#planet-desk [data-globe=descent]')
    await guest.wait(()=>document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart?.ports)
    await guest.click('.da-prep [data-fix="2"]')
    await guest.click('#sw-landing [data-air=launch]:enabled')
    await guest.wait(()=>messages.self.descent?.phase==='air',null,50000)
    await guest.p.keyboard.press('f')
    await guest.wait(()=>messages.self.descent?.phase==='ground')
    assert.equal(await guest.p.evaluate(()=>messages.self.descent.surface.site),-1)
    await guest.p.keyboard.press('0')
    await guest.p.keyboard.press('u')
    await guest.wait(()=>document.querySelector('#sw-landing.da-hidden'))
    await p.bringToFront()
    await trade('ringOrder','执法')
    await stable('armed')
    await guest.p.bringToFront()
    await guest.wait(()=>messages.self.descent?.alert?.left > 0 && document.querySelector('.da-lock:not([hidden])'))
    const countdown=await guest.p.evaluate(()=>messages.self.descent.alert)
    assert.equal(countdown.site,0)
    assert.ok(countdown.left<=(await ring()).warning)
    await guest.snapshot('warning')
    await guest.p.keyboard.press('u')
    await guest.p.keyboard.press('l')
    await guest.wait(()=>document.querySelector('.da-overlay:not([hidden])'))
    await guest.snapshot('warning-map')
    await guest.click('.da-lock [data-air=evac]')
    await guest.wait(()=>!messages.self.descent&&!document.querySelector('#sw-landing[open]'))
    assert.equal(await guest.p.evaluate(()=>messages.self.class),5)
    await guest.wait(()=>messages.self.picket?.left > 0 && document.querySelector('#deep-card.hazard [data-act=dock]'))
    await guest.snapshot('mother-ship')
    // Deliberately remain on grid. The physical rounds must strike the
    // ship. The replacement pod is protected and is free to leave.
    await guest.wait(()=>messages.self.class > 5 && !messages.self.picket,null,82000)
    await guest.snapshot('escape')
    await p.bringToFront()
    // Wait for a server ledger published after the loss. A background
    // workshop can still show its penultimate sample when it regains focus.
    const until = Math.floor(Date.now()/1000)
    await wait(n=>messages.workshop.time > n,until,15000)
    const left=(await ring()).sites[0].ammo
    assert.ok(left < loaded && left > 0)
    await wait(n=>messages.workshop.time >= n,until+7,16000)
    assert.equal((await ring()).sites[0].ammo,left)
    await trade('ringOrder','待机')
    assert.ok(await qFor('ringReturn').isDisabled())
    await stable('cooling')
    console.log('PASS orbital defense, command, wilderness, warning, evacuation and loss',loaded-left,'rounds')
  }, {...data,serverBinary})
} finally {
  await rm(dir,{recursive:true,force:true})
}
