// If a second GL context is unavailable, a close-up still needs
// kilometre detail. Borrow the flight renderer for a bounded offscreen
// draw, then let the software projector handle the wide views as usual.
import * as T from 'three'
import { basis, unitPoint } from './geodesy.js'
import { cycloneField } from './cloudsea.js'
import { weatherWeight } from './weatherplate.js'
import { chartShaders } from './chartglass.js'

export function reservePlate(renderer, chart, assets) {
  const uniforms = {
    ...cycloneField(chart),
    worldR: { value: chart.radius },
    kind: { value: chart.terrain },
    grain: { value: assets.grain },
    planet: { value: assets.ground },
    world: { value: new T.Matrix3() },
    frame: { value: new T.Vector2() },
    canvasSize: { value: new T.Vector2() },
    weatherMix: { value: 1 },
    starTime: { value: 0 },
    scale: { value: 1 },
    mode: { value: 0 },
    sun: { value: unitPoint(chart.sun) },
  }
  const material = new T.RawShaderMaterial({
    ...chartShaders(),
    glslVersion: T.GLSL3,
    uniforms,
    depthTest: false,
    depthWrite: false,
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3))
  const sheet = new T.Mesh(geometry, material)
  sheet.frustumCulled = false
  const camera = new T.Camera()
  const staging = document.createElement('canvas')
  const ctx = staging.getContext('2d')
  const store = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  let image
  const colour = new T.Color()
  return {
    draw(output, view, drag) {
      const weight = weatherWeight(chart, view)
      if (!weight || renderer.getContext().isContextLost()) return false
      const { width, height, point, radiusPX } = view
      const ratio = Math.min(1, Math.sqrt((drag ? 104000 : 535000) / (width * height)))
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio)
      if (!image || image.width !== w || image.height !== h) {
        store.setSize(w, h)
        staging.width = w
        staging.height = h
        image = ctx.createImageData(w, h)
      }
      const { e, n, u } = basis(point)
      uniforms.world.value.fromArray([...e, ...n, ...u])
      uniforms.frame.value.set(width, height)
      uniforms.canvasSize.value.set(w, h)
      uniforms.scale.value = radiusPX
      uniforms.weatherMix.value = weight
      uniforms.starTime.value = performance.now() * 0.001
      const before = renderer.getRenderTarget(),
        alpha = renderer.getClearAlpha()
      renderer.getClearColor(colour)
      try {
        renderer.setRenderTarget(store)
        renderer.setClearColor(0, 0)
        renderer.clear(true, false, false)
        renderer.render(sheet, camera)
        renderer.readRenderTargetPixels(store, 0, 0, w, h, new Uint8Array(image.data.buffer))
      } finally {
        renderer.setRenderTarget(before)
        renderer.setClearColor(colour, alpha)
      }
      ctx.putImageData(image, 0, 0)
      output.save()
      output.translate(0, height)
      output.scale(1, -1)
      output.drawImage(staging, 0, 0, width, height)
      output.restore()
      return true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      store.dispose()
      staging.width = staging.height = 1
      image = undefined
    },
  }
}
