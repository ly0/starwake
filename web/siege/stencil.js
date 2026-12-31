import * as T from 'three'

// An unlit mask for paint on the plates, never a luminous screen. R is
// porcelain enamel, G is ochre paint and B is the raised fastening edge.
export function bayMarks() {
  const canvas = document.createElement('canvas')
  const width = 384,
    height = 160
  canvas.width = width * 8
  canvas.height = height * 4
  const g = canvas.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < 32; i++) {
    g.save()
    g.translate((i % 8) * width, (3 - Math.floor(i / 8)) * height)
    g.fillStyle = '#d00000'
    g.save()
    g.translate(157, 131)
    g.scale(1.21, 1.09)
    g.font = '900 129px sans-serif'
    g.textAlign = 'center'
    g.fillText(String(i + 1).padStart(2, '0'), 0, 0)
    g.restore()
    g.fillRect(268, 44, 65, 8)
    for (let j = 0; j < 9; j++) g.fillRect(268 + j * 7, 65, 4, 6 + 15 * (1 - ((j + i) % 3) * 0.31))
    g.fillStyle = '#00dc00'
    g.fillRect(31, 23, 12, 114)
    for (let j = 0; j < 4; j++) {
      const x = 258 + j * 19
      g.beginPath()
      g.moveTo(x, 129)
      g.lineTo(x + 15, 98)
      g.lineTo(x + 26, 98)
      g.lineTo(x + 11, 129)
      g.fill()
    }
    g.fillStyle = '#000'
    g.fillRect(92, 76, 152, 4)
    g.fillStyle = '#0000ab'
    for (const u of [18, width - 24]) for (const v of [17, height - 23]) g.fillRect(u, v, 6, 6)
    g.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}
