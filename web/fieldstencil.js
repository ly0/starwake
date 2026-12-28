import * as T from 'three'

// Public equipment classes only. A visitor can read the paint on a box
// without learning an owner's name, a private stock level or a route.
const codes = {
  center: ['CC', '指挥中心'],
  mine: ['MK', '井口采掘'],
  ecu: ['EX', '开采控制'],
  basic: ['F1', '初级加工'],
  advanced: ['F2', '高级加工'],
  tech: ['F3', '高精制造'],
  storage: ['ST', '集装仓储'],
  pad: ['LC', '货运发射'],
  entry: ['01', '人员通道'],
  shaft: ['', ''],
  freight: ['SW', ''],
  rating: ['', ''],
  load: ['', ''],
  danger: ['', ''],
}
const labels = Object.keys(codes)
const cell = 384,
  height = 106,
  columns = 3,
  rows = Math.ceil(labels.length / columns)
function plates() {
  if (typeof document === 'undefined') return new T.MeshStandardMaterial()
  const page = document.createElement('canvas')
  page.width = cell * columns
  page.height = height * rows
  const pen = page.getContext('2d')
  let seed = 65
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const paper = '#dcd7bf',
    ink = '#20292d',
    gold = '#e5a43b'
  function fill(c, ...args) {
    pen.fillStyle = c
    pen.fillRect(...args)
  }
  function print(c, size, x, y, s) {
    pen.fillStyle = c
    pen.font = 'bold ' + size + 'px "Arial Narrow","PingFang SC",sans-serif'
    pen.fillText(s, x, y)
  }
  for (const [i, key] of labels.entries()) {
    pen.save()
    pen.translate((i % columns) * cell, Math.floor(i / columns) * height)
    pen.beginPath()
    pen.rect(4, 4, cell - 8, height - 8)
    pen.clip()
    const [code, text] = codes[key]
    if (key === 'shaft' || key === 'danger') {
      fill(ink, 4, 4, cell - 8, height - 8)
      pen.save()
      pen.transform(1, 0, -0.27, 1, 0, 0)
      for (let j = 0; j <= cell + 40; j += 47) fill(gold, j, 7, 23, height - 14)
      pen.restore()
    } else if (key === 'freight') {
      fill(paper, 6, 5, 235, 99)
      print(ink, 71, 22, 78, code)
      fill(ink, 153, 15, 8, 76)
      print(ink, 27, 171, 44, '45')
      print(ink, 27, 171, 82, 'G1')
      for (let j = 250; j < 370; j += 4 + Math.floor(random() * 6))
        fill(paper, j, 14, 1 + Math.floor(random() * 4), 77)
    } else if (key === 'load') {
      fill(gold, 5, 5, cell - 10, height - 10)
      print(ink, 79, 16, 81, '⚠')
      print(ink, 49, 114, 73, key === 'load' ? '高压危险' : '注意起吊')
    } else {
      const short = key === 'entry'
      fill(ink, 4, 4, cell - 8, height - 8)
      fill(short ? paper : gold, 8, 8, 123, height - 16)
      print(ink, 68, 19, 77, code)
      print(paper, 41, 154, 64, text)
      for (let j = 0; j < 12; j++) fill(j < 5 ? gold : '#75838c', 157 + 17 * j, 76, 14, 9)
      for (const a of [12, cell - 12])
        for (const b of [12, height - 12]) fill('#636966', a - 2, b - 2, 5, 5)
    }
    for (let k = 0; k < 562; k++) {
      pen.globalAlpha = 0.17 + random() * 0.39
      fill(k % 3 ? ink : '#815d42', random() * cell, random() * height, random() * 4, random() * 3)
    }
    pen.restore()
  }
  const map = new T.CanvasTexture(page)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshStandardMaterial({ map, alphaTest: 0.47, roughness: 0.68, metalness: 0.17 })
  mat.addEventListener('dispose', () => map.dispose())
  return mat
}

export function stencils(assets, marks) {
  const p = [],
    uv = [],
    indices = []
  for (const [i, [text, x, y, z, w, h]] of marks.entries()) {
    const index = labels.indexOf(text)
    const u = (index % columns) / columns,
      v = 1 - Math.floor(index / columns) / rows,
      k = i * 4
    p.push(
      x - w * 0.5,
      y - h * 0.5,
      z,
      x + w * 0.5,
      y - h * 0.5,
      z,
      x - w * 0.5,
      y + h * 0.5,
      z,
      x + w * 0.5,
      y + h * 0.5,
      z,
    )
    uv.push(u, v - 1 / rows, u + 1 / columns, v - 1 / rows, u, v, u + 1 / columns, v)
    indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const signs = new T.Mesh(geo, (assets.badges ??= plates()))
  signs.name = 'Equipment markings'
  signs.receiveShadow = true
  return signs
}
