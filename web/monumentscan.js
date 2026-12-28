// Print the flight model into the survey grid once per selected site.
// Only structural steel is in the exposure. The survey must be legible
// under any lighting and without the effects, boats and exhaust plumes.
import * as T from 'three'
import { planWorks } from './monuments.js'

const plates = new WeakMap()
const vertexShader = `
  attribute vec4 finish;
  varying vec3 vNormal;
  varying vec3 vInk;
  void main() {
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    vNormal = transformedNormal;
    vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.);
    float tone = dot(instanceColor, vec3(.21,.72,.07));
    float light = float(finish.x == 5. || finish.x == 6. || finish.x == 12. || finish.x == 16.);
    vInk = vec3(p.y, .33 + .42 * sqrt(tone) + .13 * finish.y, light);
    gl_Position = projectionMatrix * viewMatrix * p;
  }`
const fragmentShader = `
  varying vec3 vNormal;
  varying vec3 vInk;
  void main() {
    if (vInk.x < 0.) discard;
    vec3 n = normalize(vNormal);
    float key = .5 + .5 * dot(n, normalize(vec3(-.71, .85, .21)));
    float light = vInk.y * (key * key + .12) + .18 * (1. - abs(n.z));
    gl_FragColor = vec4(light, gl_FragCoord.z, vInk.z, 1.);
  }`

// Pick out silhouettes and changes in depth, including the back edges of
// trusses visible through an opening. WebGL rows run from bottom to top.
function blueprint(pixels, w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(w, h)
  const out = image.data
  const stride = 4 * w
  for (let y = 1; y < h - 1; y++) {
    let i = y * stride + 4
    let j = (h - 1 - y) * stride + 4
    for (let x = 1; x < w - 1; x++, i += 4, j += 4) {
      if (!pixels[i + 3]) continue
      const z = pixels[i + 1]
      const edge =
        z - Math.min(pixels[i - 3], pixels[i + 5], pixels[i - stride + 1], pixels[i + stride + 1])
      const rim = Math.min(1, Math.max(0, edge * 0.42))
      const k = pixels[i] / 255 + 0.42 * rim + pixels[i + 2] / 400
      out[j] = 8 + k * k * 185
      out[j + 1] = 30 + k * 221
      out[j + 2] = 52 + k * 205
      out[j + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

async function expose({ gl, c }, site, { x, y, width, height }) {
  const scale = 1440 / Math.max(width, height)
  const w = Math.ceil(width * scale),
    h = Math.ceil(height * scale)
  const camera = new T.OrthographicCamera(x, x + width, -y, -y - height, 1, 16000)
  camera.position.z = 8000
  const material = new T.ShaderMaterial({ vertexShader, fragmentShader })
  const model = planWorks(c, site).structure(material)
  const target = new T.WebGLRenderTarget(w, h)
  const prev = gl.getRenderTarget(),
    alpha = gl.getClearAlpha()
  const clear = gl.getClearColor(new T.Color())
  const pixels = new Uint8Array(w * h * 4)
  let read
  try {
    gl.setRenderTarget(target)
    gl.setClearColor(0, 0)
    gl.clear()
    gl.render(model, camera)
    read = gl.readRenderTargetPixelsAsync(target, 0, 0, w, h, pixels)
  } finally {
    gl.setRenderTarget(prev)
    gl.setClearColor(clear, alpha)
    model.traverse((obj) => {
      if (!obj.isInstancedMesh) return
      obj.dispose()
      obj.geometry.dispose()
    })
    target.dispose()
    material.dispose()
  }
  await read
  return blueprint(pixels, w, h)
}

export async function scan(view, site, button) {
  const svg = button.querySelector('svg')
  if (!plates.has(site)) plates.set(site, expose(view, site, svg.viewBox.baseVal))
  const source = await plates.get(site)
  if (!button.isConnected) return
  const image = svg.querySelector('image')
  image.addEventListener('load', () => button.classList.add('da-scanned'), { once: true })
  image.setAttribute('href', source)
}
