import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

const dir = await mkdtemp(join(tmpdir(), 'starwake-charter-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'charter']))
  const home = data.stops[0]
  await game(async (pilot) => {
    const { p, wait, shortcut, stable, peek, hit, pick, quote, sign, trade, qFor } =
      await charter(pilot, 0, 1512, 944)
    const page = async () => (await peek()).pages.planet
    const title = async () => (await page()).district.title
    const resize = async (width, height, label) => {
      await p.setViewportSize({width,height})
      await p.waitForTimeout(380)
      await stable(label)
    }
    await shortcut('planet','p')
    await pick('chooseBody',home.planet)
    await wait((n)=>messages.workshop?.pages.planet?.planet===n, home.planet)
    assert.equal((await page()).colony.routes.length,3)
    const baseline = (await page()).colony.pins.map(x=>x.id)
    await hit('landTab','所有权')
    assert.equal(await p.locator('.ct-claim-step[data-passed=true]').count(),3)
    assert.ok(!(await title()).owner)
    await stable('claim')
    await resize(390,844,'claim-390')
    await resize(844,390,'claim-844')
    await resize(1512,944,'claim-wide')
    const terms = await quote('planetClaim')
    assert.match(terms.warning,/1 处个人殖民地/)
    assert.match(terms.warning,/舰船仍归原主/)
    await stable('manifest')
    await sign('planetClaim')
    await wait(()=>messages.workshop.pages.planet.district.title.manager)
    assert.ok(!(await page()).colony && !(await page()).lands?.length)
    assert.equal((await title()).estates.length,1)
    assert.equal((await title()).owner,(await page()).district.corp)
    assert.equal(await qFor('planetClaim').count(),0)
    await stable('registered')
    await hit('estatePick','园区')
    await wait(()=>messages.workshop.pages.planet.estate>0)
    const estate=(await page()).estate
    assert.deepEqual((await page()).colony.pins.map(x=>x.id),baseline)
    await stable('working-estate')
    await trade('piUpgrade')
    assert.equal((await page()).estate,estate)
    assert.equal((await page()).colony.level,1)
    await hit('landTab','物流')
    await stable('estate-links')
    await hit('estatePick','返回个人设施')
    await wait(()=>!messages.workshop.pages.planet.estate&&!messages.workshop.pages.planet.colony)
    await hit('landTab','所有权')
    await trade('planetPolicy','本军团')
    assert.equal((await title()).port || 0,0)
    await trade('planetPolicy','公开')
    assert.equal((await title()).build,2)
    assert.equal((await title()).port || 0,0)
    await stable('restrict')
    await resize(390,844,'permit-390')
    await resize(844,390,'permit-844')
    await resize(1512,944,'permit-wide')
    await hit('landTab','登陆站')
    await stable('titled-station')
    console.log('PASS signed claim, independent scopes and transferred personal industry', estate)
  }, { ...data, serverBinary })
} finally {
  await rm(dir,{recursive:true,force:true})
}
