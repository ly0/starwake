import * as T from 'three'

// The ship, the animated beacons and the camera all use the same km frame.
// The port side pose keeps the superstructure behind the ship. The forward
// pose looks through the next light pair. Both can be interrupted at once.
const ease = (x) => T.MathUtils.smootherstep(x, 0, 1)
function fix(vec, point) {
  return vec.set(point[0] * 1e-6, point[2] * 1e-6, -point[1] * 1e-6)
}
const start = new T.Vector3(),
  end = new T.Vector3(),
  delta = new T.Vector3()
export function exitShot(a, mode, ship, length, w, h, cy, aim, clean, still) {
  fix(start, a.start)
  fix(end, a.end)
  delta.subVectors(end, start)
  const span = delta.length()
  if (span < 0.1) return null
  delta.normalize()
  aim.copy(ship)
  const ratio = Math.min(1, w / h)
  const progress = T.MathUtils.clamp((ship.dot(delta) - start.dot(delta)) / span, 0, 1)
  const t = still ? 0.42 : ease(progress)
  const chase = mode === 2
  const yaw =
    Math.atan2(delta.x, -delta.z) + (chase ? -0.107 : Math.PI + (0.62 - 0.32 * t) * Math.pow(ratio, 0.8))
  const pitch = (chase ? 0.147 : -0.147) + (chase ? 0.167 : 0.231 - 0.067 * t)
  const range = ((chase ? 2.57 : 1.74 + 0.72 * t) * length) / Math.pow(ratio, 0.81)
  const cx = clean ? 0.5 : w < 900 ? 0.498 : 0.455
  const y = clean ? 0.555 : w < 900 ? (h < 425 && w >= 650 ? 0.56 : 0.498) : 0.57
  return {
    yaw,
    pitch,
    range,
    ox: w * (cx + (chase ? 0 : 0.062 * ratio)),
    oy: h * (0.5 + y) - cy,
    fov: chase ? 48 : 40 + 4 * t,
  }
}

// Optical beacons drawn at fixed world positions. They are local projected
// flight aids and never become solid geometry or replicating game entities.
// The five pairs of swept forks have raised tips and two illuminated faces.
// Between them, lower lights at 190 m pitch give the eye a velocity scale.
function beacons() {
  const vertices = [],
    atts = [],
    lamps = [],
    marks = []
  function point(p, i, k, face = 1) {
    vertices.push(...p)
    atts.push(i, k, face)
  }
  for (let i = 0; i <= 20; i++) {
    for (const side of [-1, 1]) {
      const station = i % 5 === 0
      const spread = station ? 1.028 : 1
      const h = station ? 0.48 : 0.12
      const v = (x, y, z) => [side * (spread + x), y - 0.38, z]
      const bar = (a, b, width, depth, tint) => {
        const q = [a, b].map(([x, y, z]) => [
          v(x - width, y, z - depth),
          v(x + width, y, z - depth),
          v(x + width, y, z + depth),
          v(x - width, y, z + depth),
        ])
        const face = (a, b, c, d, k) => {
          for (const p of [a, b, d, d, b, c]) point(p, i, tint, k)
        }
        for (let j = 0; j < 4; j++) {
          const n = (j + 1) % 4
          face(q[0][j], q[0][n], q[1][n], q[1][j], [1, 0.5, 1, 0.78][j])
        }
        face(...q[1], 1)
        face(...q[0], 0.56)
      }
      const foot = station ? 0.09 : 0.034
      bar([foot, -0.085, -0.08], [0, h, 0], 0.016, 0.023, 0)
      bar([foot - 0.017, -0.08, -0.08], [-0.017, h, 0], 0.003, 0.014, 1)
      bar([0, h, 0], [0, h + 0.033, 0.004], 0.018, 0.024, 2)
      if (station) {
        bar([foot * 0.6, 0.075, -0.04], [-0.15, 0.075, 0.028], 0.01, 0.025, 1)
        bar([0.042, 0.2, 0.018], [0.145, h + 0.2, 0.083], 0.011, 0.016, 1)
        bar([0.145, h + 0.2, 0.083], [0.145, h + 0.224, 0.084], 0.012, 0.017, 2)
        for (let n = 0; n <= i / 5; n++) {
          bar([0.148, h - 0.02 - n * 0.057, 0], [0.204, h - 0.02 - n * 0.057 + 0.009, 0], 0.012, 0.018, 2)
        }
      } else {
        bar([0.03, -0.012, 0.015], [0.015, 0.016, 0.158], 0.009, 0.006, 1)
      }
      lamps.push(...v(0, h + 0.018, 0))
      marks.push(i, station ? 1 : 0.56)
    }
  }
  const shared = `
    uniform float breadth, progress, clock, brake, still, lengthKM;
    varying vec3 radiance;
    varying float visibility;
    vec4 positionBeacon(float id) {
      float at=id*lengthKM*.05;
      vec3 local=position*vec3(breadth,breadth,min(breadth,.25));
      local.z+=at;
      vec4 view=modelViewMatrix*vec4(local,1.);
      visibility=smoothstep(.32,1.17,-view.z/breadth)*smoothstep(.0,1.25,at-progress+1.4);
      float phase=fract(id*.18-clock*.43);
      float pulse=mix(.27,.95,smoothstep(.56,.99,phase))*(1.-still)+still*.65;
      float ahead=smoothstep(-.09,.03,at-progress);
      float gold=max(1.-step(.1,id),smoothstep(17.,20.,id)*brake);
      vec3 color=mix(vec3(.12,.74,1.), vec3(1.,.56,.15),gold);
      radiance=color*(.26+.71*ahead+.7*pulse);
      return projectionMatrix*view;
    }
  `
  const uniforms = {}
  for (const name of ['breadth', 'progress', 'clock', 'brake', 'still', 'lengthKM', 'pixels'])
    uniforms[name] = { value: 0 }
  const common = { uniforms, depthWrite: false, depthTest: true, transparent: true, toneMapped: false }
  const root = new T.Group()
  const bars = new T.BufferGeometry()
  bars.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  bars.setAttribute('face', new T.Float32BufferAttribute(atts, 3))
  const body = new T.Mesh(
    bars,
    new T.ShaderMaterial({
      ...common,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader:
        shared +
        `
      attribute vec3 face;
      varying float alpha;
      void main(){
        gl_Position=positionBeacon(face.x);
        alpha=face.y<.5?.58:face.y<1.5?.81:.98;
        radiance=(face.y<.5?radiance*.142:face.y<1.5?radiance*.85:radiance+vec3(.58))*face.z;
      }
    `,
      fragmentShader: `
      varying vec3 radiance;
      varying float visibility,alpha;
      void main(){
        gl_FragColor=vec4(radiance,alpha*visibility);
      }
    `,
    }),
  )
  const dots = new T.BufferGeometry()
  dots.setAttribute('position', new T.Float32BufferAttribute(lamps, 3))
  dots.setAttribute('mark', new T.Float32BufferAttribute(marks, 2))
  const glow = new T.Points(
    dots,
    new T.ShaderMaterial({
      ...common,
      blending: T.AdditiveBlending,
      vertexShader:
        shared +
        `
      attribute vec2 mark;
      uniform float pixels;
      void main(){
        gl_Position=positionBeacon(mark.x);
        gl_PointSize=clamp(pixels*mark.y*breadth*.41/max(.001,gl_Position.w),5.,106.);
      }
    `,
      fragmentShader: `
      varying vec3 radiance;
      varying float visibility;
      void main(){
        vec2 v=gl_PointCoord-.5;
        float r=length(v)*2.;
        float light=.35*pow(max(0.,1.-r),3.)+1.27*exp(-220.*r*r);
        light+=.22*exp(-abs(v.y)*78.)*max(0.,1.-r);
        gl_FragColor=vec4(radiance,light*visibility);
      }
    `,
    }),
  )
  root.add(body, glow)
  body.frustumCulled = glow.frustumCulled = false
  glow.renderOrder = body.renderOrder + 1
  return { root, uniforms }
}
export function outboundLights(scene, canvas) {
  let kit = null
  const mat = new T.Matrix4(),
    x = new T.Vector3(),
    y = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  function clear() {
    if (kit) kit.root.visible = false
    if (canvas.dataset.exitLights) delete canvas.dataset.exitLights
  }
  function prime() {
    if (kit) return
    kit = beacons()
    kit.root.visible = false
    scene.add(kit.root)
    return kit.root
  }
  function draw(a, ship, length, t, visible, still, pixels) {
    if (!visible || !a) return clear()
    prime()
    const { root, uniforms: u } = kit
    fix(root.position, a.start)
    delta.subVectors(fix(end, a.end), root.position)
    const span = delta.length()
    if (span < 0.1) return clear()
    delta.normalize()
    x.crossVectors(up, delta).normalize()
    y.crossVectors(delta, x)
    root.quaternion.setFromRotationMatrix(mat.makeBasis(x, y, delta))
    u.pixels.value = pixels
    u.breadth.value = Math.max(0.09, 0.55 * length)
    u.lengthKM.value = span
    u.progress.value = ship.position.dot(delta) - root.position.dot(delta)
    u.brake.value = a.phase === 'brake' ? 1 : 0
    u.still.value = still ? 1 : 0
    u.clock.value = t
    root.visible = true
    if (canvas.dataset.exitLights !== a.phase) canvas.dataset.exitLights = a.phase
  }
  return { clear, draw, prime }
}
