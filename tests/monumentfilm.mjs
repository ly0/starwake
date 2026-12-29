// Regression for 穿越行星工业带. A screenshot can be correct even when
// WebGL has already discarded the corresponding VideoFrame. Decode every
// frame of the actual release file, including the ones on either side of cuts.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'

const block = 32 * 18 * 3
const fps = 60

function flatFrames(rgb, expected) {
  assert.equal(rgb.byteLength, expected * block, 'Wrong number of decoded frames')
  const bad = []
  for (let n = 0; n < expected; n++) {
    const start = block * n
    let flat = true
    for (let i = start + 3; i < start + block; i += 3) {
      if (
        Math.abs(rgb[i] - rgb[start]) > 4 ||
        Math.abs(rgb[i + 1] - rgb[start + 1]) > 4 ||
        Math.abs(rgb[i + 2] - rgb[start + 2]) > 4
      ) {
        flat = false
        break
      }
    }
    if (flat) bad.push(n)
  }
  return bad
}

// Include dark moving detail and a colour change at a cut. Neither
// resembles the uniform green frames produced by the discarded framebuffer.
const scene = Buffer.alloc(7 * block)
for (let i = 0; i < scene.length; i += 3) scene[i] = (i / 3) % 11
for (let i = 4 * block + 2; i < 6 * block; i += 3) scene[i] = 220
scene.fill(Buffer.from([0, 76, 0]), 0, block)
scene.fill(0, 3 * block, 4 * block)
scene.fill(Buffer.from([0, 76, 0]), 6 * block)
assert.deepEqual(flatFrames(scene, 7), [0, 3, 6])
assert.throws(() => flatFrames(scene.subarray(1), 7), /Wrong number/)
console.log('Frame checks detect blank starts, interior frames, endings and truncation.')

const name = process.argv[2]
if (name) {
  const manifest = JSON.parse(await readFile(new URL('../site/films.json', import.meta.url)))
  const clip = manifest.clips['docs/monuments-511.mp4']
  const file = resolve(name)
  const source = await stat(file)
  assert(source.isFile())
  const { streams, format } = JSON.parse(
    execFileSync('ffprobe', [
      '-v', 'error', '-protocol_whitelist', 'file', '-show_streams', '-show_format', '-of', 'json', file,
    ]),
  )
  assert.equal(streams.length, 1)
  const [v] = streams
  const frames = clip.duration * fps
  assert.equal(v.codec_name, 'h264')
  assert.equal(v.pix_fmt, 'yuv420p')
  assert.equal(v.avg_frame_rate, fps + '/1')
  assert.equal(Number(v.nb_frames), frames)
  assert.equal(Number(format.duration), clip.duration)
  assert.deepEqual([v.width, v.height], [clip.w, clip.h])
  const pixels = execFileSync(
    'ffmpeg',
    [
      '-nostdin', '-xerror', '-v', 'error', '-protocol_whitelist', 'file,pipe',
      '-threads', '8', '-i', file, '-map', '0:v:0', '-filter_threads', '4',
      '-vf', 'scale=32:18:flags=fast_bilinear',
      '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-',
    ],
    { maxBuffer: (frames + 1) * block },
  )
  const bad = flatFrames(pixels, frames)
  assert.equal(bad.length, 0, 'Uniform frame numbers starting at zero ' + bad.slice(0, 60).join(', '))
  assert.equal(source.size, clip.bytes)
  const digest = createHash('sha256')
  for await (const bytes of createReadStream(file)) digest.update(bytes)
  assert.equal(digest.digest('hex'), clip.sha256)
  console.log('Verified', clip.file, clip.release, frames, 'frames and SHA-256')
}
