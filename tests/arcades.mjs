// Exercise the same material and indexed panels as the flight camera.
// Compare at a fixed eye. Reading the shader's intermediate channels
// separates interior parallax from movement of the outer lip.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(920, 610)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { createStation } = await import('./architecture.js')
      const { stationDesignCount } = await import('./harbours.js')
      const { exposeStructures, releaseSun } = await import('./sundial.js')
      const renderer = new T.WebGLRenderer({ antialias: false })
      const w = 576,
        h = 342
      renderer.setSize(w, h)
      const gl = renderer.getContext()
      const field = new T.Scene()
      const sun = new T.DirectionalLight(0xffdab0, 3.5)
      sun.position.set(-1, 1.36, 1.73)
      field.add(sun, new T.HemisphereLight(0xddeeff, 0x464256, 0.76))
      const cam = new T.PerspectiveCamera(44, w / h, 0.00003, 18)
      const size = w * h * 4
      function take(camera) {
        renderer.render(field, camera)
        const pixels = new Uint8Array(size)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        if (gl.getError()) throw Error('invalid station frame')
        return pixels
      }
      function compare(a, b, channel, where = () => true) {
        let n = 0
        for (let i = 0; i < size; i += 4) {
          if (!where(i)) continue
          const delta = Math.abs(a[i + channel] - b[i + channel])
          if (delta > 3) n++
        }
        return n
      }
      const probe = { value: 0 }
      const flat = { value: 0 }
      const unshaded = { value: 0 }
      // Keep the projection, the outer shell and the baked occlusion
      // unchanged. Zero just the slope of the eye ray into each opening.
      function witness(material) {
        const compile = material.onBeforeCompile
        material.onBeforeCompile = (shader, renderer) => {
          compile(shader, renderer)
          Object.assign(shader.uniforms, { probe, flatEye: flat, openSun: unshaded })
          shader.fragmentShader =
            'uniform float probe,flatEye,openSun;\n' +
            shader.fragmentShader
              .replace(',eye,localSun,front,', ',mix(eye,vec3(0.,0.,1.),flatEye),localSun,front,')
              .replace('float shade=.19+.81*solar;', 'float shade=.19+.81*mix(solar,1.,openSun);')
              .replace(
                '#include <opaque_fragment>',
                `if(probe>.5) {
                  gl_FragColor=vec4(inWell,glass,min(1.,dot(bulbs,vec3(3.))),1.);
                  return;
                }
                #include <opaque_fragment>`,
              )
        }
      }
      function locate(shell, kind) {
        cam.position.set(...(kind === 5 ? [-0.85, 0.83, 1.83] : [0.21, 0.136, 1.086]))
        cam.lookAt(0, 0, kind === 5 ? 0 : 0.6)
        cam.updateMatrixWorld()
        const ray = new T.Raycaster()
        ray.setFromCamera(new T.Vector2(0, 0), cam)
        const hit = ray.intersectObject(shell)[0]
        const normal = hit.face.normal.clone().transformDirection(shell.matrixWorld)
        const side = cam.position.clone().sub(hit.point).normalize()
        if (normal.dot(side) < 0) normal.negate()
        cam.position.copy(hit.point).addScaledVector(normal.lerp(side, 0.85).normalize(), 0.023)
        cam.lookAt(hit.point)
        cam.updateMatrixWorld()
        return hit.point
      }
      function measure(shell, kind) {
        const target = locate(shell, kind)
        const full = take(cam)
        probe.value = 1
        const a = take(cam)
        flat.value = 1
        const b = take(cam)
        const repeat = take(cam)
        flat.value = probe.value = 0
        unshaded.value = 1
        const open = take(cam)
        unshaded.value = 0
        const above = 0.0092
        const ortho = new T.OrthographicCamera((-above * w) / h, (above * w) / h, above, -above, 0.00003, 2)
        ortho.position.copy(cam.position)
        ortho.lookAt(target)
        take(ortho)
        const inside = (i) => a[i] > 252
        const outside = (i) => a[i] === 0
        const count = (check) => {
          let n = 0
          for (let i = 0; i < size; i += 4) if (check(i)) n++
          return n
        }
        return {
          kind,
          recess: count(inside),
          windows: count((i) => inside(i) && a[i + 1] > 96),
          fixed: compare(a, b, 0),
          drift: compare(a, b, 2, outside),
          parallax: compare(a, b, 2, inside),
          shade: compare(open, full, 1, inside),
          identical: compare(b, repeat, 2),
          restored: compare(full, take(cam), 1),
        }
      }
      function caps(shell) {
        // A chamfered end uses three consecutive quads sharing a centre
        // corner and two diagonals. Compare the duplicate UVs and the
        // projected area of all six triangles, including reversed lids.
        const { position: p, swCoat: c } = shell.geometry.attributes
        const read = (i) => new T.Vector3().fromBufferAttribute(p, i)
        const area = (u, v, w) => Math.abs((u.x - w.x) * (v.y - w.y) - (u.y - w.y) * (v.x - w.x))
        let count = 0
        let worst = 0
        for (let i = 0; i < c.count; i += 4) {
          const key = c.getX(i)
          if (key < 256) continue
          const uv = (j) => new T.Vector2(c.getY(i + j) / 65535, c.getZ(i + j) / 57600)
          const point = (j) => read(i + j)
          for (let j = 0; j < 12; j++)
            if (c.getX(i + j) !== key || p.getZ(i + j) !== p.getZ(i)) throw Error('split cap')
          for (const [j, k] of [
            [0, 4],
            [0, 8],
            [3, 5],
            [7, 9],
          ]) {
            if (!uv(j).equals(uv(k)) || !point(j).equals(point(k))) throw Error('torn cap')
          }
          let space = 0,
            texels = 0
          const pieces = []
          for (const j of [0, 4, 8])
            for (const offset of [1, 2]) {
              const k = j + offset
              const a = area(point(j), point(k), point(k + 1)),
                b = area(uv(j), uv(k), uv(k + 1))
              space += a
              texels += b
              pieces.push([a, b])
            }
          if (space <= 0 || texels <= 0) throw Error('zero area cap')
          for (const [a, b] of pieces) worst = Math.max(worst, Math.abs(a / space - b / texels))
          count++
          i += 8
        }
        return [count, worst]
      }
      let total = 0,
        error = 0
      const witnesses = []
      let seen = 0
      try {
        for (let n = 0; n < stationDesignCount; n++) {
          const hall = createStation(n)
          field.add(hall)
          const shell = hall.children[0].children.find((m) => m.geometry?.attributes.swPress)
          const [detail, ready] = await Promise.all([hall.userData.detail, shell.material.userData.ready])
          if (!detail || !ready.every(Boolean)) throw Error('missing finish ' + n)
          const [panels, areaError] = caps(shell)
          total += panels
          error = Math.max(error, areaError)
          witness(shell.material)
          field.updateMatrixWorld()
          exposeStructures(renderer, field, sun, { half: 0.006 })
          cam.position.set(0.35, 0.33, 1.43)
          cam.lookAt(0, 0, 0.29)
          const full = take(cam)
          if (!full.some((v, i) => i % 4 === 1 && v > 81)) throw Error('dark hull ' + n)
          if (n === 5 || n === 23) witnesses.push(measure(shell, n))
          seen++
          field.remove(hall)
          hall.traverse((obj) => {
            obj.geometry?.dispose()
            obj.material?.map?.dispose()
            obj.material?.dispose()
          })
        }
      } finally {
        releaseSun(renderer)
        renderer.dispose()
      }
      return { seen, total, error, witnesses }
    })
    console.log(report)
    assert.equal(report.seen, 25)
    assert.equal(report.total, 11784)
    assert(report.error < 0.0001)
    assert.equal(report.witnesses.length, 2)
    for (const m of report.witnesses) {
      assert(m.recess > 1024 && m.windows > 36)
      assert(m.parallax > 240 && m.shade > 200)
      assert.deepEqual([m.fixed, m.drift, m.identical, m.restored], [0, 0, 0, 0])
    }
    assert.deepEqual(errors, [])
    console.log('PASS station lighting, fixed reveal, interior parallax, sun occlusion and repeatability')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
