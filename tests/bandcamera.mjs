// Optional film pass through the same two-pilot test. The controls here
// only frame, observe or pause. All simulation uses the normal server clock.
import { resolve } from 'node:path'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'
const folder = process.env.SW_AID_FILM
const frames = []
export const film = !!folder || process.argv.includes('--film')
export const soundtrack = async (p) => {
  if (!folder) return
  await prepare(p)
  await p.addInitScript(() => {
    // Compare actual animation intervals with the recorded stream on
    // this isolated page. Never substitute a simulated animation clock.
    const gaps = (window.helmFrames = { ticks: 0, issues: [], tasks: [], peak: 0 })
    let last = 0
    function observe(t) {
      if (last && window.filmTake?.state === 'recording') {
        gaps.ticks++
        const dt = t - last
        gaps.peak = Math.max(gaps.peak, dt)
        if (dt > 25 && gaps.issues.length < 160)
          gaps.issues.push([
            performance.timeOrigin + t,
            dt,
            window.messages?.scene?.frame,
            window.messages?.self?.claim?.range,
          ])
      }
      last = t
      requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
    if (window.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame')) {
      const log = new PerformanceObserver((list) => {
        if (window.filmTake?.state !== 'recording') return
        for (const e of list.getEntries())
          if (gaps.tasks.length < 20)
            gaps.tasks.push([
              performance.timeOrigin + e.startTime,
              e.duration,
              e.scripts.map((v) => [v.sourceURL.split('/').at(-1), v.sourceFunctionName, v.duration]),
            ])
      })
      log.observe({ type: 'long-animation-frame' })
    }
  })
}
export async function deliver() {
  if (!folder) return
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, frames)
  chapters(folder, raw, process.env.SW_AID_RESULT || 'docs/overrun.mp4', '星潮 · 越过三十公里')
}

export function bridgeCamera(p, still, press) {
  const key = (k) => p.keyboard.press(k)
  const clear = () => p.mouse.move(1181, 853)
  const wait = (ms) => p.waitForTimeout(ms)
  const clean = () => key('Control+F9')
  const shot = async (name, ms = 0) => {
    await clear()
    if (ms) await wait(ms)
    await still(name)
  }
  let chapter = () => {}
  const drag = async (x, y, ms) => {
    const a = 765,
      b = 454
    await p.mouse.move(a, b)
    await p.mouse.down()
    const base = Date.now()
    for (;;) {
      const f = Math.min(1, (Date.now() - base) / ms),
        v = f * f * (3 - 2 * f)
      await p.mouse.move(a + x * v, b + y * v)
      if (f === 1) break
      await wait(9)
    }
    await p.mouse.up()
    await clear()
  }
  const run = async (fn) => {
    if (!film) return fn()
    await clear()
    await clean()
    await wait(1190)
    const take = async (set) => {
      chapter = set
      await fn()
    }
    if (!folder) return take(console.log)
    await record(p, resolve(folder), take, frames)
    console.log('timing', JSON.stringify(await p.evaluate(() => window.helmFrames)))
  }
  const scene = async (label) => {
    if (!film) return
    switch (label) {
      case 'first':
        chapter('琉璃塔 · 舰队支援')
        await shot('tower', 650)
        await drag(338, 44, 2780)
        await shot('wing', 530)
        await clean()
        await wait(890)
        break
      case 'link':
        chapter('首次投射 · 纯支援贡献')
        await shot('link', 960)
        break
      case 'paid':
        await shot('credit', 600)
        await wait(1400)
        break
      case 'dial':
        chapter('九成六推力 · 垂直离站')
        await clear()
        await wait(1210)
        await clean()
        await drag(-242, -98, 2210)
        await shot('rise', 870)
        await clean()
        await wait(600)
        break
      case 'boost':
        await clear()
        await shot('boost', 660)
        break
      case 'coast':
        chapter('收油 · 六秒滑行预报')
        await clear()
        await wait(300)
        break
      case 'warning':
        await shot('edge', 1130)
        break
      case 'back':
        chapter('返回观测站 · 余速与转向')
        await clear()
        await wait(1610)
        break
      case 'turn':
        await clear()
        await wait(900)
        await clean()
        await drag(-303, 113, 2780)
        await shot('sling', 650)
        await clean()
        break
      case 'wave2':
        await shot('second', 910)
        await clean()
        await drag(327, -67, 2460)
        await shot('under', 790)
        await clean()
        break
      case 'wave3':
        chapter('第三波 · 两艘船的结算')
        await shot('third', 630)
        await press('.echo-vessel')
        await clear()
        await key('v')
        await wait(510)
        await clean()
        await shot('gate', 1170)
        await drag(142, 17, 1280)
        await shot('eye', 510)
        await clean()
        await key('v')
        break
      case 'end':
        await wait(1700)
        await clean()
        await shot('quiet', 1190)
        await wait(1460)
    }
  }
  return { scene, run }
}
