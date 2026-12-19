// Composite the two separate, unscaled cockpit recordings by their
// wall timestamps. The top strip reads the received simulation ticks.
// It is a film caption, never an input to the game simulation.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { chapters } from './capture.mjs'
import { stars } from '../web/galaxy.js'
import { compareFlights } from '../web/fastest.js'
import { stopAt } from '../web/destination.js'

const dir = resolve(process.env.SW_RUNOFF_FILM)
const read = (i, k) => JSON.parse(readFileSync(join(dir, '' + i, k + '.json'), 'utf8'))
const flights = compareFlights(0, 0, [80], { safe: true, arrival: stopAt(32, 23) })
const plans = ['short', 'quick'].map((key, i) => {
  const { departure, log } = read(i, 'trace')
  const t = read(i, 'timing')
  const last = log.find((o) => o.id === 80 && o.way === 32)
  const { report } = flights[key]
  const path = [
    ...report.legs.map((leg) => ({ id: leg.from, target: leg.id, km: leg.au, gate: leg.gate })),
  ]
  if (!i) path.push({ id: 80, target: null, gate: 32, km: report.landing.au })
  const labels = path.map((l) => l.km.toFixed(2) + ' AU')
  const marks = [0, 1, 2].map((step) =>
    step === 0 ? departure : step === 2 ? last.frame : log.find((o) => o.id === path[1].id).frame,
  )
  const events = log.map((o) => ({
    t: o.t,
    elapsed: (Math.min(o.frame, last.frame) - departure) / 5,
    step: marks.filter((t) => t <= o.frame).length - 1,
    text:
      o.frame < departure
        ? '等待离港'
        : o.frame >= last.frame
          ? '停船  ' + last.km.toFixed(2) + ' km'
          : stars[o.id].name +
            '  ·  ' +
            ({
              spool: '折航校准',
              cross: '折航中',
              jump: '接近星门',
              idle: '进入航区',
            }[o.action] || '航行中'),
  }))
  return {
    start: t.start,
    end: t.end,
    chapters: t.marks,
    events,
    labels,
    marks,
    elapsed: (last.frame - departure) / 5,
  }
})
const start = Math.max(...plans.map((p) => p.start)),
  end = Math.min(...plans.map((p) => p.end)),
  length = end - start
console.log(
  'common seconds',
  length,
  plans.map((p) => [p.start - start, p.elapsed]),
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
  const page = await browser.newPage({ viewport: { width: 2400, height: 132 } })
  for (const [i, t] of keys.entries()) {
    const data = plans.map((p) => ({
      ...(p.events.findLast((e) => e.t <= t) ?? p.events[0]),
      labels: p.labels,
    }))
    const encoded = await page.evaluate((states) => {
      const c = document.createElement('canvas')
      c.width = 2400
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
      const diamond = (x, y, r, color, solid) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(0.785398)
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.fillStyle = solid ? color : '#0a1721'
        ctx.fillRect(-r, -r, 2 * r, 2 * r)
        ctx.strokeRect(-r, -r, 2 * r, 2 * r)
        ctx.restore()
      }
      paint(0, 0, 2400, 132, '#06111c')
      for (const [i, o] of states.entries()) {
        ctx.save()
        ctx.translate(i * 1200, 0)
        const accent = i ? '#77e9d1' : '#ffc476'
        const bg = ctx.createLinearGradient(0, 0, 1170, 0)
        bg.addColorStop(0, accent + '19')
        bg.addColorStop(0.42, '#0b1b2b')
        bg.addColorStop(1, '#091726')
        paint(0, 0, 1200, 132, bg)
        paint(0, 130, 1200, 2, accent + '9c')
        paint(34, 34, 4, 61, accent)
        txt(i ? '用时最短' : '最少跳数', 62, 44, 28, ink, 'left', 600)
        txt(i ? '02    /    经落帆' : '01    /    直达', 63, 88, 18, accent, 'left', 500)
        line(234, 24, 234, 108, '#2f4555')
        const names = i
          ? ['曙光', '落帆', '晨星湾 · 落帆门']
          : ['曙光', '晨星湾 · 曙光门', '晨星湾 · 落帆门']
        const x = [318, 585, 866],
          y = 62
        for (let j = 0; j < 2; j++) {
          const lit = o.step >= j
          const color = lit ? accent : faded
          line(x[j] + 10, y, x[j + 1] - 12, y, color, 2)
          const k = (x[j] + x[j + 1]) / 2
          paint(k - 8, y - 9, 20, 18, '#0b1b2b')
          line(k - 1, y - 6, k + 6, y, color, 2)
          line(k + 6, y, k - 1, y + 6, color, 2)
          txt(o.labels[j], k, 91, 16, lit ? ink : soft, 'center', 500, true)
        }
        for (let j = 0; j < 3; j++) {
          const color = o.step >= j ? accent : soft
          if (j === o.step) diamond(x[j], y, 11, accent + '66', false)
          diamond(x[j], y, 5.4, color, j <= o.step)
          txt(names[j], x[j], 28, 19, j === o.step ? ink : soft, 'center', 500)
        }
        line(968, 24, 968, 108, '#2f4555')
        const clock = o.step < 0 ? '00.0' : o.elapsed.toFixed(1).padStart(4, '0')
        txt(clock, 1125, 48, 39, o.step === 2 ? accent : ink, 'right', 600, true)
        txt('s', 1133, 53, 23, soft, 'left', 500, true)
        txt(o.text, 1151, 93, 17, o.step === 2 ? accent : soft, 'right')
        ctx.restore()
      }
      paint(1198, 0, 4, 132, '#00070f')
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
  ';[v0][v1]hstack=inputs=2:shortest=1,drawbox=x=1198:y=0:w=4:h=ih:c=0x00070f:t=fill[pair];[2:v]fps=60,format=yuv420p,setsar=1[top];[top][pair]vstack=inputs=2:shortest=1[all];' +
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
    '12M',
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
chapters(dir, raw, 'docs/regatta.mp4', '星潮 · 同门竞速')
console.log('Saved paired flight', length)
