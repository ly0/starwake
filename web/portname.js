// Physical illuminated signs are part of the light batch. The first
// strip is white so the other lamps can share the material unchanged.
import { CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three'

function legend(title) {
  if (/医研|疗养|医疗/.test(title)) return ['医疗港', 'MEDICAL', '#98e8da']
  if (/岚港|商贸|交易|商港|贸易/.test(title)) return ['商贸港', 'EXCHANGE', '#99def8']
  if (/生态|环农|温室/.test(title)) return ['生态港', 'BOTANY', '#9bf0be']
  if (/能源|电场/.test(title)) return ['集能站', 'SOLAR', '#ffd788']
  if (/精炼|冶炼|矿物|冰采|冰库|船坞/.test(title)) return ['作业港', 'INDUSTRY', '#ffb969']
  if (/要塞|哨港/.test(title)) return ['警戒区', 'SECURITY', '#ffa77b']
  if (/学宫|光学|测绘|观测/.test(title)) return ['研究站', 'RESEARCH', '#bed2ff']
  return ['接驳港', 'TRANSIT', '#97dafa']
}
function print(ctx, title) {
  const [kind, letters, tint] = legend(title)
  const W = 1344,
    H = 192
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(64, 0)
  const line = (pairs, color, w) => {
    ctx.beginPath()
    for (const [x, y] of pairs) ctx.lineTo(x, y)
    ctx.lineWidth = w
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#264353')
  bg.addColorStop(0.65, '#0d202c')
  bg.addColorStop(1, '#163041')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1280, H)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 12, H)
  ctx.fillRect(24, 0, 8, H)
  if (letters === 'MEDICAL') {
    line(
      [
        [62, 99],
        [98, 99],
        [117, 53],
        [141, 146],
        [160, 92],
        [201, 92],
      ],
      tint,
      11,
    )
    line(
      [
        [73, 71],
        [124, 19],
        [187, 68],
      ],
      '#fad49c',
      8,
    )
    line(
      [
        [84, 126],
        [125, 171],
        [191, 121],
      ],
      '#fad49c',
      8,
    )
  } else {
    line(
      [
        [75, 145],
        [120, 35],
        [153, 106],
        [113, 106],
      ],
      tint,
      15,
    )
    line(
      [
        [173, 44],
        [153, 44],
        [190, 135],
        [117, 135],
      ],
      '#fff4d8',
      8,
    )
  }
  const font = ' "PingFang SC","Microsoft Yahei",sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#edfafb'
  ctx.font = '600 93px' + font
  ctx.fillText(title, 239, 101, 661)
  ctx.fillStyle = tint
  ctx.fillRect(936, 32, 4, 128)
  ctx.font = '600 52px' + font
  ctx.fillText(kind, 975, 72)
  ctx.font = '600 27px monospace'
  ctx.fillText(letters, 978, 127)
  for (let i = 0; i < 2; i++)
    line(
      [
        [1182 + i * 37, 59],
        [1211 + i * 37, 96],
        [1182 + i * 37, 133],
      ],
      i ? tint : '#56808f',
      12,
    )
  ctx.fillStyle = '#03122026'
  for (let k = 3; k < H; k += 4) ctx.fillRect(0, k, 1280, 1)
  ctx.restore()
}

export function markPort(group, lights, boards, name) {
  if (!boards.length || typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1344
  canvas.height = 192
  const ctx = canvas.getContext('2d', { alpha: false })
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const { geometry, material } = lights
  const uv = new Float32Array(geometry.attributes.position.count * 2)
  for (const [i, left, right] of boards) {
    const a = (65 + 1278 * left) / 1344,
      b = (65 + 1278 * right) / 1344
    uv.set([a, 0.018, b, 0.018, b, 0.982, a, 0.982], 2 * i)
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  material.map = map
  material.addEventListener('dispose', () => map.dispose())
  // Some scene caches are keyed only by design. Repainting the existing
  // texture keeps names local to the address while retaining the casting.
  group.userData.postName = (name) => {
    const value = name?.split(' · ').at(-1)?.trim() || '轨道接驳站'
    if (map.name === value) return
    print(ctx, value)
    map.name = value
    map.needsUpdate = true
  }
  group.userData.postName(name)
}
