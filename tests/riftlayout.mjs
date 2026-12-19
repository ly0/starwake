import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const flat = process.argv.includes('--flat')
const sizes = [
  [320, 568],
  [344, 756],
  [360, 640],
  [375, 812],
  [390, 844],
  [412, 915],
  [430, 932],
  [480, 750],
  [540, 720],
  [536, 300],
  [550, 320],
  [568, 320],
  [600, 400],
  [620, 375],
  [621, 373],
  [640, 360],
  [667, 375],
  [699, 532],
  [701, 550],
  [720, 405],
  [768, 1024],
  [780, 360],
  [805, 420],
  [806, 380],
  [812, 375],
  [820, 490],
  [844, 390],
  [896, 414],
  [899, 540],
  [900, 540],
  [915, 412],
  [932, 430],
  [940, 530],
  [941, 710],
  [980, 550],
  [1024, 576],
  [1024, 768],
  [1100, 640],
  [1180, 720],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1920, 1080],
  [2440, 1380],
  [2560, 1080],
]

sizes.push([796, 370], [796, 680], [796, 681], [810, 484], [1101, 739], [1271, 800], [1440, 695])

sizes.push(
  [320, 520],
  [340, 665],
  [401, 670],
  [715, 688],
  [715, 516],
  [716, 740],
  [720, 530],
  [960, 621],
  [980, 628],
  [1580, 536],
  [513, 300],
  [360, 545],
)
sizes.push(
  [360, 780],
  [393, 852],
  [1152, 673],
  [1280, 548],
  [799, 452],
  [812, 455],
  [875, 330],
  [1012, 410],
  [1000, 492],
  [1108, 584],
  [1240, 709],
  [1320, 720],
  [1450, 844],
  [1500, 720],
  [1680, 945],
  [1760, 1000],
)

// Exercise actual HUD geometry at the busiest third wave. No gameplay
// decision is mocked or sent. The live three-wave trial runs separately.
await game(
  async (pilot, errors) => {
    const { p, snapshot } = await pilot()
    await p.evaluate(async () => {
      const { waveConsole } = await import('/riftbridge.js')
      const bridge = document.querySelector('#incident')
      const sample = {
        nearArray: true,
        features: { inertia: true },
        self: {
          action: 'idle',
          claim: {
            site: 'breach',
            system: 0,
            points: 2482,
            repairs: 932,
            range: 25900,
            offset: [25400000, 0, 5000000],
            state: 'ready',
          },
          speed: 2840,
          helm: { motion: [2840000, 0, 0] },
        },
        me: { x: 2, y: 3, z: 1 },
        scene: {
          sector: { id: 0 },
          rift: {
            id: 'breach',
            name: '恒星之墓',
            level: 3,
            wave: 3,
            time: 1308,
            remaining: 3,
            x: 2,
            y: 3,
            z: 1,
            pulse: 17,
            radius: 5.9,
          },
        },
        throttle: { inspect: () => ({}) },
        brief: { stats: { drive: messages.brief.stats.drive } },
        selected: 'test-2',
        entities: ['门阙 · 寂海守望者', '相移修复体', '潜光护卫'].map((name, i) => ({
          id: 'test-' + i,
          kind: i ? 'raider' : 'warden',
          variant: 4 - i,
          name,
          distance: 101.35 - i * 50.6,
          hp: 32,
          maxHp: 43,
          shield: 56,
        })),
      }
      window.checkWave = (pulse) => {
        const away = pulse < 0
        sample.scene.rift.pulse = away ? 0 : pulse
        sample.nearArray = !away
        Object.assign(
          sample.self.claim,
          away
            ? { range: 154233, state: 'outside', offset: [91000000, 88000000, 88000000] }
            : { range: 25900, state: 'ready', offset: [25400000, 0, 5000000] },
        )
        bridge.innerHTML = waveConsole(sample)
        if (!bridge.querySelector('.claim-strip')) throw new Error('No personal strip')
        const bounds = (el) => el.getBoundingClientRect()
        const issues = []
        const r = bounds(bridge.firstElementChild)
        const box = (b) => [b.x, b.y, b.width, b.height].map(Math.round)
        if (!r.width || r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight)
          issues.push('viewport')
        for (const t of document.querySelectorAll(
          '.vitals .stats,.speed,.modules,#equipment,.viewtools,#radio.collapsed,#bearing,#mission.collapsed,#overview:not(.collapsed),#radio:not(.collapsed)',
        )) {
          const b = bounds(t)
          if (
            Math.min(b.right, r.right) - Math.max(b.left, r.left) > 0.5 &&
            Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 0.5
          )
            issues.push([t.id || t.className, box(b)])
        }
        const controls = bridge.querySelectorAll('button')
        if (controls.length !== (away ? 3 : pulse ? 6 : 5)) issues.push('button count')
        for (const node of controls) {
          const b = bounds(node)
          if (!b.width && node.matches('.echo-clock') && pulse) continue
          if (
            !b.width ||
            b.left < r.left - 0.6 ||
            b.right > r.right + 0.6 ||
            node.scrollWidth > node.clientWidth + 1 ||
            b.height < 20 ||
            !node.contains(document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5))
          )
            issues.push([
              node.className,
              box(b),
              node.scrollWidth,
              document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5)?.className,
            ])
        }
        return issues.length ? [box(r), issues] : null
      }
    })
    const bad = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const issues = await p.evaluate(() => [0, 17, -1].map(window.checkWave))
      if (issues.some(Boolean)) {
        bad.push([width, height, issues])
        if (bad.length <= 2) await snapshot('rift-layout-' + width + '-' + height)
      }
    }
    console.log('issues', JSON.stringify(bad))
    assert.deepEqual(errors, [])
    assert.equal(bad.length, 0)
    console.log(
      'PASS',
      flat ? 'chart' : '3D',
      sizes.length,
      'viewports normal, pulse and return. Controls clear at 3 units.',
    )
  },
  { gpu: !flat },
)
