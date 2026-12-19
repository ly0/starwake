// Pack two small navigation atlases from the world and sky plates. The
// encoded file ships with the game. ffmpeg and cwebp are authoring tools.
import { scenery, worlds } from '../web/regions.js'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const cwd = fileURLToPath(new URL('../web/media/', import.meta.url))
if (scenery.length !== 16) throw Error('Update the navigation atlas grid first')
if (worlds.length !== 8) throw Error('Update the planetary atlas grid first')
pack(
  'skychart.webp',
  scenery.map(({ sky }) => sky + '.webp'),
  448,
  252,
)
pack(
  'planetchart.webp',
  worlds.map(({ map }) => map + '.webp'),
  256,
  128,
)
function pack(out, files, w, h) {
  const source = files.reduce((sum, file) => sum + statSync(cwd + file).size, 0)
  const grid =
    files
      .map(
        (_, i) =>
          '[' + i + ':v]scale=' + w + ':' + h + ':flags=lanczos,setsar=1,format=rgb24[c' + i + ']',
      )
      .join(';') +
    ';' +
    files.map((_, i) => '[c' + i + ']').join('') +
    'xstack=inputs=' +
    files.length +
    ':layout=' +
    files.map((_, i) => w * (i % 4) + '_' + h * Math.floor(i / 4)).join('|')
  const png = execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      ...files.flatMap((f) => ['-i', f]),
      '-filter_complex',
      grid,
      '-frames:v',
      '1',
      '-c:v',
      'png',
      '-f',
      'image2pipe',
      '-',
    ],
    { cwd, maxBuffer: 16000000 },
  )
  const work = mkdtempSync(join(tmpdir(), 'starwake-atlas-'))
  try {
    const image = join(work, 'cells.png')
    writeFileSync(image, png)
    execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '84', image, '-o', out], { cwd })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
  console.log(out, source, 'bytes, preview atlas:', statSync(cwd + out).size, 'bytes')
}
