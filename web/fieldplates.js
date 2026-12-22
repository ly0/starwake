import * as T from 'three'
import { districts } from './flightcards.js'
import { deckSignal } from './approachlights.js'
import { concourse } from './yardroads.js'

// One sheet for all backlit nameplates. Redraw only when the new field
// texture is accepted so the terminal and the pad always give the same ID.
const labels = {
  tower: ['塔台', 'TWR'],
  hangar: ['机库', 'BAY'],
  fuel: ['燃料', 'FUEL'],
  reef: ['温室', 'BIO'],
  array: ['中继', 'COM'],
  atrium: ['航站', 'HALL'],
}
const fields = Object.keys(labels)

export function fieldPlates(signs) {
  if (!signs?.length) return
  const sheet = document.createElement('canvas')
  sheet.width = 512
  sheet.height = Math.ceil((fields.length * 100) / 128) * 128
  const ctx = sheet.getContext('2d')
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const position = [],
    index = [],
    uv = [],
    normals = []
  for (const {
    group,
    width,
    yaw,
    at: [x, y, z],
  } of signs) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      k = position.length / 3
    const row = fields.indexOf(group)
    if (row < 0) throw Error('未知的测站门牌')
    // At the north relay the local +Z face is parallel to the pad
    // and its right edge points east. The other doors rotate from it.
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const step = width * (u - 0.5)
      position.push(x + s * step, y + width * 0.178 * (v - 0.5), z - c * step)
      normals.push(c, 0, s)
      uv.push((u * 506 + 3) / 512, 1 - (row * 100 + 5 + (1 - v) * 90) / sheet.height)
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const enamel = new T.MeshStandardMaterial({
    map,
    metalness: 0.25,
    roughness: 0.62,
    emissiveMap: map,
    emissive: 0xdddddd,
  })
  const mesh = new T.Mesh(geometry, enamel)
  mesh.name = 'Survey station plates'
  mesh.receiveShadow = true
  let current = -1
  function number(site) {
    if (current === site) return
    const accent = ['#ffbb59', '#75d6d8', '#ff8b62'][site]
    ctx.fillStyle = '#111f2d'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.textAlign = 'left'
    for (const [r, key] of fields.entries()) {
      const y = r * 100
      const [zh, en] = labels[key]
      ctx.fillStyle = accent
      ctx.fillRect(6, y + 7, 148, 86)
      ctx.fillStyle = '#111d29'
      ctx.font = '900 63px "Arial Black",sans-serif'
      ctx.fillText(String.fromCharCode(65 + site) + '0' + (site + 1), 14, y + 74, 128)
      ctx.fillStyle = '#eff7f6'
      ctx.font = '800 66px system-ui,sans-serif'
      ctx.fillText(zh, 176, y + 75, 142)
      ctx.fillStyle = '#afc6ce'
      ctx.font = '800 44px Arial,sans-serif'
      ctx.fillText(en, 344, y + 66, 124)
      ctx.fillStyle = accent
      ctx.fillRect(489, y + 15, 11, 70)
    }
    map.needsUpdate = true
    current = site
  }
  return {
    mesh,
    number,
    dispose() {
      map.dispose()
      enamel.dispose()
      geometry.dispose()
    },
  }
}

// The passenger hall repeats the local transponder signal on its board.
// Repaint only on handover or signal transition, never on a timer.
const states = {
  parked: ['已停靠', '#98cef8'],
  hold: ['暂缓着陆', '#ffc177'],
  approach: ['进近引导', '#92cbea'],
  clear: ['净空确认', '#87edd4'],
}
export function arrivalBoard(c, display) {
  if (!display) return null
  const [x, y, z, width] = display
  const [east, north] = concourse(c.terrain)
  const angle = Math.atan2(east, -north)
  const sheet = document.createElement('canvas')
  sheet.width = 816
  sheet.height = 342
  const ctx = sheet.getContext('2d')
  const texture = new T.CanvasTexture(sheet)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const surface = new T.MeshBasicMaterial({ map: texture, toneMapped: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(width * 0.963, width * 0.402), surface)
  mesh.name = 'Terminal signal'
  mesh.rotation.y = angle + Math.PI
  mesh.position.set(x, y, z - 0.306).applyAxisAngle(new T.Vector3(0, 1, 0), angle)
  mesh.position.x += east
  mesh.position.z -= north
  let saved
  function paint(i, state, at) {
    const code = deckSignal(c, i, state, at)
    if (saved === code + i) return
    saved = code + i
    const [label, ink] = states[code]
    ctx.fillStyle = '#0b2232'
    ctx.fillRect(0, 0, 816, 342)
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, 14, 342)
    ctx.fillRect(42, 29, 222, 126)
    ctx.fillStyle = '#0c2531'
    ctx.font = '900 87px "Arial Black",sans-serif'
    ctx.fillText(['A-01', 'B-02', 'C-03'][i], 53, 125, 195)
    ctx.fillStyle = '#d7f3ff'
    ctx.font = 'bold 82px system-ui,sans-serif'
    ctx.fillText(districts[c.terrain]?.[i] || '观测站', 304, 119, 460)
    ctx.fillStyle = '#426072'
    ctx.fillRect(43, 184, 721, 5)
    ctx.fillStyle = ink
    ctx.font = '800 79px system-ui,sans-serif'
    ctx.fillText(label, 49, 290, 386)
    ctx.fillStyle = '#b1cbd7'
    ctx.font = 'bold 53px system-ui,sans-serif'
    ctx.fillText(Math.round(c.chart.sites[i].h) + ' m', 498, 281, 264)
    texture.needsUpdate = true
  }
  return {
    mesh,
    paint,
    dispose() {
      mesh.geometry.dispose()
      surface.dispose()
      texture.dispose()
      sheet.width = sheet.height = 0
    },
  }
}
