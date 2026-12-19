// Multiple observers at one live server. Switch cameras at a common wall
// time, keeping the sound of the chosen listener. No simulated time steps.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { record, chapters } from './capture.mjs'

export async function rolling(folder, views, fly) {
  const ready = views.map(() => Promise.withResolvers())
  const done = Promise.withResolvers()
  const shots = []
  const jobs = views.map((p, i) =>
    record(p, resolve(folder, 'cam' + i), async () => {
      ready[i].resolve()
      await done.promise
    }).catch((e) => {
      ready[i].reject(e)
      throw e
    }),
  )
  try {
    await Promise.all(ready.map((q) => q.promise))
    await new Promise((r) => setTimeout(r, 460))
    await fly((label, i, partner) => shots.push({ label, i, partner, at: Date.now() / 1000 }))
    const until = Date.now() / 1000
    writeFileSync(
      resolve(folder, 'shots.json'),
      JSON.stringify({ shots, until, count: views.length }),
    )
  } finally {
    done.resolve()
    await Promise.all(jobs)
  }
}

export function assemble(folder, dest, title) {
  folder = resolve(folder)
  const read = (path) => JSON.parse(readFileSync(resolve(folder, path), 'utf8'))
  const { shots, until, count } = read('shots.json')
  const start = shots[0].at
  const args = ['-loglevel', 'error', '-y']
  const filters = []
  const marks = []
  const chain = []
  const streams = Array.from({ length: count }, (_, i) => read('cam' + i + '/timing.json'))
  // Trim the source list by absolute frame timestamps first. Avoid decoding
  // unused parts of the other two views. A still spans up to the next image.
  let input = 0
  const feed = (label, i, at, stop, options = '') => {
    const { start: origin, end, images } = streams[i]
    const n = input++
    const lo = at - origin,
      hi = stop - origin
    if (lo < 0 || hi <= lo || end < stop - 0.04) throw Error('Invalid interval ' + label)
    let idx = images.findLastIndex((p) => p.t <= at)
    if (idx < 0) idx = 0
    const rows = ['ffconcat version 1.0']
    let lastFile,
      max = 0
    for (; idx < images.length && images[idx].t < stop; idx++) {
      const p = images[idx]
      const t0 = lastFile ? p.t : at
      const dt = Math.min(images[idx + 1]?.t ?? stop, stop) - t0
      if (dt <= 0) continue
      max = Math.max(max, dt)
      lastFile = 'cam' + i + '/' + p.name
      rows.push(`file '${lastFile}'\noption framerate 1000\nduration ${dt.toFixed(6)}`)
    }
    if (!lastFile) throw Error('Missing images ' + label)
    rows.push(`file '${lastFile}'\noption framerate 1000\n`)
    const fc = 'take-' + n + '.ffconcat'
    writeFileSync(resolve(folder, fc), rows.join('\n'))
    const len = (stop - at).toFixed(6)
    console.log(
      n,
      label,
      Math.round((at - start) * 1000),
      len,
      rows.length - 2,
      'frames, largest gap',
      max.toFixed(3),
    )
    args.push('-f', 'concat', '-safe', '0', '-i', fc)
    filters.push(
      `[${n}:v]fps=60:round=near,trim=duration=${len},setpts=PTS-STARTPTS,setsar=1,format=yuv420p${options}[cam${n}]`,
    )
    return { source: `[cam${n}]`, lo, hi }
  }
  for (const [n, { label, i, at, partner }] of shots.entries()) {
    const stop = shots[n + 1]?.at ?? until
    const paired = Number.isInteger(partner)
    // Centre each crop on that camera's own HUD bore. Do not stretch
    // either image or adjust the activation times to match one another.
    const crop = paired ? ',crop=960:1080:406:0' : ''
    const { source, lo, hi } = feed(label, i, at, stop, crop)
    let video = source
    if (paired) {
      const second = feed(label, partner, at, stop, crop)
      const ink = input++
      args.push('-i', 'paired-legend.png')
      filters.push(`${source}${second.source}hstack=inputs=2[ports${n}]`)
      video = `[pair${n}]`
      filters.push(`[ports${n}][${ink}:v]overlay=0:0:eof_action=repeat,format=yuv420p${video}`)
    }
    marks.push([label, at - start])
    args.push('-i', 'cam' + i + '/score.webm')
    filters.push(
      `[${input++}:a]atrim=start=${lo.toFixed(6)}:end=${hi.toFixed(6)},asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.028,afade=t=out:st=${(stop - at - 0.028).toFixed(6)}:d=0.028[a${n}]`,
    )
    chain.push(`${video}[a${n}]`)
  }
  filters.push(chain.join('') + 'concat=n=' + shots.length + ':v=1:a=1[v][a]')
  writeFileSync(resolve(folder, 'timing.json'), JSON.stringify({ marks, length: until - start }))
  const raw = resolve(folder, 'multi.mp4')
  execFileSync(
    'ffmpeg',
    [
      ...args,
      '-filter_complex_threads',
      '5',
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-r',
      '60',
      '-c:v',
      'libx264',
      '-crf',
      '19',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-maxrate',
      '13M',
      '-bufsize',
      '20M',
      '-threads',
      '10',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      raw,
    ],
    { cwd: folder, stdio: 'inherit' },
  )
  chapters(folder, raw, dest, title)
}
