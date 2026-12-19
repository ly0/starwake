// Two independent tabs linked only through the real server. A pilot id
// survives the transition. Weapon orders and camera subjects must not.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const setup = await chartworld('gunner')
const other = setup.pilotIds[1]
setup.pilotNames = ['南汐', '迟砚']
setup.states[1].Hull = 1
setup.states[1].Shield = 0
await game(
  async (pilot) => {
    const [a, b] = await Promise.all([pilot(1520, 900, 0), pilot(1520, 900, 1)])
    await a.p
      .locator('#rows [data-select="' + other + '"]')
      .first()
      .click()
    await a.p.keyboard.press('l')
    await a.wait(
      (id) => messages.self.sensors?.tracks?.some((t) => t.id === id && t.layers),
      other,
      18000,
    )
    await a.p.keyboard.press('v')
    await a.p.waitForTimeout(1530)
    await a.snapshot('observer')
    await a.p.keyboard.press('F1')
    await b.wait(() => messages.self.class === 214, null, 33000)
    await a.wait((id) => messages.scene.entities.some((e) => e.id === id && e.class === 214), other)
    await Promise.all(
      [a, b].map((x) =>
        x.wait(() => document.querySelector('#world')?.dataset.rupture === 'ship', null, 2400),
      ),
    )
    const view = async (x) =>
      x.p.evaluate((id) => {
        const w = document.getElementById('world')
        const pod = messages.scene.entities.find((e) => e.id === id)
        const hit = messages.scene.effects?.find((q) => q.victim === id && q.effect === 'shatter')
        const d = hit && Math.hypot(hit.x - pod.x, hit.y - pod.y, (hit.z || 0) - (pod.z || 0))
        return {
          class: pod?.class,
          model: w.dataset.hull,
          apart: d > 0,
          locked: !!messages.self.sensors?.tracks?.some((t) => t.id === id),
          firing: !!(messages.self.fire || messages.self.sensors?.fire),
          effect: w.dataset.rupture,
          damage: w.dataset.plating,
          subject: document.querySelector('#subject')?.innerText?.slice(0, 55),
          hp: pod?.hp,
          lost: messages.brief.career.escape?.mode === 'loss',
        }
      }, other)
    const [observer, capsule] = await Promise.all([view(a), view(b)])
    assert(observer.apart && capsule.apart)
    assert(!capsule.damage)
    await a.p.waitForTimeout(170)
    await Promise.all([a.snapshot('observer-release'), b.snapshot('capsule-release')])
    assert(!observer.locked && !observer.firing)
    assert(!observer.subject.includes('迟砚'), 'selection transferred to the capsule')
    assert(capsule.lost && capsule.class === 214 && capsule.model === '214')
    await a.wait(() => !document.querySelector('#world')?.dataset.rupture)
    await a.p.waitForTimeout(1220)
    await Promise.all([a.snapshot('observer-clear'), b.snapshot('capsule-clear')])
    const current = await view(a)
    assert(!current.subject.includes('迟砚'))
    assert(!current.locked && !current.firing && current.class === 214 && current.hp === capsule.hp)
    await a.p
      .locator('#rows [data-select="' + other + '"]')
      .first()
      .click()
    await a.wait(() => document.querySelector('#subject')?.innerText.includes('迟砚'))
    assert(!(await view(a)).locked)
    console.log('PASS pilot loss, release, capsule, observer and delayed damage')
  },
  { ...setup, gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
