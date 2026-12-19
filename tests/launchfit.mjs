import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [1920, 1080],
  [2560, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 600],
  [920, 540],
  [900, 480],
  [880, 462],
  [844, 390],
  [820, 520],
  [768, 1024],
  [736, 414],
  [680, 336],
  [660, 480],
  [650, 500],
  [620, 460],
  [612, 380],
  [568, 320],
  [540, 324],
  [512, 820],
  [450, 840],
  [410, 748],
  [390, 844],
  [360, 640],
  [320, 568],
  [320, 460],
  [320, 420],
  [520, 360],
  [1024, 536],
  [2560, 1440],
]
sizes.push(
  [320, 320],
  [320, 375],
  [375, 667],
  [390, 532],
  [375, 376],
  [480, 531],
  [760, 535],
  [758, 570],
  [915, 412],
  [1024, 768],
  [1180, 650],
  [1180, 670],
  [1280, 800],
)
await game(
  async (pilot, errors) => {
    const u = await pilot(1366, 768, 0),
      p = u.p
    p.setDefaultTimeout(7000)
    const bad = []
    async function measure(stage) {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(73)
        const r = await p.evaluate((stage) => {
          const q = (x) => document.querySelector(x)
          const e = q('#launch-window'),
            r = e.getBoundingClientRect()
          const visible = (b) => {
            if (!b || !b.offsetWidth || !b.offsetHeight) return 'missing'
            const d = b.getBoundingClientRect()
            const t = document.elementFromPoint(d.x + d.width / 2, d.y + d.height / 2)
            return b.contains(t)
              ? ''
              : (b.dataset.lt || b.id) + ' under ' + (t?.id || t?.className || '-')
          }
          if (stage === 'tab') return [visible(q('#call-launch'))].filter(Boolean)
          const issues = [...e.querySelectorAll('.lt-foot button,.lt-title button,.lt-tabs button')]
            .map(visible)
            .filter(Boolean)
          if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
            issues.push('viewport')
          if (e.scrollHeight > e.clientHeight + 2)
            issues.push('box+' + (e.scrollHeight - e.clientHeight))
          for (const el of e.querySelectorAll(
            '.lt-pair,.lt-live,.lt-link>div,.lt-foot>div,.lt-name,.lt-list button,.lt-data,.lt-person,.lt-pier',
          ))
            if (el.scrollWidth > el.clientWidth + 2)
              issues.push(el.className + '+' + (el.scrollWidth - el.clientWidth))
          const list = q('.lt-list')
          if (list && list.clientHeight < 32) issues.push('list ' + list.clientHeight)
          if (list) {
            const el = list.querySelector('[aria-pressed=true]')
            if (
              Math.abs(el.getBoundingClientRect().top - list.getBoundingClientRect().top) < 1 &&
              visible(el)
            )
              issues.push('options')
          }
          return [...new Set(issues)]
        }, stage)
        if (r.length) bad.push([stage, width, height, r])
        if ((r.length || [320, 390, 844, 1180].includes(width)) && ![375, 532].includes(height))
          await u.snapshot('launch-' + stage + '-' + width + '-' + height)
        assert.deepEqual(errors, [])
      }
      console.log(stage, bad.filter((e) => e[0] === stage).length)
      await p.setViewportSize({ width: 1430, height: 860 })
    }
    const cmd = (op) => u.click('#launch-window [data-lt=' + op + ']')
    await measure('tab')
    await u.click('#call-launch')
    await measure('ports')
    await cmd('go')
    await u.wait(
      () => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks,
      null,
      30000,
    )
    await measure('gate')
    await cmd('jump')
    await u.wait(() => messages.self.pilotage?.phase === 'entry')
    await measure('arrival')
    await u.click('[data-lt=choose][data-way="18"]')
    await cmd('go')
    // Rendezvous, full acceleration/deceleration and the launch's own
    // approach have independent clocks. Check the handovers as well.
    await u.wait(() => messages.self.pilotage?.phase === 'cross', null, 18000)
    await u.wait(() => messages.self.pilotage?.phase === 'lead', null, 30000)
    await u.wait(() => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks)
    await measure('pier')
    await cmd('change')
    await measure('again')
    if (bad.length) console.log(JSON.stringify(bad))
    assert.equal(bad.length, 0)
    console.log(
      'PASS',
      sizes.length * 6,
      'HUD, harbour, gate, receiving end, ice station, change of plans',
    )
  },
  { gpu: false, states: [{ Docked: true }] },
)
