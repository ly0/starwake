import * as T from 'three'
import { hull } from './hulls.js'
import { shipLength } from './vessels.js'
import { skyTexture } from './skytexture.js'

const v = (x, y, z) => new T.Vector3(x, y, z)
const up = v(0, 1, 0)
const radians = Math.PI / 18000
const yawOf = (c) => Math.PI / 2 - (c.yaw || 1318) * radians
const point = (c) => v(c.x, c.z, -c.y)

// Celestial background at optical infinity. This sphere is a lighting
// reference, not a body in the recorded grid or a selectable contact.
export function backdrop(scene, repaint) {
  const sky = new T.Group()
  const veil = skyTexture('vela', true, repaint)
  veil.colorSpace = T.SRGBColorSpace
  const paint = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: { skyPlate: { value: veil } },
    vertexShader: `
      varying vec3 look;
      varying vec2 coords;
      void main(){
        look = position;
        coords = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 look;
      varying vec2 coords;
      uniform sampler2D skyPlate;
      void main(){
        vec3 n=normalize(look);
        // Blend the edges of a non-repeating sky plate through a second,
        // direction-based reading so replay orbits have no meridian seam.
        vec2 edgeUV=min(coords,1.-coords);
        float span=smoothstep(0.,.085,edgeUV.x)*smoothstep(0.,.115,edgeUV.y);
        vec3 seam=texture2D(skyPlate,vec2(.42+.29*n.z,.47+.37*n.y)).rgb;
        vec3 dust=mix(seam,texture2D(skyPlate,coords).rgb,span);
        vec3 base=vec3(.002,.006,.014) + dust*vec3(.44,.49,.65);
        float light=length(n-normalize(vec3(-.07,.015,-1.)));
        base+=vec3(1.,.56,.28)*(.007/(.002+light*light)+.04*exp(-light*6.));
        base+=vec3(2.,1.5,.98)*(1.-smoothstep(.008,.015,light));
        vec3 axis=normalize(vec3(-.28,-.91,-1.));
        float radius=length(n-axis);
        float edge=radius-.592;
        float sunlit=smoothstep(-.65,.06,n.x+.08);
        float haze=exp(-abs(edge)*53.);
        float day=.07+.93*sunlit;
        vec3 rim=vec3(.28,.63,1.)*haze*1.5;
        rim+=vec3(.93,1.,1.)*exp(-abs(edge)*370.)*1.8;
        vec3 ocean=vec3(.004,.012,.028)+dust*vec3(.055,.12,.15)*day;
        ocean+=vec3(.04,.16,.36)*exp(-abs(edge)*12.)*day;
        base=mix(ocean,base,smoothstep(-.001,.001,edge));
        gl_FragColor=vec4(base + rim*day,1.);
        #include <colorspace_fragment>
      }`,
  })
  const sphere = new T.Mesh(new T.SphereGeometry(720, 64, 40), paint)
  sphere.renderOrder = -10
  sky.add(sphere)
  const coords = [],
    colors = []
  let seed = 173813
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 14500; i++) {
    const h = noise() * 2 - 1,
      t = noise() * Math.PI * 2,
      a = Math.sqrt(1 - h * h)
    const dir = v(a * Math.cos(t), h, a * Math.sin(t))
    if (dir.distanceTo(v(-0.28, -0.91, -1).normalize()) < 0.611) continue
    coords.push(...dir.multiplyScalar(685).toArray())
    const light = 0.17 + noise() ** 6 * 1.6
    colors.push(light * (0.57 + 0.46 * noise()), light * 0.82, light)
  }
  const stars = new T.BufferGeometry()
  stars.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  stars.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const dots = new T.PointsMaterial({
    vertexColors: true,
    size: 1.28,
    sizeAttenuation: false,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const points = new T.Points(stars, dots)
  points.renderOrder = -9
  sky.add(points)
  scene.add(sky)
  return {
    sky,
    dispose() {
      stars.dispose()
      dots.dispose()
      veil.dispose()
      sphere.geometry.dispose()
      paint.dispose()
    },
  }
}

// Renderer disposal unregisters buffers and textures, but a shared material
// would keep its renderer and canvas alive through the dispose listener.
// Own the paint in this room only. Hull geometry and atlas images still share
// the flight cache. The plume shaders already belong to the individual hull.
function isolatePaint(ship) {
  // Both levels of detail arrive asynchronously, replacing the first group.
  const layer = ship.obj.children[0]
  if (layer === ship.layer) return
  ship.layer = layer
  layer?.traverse((part) => {
    const stock = part.material
    if ((!stock?.isMeshBasicMaterial && !stock?.isMeshStandardMaterial) || ship.paint.has(stock)) return
    const paint = stock.clone()
    paint.customProgramCacheKey = stock.customProgramCacheKey
    paint.onBeforeCompile = stock.onBeforeCompile
    if (stock.bumpMap) {
      // The fallback shader computes the plate depth from the hull scale.
      paint.onBeforeRender = (...args) => {
        const depth = stock.bumpScale
        stock.onBeforeRender(...args)
        paint.bumpScale = stock.bumpScale
        stock.bumpScale = depth
      }
    }
    ship.paint.add(paint)
    part.material = paint
  })
}

// World units are kilometres. Use the same rigid lengths, heading axes,
// nozzle rig and near/far meshes as exterior flight. Only the lens moves.
export function dutyScene(canvas, catalog, invalidate) {
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  const cam = new T.PerspectiveCamera(27, 1, 0.004, 1000)
  const scene = new T.Scene()
  const ships = new Map()
  const bulb = (rgb, intensity, x, y, z) => {
    const source = new T.DirectionalLight(rgb, intensity)
    source.position.set(x, y, z)
    scene.add(source)
  }
  scene.add(new T.HemisphereLight(0xc7dcf7, 0x7b665d, 1.06))
  bulb(0xffdfb0, 4.15, 2, 3, -3)
  bulb(0xa4d9ff, 2.22, -2, 1, 2)
  bulb(0xf59663, 1.02, -2, -1, -1)
  gl.toneMapping = T.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.21
  let gone = false
  const repaint = () => {
    if (!gone) invalidate()
  }
  const { sky, dispose } = backdrop(scene, repaint)
  let width = 0,
    height = 0,
    ratio = 0,
    bounds,
    source
  function element(c) {
    let current = ships.get(c.key)
    if (!current || current.id !== c.model) {
      if (current) remove(current)
      const obj = hull(c.model, true)
      const extent = shipLength(c.model, catalog) / 1000
      obj.scale.setScalar(extent / 10)
      scene.add(obj)
      current = { obj, id: c.model, extent, loaded: false, paint: new Set() }
      const slot = current
      obj.userData.detail.then((ok) => {
        slot.loaded = ok
        repaint()
      })
      ships.set(c.key, current)
    }
    return current
  }
  function remove(a) {
    scene.remove(a.obj)
    for (const paint of a.paint) paint.dispose()
    a.paint.clear()
    a.obj.userData.release?.()
  }
  function reset(tape) {
    for (const a of ships.values()) remove(a)
    ships.clear()
    source = tape
    const box = new T.Box3()
    for (const group of tape.frames) for (const c of group) box.expandByPoint(point(c))
    bounds = box.getBoundingSphere(new T.Sphere())
    bounds.radius += 0.4
    const first = tape.frames.find((f) => f.some((c) => c.peer >= 0)) || tape.frames[0]
    const lead = first.find((c) => c.peer >= 0) || first[0]
    // Set a single orientation per case. The stars stay put during orbit,
    // playback, changes of subject and all person-to-person camera cuts.
    sky.rotation.order = 'YXZ'
    sky.rotation.y = yawOf(lead) + 0.66
    sky.rotation.x = -0.22
  }
  function draw(tape, rows, selected, view, w, h, ms) {
    if (source !== tape) reset(tape)
    const px = Math.min(devicePixelRatio, 1.8)
    if (w !== width || h !== height || px !== ratio) {
      width = w
      height = h
      ratio = px
      gl.setPixelRatio(px)
      gl.setSize(w, h, false)
      cam.aspect = w / h
    }
    for (const a of ships.values()) a.obj.visible = false
    let complete = true
    for (const c of rows) {
      const a = element(c)
      const focused = selected?.key === c.key && !view.wide
      if (focused && !a.inspected) {
        a.inspected = true
        a.fine = false
        a.obj.userData.inspect().then((ok) => {
          a.fine = ok
          repaint()
        })
      }
      if (focused ? !a.fine : !a.loaded) complete = false
      isolatePaint(a)
      a.obj.visible = true
      a.obj.position.copy(point(c))
      a.obj.rotation.set(0, yawOf(c), c.pitch * radians, 'YXZ')
      a.obj.userData.animate?.(ms / 1000, Math.min(1, (c.movement || 0) * 1.2))
    }
    const a = Math.tan((cam.fov * Math.PI) / 360)
    const target = selected && !view.wide ? point(selected) : bounds.center
    let dist
    if (selected && !view.wide) {
      const slot = ships.get(selected.key)
      dist = ((slot.extent * Math.max(0.5, 0.714 / cam.aspect)) / a) * view.zoom
      if (selected.model === 20) target.y += slot.extent * 0.052
      cam.position
        .copy(v(0, Math.sin(view.pitch), Math.cos(view.pitch)))
        .applyAxisAngle(up, yawOf(selected) + view.spin)
    } else {
      dist = (bounds.radius * 1.44) / (Math.min(1, cam.aspect) * a)
      cam.position.copy(v(-0.21, 0.96, 0.26).normalize())
    }
    cam.position.multiplyScalar(dist).add(target)
    cam.lookAt(target)
    cam.near = Math.max(0.001, dist / 110)
    cam.far = Math.max(1000, dist + 2 * bounds.radius + 10)
    cam.updateProjectionMatrix()
    sky.position.copy(cam.position)
    gl.render(scene, cam)
    canvas.dataset.loaded = complete ? 'yes' : 'pending'
    const pins = rows.map((c) => {
      const coord = point(c).project(cam)
      return {
        key: c.key,
        x: ((1 + coord.x) * width) / 2,
        y: ((1 - coord.y) * height) / 2,
        visible: Math.abs(coord.z) < 1,
      }
    })
    return { pins, span: (dist * a * 2 * width) / height }
  }
  return {
    draw,
    release() {
      gone = true
      for (const a of ships.values()) remove(a)
      ships.clear()
      dispose()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
