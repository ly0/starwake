// Live verification opens no player sessions. The package smoke test below
// creates one diagnostic pilot only in a new temporary data folder.
import assert from 'node:assert/strict'
import { readFile, stat, readdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { sceneDecoder } from '../web/stream.js'

const project = fileURLToPath(new URL('../', import.meta.url))
// The compact edition retains the illustrated manual and the current
// dual-perspective recording. Every local link must survive unpacking.
const liteFilms = ['berthing.mp4', 'castoff.mp4', 'circuit-137.mp4', 'flight-school.mp4', 'stowage.mp4']
const bytes = (path) => readFile(join(project, path))
const files = async (folder) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((d) => d.isFile() && !d.name.startsWith('.'))
    .map((d) => join(d.parentPath.slice(folder.length + 1), d.name))
const assets = await files(join(project, 'web'))
// Rolling clients can also be exercised against a pinned earlier
// engine. Packaged builds must always match their own survey exactly.
const sourceStars =
  process.argv[2] === '--live' && process.env.SW_LIVE_GALAXY
    ? await readFile(resolve(process.env.SW_LIVE_GALAXY))
    : await bytes('internal/sim/galaxy.json')
const sourceCatalog = JSON.parse(await bytes('internal/sim/catalog.json'))
// During a rolling client update the previous server may still serve its
// own catalog. Compare with its archived data only on an explicit live check.
const expectedCatalog =
  process.argv[2] === '--live' && process.env.SW_LIVE_CATALOG
    ? JSON.parse(await readFile(resolve(process.env.SW_LIVE_CATALOG), 'utf8'))
    : sourceCatalog
async function confirm(url) {
  const health = await (await fetch(url + 'health')).json()
  assert.equal(health.service, 'starwake')
  assert.equal(health.saveErrors, 0)
  let size = 0
  for (const path of assets) {
    const r = await fetch(url + (path === 'index.html' ? '' : path))
    assert.equal(r.status, 200, path)
    const payload = Buffer.from(await r.arrayBuffer())
    assert.ok(payload.equals(await bytes(join('web', path))), path)
    size += payload.length
  }
  const galaxy = await fetch(url + 'galaxy.json')
  assert.equal(galaxy.headers.get('content-encoding'), 'gzip')
  assert.ok(Buffer.from(await galaxy.arrayBuffer()).equals(sourceStars))
  assert.deepEqual(await (await fetch(url + 'catalog.json')).json(), expectedCatalog)
  for (const key of ['territory','enrollment']) {
    const name=key+'.json'
    const response=await fetch(url+name)
    assert.equal(response.status,200,name)
    assert(Buffer.from(await response.arrayBuffer()).equals(await bytes('internal/sim/'+name)),name)
  }
  console.log(
    'PASS',
    assets.length,
    'served assets,',
    size,
    'bytes, matching star chart and catalog, no checkpoint errors',
  )
}
function joinPilot(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url.replace('http:', 'ws:') + 'ws')
    ws.binaryType = 'arraybuffer'
    const timer = setTimeout(() => {
      ws.close()
      reject(Error('no initial scene'))
    }, 6000)
    const decode = sceneDecoder()
    ws.onopen = () => ws.send(JSON.stringify({ op: 'join', name: '试飞', mode: 's3' }))
    ws.onerror = () => reject(Error('WebSocket failed'))
    let features
    ws.onmessage = (ev) => {
      const packet = decode(ev.data)
      if (packet?.type === 'welcome') {
        features = packet.features
        assert.deepEqual(packet.responseGuide,[19,14,10,7,6])
        assert.equal(packet.keelRadii.length,229)
        assert(packet.keelRadii.every(n=>Number.isInteger(n) && n>0))
      }
      if (packet?.type !== 'scene') return
      assert.ok(
        features?.wakes &&
          features?.solidApproach &&
          features?.trim &&
          features?.inertia &&
          features?.pilotage &&
          features?.wing &&
          features?.gateCenter &&
          features?.outerRange &&
          features?.markSlip &&
          features?.movingSweep &&
          features?.relaySurvey &&
          features?.targeting &&
          features?.guidedDrive &&
          features?.mining &&
          features?.berthing &&
          features?.stores &&
          features?.castoff &&
          features?.gateFlight &&
          features?.rangeSlip &&
          features?.partCompare &&
          features?.industryPrints &&
          features?.shipMarket &&
          features?.justice &&
          features?.emitters &&
          features?.safety &&
          features?.privateMarks,
      )
      assert.equal(packet.sector.id, 0)
      assert.equal(packet.neighbors.length, 7)
      assert.equal(packet.lines.length, 12)
      const liner = packet.lines.find((l) => l.code === 'T0003')
      assert.equal(liner.duration, 281)
      assert.equal(liner.b, 16)
      assert.equal(packet.entities.filter((e) => e.kind === 'gate').length, 0)
      assert.equal(packet.entities.filter((e) => e.kind === 'station').length, 1)
      assert.equal(packet.owner.credits, 28500)
      assert.equal(packet.owner.safety??0,0)
      assert.ok(!packet.entities.some(e=>e.safety!=null || e.law || e.standing!=null || e.marks || e.mark))
      clearTimeout(timer)
      ws.close()
      resolve()
    }
  })
}

async function testBinary(folder) {
  const game = spawn('./starwake', ['-addr', '127.0.0.1:0'], {
    cwd: folder,
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const end = once(game, 'exit')
  try {
    const [chunk] = await once(game.stderr, 'data')
    const url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    assert.ok(url, chunk.toString())
    await confirm(url)
    await joinPilot(url)
  } finally {
    game.kill('SIGTERM')
    const [status] = await end
    assert.equal(status, 0)
  }
  console.log(execFileSync('./starwake-vault', ['-expect', '1'], { cwd: folder, encoding: 'utf8' }).trim())
}
if (process.argv[2] === '--live') await confirm(process.env.SW_LIVE_URL || 'http://127.0.0.1:8787/')
else {
  const illustrated = (file) => execFileSync('sed', ['-E', '-f', join(project, 'tools/flight-stills.sed'), join(project, file)])
  const work = await mkdtemp(join(tmpdir(), 'starwake-package-'))
  try {
    for (const platform of ['darwin-arm64', 'linux-arm64', 'linux-amd64']) {
      const name = 'starwake-' + platform
      const path = resolve(project, 'dist', name + (platform.startsWith('darwin') ? '.zip' : '.tar.gz'))
      if (platform.startsWith('darwin')) execFileSync('unzip', ['-q', path, '-d', work])
      else execFileSync('tar', ['-xf', path, '-C', work])
      const folder = join(work, name)
      assert.ok(!(await readdir(folder)).includes('data'))
      for (const file of ['starwake', 'starwake-vault', 'start.command'])
        assert.ok((await stat(join(folder, file))).mode & 0o111, file)
      for (const path of assets)
        assert.ok((await readFile(join(folder, 'web', path))).equals(await bytes(join('web', path))), path)
      const intro = await readFile(join(folder, 'README.txt'))
      const included = new Set(await readdir(join(folder, 'docs')))
      const lite = intro.equals(illustrated('docs/play.txt'))
      const compact = lite || intro.equals(await bytes('docs/play.txt'))
      if (!compact) assert(intro.equals(await bytes('docs/quickstart.txt')), 'unexpected quick start')
      if (process.argv[2] === '--lite') assert(lite)
      if (process.argv[2] === '--play') assert(compact && !lite)
      if (lite) {
        assert.deepEqual((await readdir(join(folder, 'docs'))).filter((f) => f.endsWith('.mp4')).sort(), liteFilms)
        assert.match(intro.toString(), /轻量飞行包/)
      }
      if (process.argv[2] === '--full') assert(!compact)
      for (const license of ['go.LICENSE', 'gorilla.LICENSE'])
        assert.ok((await stat(join(folder, license))).size > 0, license)
      for (const [link] of intro.toString().matchAll(/docs\/[\w.\/-]+/g)) {
        if (compact) await stat(join(folder, link))
      }
      const flight = await readFile(join(folder, 'docs', 'circuit-137.html'), 'utf8')
      const material = new Set(flight.match(/circuit-137(?:-[a-z]+)?\.(?:jpg|mp4|html)/g))
      assert(material.has('circuit-137-replay.html'))
      assert(material.has('circuit-137.mp4') && material.has('circuit-137-roster.jpg'))
      assert(material.has('circuit-137-directory.jpg') && material.has('circuit-137-visible.jpg'))
      for (const name of material) await stat(join(folder, 'docs', name))
      const articles = [
        'expansion.md',
        'cartography.md',
        'scale.md',
        'propulsion.md',
        'midcourse.md',
        'meeting.md',
        'orient.md',
        'lookout.md',
        'crewchart.md',
        'starcourse.md',
        'camera.md',
        'outerrange.md',
        'quay.md',
        'loft.md',
        'squadron.md',
        'pilotage.md',
        'receiving.md',
      ]
      for (const book of ['circuit-137.md', 'jurisdiction.md', 'gate-flight.md', 'watch.md', 'rescue.md', 'lensing.md', 'search.md', 'designs.md', 'mechanism.md', 'runway.md', 'airwaves.md', 'keel.md', 'abyss.md', 'overrun.md', 'ranging.md', 'assay.md', 'berthing.md', 'stowage.md', 'castoff.md', ...(compact ? [] : articles)]) {
        const md = await readFile(join(folder, 'docs', book), 'utf8')
        for (const [, link] of md.matchAll(/\]\(([^)#]+)\)/g)) {
          if (!link.includes('://')) await stat(join(folder, 'docs', link))
        }
      }
      for (const file of (await readdir(join(project, 'docs'))).filter(
        (n) =>
          ['jurisdiction.md', 'gate-flight.md', 'watch.md', 'rescue.md', 'lensing.md', 'search.md', 'designs.md', 'runway.md', 'runway.mp4', 'airwaves.md', 'airwaves.mp4', 'keel.md', 'keel.mp4', 'abyss.md', 'abyss.mp4', 'overrun.md', 'overrun.mp4', 'ranging.md', 'assay.md', 'berthing.md', 'berthing.mp4', 'stowage.md', 'stowage.mp4', 'castoff.md', 'castoff.html', 'castoff.mp4', 'mechanism.md', 'mechanism.mp4', 'dispatchfit.mp4', 'coldchain.mp4', 'parallel.mp4', 'whalelight.mp4', 'embersea.mp4'].includes(n) ||
          /^(flight-school|circuit|gate|parallel|whalelight|embersea|coldchain|dispatchfit|mechanism|runway|airwaves|keel|abyss|overrun|ranging|assay|berthing|stowage|castoff)-/.test(n),
      )) {
        if (lite && file.endsWith('.mp4') && !liteFilms.includes(file)) continue
        const data = await readFile(join(folder, 'docs', file))
        const source = join('docs', file)
        let expected = lite && file.endsWith('.md') && !['circuit-137.md','jurisdiction.md','gate-flight.md','berthing.md','castoff.md','stowage.md'].includes(file) ? illustrated(source) : await bytes(source)
        if (file.endsWith('.md')) {
          expected = Buffer.from(expected.toString().replace(
            /\]\(https:\/\/ly0\.github\.io\/starwake\/films\/([\w-]+)\//g,
            (match, name) => included.has(name + '.mp4') ? '](' + name + '.mp4' : match,
          ))
        }
        assert.ok(data.equals(expected), file)
      }
      const native = process.platform + '-' + (process.arch === 'x64' ? 'amd64' : process.arch)
      if (platform === native) await testBinary(folder)
      await rm(folder, { recursive: true, force: true })
      console.log(
        'PASS',
        name,
        lite ? 'lite' : compact ? 'play' : 'full',
        platform === native ? 'launched and verified' : 'archive contents verified',
      )
    }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}
