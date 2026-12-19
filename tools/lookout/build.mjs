// From project root: node tools/lookout/build.mjs output/Starwake-136.html
// This single, offline page has no credentials, player snapshots or external dependencies.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { resolve, dirname, posix } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const local = dirname(fileURLToPath(import.meta.url))
const text = (file) => readFile(file, 'utf8')
const version = JSON.parse(await text('package.json')).version
const destination = resolve(process.argv[2] || 'output/Starwake-' + version.split('.')[1] + '.html')
assert(destination.endsWith('.html'))
const web = (file) => readFile('web/' + file)
const json = async (file) => JSON.parse(await text(file))
const { hulls, npcHulls } = await json('internal/sim/catalog.json')
const subset = (items) => items.map(({ name, family, length, code }) => ({ name, family, length, code }))
const catalog = { hulls: subset(hulls), npcHulls: subset(npcHulls) }
const cases = await json('web/media/duty.json')
const frames = cases.reduce((n, r) => n + r.frames.length, 0)
assert.deepEqual(
  cases.map((q) => q.key),
  ['patrol', 'crime', 'sentry', 'expire'],
)
const { prepareCase } = await import(resolve('web/dutytape.js'))
const models = [
  ...new Set(
    cases.flatMap((c) =>
      prepareCase(c)
        .frames.flat()
        .map((q) => q.model),
    ),
  ),
].sort((a, b) => a - b)
assert.deepEqual(models, [3, 4, 19, 20, 21])
// The browser recreates each ES module once as a local blob in dependency order.
// Preserve the real game modules, camera, interpolation, marks and geometry.
// Replace only their asset locators. No paths are inferred from user input.
const modules = [],
  seen = new Set(),
  active = new Set()
async function pack(key) {
  if (seen.has(key)) return
  assert(!active.has(key), 'dependency cycle at ' + key)
  active.add(key)
  assert(/^[a-zA-Z0-9./_-]+\.js$/.test(key) && !key.includes('..') && !key.startsWith('/'))
  let code = await text('web/' + key)
  const deps = []
  code = code.replace(/(\bfrom\s*)['"](\.[^'"]+\.js|three)['"]/g, (_, intro, name) => {
    const ref = name === 'three' ? 'vendor/three.module.js' : posix.join(posix.dirname(key), name)
    deps.push(ref)
    return intro + "'@sw/" + ref + "'"
  })
  if (key === 'skytexture.js')
    code = code.replace("'media/' + name + '.webp'", "globalThis.lookoutAsset('media/' + name + '.webp')")
  if (['steel.js', 'keel.js', 'hulls.js'].includes(key)) {
    code = code.replace(
      /new URL\(([^;\n]+?), import.meta.url\)(?:\.href)?/g,
      (_, path) => 'globalThis.lookoutAsset(' + path + ')',
    )
    assert(!code.includes('import.meta.url'))
  }
  for (const dep of deps) await pack(dep)
  modules.push([key, code])
  seen.add(key)
  active.delete(key)
}
for (const name of ['dutytape.js', 'dutyplot.js', 'dutyscene.js']) await pack(name)
assert(seen.has('vendor/three.core.js') && seen.has('skytexture.js'))
const embedded = {},
  portraits = {},
  illustrations = {}
function compress(body) {
  return gzipSync(body, { level: 8 }).toString('base64')
}
for (const key of [
  'media/vela.webp',
  'media/hulls/manifest.json',
  'media/hulls/plates.png',
  ...models.flatMap((n) => ['', '-far'].map((suffix) => 'media/hulls/' + n + suffix + '.bin')),
]) {
  const ext = key.slice(key.lastIndexOf('.') + 1)
  const bytes = await web(key)
  const mime = {
    json: 'application/json',
    webp: 'image/webp',
    png: 'image/png',
    bin: 'application/octet-stream',
  }[ext]
  assert(mime)
  embedded[key] = [mime, compress(bytes)]
}
for (const n of models)
  portraits[n] = 'data:image/webp;base64,' + (await web('media/hulls/' + n + '.webp')).toString('base64')
for (const k of ['private-protected', 'pairs', 'enforcement', 'assist']) {
  illustrations[k] =
    'data:image/jpeg;base64,' + (await readFile('docs/circuit-' + k + '.jpg')).toString('base64')
}
const rights = await text('web/vendor/three.LICENSE')
const inputs = {
  STYLE: await text(local + '/guide.css'),
  CLIENT: await text(local + '/guide.js'),
  DATA: JSON.stringify({
    cases,
    frames,
    catalog,
    portraits,
    illustrations,
    modules: compress(JSON.stringify(modules)),
    embedded,
  }).replaceAll('<', '\\u003c'),
  VERSION: version,
  COUNT: String(frames),
  LICENSE: rights.replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
}
let html = await text(local + '/guide.html')
html = html.replace(/\{\{([A-Z]+)\}\}/g, (_, key) => {
  assert(Object.hasOwn(inputs, key))
  return inputs[key]
})
await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, html, { flag: 'wx' })
console.log(
  version,
  'server frames',
  frames,
  'hulls',
  models.length,
  'modules',
  modules.length,
  Buffer.byteLength(html),
  'bytes',
  createHash('sha256').update(html).digest('hex'),
)
