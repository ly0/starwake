import { entryPair } from './fieldseat.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const mobile = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const ids = ['u0000000000012851', 'u0000000000012852']
const select = (id) => '#rows [data-select="' + id + '"]'
const mode = '#range-toggle'
const desk = '#range-console'
const button = (name) => desk + ' [data-dial-scale="' + name + '"]'
const prepare = async (p) => {
  if (flat) return
  await p.addInitScript(() => {
    window.dialSamples = []
  })
  await p.route('**/orbit.js', async (r) => {
    const f = await r.fetch(),
      src = await f.text()
    const tag = '    const nose = place({}, ship.localToWorld'
    assert(src.includes(tag))
    const probe = `
    if(s.me) {
      const contact=dial?.sample.contact
      const stop=dial?.sample.drift
      const q=projectLocal(rendered)
      window.dialSamples.push({
        visible:!!dial,ease:dial?.ease,yaw:dial?.yaw, pitch:dial?.pitch,
        range:dial?.radius,reach:dial?.sample.receiver,selected:contact?.target.id,
        position:cam.position.toArray(),axis:cam.getWorldDirection(new T.Vector3()).toArray(),
        projection:[q.x/q.depth,q.y/q.depth],origin:[origin.x,origin.y],w,h,
        end:stop?.end,contact:stop?.contact,stopTime:stop?.time,dist:stop?.metres,
        me:s.self.helm?.position,frame:s.scene.frame,action:s.self.action,speed:s.self.speed,
        height:contact?.z,distance:contact?.range,cut:contact?.footprint,
        ownerLocked:s.self.sensors?.tracks?.filter(t=>t.id).map(t=>[t.id,t.left])||[]
      })
    }
    `
    await r.fulfill({ response: f, body: src.replace(tag, probe + tag) })
  })
}
await game(
  async (pilot, errors, companion) => {
    const partner = await companion(1)
    const { p, click, wait, snapshot } = await pilot(mobile ? 390 : 1536, mobile ? 844 : 930, 0)
    const key = async () => p.keyboard.press('Shift+g')
    const inspect = async () => p.evaluate(() => dialSamples.at(-1))
    const ready = () => wait(() => dialSamples.at(-1)?.ease === 1)
    const gone = () =>
      wait(() => !dialSamples.at(-1)?.visible && document.querySelector('#range-console').hidden)
    const open = async () => {
      await key()
      await ready()
    }
    if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    await click(select('o14-a3'))
    if (flat) {
      assert(!(await p.locator(mode).isVisible()))
      await key()
      assert(!(await p.locator(desk).isVisible()))
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      partner.close()
      return
    }
    // Keep the tactical overlay separate from the system chart and the station viewer.
    assert.equal(await p.locator(desk + ' [data-scale]').count(), 0)
    assert.equal(await p.locator(desk + ' [data-dial-scale]').count(), 4)
    await wait(() => dialSamples.length >= 10)
    await p.waitForTimeout(430)
    const atStart = await inspect()
    if (mobile) await p.locator(mode).tap()
    else await key()
    await ready()
    const r = await inspect()
    assert.equal(r.selected, 'o14-a3')
    assert.equal(r.range, 12)
    assert.equal(r.cut, 2)
    assert.equal(r.action, 'idle')
    assert.equal(r.speed, 0)
    assert.equal(r.ownerLocked.length, 0)
    assert(Math.abs(r.distance - 8.62) < 0.02)
    assert(await p.locator(desk).isVisible())
    assert((await p.locator(desk).innerText()).includes('还差 6.62 km'))
    await snapshot(mobile ? 'phone' : 'disc')
    if (mobile) {
      const mouse = await p.context().newCDPSession(p)
      const touch = (type, pts) =>
        mouse.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: pts.map(([x, y], id) => ({ x, y, id: id + 1 })),
        })
      await touch('touchStart', [
        [158, 426],
        [224, 426],
      ])
      await touch('touchMove', [
        [102, 426],
        [280, 426],
      ])
      await touch('touchEnd', [])
      await wait(() => dialSamples.at(-1).range < 7)
      await touch('touchStart', [[157, 432]])
      await touch('touchMove', [[263, 473]])
      await touch('touchEnd', [])
      await wait((yaw) => Math.abs(dialSamples.at(-1).yaw - yaw) > 0.36, r.yaw)
      await mouse.detach()
    } else {
      await p.mouse.move(547, 448)
      await p.mouse.down()
      await p.mouse.move(799, 538, { steps: 12 })
      await p.mouse.up()
      await p.mouse.wheel(0, -620)
      await wait(
        (yaw) => dialSamples.at(-1).range < 7 && Math.abs(dialSamples.at(-1).yaw - yaw) > 1,
        r.yaw,
      )
    }
    await click(button('reach'))
    await wait(() => dialSamples.at(-1).range > dialSamples.at(-1).reach)
    await p.waitForTimeout(460)
    assert((await inspect()).reach > 0)
    await snapshot(mobile ? 'phone-scan' : 'scan')
    await click(button('near'))
    await wait(() => Math.abs(dialSamples.at(-1).range - 3) < 0.01)
    assert.equal((await inspect()).action, 'idle')
    await click(desk + ' [data-act=rangeDial]')
    await gone()
    const back = await inspect()
    assert(back.position.every((x, i) => Math.abs(x - atStart.position[i]) < 0.04))
    assert.equal(back.ownerLocked.length, 0)
    if (mobile) {
      await click('[data-act=collapseList]')
      await click(select(ids[1]))
      await open()
    } else {
      await p.locator(select(ids[1])).click({ button: 'right' })
      await click('[data-context=rangeDial]')
      await ready()
    }
    let up = await inspect()
    assert.equal(up.selected, ids[1])
    assert.equal(up.height, 4)
    assert(Math.abs(up.distance - Math.sqrt(53)) < 0.002)
    await snapshot(mobile ? 'phone-high' : 'high')
    assert.equal(up.ownerLocked.length, 0)
    await p.keyboard.press('l')
    await wait((id) => dialSamples.at(-1)?.ownerLocked.some(([k, v]) => k === id && v > 0), ids[1])
    if (mobile) await click('[data-act=collapseList]')
    await click(select('o14-a3'))
    if (mobile) await click('[data-act=collapseList]')
    await wait(
      (id) =>
        dialSamples.at(-1)?.selected === 'o14-a3' &&
        document.querySelector('#locks [data-locked="' + id + '"]'),
      ids[1],
    )
    assert.equal((await inspect()).ownerLocked.length, 1)
    await click('#locks [data-unlock="' + ids[1] + '"]')
    await wait(() => !document.querySelector('#locks [data-contact]'))
    await click(button('target'))
    await p.keyboard.press('F2')
    await wait(
      () =>
        messages.self.action === 'mine' &&
        messages.self.speed > 810 &&
        dialSamples.at(-1)?.dist > 500,
    )
    await snapshot(mobile ? 'phone-mine' : 'mine')
    await click(button('drift'))
    await p.waitForTimeout(665)
    const focus = await inspect()
    assert(focus.range < 5)
    await p.keyboard.press('Space')
    await wait(() => dialSamples.at(-1)?.action === 'idle' && dialSamples.at(-1).dist > 300)
    const off = await inspect()
    await snapshot(mobile ? 'phone-braking' : 'braking')
    assert(off.end && off.stopTime > 0)
    if (!mobile) {
      await wait(() => dialSamples.at(-1).speed === 0 && !dialSamples.at(-1).end, null, 26000)
      const stop = await inspect()
      const error = Math.hypot(
        ...stop.me.map((x, i) => x / 1000 - Object.values(off.end)[i] * 1000),
      )
      assert(error < 0.5, 'predicted endpoint error ' + error)
      console.log('stop error in metres', error)
    } else {
      await p.emulateMedia({ reducedMotion: 'reduce' })
    }
    await p.keyboard.press('Escape')
    await gone()
    await open()
    await p.keyboard.press('r')
    await gone()
    await open()
    await p.keyboard.press('t')
    await wait(
      () =>
        document.body.classList.contains('tactical') &&
        document.querySelector('#range-console').hidden,
    )
    assert(!(await p.locator(mode).isVisible()))
    await p.keyboard.press('t')
    await gone()
    const rows = await p.evaluate(() => dialSamples.filter((x) => x.ease === 1))
    assert(rows.length > 12)
    for (const q of rows) {
      assert(Math.hypot(...q.origin.map((x, i) => x - q.projection[i])) < 0.2)
      assert(q.position.every(Number.isFinite))
      assert(q.origin[0] > 0.35 * q.w && q.origin[0] < 0.57 * q.w)
      assert(q.origin[1] > 0.32 * q.h && q.origin[1] < 0.6 * q.h)
    }
    partner.close()
    console.log(
      'PASS 3D distances, lock, switching, glide, camera restore',
      mobile,
      rows.length,
      errors,
    )
  },
  { states: entryPair(), pilotIds: ids, prepare, touch: mobile, gpu: !flat },
)
