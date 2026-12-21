import * as T from 'three'

// One sheet for all backlit nameplates. Redraw only when the new field
// texture is accepted so the terminal and the pad always give the same ID.
const labels = {
  tower: ['塔台', 'TWR'],
  hangar: ['机库', 'BAY'],
  fuel: ['燃料', 'FUEL'],
  reef: ['温室', 'BIO'],
  array: ['中继', 'COM'],
}
const fields = Object.keys(labels)

export function fieldPlates(signs) {
  if (!signs?.length) return
  const sheet = document.createElement('canvas')
  sheet.width = 512
  sheet.height = 512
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
      uv.push((u * 506 + 3) / 512, 1 - (row * 100 + 5 + (1 - v) * 90) / 512)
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
    ctx.fillRect(0, 0, 512, 512)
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
