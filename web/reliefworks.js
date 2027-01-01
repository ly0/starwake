import * as T from 'three'
import { offsetPoint, hasLanding, rangeBearing } from './geodesy.js'
import { onSheet } from './reliefgrid.js'
import { plantAt } from './factorymark.js'
import { buildPlots } from './fieldplant.js'
import { serviceRoutes, yardRoads } from './yardroads.js'
import { portMesh } from './rangeport.js'
import { millYard } from './millworks.js'
import { planWorks } from './monuments.js'
import { assembleTerminal } from './foundry.js'
import { foundryPaint } from './foundrypaint.js'
import { castMask } from './yardshade.js'
import { floodlights } from './docklight.js'
import { padMarkings } from './padmarkings.js'

// Keep the survey geometry in the harbour's own tangent frame. No scaling
// or moving the buildings to keep them visible at the previous map zoom.
function pose(matrix, c, point, at) {
  const [x, z] = onSheet(point, at, c.R)
  const [u, v] = onSheet(point, offsetPoint(at, 10, 0, c.R), c.R)
  return matrix.makeRotationY(-Math.atan2(v - z, u - x)).setPosition(x, 0, z)
}

function apron(c, group, index, remove) {
  const paint = (side, draw, rise, size, round = false) => {
    const film = document.createElement('canvas')
    film.width = film.height = side
    draw(film)
    const texture = new T.CanvasTexture(film)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    const material = new T.MeshStandardMaterial({
      map: texture,
      alphaTest: round ? 0 : 0.45,
      roughness: 0.86,
    })
    const geo = round ? new T.CircleGeometry(size, 112) : new T.PlaneGeometry(size, size)
    const mesh = new T.Mesh(geo, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = rise
    mesh.receiveShadow = true
    group.add(mesh)
    remove.push(() => {
      texture.dispose()
      geo.dispose()
      material.dispose()
    })
  }
  paint(
    1024,
    (film) => {
      const g = film.getContext('2d')
      g.scale(0.5, 0.5)
      padMarkings(film, { site: index, seed: c.seed, body: c.chart.body })
    },
    4.399,
    33.23,
    true,
  )
  paint(
    1024,
    (film) => {
      const g = film.getContext('2d')
      g.translate(512, 512)
      g.scale(4, 4)
      const roads = plantAt(c.chart, index) ? yardRoads : serviceRoutes
      g.lineCap = 'round'
      function asphalt(w, color, r) {
        g.beginPath()
        for (const [x, z, u, v] of roads) {
          g.moveTo(x, z)
          g.lineTo(u, v)
        }
        g.moveTo(r, 0)
        g.arc(0, 0, r, 0, Math.PI * 2)
        g.strokeStyle = color
        g.lineWidth = w
        g.stroke()
      }
      asphalt(13, '#635f53', 45)
      asphalt(11.9, '#2c363b', 45)
      asphalt(0.34, '#d89f42', 50.1)
      g.setLineDash([2, 4])
      asphalt(0.25, '#eeeecc', 45)
    },
    0.084,
    256,
  )
}

function industrialSite(c, index, parent, remove, pieces) {
  const group = new T.Group()
  group.name = 'Port ' + index
  group.position.y = c.chart.sites[index].h
  parent.add(group)
  if (pieces) {
    const paint = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.17, roughness: 0.63 })
    const lamp = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.78, 1.65, 1.53) })
    remove.push(() => {
      paint.dispose()
      lamp.dispose()
    })
    for (const { geometry, pivot, name, light } of pieces) {
      // The flight renderer owns the source buffers and can close first.
      const g = geometry.clone()
      const m = new T.Mesh(g, light ? lamp : paint)
      m.position.copy(pivot)
      m.name = name
      m.receiveShadow = m.castShadow = !light
      group.add(m)
      remove.push(() => g.dispose())
    }
  }
  apron(c, group, index, remove)
  const code = plantAt(c.chart, index)
  if (code) {
    const mill = millYard(group)
    mill.update(code, 0, 248, c.chart.air, new T.Vector3())
    remove.push(() => mill.dispose())
  }
}

export function surveyWorks(c, tile, root, pieces, axis, cover, repaint, saver) {
  const sky = { survey: true, storm: { value: new T.Vector4() } }
  let retired = false
  // The map redraws only on changes. Invalidate a cached exposure after
  // the live cladding, fittings and local light field have finished baking.
  function light(promise, complete) {
    promise
      ?.then(() => {
        if (retired) return
        complete?.()
        repaint()
      })
      .catch(() => {})
  }
  const remove = []
  const { chart } = c
  function local(at, bound) {
    const [x, z] = onSheet(tile.centre, at, c.R)
    if (Math.max(Math.abs(x), Math.abs(z)) > tile.radius + bound) return
    const group = new T.Group()
    group.matrixAutoUpdate = false
    pose(group.matrix, c, tile.centre, at)
    root.add(group)
    return group
  }
  // A fresh pose comes from the same plan as the flight renderer. Store
  // only the rigid works, without vapour, animated vehicles or light probes.
  for (const m of chart.monuments || []) {
    const here = local(m.at, 3900)
    if (!here) continue
    const bark = c.terrain === 7 ? cover.bark() : null
    const district = planWorks(c, m, bark).assemble(sky)
    remove.push(() => district.dispose())
    const site = district.root
    site.name = 'Monument ' + m.index
    site.position.y = m.datum
    site.rotation.y = -m.bearing
    here.add(site)
    site.updateWorldMatrix(true, false)
    const u = district.paint.uniforms
    u.toWorks.value.copy(site.matrixWorld).invert()
    u.keyDir.value.copy(axis)
    u.millSun.value = axis.y
    const range = Math.max(rangeBearing(tile.centre, m.at, c.R).range, tile.step * 110)
    const update = () => district.update(0, saver ? Math.max(6200, range) : range, 0, 1)
    update()
    light(site.userData.baked || district.paint.mat.userData.ready, update)
    site.traverse((a) => {
      if (a.isInstancedMesh) a.castShadow = !a.userData.reach
    })
  }
  for (const [index, site] of chart.sites.entries()) {
    if (!hasLanding(chart, index)) continue
    const here = local(site.at, 112)
    if (here && tile.step < 17) industrialSite(c, index, here, remove, pieces)
    if (!index && chart.terminal && chart.ports?.built & 1) {
      const frame = here || local(site.at, 8300)
      if (!frame) continue
      // Exclude the ordinary landing pad when none of the terminal spans
      // can enter the sheet, even at its lowest permitted pitch.
      const [east, south] = onSheet(site.at, tile.centre, c.R)
      const bearing = chart.terminal.bearing
      const along = Math.sin(bearing) * east - Math.cos(bearing) * south
      const across = Math.cos(bearing) * east + Math.sin(bearing) * south
      if (
        !chart.terminal.parts.some(
          (p) =>
            Math.hypot(p.center[0] - across, p.center[2] + along) <
            tile.radius * 1.55 + Math.hypot(p.size[0], p.size[2]) * 0.5,
        )
      )
        continue
      const paint = foundryPaint(undefined, true)
      const terminal = assembleTerminal(chart.terminal, paint.mat)
      const u = paint.shared
      u.yardFlux.value = floodlights(terminal.marks, terminal.fixtures, terminal.carriers)
      u.drivePose.value = terminal.flywheel.matrix
      u.keyDir.value.copy(axis)
      u.millSun.value = axis.y
      u.millLoad.value = 1
      u.millFire.value = 1
      terminal.root.position.y = chart.terminal.datum
      terminal.root.rotation.y = -chart.terminal.bearing
      for (const mesh of terminal.near) mesh.visible = tile.step < 7
      frame.add(terminal.root)
      terminal.root.updateWorldMatrix(true, false)
      u.localNormal.value.setFromMatrix4(terminal.root.matrixWorld).transpose()
      const occlusion = saver || tile.step > 75 ? null : castMask(terminal.cast, u.portMask, paint.mat)
      light(Promise.all([occlusion, paint.mat.userData.ready]))
      remove.push(() => {
        terminal.dispose()
        paint.dispose()
      })
    }
  }
  if (tile.step < 5 && chart.buildings?.length) {
    const plots = buildPlots(c, pose)
    const q = tile.centre
    plots.update(q, c.at(q), 0, 1)
    root.add(plots.root)
    remove.push(() => plots.dispose())
  }
  return () => {
    retired = true
    for (const dispose of remove) dispose()
  }
}

export function portPieces(c, point, span) {
  if (
    span > 4600 ||
    !c.chart.sites.some(
      (p, i) => hasLanding(c.chart, i) && Math.hypot(...onSheet(point, p.at, c.R)) < span * 1.5 + 125,
    )
  )
    return
  return portMesh()
}
