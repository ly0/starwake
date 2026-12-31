// Exhibition files for the local exercise lobby. The page is read-only.
// No room, pilot, catalogue slot, session or game server is created.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Explicit entry points and rendering dependencies, never the client,
// save directory, an account endpoint or an arbitrary filesystem path.
const modules = `
  astralfog battlelight baydoors berthspec breaklight broadside capspec castfinish casttextures coil
  coldstore concussion contactlabels crucible daylight depthrange diaphragm ejecta enamel
  exhaustarc familycount fieldmetal finlight flareglass fleetshadow fleetshapes foldspeed
  harborcraft hardpoints heatwings hulls icons iondrive keel keelscale kilnlight lamps limbfix
  missilestream modelrequest optics orbitaddress orbitalframe orbitdust orbitfinish
  partsweep phasearray plating portflash pressmetal projectorlight proportions quaymetal reach
  rotors runway rupture salvos shatteredrelay shear ship shipkeys
  siege/artillery siege/bastion siege/cladding siege/collapse siege/couplers siege/course siege/eclipse siege/focusing
  siege/foundry siege/gallery siege/gimbal siege/incision siege/lenses siege/loft siege/main siege/momentum siege/outgassing
  siege/ringport siege/ships siege/shipyards siege/singularity siege/skylight siege/sound
  siege/spall siege/stage siege/stencil siege/volley sortieshape sortietags spatial
  stationgauge steel sunrays surfacestock targetloss torch traffic vendor/three.core
  vendor/three.module vessels warheads
`
  .trim()
  .split(/\s+/)

export async function exhibition(web, assets) {
  function add(file, mime) {
    assets.set('/' + file, [join(web, file), mime])
  }
  for (const name of modules) add(name + '.js', 'text/javascript; charset=utf-8')
  add('siege/screen.css', 'text/css; charset=utf-8')
  add('media/hulls/manifest.json', 'application/json')
  add('media/hulls/plates.png', 'image/png')
  for (const name of ['basalt', 'service', 'windows']) add('media/yards/' + name + '.png', 'image/png')
  for (const name of [
    'vela',
    'planetchart',
    'yards/belly',
    'yards/quarters',
    'yards/shielding',
    'yards/manifold',
    'yards/coating',
  ])
    add('media/' + name + '.webp', 'image/webp')
  for (const code of [70, 95, 112, 130, 170, 186, 202, 206, 210, 213]) {
    add('media/hulls/' + code + '-far.bin', 'application/octet-stream')
    add('media/hulls/' + code + '.bin', 'application/octet-stream')
  }
  // The standalone game links to the default local training port. A
  // running lobby (including one on a custom port) is already here.
  const html = (await readFile(join(web, 'siege.html'), 'utf8')).replace(
    'href="http://127.0.0.1:8793/?yard=titan"', 'href="/?yard=titan"',
  )
  const map = html.match(/<script type="importmap">([^<]+)<\/script>/)[1]
  const digest = createHash('sha256').update(map).digest('base64')
  const policy =
    "default-src 'none'; style-src 'self'; img-src 'self'; media-src 'self'; " +
    `script-src 'self' 'sha256-${digest}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`
  return async function show(req, res) {
    if (req.url === '/?yard=siege' || req.url === '/siege.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': policy })
      res.end(html)
      return true
    }
    if (req.url !== '/music/corona.ogg') return false
    // Chrome seeks the in-game score independently of the WebGL clock.
    // Serve the requested part of this one local track, including end seeks.
    const file = await readFile(join(web, 'music/corona.ogg'))
    const bytes = file.length
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    const first = match ? Number(match[1]) : 0
    const last = match?.[2] ? Math.min(bytes - 1, Number(match[2])) : bytes - 1
    if (first > last) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + bytes })
      res.end()
    } else {
      const headers = {
        'Content-Type': 'audio/ogg',
        'Accept-Ranges': 'bytes',
        'Content-Length': last - first + 1,
      }
      if (match) headers['Content-Range'] = `bytes ${first}-${last}/${bytes}`
      res.writeHead(match ? 206 : 200, headers)
      res.end(file.subarray(first, last + 1))
    }
    return true
  }
}
