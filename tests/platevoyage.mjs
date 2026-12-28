// First file the short baseline by normal play. Replay the same
// observation using another gate, a custom drop and the helm tracker.
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const folder = process.env.SW_ALIDADE
const states = [{ Sector: 0 }]
const pilotIds = ['u00000000000005e4']
await game(
  async (pilot) => {
    const { p, wait, click, action, snapshot, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const panel = p.locator('.ps-office'),
      control = panel.locator('.ps-primary')
    const idle = async (n) =>
      wait(
        (w) => messages.self.action === 'idle' && (messages.scene.sector.orbit || 0) === w,
        n,
        25000,
      )
    const parked = async () => {
      await wait(()=>messages.self.action==='cross')
      const inboundMs=await p.evaluate(()=>messages.scene.owner.inbound.ticks*200)
      await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, inboundMs+28000)
    }
    const stow = async () =>
      wait(() => document.querySelector('.ps-office')?.dataset.record === 'archive')
    const read = async (index) => {
      await action('psRead')
      await wait(() => messages.self.action === 'parallax')
      await wait((i) => !!messages.brief.career.exposure?.[i], index)
    }
    const stage = async (mode) => {
      await click('.ps-mode button:nth-child(' + { map: 1, parallax: 2, discs: 3 }[mode] + ')')
      await wait((m) => document.querySelector('.ps-film canvas')?.dataset.rendered === m, mode)
    }
    const site = (way) => panel.locator('[data-facility=gate]').selectOption(String(way))
    const rest = (n) => p.waitForTimeout(folder ? n : Math.min(n, 210))
    const move = () => p.mouse.move(2, 3)
    const still = async (name, n = 1600) => {
      await move()
      await rest(n)
      if (await panel.isVisible())
        assert.doesNotMatch(await panel.innerText(), /NaN|undefined|Infinity/)
      if (!folder) await snapshot('arc-' + name)
    }
    const log = async (name) => {
      const s = await p.evaluate(() => ({
        action: messages.self.action,
        sector: messages.scene.sector.id,
        way: messages.scene.sector.orbit || 0,
        credits: messages.self.credits,
        exposure: messages.brief.career.exposure,
        history: messages.brief.career.plates,
      }))
      console.log(name, JSON.stringify(s))
      return s
    }
    const revisit = async () => {
      await click('#tracked [data-tab=parallax]')
      await panel.waitFor()
    }
    const helm = async () => {
      await action('psHelm')
      await panel.waitFor({ state: 'hidden' })
    }
    await key('Alt+t')
    await site(34)
    await read('a')
    await action('psFly')
    await idle(34)
    await read('b')
    await action('psDock')
    await parked()
    await action('psFile')
    await stow()
    assert.equal((await log('first award')).credits, 29700)
    await close()
    await move()
    await p.waitForTimeout(2510)
    let archived, gateRim
    const flight = async (mark) => {
      mark('岚港 · 已入库的 11.55 AU 短基线')
      await still('port', 1930)
      await key('Alt+t')
      await still('previous', 1750)
      await stage('parallax')
      await still('small', 2340)
      mark('改测长夜之冠门 · 比较两条视线的间隔')
      await site(35)
      await still('wide', 2780)
      assert.match(await control.innerText(), /离港/)
      assert.match(await panel.locator('.ps-pay').innerText(), /900 CR/)
      await stage('map')
      // Capturing stills takes less time than playing the voyage. Respect
      // the same berth handover clock as the normal departures panel.
      await wait(() => messages.self.docked && !messages.self.portClock?.hold)
      await action('psUndock')
      await idle(0)
      await still('base', 1660)
      await action('psRead')
      await wait(() => messages.self.action === 'parallax')
      await still('opening', 1290)
      await wait(() => messages.brief.career.exposure?.a)
      await move()
      await p.waitForTimeout(2480)
      await still('start', 1020)
      assert.match(await control.innerText(), /39\.71 AU/)
      mark('从首测点选择向外 39.71 AU 的进场落点')
      await action('psRange')
      await wait(() => document.querySelector('.fp-prediction')?.dataset.target === 'r16')
      await click('#approach-plan [data-km="20"]')
      await still('sky', 2270)
      await click('[data-sky-mode=detail]')
      await still('image', 2190)
      await click('#approach-plan [data-begin]')
      await move()
      await wait(() => messages.self.action === 'spool')
      mark('飞离曙光 III · 抵达长夜之冠门外 20 km')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.4)
      const glide=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
      await still('out', 70)
      await idle(35)
      await p.waitForTimeout(2300)
      await still('far', 2220)
      assert.deepEqual(
        await p.evaluate(() =>
          ['station', 'gate'].map(
            (k) => messages.scene.entities.filter((v) => v.kind === k).length,
          ),
        ),
        [0, 1],
      )
      const at = await log('arrived')
      assert.equal(at.sector, 0)
      assert.equal(at.way, 35)
      mark('深空复测 · 两次读数相差 144.811 角秒')
      await revisit()
      await still('receive', 1810)
      const check=await panel.locator('[data-point=B]').evaluate(el=>{
        const {entities,frame}=messages.scene
        const gap=window.testGap(entities.find(e=>e.id===messages.self.id),entities.find(e=>e.kind==='gate'))
        return {gap,frame,reading:el.innerText,speed:messages.self.speed,rim:entities.find(e=>e.kind==='gate').rimM/1000}
      })
      const coast=glide(check.frame)
      gateRim=check.rim
      assert.equal(check.speed,coast.speed)
      assert(Math.abs(check.gap+coast.km-20)<.011,JSON.stringify({check,coast}))
      assert(check.reading.includes(check.gap.toFixed(2)),JSON.stringify(check))
      await read('b')
      await move()
      await p.waitForTimeout(2350)
      await still('both', 1960)
      await stage('discs')
      await still('compare', 2550)
      await stage('parallax')
      await still('turn', 2040)
      const measured = await log('second baseline')
      assert.equal(measured.exposure.b[0], 36)
      assert.equal(measured.exposure.a[0], 1)
      assert.match(await panel.locator('[data-meter=angle]').innerText(), /144\.811″/)
      assert.match(await panel.locator('[data-meter=distance]').innerText(), /0\.893900 ly/)
      assert.equal(measured.credits, 29700)
      mark('返回岚港 · 通过任务追踪恢复测距记录')
      await action('psDock')
      await wait(() => messages.self.action === 'spool')
      await helm()
      await move()
      await wait(() => messages.self.action === 'cross')
      const inboundMs=await p.evaluate(()=>messages.scene.owner.inbound.ticks*200)
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.54,null,inboundMs+3000)
      await still('return', 90)
      await parked()
      await p.waitForTimeout(1980)
      await still('berth', 2170)
      mark('升级记录 · 领取 900 CR 差额')
      await revisit()
      await still('payment', 1990)
      await action('psFile')
      await stow()
      await move()
      await p.waitForTimeout(2450)
      await still('result', 2100)
      const done = await log('paid')
      assert.equal(done.credits, 30600)
      assert.equal(done.history.length, 1)
      assert.deepEqual(done.history[0].b, measured.exposure.b)
      archived=done.history[0].b
      const distance=Math.hypot(archived[1],archived[2],archived[3]||0)/100
      assert.equal(archived[0],36)
      assert(Math.abs(distance-gateRim+glide().km-20)<.011)
      assert.equal(done.exposure, undefined)
      mark('重新查看深空测站的信风主星')
      await panel.locator('[data-point=B] [data-do=psLens]').click()
      await wait(() => document.querySelector('#observatory')?.dataset.observer === 'plate')
      // Full optical magnification takes up to 3.35 s. Hold on the photosphere.
      await p.waitForTimeout(3500)
      await still('eye', 2800)
      await key('Escape')
      await click('.ps-read-actions button:last-child')
      await still('record', 1960)
      await close()
      await still('end', 1650)
    }
    if (folder) await record(p, resolve(folder), flight)
    else await flight(() => {})
    await p.reload()
    await wait(
      () =>
        messages.self?.docked &&
        messages.brief?.career?.plates?.length &&
        document.querySelector('#dossier button') &&
        document.querySelector('#services button'),
    )
    await key('Alt+t')
    await click('.ps-ops button:first-child')
    await click('.ps-file')
    await stow()
    await still('restored', 1700)
    assert.equal((await log('rejoined')).credits, 30600)
    assert.equal(await p.evaluate(() => messages.brief.career.standing), 4)
    const saved=await p.evaluate(()=>messages.brief.career.plates[0].b)
    assert.deepEqual(saved,archived)
    const radius=Math.hypot(saved[1],saved[2],saved[3]||0)/100-gateRim
    assert.equal(await panel.locator('.ps-site[data-point=B] header small').innerText(),'已读数 · '+radius.toFixed(2)+' km')
    for (const [width, height] of [
      [980, 680],
      [746, 800],
      [375, 811],
      [320, 612],
    ]) {
      await p.setViewportSize({ width, height })
      await still('archive-' + width, 550)
      assert.equal(
        await p.locator('#content').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        true,
      )
    }
    console.log(
      'PASS station plus two gate grids, 11.55 and 39.71 AU, 20 km custom approach, measured position, rewards, remote re-observation and reconnect',
    )
  },
  { states, pilotIds, prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'take.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/alidade.mp4', '星潮 · 两座星门，一颗主星')
}
