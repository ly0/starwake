// One context and one camera for all the yards. Project the rigid vertex
// positions on both axes, not a sphere, so a long thin broadside can be
// judged against the frontal silhouette without guessing at the scale.
import * as T from 'three'
import { decode, finish, plating } from './keel.js'
import { rollSteel } from './steel.js'
import { calibrate } from './keelscale.js'
import { paintwork, plumes } from './ship.js'
import { driveLights } from './torch.js'
import { rearrange } from './profilemesh.js'

export function bounds(positions, scale, matrix) {
  const e = matrix.elements
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    high = -Infinity
  for (const v of positions) {
    for (let i = 0; i < v.length; i += 3) {
      const x = e[0] * v[i] + e[4] * v[i + 1] + e[8] * v[i + 2]
      const y = e[1] * v[i] + e[5] * v[i + 1] + e[9] * v[i + 2]
      if (x < left) left = x
      if (x > right) right = x
      if (y < low) low = y
      if (y > high) high = y
    }
  }
  return {
    cx: 0.5 * (left + right) * scale,
    cy: 0.5 * (low + high) * scale,
    w: (right - left) * scale,
    h: (high - low) * scale,
  }
}

// Rotating about the vertical axis, a point projects to x in [-r,r].
// Its y extrema are y*cos(pitch) +/- r*abs(sin(pitch)). Fit the union
// once for the entire turn. This keeps the scale bar still, even on a
// very long, narrow hull viewed head-on.
export function turnBounds(positions, scale, pitch) {
  let width = 0,
    low = Infinity,
    high = -Infinity
  const c = Math.cos(pitch),
    s = Math.abs(Math.sin(pitch))
  for (const v of positions)
    for (let i = 0; i < v.length; i += 3) {
      const r = Math.sqrt(v[i] * v[i] + v[i + 2] * v[i + 2]),
        y = c * v[i + 1]
      width = Math.max(width, r)
      high = Math.max(high, y + s * r)
      low = Math.min(low, y - s * r)
    }
  return { cx: 0, cy: (high + low) * scale * 0.5, w: width * scale * 2, h: (high - low) * scale }
}

async function model(ship, signal) {
  const packed = document.documentElement.dataset.mesh === 'gzip'
  const path = 'media/hulls/' + ship.model + (packed ? '.swh' : '.bin')
  const data = await fetch(path, { signal })
  if (!data.ok) throw Error('HTTP ' + data.status)
  if (!packed) return data.arrayBuffer()
  const source = await new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return rearrange(source, true)
}

export function studio(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0, 0)
  renderer.autoClear = false
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 66)
  camera.position.z = 24
  scene.add(new T.HemisphereLight(0xc2ddff, 0x9a7c68, 0.89))
  for (const [color, energy, x, y, z] of [
    [0xffe9c1, 3.55, 3, 4, -1.2],
    [0x9abfff, 1.23, -4, 0.9, 2],
    [0x81cdff, 0.89, 1.6, 2.7, 4],
    [0xff9363, 1.68, -1, 0.38, -2.7],
  ]) {
    const lamp = new T.DirectionalLight(color, energy)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  const outline = new T.MeshBasicMaterial({ color: 0xd2ecf2, toneMapped: false, side: T.DoubleSide })
  const paint = new Map()
  const weather = paintwork()
  plating({ map: weather })
  const ready = rollSteel()
  const stock = new Map()
  const selected = new Set()
  const matrix = new T.Matrix4()
  let fitted = []
  function coat(length) {
    const pitch =
      length >= 6000 ? 3.8 : length >= 1900 ? 2.65 : length >= 780 ? 1.89 : length >= 310 ? 1.37 : 1
    if (!paint.has(pitch)) {
      const m = new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.53,
        metalness: 0.27,
        map: weather,
        bumpMap: weather,
      })
      finish(m, false, { value: new T.Color(-1, 0, 0) }, true, pitch)
      paint.set(pitch, m)
    }
    return paint.get(pitch)
  }
  function create(raw, ship) {
    const { wear, layers } = decode(raw, null)
    if (
      layers[0].attributes.position.count !== wear.length ||
      layers.reduce((n, g) => n + g.index.count, 0) !== 3 * ship.triangles
    )
      throw Error('Incorrect hull ' + ship.code)
    const root = new T.Group()
    layers[0].setAttribute('stripe', new T.BufferAttribute(wear, 1, true))
    const jet = plumes(ship.drives, ship.color)
    const running = driveLights(layers[1], jet, ship.drives, ship.yard)
    root.add(new T.Mesh(layers[0], coat(ship.length)), new T.Mesh(layers[1], running))
    const scale = calibrate(root)
    jet.scale.setScalar(scale)
    root.add(jet)
    const positions = layers.map((g) => g.attributes.position.array)
    return {
      root,
      jet,
      positions,
      scale,
      release() {
        running.dispose()
        jet.material.dispose()
        jet.geometry.dispose()
        for (const layer of layers) layer.dispose()
      },
    }
  }
  function discard() {
    for (const [id, h] of stock)
      if (!selected.has(id)) {
        h.release()
        stock.delete(id)
      }
  }
  function select(ships) {
    selected.clear()
    for (const { model } of ships) selected.add(model)
    // Retain the other three during a single-ship inspection, but release
    // all inactive geometry before switching to another class.
    if (ships.length !== 1 || !stock.has(ships[0].model)) discard()
    fitted = []
    renderer.setScissorTest(false)
    renderer.clear()
  }
  async function prepare(ship, signal) {
    if (stock.has(ship.model)) return
    const [bytes] = await Promise.all([model(ship, signal), ready])
    if (signal.aborted || !selected.has(ship.model)) return
    stock.set(ship.model, create(bytes, ship))
  }
  function resize(list) {
    const frame = canvas.getBoundingClientRect()
    const dpr = Math.min(devicePixelRatio || 1, 2)
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr)
    renderer.setSize(Math.max(1, frame.width), Math.max(1, frame.height), false)
    fitted = list.map(({ node, ship }) => {
      const b = node.getBoundingClientRect()
      return {
        ship,
        slot: node,
        x: b.left - frame.left,
        y: frame.bottom - b.bottom,
        width: b.width,
        height: b.height,
      }
    })
  }
  function draw({ yaw, pitch, same, ink, zoom, power, time, angle }) {
    const rotation = new T.Euler(pitch, yaw, 0, 'XYZ')
    matrix.makeRotationFromEuler(rotation)
    const turn = angle === 'custom'
    const key = (turn ? 'free' : yaw) + ',' + pitch
    const views = []
    let common = Infinity
    for (const f of fitted) {
      const row = stock.get(f.ship.model)
      if (!row || f.width < 1 || f.height < 1) continue
      if (row.key !== key) {
        row.box = turn
          ? turnBounds(row.positions, row.scale, pitch)
          : bounds(row.positions, row.scale, matrix)
        row.key = key
      }
      const box = row.box
      const metres = f.ship.length / 10
      const unit = Math.min((f.width * 0.92) / box.w, (f.height * 0.94) / box.h)
      common = Math.min(common, unit / metres)
      views.push({ ...f, box, row, unit, metres })
    }
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    scene.overrideMaterial = ink ? outline : null
    for (const { row, box, x, y, width, height, unit, metres, slot } of views) {
      const scale = (same ? common * metres : unit) * zoom
      slot.dataset.metres = (scale / metres).toFixed(6)
      row.root.rotation.copy(rotation)
      row.root.position.set(-box.cx, -box.cy, 0)
      row.jet.visible = power && !ink
      const u = row.jet.material.uniforms
      u.power.value = power ? 0.37 : 0.045
      u.stream.value = power ? time : 0
      camera.left = -(camera.right = width / (2 * scale))
      camera.bottom = -(camera.top = height / (2 * scale))
      camera.updateProjectionMatrix()
      renderer.setViewport(x, y, width, height)
      renderer.setScissor(x, y, width, height)
      scene.add(row.root)
      renderer.render(scene, camera)
      scene.remove(row.root)
    }
    renderer.setScissorTest(false)
    return same && views.length ? common * zoom : 0
  }
  function release() {
    selected.clear()
    discard()
    for (const m of paint.values()) m.dispose()
    outline.dispose()
    weather.dispose()
    renderer.dispose()
  }
  return { select, prepare, resize, draw, release }
}
