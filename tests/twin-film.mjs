// Composite the two separate, unscaled cockpit recordings by their
// wall timestamps. The top strip reads the received simulation ticks.
// It is a film caption, never an input to the game simulation.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { chapters } from './capture.mjs'
import { range3 } from '../web/spatial.js'
import { edgeLength, stars } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const dir = resolve(process.env.SW_TWIN)
const read = (i, k) => JSON.parse(readFileSync(join(dir, '' + i, k + '.json'), 'utf8'))
const plans = [0, 1].map((i) => {
  const t = read(i, 'timing'),
    log = read(i, 'trace')
  const { gate, lane, name, line, signal } = log
  const ly = edgeLength(stars[line.a], stars[line.b])
  const events = log.log.map(({ tick, p, wall }) => ({
    t: wall,
    clock: (tick - log.tick) * 0.2,
    height: p?.z,
    range: p && range3(p, gate),
    km: signal.km,
    name,
    ly,
    code: line.code,
    pitch: (lane.pitch * 180) / Math.PI,
  }))
  return { ...t, events, chapters: t.marks, tick: signal.at, frame: signal.frame }
})
assert.equal(plans[0].tick, plans[1].tick)
assert.equal(plans[0].frame, plans[1].frame)
const start = Math.max(...plans.map((p) => p.start)),
  end = Math.min(...plans.map((p) => p.end)),
  length = end - start
console.log(
  'common seconds',
  length,
  plans.map((p) => [p.start - start, p.images.length]),
)
const stamps = Array.from(
  new Set([
    start,
    ...plans.flatMap((p) => p.events.map((e) => e.t)).filter((t) => t > start && t < end),
  ]),
).sort((a, b) => a - b)
const keys = stamps.filter((s, i) => i === 0 || s - stamps[i - 1] > 0.003)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const files = []
try {
  const page = await browser.newPage({ viewport: { width: 2800, height: 132 } })
  for (const [i, t] of keys.entries()) {
    const data = plans.map((p) => ({
      ...(p.events.findLast((e) => e.t <= t) ?? p.events[0]),
    }))
    const encoded = await page.evaluate((states) => {
      const c = document.createElement('canvas')
      c.width = 2800
      c.height = 132
      const ctx = c.getContext('2d')
      const ink = '#eaf6fc',
        soft = '#99adbd',
        faded = '#466279'
      const paint = (x, y, w, h, col) => {
        ctx.fillStyle = col
        ctx.fillRect(x, y, w, h)
      }
      const line = (x, y, a, b, col, r = 1) => {
        ctx.lineWidth = r
        ctx.strokeStyle = col
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(a, b)
        ctx.stroke()
      }
      const txt = (text, x, y, size, color, align = 'left', weight = 500, mono = false) => {
        ctx.font =
          weight +
          ' ' +
          size +
          'px ' +
          (mono ? 'Menlo,' : '') +
          ' "PingFang SC","Microsoft Yahei",sans-serif'
        ctx.fillStyle = color
        ctx.textAlign = align
        ctx.textBaseline = 'middle'
        ctx.fillText(text, x, y)
      }
      const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(2)
      for (const [i, q] of states.entries()) {
        ctx.save()
        ctx.translate(1400 * i, 0)
        const hue = i ? '#8aeaf1' : '#ffd299'
        const active = q.range != null
        const grad = ctx.createLinearGradient(0, 0, 1350, 0)
        grad.addColorStop(0, i ? '#102e3d' : '#332926')
        grad.addColorStop(0.38, '#0c1b2a')
        grad.addColorStop(1, '#08131e')
        paint(0, 0, 1400, 132, grad)
        paint(0, 130, 1400, 2, hue + 'a1')
        paint(33, 31, 4, 72, hue)
        txt(q.name, 62, 44, 30, ink, 'left', 600)
        txt(i ? '02   /   接收门' : '01   /   出发门', 62, 87, 18, hue, 'left', 500)
        line(222, 24, 222, 108, '#395566')
        txt('远帆    ' + q.code, 254, 44, 24, ink, 'left', 600)
        txt('主星间距    ' + q.ly.toFixed(3) + ' 光年', 254, 87, 17, soft)
        const stat = (x, label, val, tone) => {
          txt(label, x, 33, 17, soft)
          txt(val, x, 79, 27, tone, 'left', 500, true)
        }
        stat(504, '出门仰角', signed(q.pitch) + '°', hue)
        stat(697, '班轮距门', active ? q.range.toFixed(2) + ' km' : '—', active ? ink : faded)
        stat(914, '班轮高度', active ? signed(q.height) + ' km' : '—', active ? ink : faded)
        line(1132, 24, 1132, 108, '#395566')
        const received = q.clock >= 0
        const value = (received ? '＋' : '−') + Math.abs(q.clock).toFixed(1) + ' s'
        txt(value, 1358, 44, 29, ink, 'right', 600, true)
        txt(
          received
            ? (i ? '接收' : '进门') + '   ' + q.km.toFixed(2) + ' km'
            : active
              ? '正在进门'
              : '等待过门',
          1358,
          89,
          18,
          hue,
          'right',
        )
        ctx.restore()
      }
      paint(1398, 0, 4, 132, '#00070f')
      return c.toDataURL('image/png').split(',')[1]
    }, data)
    const name = 'cap-' + i + '.png'
    writeFileSync(join(dir, name), Buffer.from(encoded, 'base64'))
    files.push(
      `file '${name}'\noption framerate 1000\nduration ${((keys[i + 1] ?? end) - t).toFixed(5)}\n`,
    )
  }
} finally {
  await browser.close()
}

writeFileSync(
  join(dir, 'captions.ffconcat'),
  'ffconcat version 1.0\n' +
    files.join('') +
    `file 'cap-${keys.length - 1}.png'\noption framerate 1000\n`,
)
const timing = {
  length,
  marks: plans[0].chapters.map(([name, t]) => [name, Math.max(0, t + plans[0].start - start)]),
}
writeFileSync(join(dir, 'timing.json'), JSON.stringify(timing))
const raw = join(dir, 'paired.mp4')
const chain =
  plans
    .map(
      (p, i) =>
        `[${i}:v]trim=start=${start - p.start},setpts=PTS-STARTPTS,fps=60,format=yuv420p,setsar=1[v${i}]`,
    )
    .join(';') +
  ';[v0][v1]hstack=inputs=2:shortest=1,drawbox=x=1398:y=0:w=4:h=ih:c=0x00070f:t=fill[pair];[2:v]fps=60,format=yuv420p,setsar=1[top];[top][pair]vstack=inputs=2:shortest=1[all];' +
  plans
    .map(
      (p, i) =>
        `[${i + 3}:a]atrim=start=${start - p.start},asetpts=PTS-STARTPTS,pan=stereo|c0=${i ? 0.25 : 0.75}*c0|c1=${i ? 0.75 : 0.25}*c1[a${i}]`,
    )
    .join(';') +
  ';[a0][a1]amix=inputs=2:normalize=0:duration=longest[snd]'
execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    ...['0/frames.ffconcat', '1/frames.ffconcat', 'captions.ffconcat'].flatMap((n) => [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      n,
    ]),
    '-i',
    '0/score.webm',
    '-i',
    '1/score.webm',
    '-filter_complex',
    chain,
    '-map',
    '[all]',
    '-map',
    '[snd]',
    '-c:v',
    'libx264',
    '-crf',
    '19',
    '-maxrate',
    '18M',
    '-bufsize',
    '18M',
    '-preset',
    'fast',
    '-threads',
    '7',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    'faststart',
    '-t',
    String(length),
    raw,
  ],
  { cwd: dir },
)
chapters(dir, raw, 'docs/twinpass.mp4', '星潮 · 班轮 T0361 的两座门')
console.log('Saved paired flight', length)
