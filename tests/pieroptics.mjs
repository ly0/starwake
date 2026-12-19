// Independently cast rays from the entrance to the launch tunnel. A
// completely opaque ray must not respond to a change of illumination
// behind the host. Isolate this shell for the limb test. The all-body
// test in piersky.mjs also verifies overlaps, rings and stellar depth.
// Exercise the production shader without rewriting any of its source.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { stars, portList } from '../web/galaxy.js'
import { pier } from '../web/pier.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const subjects = [0, 18, 12, 20, 5, 6].map((i) => pier(0, i, catalog))
let smallest = subjects[0],
  largest = smallest
for (const a of stars) {
  for (const k of portList(a.id)) {
    const q = pier(a.id, k, catalog)
    if (q.half < smallest.half) smallest = q
    if (q.half > largest.half) largest = q
  }
}
subjects.push(smallest, largest)
await game(
  async (pilot) => {
    const { p } = await pilot(831, 704, 0)
    const data = await p.evaluate(
      async ({ catalog, subjects }) => {
        const T = await import('three')
        const { stars } = await import('/galaxy.js')
        const { pierWindow } = await import('/pierwindow.js')
        const { drydock } = await import('/drydock.js')
        const { hull } = await import('/hulls.js')
        const gl = new T.WebGLRenderer({ preserveDrawingBuffer: true, alpha: false })
        const w = 384,
          h = 288
        gl.setSize(w, h)
        const ctx = gl.getContext()
        const tex = (r, g, b) => {
          const d = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
          d.needsUpdate = true
          return d
        }
        const dark = tex(0, 0, 0),
          bright = tex(224, 201, 255),
          land = tex(132, 151, 148)
        let nebula = dark
        const load = (_, repeat) => (repeat ? land : nebula)
        const scene = new T.Scene(),
          cam = new T.PerspectiveCamera(35, w / h, 0.08, 154)
        const windowView = pierWindow(scene, load)
        const read = (site, ink) => {
          nebula = ink
          windowView.align(site)
          // A window shows more than one luminous layer. Change every
          // background ray independently of the survey's local contrast.
          // Leave the host's actual angular projection and opacity intact.
          scene.background = new T.Color(ink === dark ? 0 : 0xffffff)
          scene.getObjectByName('Orbital sky').visible = false
          const host =
            'b' +
            stars[site.id].ways.findIndex(
              (w, i) =>
                i >= 5 &&
                i < stars[site.id].gates[0] &&
                w[2] === stars[site.id].ways[site.way][2] &&
                w[3] === stars[site.id].ways[site.way][3],
            )
          const photosphere = scene.children.find((o) => o.userData.body === host)
          if (!photosphere) throw Error('host missing ' + site.slot)
          for (const obj of scene.children) obj.visible = obj === photosphere
          photosphere.material.uniforms.dust.value = 0
          gl.render(scene, cam)
          const buf = new Uint8Array(w * h * 4)
          ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, buf)
          return buf
        }
        const angles = []
        for (const site of subjects) {
          const half = Math.asin(site.radius / (site.altitude + site.radius))
          const aim = half - Math.min(0.036, 0.15 * half)
          const body = new T.Vector3(
            Math.sin(aim) * Math.sin(site.roll),
            -Math.sin(aim) * Math.cos(site.roll),
            -Math.cos(aim),
          )
          let covered = 0,
            empty = 0,
            wrong = 0,
            miss = 0,
            stars = 0
          for (const [x, y, z, pan] of [
            [0, 1.34, -10, 0],
            [1, 1.2, -6.6, -0.04],
            [-1.8, 3.54, -2.3, 0.03],
          ]) {
            cam.position.set(x, y, z)
            cam.rotation.y = pan
            const A = read(site, dark),
              B = read(site, bright)
            cam.updateMatrixWorld()
            const local = new T.Vector3()
            for (let j = 0; j < h; j++)
              for (let i = 0; i < w; i++) {
                const p = (i + j * w) * 4
                const contrast =
                  Math.abs(A[p] - B[p]) +
                  Math.abs(A[p + 1] - B[p + 1]) +
                  Math.abs(A[p + 2] - B[p + 2])
                local
                  .set(((i + 0.5) * 2) / w - 1, ((j + 0.5) * 2) / h - 1, 0.52)
                  .unproject(cam)
                  .sub(cam.position)
                  .normalize()
                const margin = body.angleTo(local) - half
                if (margin < -0.0031) {
                  covered++
                  if (contrast > 9) {
                    wrong++
                    miss = Math.max(miss, -margin)
                  }
                }
                if (margin > 0.009) {
                  empty++
                  // A faint background pixel will gain hundreds of levels.
                  // A pre-existing bright star can saturate all three channels
                  // after a much smaller increase. Require every available level.
                  const room = 3 * 255 - A[p] - A[p + 1] - A[p + 2]
                  if (room < 122) stars++
                  if (room < 50 || contrast < Math.min(122, room - 2)) {
                    wrong++
                    miss = Math.max(miss, margin)
                  }
                }
              }
          }
          angles.push({
            i: site.slot,
            diameter: (half * 360) / Math.PI,
            empty,
            covered,
            wrong,
            miss,
            stars,
          })
        }
        // Repeated arrival and departure with the same renderer must release
        // the former service wing. Count actual uploaded buffers and textures.
        const trips = []
        const v = hull(0),
          sim = { scene: { sector: { id: 0 }, sampled: 200000, lines: [] }, catalog }
        await v.userData.detail
        const yard = drydock({ draw: (s, c) => gl.render(s, c) }, load)
        for (let tour = 0; tour < 3; tour++) {
          const list = []
          for (const [j, site] of subjects.entries()) {
            sim.scene.sector = { id: site.id, orbit: site.way }
            const t = tour * 19 + j * 2
            yard.draw(sim, t, 0.04, w, h, v, 0)
            yard.draw(sim, t + 1, 0.2, w, h, v, 0)
            const { geometries, textures } = gl.info.memory
            list.push([geometries, textures])
            yard.exit()
          }
          trips.push(list)
        }
        gl.dispose()
        return { angles, trips }
      },
      { catalog, subjects },
    )
    console.log(JSON.stringify(data.angles), JSON.stringify(data.trips))
    for (const point of data.angles) {
      assert.ok(point.covered > 7900 && point.empty > 14000)
      assert.equal(point.wrong, 0)
    }
    assert.deepEqual(data.trips[2], data.trips[1])
    console.log('PASS real WebGL limb, 8 sites × 3 camera positions, no growth on the 3rd circuit')
  },
  { states: [{ Docked: true }] },
)
