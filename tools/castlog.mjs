// Run with the output of SW_CAST_FILM=... node tests/castreel.mjs.
// Only the rendered movie and a small, relative-time flight record ship.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const [folder, destination = 'docs', name = 'castoff'] = process.argv.slice(2)
assert(folder && /^(castoff|Starwake-\d+)$/.test(name))
const read = (key) => JSON.parse(readFileSync(resolve(folder, key + '.json'), 'utf8'))
const packets = read('flight')
const { start, end, images, length } = read('timing')
const master = readFileSync(resolve(folder, 'Starwake-132.mp4'))
const video = name + '.mp4'
const videoHash = createHash('sha256').update(master).digest('hex')
const release = packets.find((x) => x.departure)
const port = release.departure.start
const offset = (p, q) => p.map((v, i) => v - q[i])
const frames = Number(
  execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_frames',
      '-of',
      'csv=p=0',
      resolve(folder, 'Starwake-132.mp4'),
    ],
    { encoding: 'utf8' },
  ),
)
assert(Math.abs(frames - length * 60) < 6)
const samples = []
let idx = 0
for (const a of packets) {
  if (a.received > end || (!a.paint && a.action === 'docked')) continue
  const { frame, paint, action, departure, berth, speed, locked, left, cargo, extracting } = a
  assert(Number.isFinite(paint) && speed === a.dial)
  if (paint > end) break
  if (paint <= start) samples.length = 0
  // The recorder advances the 60 Hz output at rounded frame boundaries.
  // Associate the HUD read with the first captured image after its rAF.
  while (idx < images.length - 1 && images[idx].t < paint) idx++
  const f = paint <= start ? 0 : Math.min(frames - 1, Math.round((images[idx].t - start) * 60))
  const prev = samples.at(-1)
  if (prev) {
    assert.equal(frame, prev.frame + 1, 'lost a server update')
    assert(f > prev.f, 'ambiguous visual sample')
  }
  // The delta protocol omits an unchanged helm at rest. Retain the
  // last fixed point only while both samples are stationary.
  const holding = action === 'idle' && !speed && prev?.speed === 0
  assert(a.position || action === 'docked' || holding)
  const p = a.position ?? (holding ? prev.pos.map((v, i) => port[i] + v * 1000) : port)
  const pos = offset(p, port).map((v) => Math.round(v / 100) / 10)
  const point = departure?.end ?? berth?.point
  const phase = departure?.phase ?? berth?.phase ?? ''
  const sample = { f, frame, action, phase, speed, pos, cargo }
  if (point) sample.remaining = Math.round(Math.hypot(...offset(p, point)) / 100) / 10
  if (left) sample.left = left
  if (locked) sample.locked = true
  if (extracting) sample.extracting = true
  samples.push(sample)
}
assert.equal(samples[0].f, 0)
assert.equal(samples.at(-1).action, 'docked')
assert(samples.at(-1).cargo > 0 && samples.filter((a) => a.left).length >= 3)
assert(samples.some((a) => a.extracting && a.locked))
// The compositor can present the previous frame after the DOM changes.
// Find stable changes in the real digits on the filmed 1760 x 1000 HUD.
// Do not infer any speed from pixels. The server and the gauge agree above.
const cells = 58 * 22
const luma = execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-i',
    resolve(folder, 'Starwake-132.mp4'),
    '-map',
    '0:v',
    '-vf',
    'crop=58:22:850:892,format=gray',
    '-f',
    'rawvideo',
    '-',
  ],
  { maxBuffer: cells * (frames + 1) },
)
assert.equal(luma.length, cells * frames)
const changes = new Uint16Array(frames)
for (let j = cells; j < luma.length; j++) {
  if (luma[j] > 146 !== luma[j - cells] > 146) changes[Math.floor(j / cells)]++
}
const delays = []
const observed = new Map()
for (const [i, s] of samples.entries()) {
  if (!i || s.speed === samples[i - 1].speed) continue
  let best = 0,
    match
  for (let f = s.f - 1; f <= s.f + 3; f++) {
    if (f < 3 || f >= frames - 2 || changes[f] < 14 || changes[f] <= best) continue
    // Hide-UI flybys have a moving background here, not stationary digits.
    if ([f - 2, f - 1, f + 1, f + 2].some((k) => changes[k] > 8)) continue
    best = changes[f]
    match = f
  }
  if (match !== undefined) {
    delays.push(match - s.f)
    observed.set(s, match)
  }
}
assert(delays.length > 100 && samples.filter((a) => a.left).every((a) => observed.has(a)))
const median = delays.sort((a, b) => a - b)[Math.floor(delays.length / 2)]
for (const [i, s] of samples.entries()) {
  if (!i) continue
  s.f = observed.get(s) ?? Math.min(frames - 1, s.f + median)
  assert(s.f > samples[i - 1].f)
}
console.log('Matched', observed.size, 'gauge transitions, median compositor delay', median, 'frames')
const data = { version: 1, video, videoHash, fps: 60, frames, hz: 5, samples }
const record = JSON.stringify(data)
const base = readFileSync(new URL('./castlog.html', import.meta.url), 'utf8')
const poster = readFileSync(resolve(folder, 'cast-hull.jpg'))
const book = base
  .replaceAll('CASTLOG_MOVIE', video)
  .replace(
    'CASTLOG_POSTER',
    name === 'castoff' ? 'castoff-hull.jpg' : 'data:image/jpeg;base64,' + poster.toString('base64'),
  )
  .replace('CASTLOG_DATA', () => record)
assert(!book.includes('CASTLOG_'))
const save = (key, raw) => writeFileSync(resolve(destination, key), raw)
save(name + '.html', book)
save(video, master)
if (name === 'castoff') {
  for (const photo of ['hull', 'lights', 'lock', 'moor'])
    save('castoff-' + photo + '.jpg', readFileSync(resolve(folder, 'cast-' + photo + '.jpg')))
  save('castoff-track.json', record + '\n')
}
console.log(video, videoHash, frames, 'frames', samples.length, 'updates', samples.at(-1).cargo, 'ore')
