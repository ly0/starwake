// Use an isolated archive with synthetic bytes. No released footage or network required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, readlink, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = await realpath(await mkdtemp(join(tmpdir(), 'starwake-library-')))
const site = join(root, 'site')
const dir = join(root, 'docs')
const archive = join(root, 'external media')
const src = join(archive, 'release.mp4')
const link = join(dir, 'short.mp4')
const payload = Buffer.alloc(83611, 98)
const clip = {
  file: 'release.mp4',
  bytes: payload.length,
  sha256: createHash('sha256').update(payload).digest('hex'),
}
function check(args, code, expected) {
  const result = spawnSync(process.execPath, ['site/recordings.mjs', ...args], { cwd: root, encoding: 'utf8', timeout: 8000 })
  const output = result.stdout + result.stderr
  assert.equal(result.status, code, output)
  assert.match(output, expected)
  assert.doesNotMatch(output, /unexpected network/)
}
try {
  for (const d of [site, dir, archive]) await mkdir(d)
  await copyFile(new URL('../site/recordings.mjs', import.meta.url), join(site, 'recordings.mjs'))
  await writeFile(join(site, 'paths.mjs'), [
    'export const project=process.cwd()',
    'export const clips=' + JSON.stringify({ 'docs/short.mp4': clip }),
    'export function filmURL(){throw Error("unexpected network")}',
  ].join('\n'))
  await writeFile(link, payload)
  check(['--check', 'short.mp4'], 1, /文件名/)
  check(['--check', 'docs/short.mp4'], 0, /核对通过 1 \/ 1/)
  await unlink(link)
  check(['--check'], 1, /缺少文件/)
  await symlink(src, link, 'file')
  check(['--restore'], 1, /外置录像/)
  assert.equal(await readlink(link), src)
  await writeFile(src, payload)
  check(['--check', clip.file], 0, /核对通过 1 \/ 1/)
  check(['--restore'], 0, /新下载 0/)
  await writeFile(src, Buffer.alloc(payload.length, 15))
  check(['--restore'], 1, /校验值不匹配/)
  assert.deepEqual(await readFile(src), Buffer.alloc(payload.length, 15))
  await writeFile(src, 'short')
  check(['--restore'], 1, /大小不匹配/)
  assert.equal(await readlink(link), src)
  await unlink(src)
  const other = join(archive, 'other.mp4')
  await writeFile(other, payload)
  await symlink(other, src, 'file')
  check(['--restore'], 1, /原始文件/)
  await unlink(link)
  await symlink(other, link, 'file')
  check(['--check'], 1, /同名发布文件/)
  await unlink(link)
  await rm(dir, { recursive: true })
  await symlink(archive, dir, 'dir')
  check(['--restore'], 1, /父目录/)
  assert.deepEqual(await readFile(other), payload)
  console.log('PASS recording checks, external reads, unplugged volume, immutable restore, changed bytes and linked directories')
} finally {
  await rm(root, { recursive: true, force: true })
}
