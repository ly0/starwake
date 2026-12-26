// The theatre map plots both the long-range portrait from orbit and
// the lower storm layer from the same rotating coordinate system. It
// suppresses upper ice clouds to keep the geography legible at night.
import { cycloneField, jetBands, turbulenceBytes, weatherCell } from './cloudsea.js'
import { polar, rangeBearing } from './geodesy.js'

export function surveyPixels(texture, width) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = width / 2
  const ctx = canvas.getContext('2d')
  // WebGL flips an ordinary image texture during upload. The chart
  // instead uploads a typed array, with its first row at v=0.
  if (texture.flipY) ctx.setTransform(1, 0, 0, -1, 0, canvas.height)
  ctx.drawImage(texture.image, 0, 0, width, canvas.height)
  const pixels = ctx.getImageData(0, 0, width, canvas.height).data
  canvas.width = canvas.height = 1
  return pixels
}

export function stormCentres(chart) {
  const {
    jetCores: { value: b },
  } = cycloneField(chart)
  return Array.from({ length: 4 }, (_, i) => {
    const vector = b.slice(i * 4, i * 4 + 3)
    const r = Math.hypot(...vector)
    return { at: polar(Array.from(vector, (n) => n / r)), span: Math.abs(b[4 * i + 3]) * 1000, id: i + 1 }
  })
}

export function stormOrder(cores, anchor, radius) {
  return cores
    .map((core) => ({ ...core, range: rangeBearing(anchor, core.at, radius).range }))
    .sort((a, b) => a.range - b.range || a.id - b.id)
}

export const weatherPlate = `
#define WEATHER_MAP
#define texture2D texture
uniform sampler2D grain;
uniform float kind,worldR,starTime,weatherMix;
${weatherCell}
${jetBands}
vec3 stormColour(vec3 g,vec3 tint){
   if(weatherMix<=0.)return tint;
   vec3 p=g*(worldR*.001);
   float pixel=max(length(dFdx(p)),length(dFdy(p)));
   vec3 bed=cloudDeckColour(g,p,sun,pixel,tint);
   return mix(tint,bed,weatherMix);
}
`

// Use physical coverage, independent of the device pixel ratio.
export function weatherWeight(chart, view) {
  const span = (chart.radius * 0.001) / view.zoom
  const m = view.mode === 'globe' ? Math.max(0, Math.min(1, (7200 - span) / 5600)) : 0
  return m * m * (3 - 2 * m)
}

export function bindWeather(gl, loc, chart) {
  const band = cycloneField(chart)
  gl.uniform4fv(loc['jetCores[0]'], band.jetCores.value)
  gl.uniform1f(loc.jetPhase, band.jetPhase.value)
  gl.uniform1f(loc.kind, chart.terrain)
  gl.uniform1f(loc.worldR, chart.radius)
  const noise = gl.createTexture()
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, noise)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    256,
    256,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    turbulenceBytes(chart.seed),
  )
  gl.uniform1i(loc.grain, 3)
  return {
    update(view) {
      gl.uniform1f(loc.weatherMix, weatherWeight(chart, view))
      gl.uniform1f(loc.starTime, performance.now() * 0.001)
    },
    dispose() {
      gl.deleteTexture(noise)
    },
  }
}

export function drawWeather(ctx, proj, cores, selected) {
  const { radiusPX, radius, place, width, height } = proj
  if (proj.zoom < 4) return
  ctx.save()
  ctx.lineWidth = 1.2
  ctx.font = '11px system-ui'
  ctx.textAlign = 'left'
  ctx.shadowBlur = 3
  ctx.shadowColor = '#01111c'
  ctx.shadowOffsetY = 1
  for (const q of cores) {
    const pt = place(q.at)
    if (!pt || pt[0] < 0 || pt[0] > width || pt[1] < 0 || pt[1] > height) continue
    const [x, y] = pt
    const active = q.id === selected?.id
    const tint = active ? '#b1f4ff' : '#d1eef4'
    const direction = x < width - 65 ? 1 : -1
    const label = String(q.id).padStart(2, '0')
    const left = x + (direction === 1 ? 20 : -46)
    const top = y + (y >= 34 ? -31 : 13)
    ctx.fillStyle = 'rgba(1,17,31,.82)'
    ctx.fillRect(left, top, 26, 18)
    ctx.fillStyle = tint
    ctx.fillText(label, left + 6, top + 13)
    ctx.strokeStyle = tint
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5
      ctx.moveTo(x + 9 * Math.cos(a), y + 9 * Math.sin(a))
      ctx.lineTo(x + 15 * Math.cos(a), y + 15 * Math.sin(a))
    }
    ctx.stroke()
    ctx.beginPath()
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      ctx.arc(x, y, 12, a + 0.29, a + 1.28)
      ctx.stroke()
      ctx.beginPath()
    }
  }
  // Dimensions at the map centre in this orthographic projection.
  const maxSpan = radius * Math.asin(Math.min(0.9, Math.min(121, width * 0.22) / radiusPX))
  const base = 10 ** Math.floor(Math.log10(maxSpan))
  const mark = base * (maxSpan >= 5 * base ? 5 : maxSpan >= 2 * base ? 2 : 1)
  const length = radiusPX * Math.sin(mark / radius)
  ctx.fillStyle = 'rgba(3,16,26,.74)'
  ctx.fillRect(7, height - 46, Math.max(length + 17, 85), 38)
  ctx.fillStyle = '#e0f9ff'
  ctx.fillText((mark / 1000).toLocaleString('zh-CN') + ' km', 15, height - 28)
  ctx.fillRect(15, height - 17, length, 1)
  ctx.fillRect(15, height - 21, 1, 5)
  ctx.fillRect(15 + length, height - 21, 1, 5)
  ctx.restore()
}
