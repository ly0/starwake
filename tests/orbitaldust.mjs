// Run the real orbital resolve against a half-occluded sight line.
// This renderer and the readbacks belong only to the test pilot.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1230, 762)
    const rows = await p.evaluate(async () => {
      const T = await import('three')
      const { grain } = await import('./longlens.js')
      const { optics } = await import('./optics.js')
      const { hullLighting } = await import('./battlelight.js')
      const { fleetShadows } = await import('./fleetshadow.js')
      const { orbitalFragments } = await import('./ejecta.js')
      const check = (value, message) => {
        if (!value) throw Error(message)
      }
      const rows = []
      const w = 720,
        h = 420
      const noise = grain()
      for (const linear of [true, false]) {
        const canvas = document.createElement('canvas')
        const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })
        if (linear) {
          const ext = gl.getExtension.bind(gl)
          gl.getExtension = (key) => (key === 'EXT_clip_control' ? null : ext(key))
        }
        const gpu = new T.WebGLRenderer({ canvas, context: gl })
        gpu.setSize(w, h)
        if (!gpu.extensions.has('EXT_color_buffer_float')) {
          gpu.dispose()
          continue
        }
        const scene = new T.Scene()
        const eye = new T.PerspectiveCamera(50, w / h, 0.003, 950)
        const lens = optics(gpu, scene)
        lens.resize(true)
        const light = new T.DirectionalLight(0xffdbbc, 3)
        light.position.set(0.03, 0.04, -1).normalize()
        const center = [0, 0, 0]
        const sky = new T.Vector3(1, 0, 0)
        const map = fleetShadows(gpu, scene)
        const cover = new T.Mesh(new T.PlaneGeometry(0.2, 0.2), new T.MeshBasicMaterial({ color: 0 }))
        cover.position.set(0.1, 0, -0.1)
        scene.add(cover)
        const hull = new T.Group()
        const model = new T.Group()
        const skin = new T.Mesh(new T.BoxGeometry(9, 5, 3))
        hull.add(model)
        model.add(skin)
        hull.userData.shadowShell = () => skin
        hull.position.set(0, 0, -16)
        const actors = new Map()
        const sunlight = () => map.render(eye, center, light, sky, actors, hull, 0.35)
        const sample = hullLighting()
        const shader = {
          uniforms: {},
          fragmentShader: `
          void main(){
            vec3 n=vec3(0.,0.,-1.);
            float a=unblocked(vec3(0.,0.,0.),n);
            float b=unblocked(vec3(16.,0.,0.),n);
            gl_FragColor=vec4(a,b,0.,1.);
          }`,
        }
        sample.wire(shader)
        const panel = new T.Mesh(
          new T.PlaneGeometry(2, 2),
          new T.ShaderMaterial({
            ...shader,
            vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
          }),
        )
        const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
        const pixel = new Uint8Array(4)
        function shade() {
          sunlight()
          sample.use(scene)
          check(shader.uniforms.hasSun.value, 'no solar uniforms')
          gpu.render(panel, ortho)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          return [...pixel.slice(0, 2)]
        }
        const before = shade()
        hull.position.x = 16
        const after = shade()
        check(
          before[0] < 4 && before[1] > 251 && after[0] > 251 && after[1] < 4,
          'shadow did not follow the ship ' + [before, after],
        )
        sample.use(new T.Scene())
        check(!shader.uniforms.hasSun.value, 'shadow leaked to the hangar')
        function frame(enabled, x = 0) {
          eye.position.x = x
          cover.position.x = x + 0.1
          lens.dust(enabled && center, light, enabled && sunlight(), noise)
          lens.draw(scene, eye)
          const data = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
          return data
        }
        function distance(a, b, lo, hi) {
          let sum = 0
          for (let y = 0; y < h; y++) {
            for (let x = lo; x < hi; x++) {
              const i = 4 * (y * w + x)
              for (let c = i; c < i + 3; c++) sum += Math.abs(a[c] - b[c])
            }
          }
          return +(sum / (h * (hi - lo) * 3)).toFixed(3)
        }
        const black = frame(false)
        const first = frame(true)
        const away = frame(true, 13)
        const back = frame(true)
        const open = distance(black, first, 0, w / 2 - 8)
        const close = distance(black, first, w / 2 + 8, w)
        const change = distance(away, first, 0, w / 2 - 8)
        const returned = distance(first, back, 0, w)
        check(
          open > 3 && close < open * 0.11 && change > 2 && returned < 0.04,
          'dust resolve ' + [open, close, change, returned],
        )
        const drift = orbitalFragments(scene)
        drift(center, light, 0, noise, true)
        const ring = scene.getObjectByName('Orbital ejecta')
        const count = ring.children.reduce((sum, mesh) => sum + mesh.geometry.instanceCount, 0)
        const solid = frame(true)
        const fragments = distance(solid, first, 0, w / 2 - 8)
        check(
          count >= 20000 && ring.children.length === 3 && fragments > 0.12,
          'empty ejecta ' + [count, fragments],
        )
        drift(null, light, 0, noise, false)
        check(!ring.visible && distance(frame(false), black, 0, w) < 0.02, 'residual dust')
        check(map.render(eye, null) === null, 'retained shadow')
        sample.use(scene)
        check(!shader.uniforms.hasSun.value, 'retained solar uniforms')
        check(gl.getError() === gl.NO_ERROR, 'WebGL diagnostic')
        rows.push({ depth: canvas.dataset.depth, open, close, change, returned, fragments, count })
        lens.resize(false)
        gpu.dispose()
      }
      return rows
    })
    assert.deepEqual(errors, [])
    if (rows.length) assert.equal(rows[0].depth, 'linear')
    console.log(rows.length ? 'PASS orbital layers' : 'Float framebuffer unavailable', rows)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
