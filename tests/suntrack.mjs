// Browser-side survey. Verify the renderer's live depth map against rays
// through the analytic terrain, independently of mesh indices and cameras.
export async function sunTrack(chart) {
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint, unitPoint, basis, polar } = await import('./crust.js')
  const { localPoint } = await import('./terrainkit.js')
  const { ridgeMatrix } = await import('./hillshade.js')
  const sun = unitPoint(chart.sun)
  let fractional = 0
  for (const r of [380000, chart.radius, 82000000]) {
    for (const at of [[1.57078, 3.14], [-1.57077, 0.7], [-0.14, Math.PI - 0.00001], chart.sites[0].at]) {
      const point = offsetPoint(at, 924, -146, r)
      const project = (spot, alt) => {
        const here = localPoint(basis(spot), r, point, 384)
        here[1] -= alt
        const matrix = ridgeMatrix(spot, alt, r, basis(chart.sun))
        return new T.Vector3(...here).applyMatrix4(matrix)
      }
      const start = project(at, 662)
      for (let i = 0; i <= 64; i++) {
        const uv = project(offsetPoint(at, i * 7.11, i * 5.82, r), 516 + i).sub(start)
        for (const d of [uv.x, uv.y]) {
          const texels = d * 1024
          fractional = Math.max(fractional, Math.abs(texels - Math.round(texels)))
        }
      }
    }
  }
  const view = await landscape(document.createElement('canvas'), chart)
  const { gl, c } = view
  view.resize(640, 360)
  const n = 27,
    target = new T.WebGLRenderTarget(n, n)
  const geometry = new T.BufferGeometry()
  const sampler = new T.ShaderMaterial({
    uniforms: { depthField: { value: null }, light: { value: new T.Matrix4() } },
    vertexShader: `
      uniform mat4 light;
      attribute vec2 slot;
      varying vec3 projected;
      void main(){
        gl_PointSize=1.;
        gl_Position=vec4(slot,0.,1.);
        projected=(light*vec4(position,1.)).xyz*.5+.5;
      }`,
    fragmentShader: `
      uniform highp sampler2DShadow depthField;
      varying vec3 projected;
      void main(){
        gl_FragColor=vec4(texture(depthField,projected),1.,0.,1.);
      }`,
  })
  const scene = new T.Scene(),
    eye = new T.Camera()
  const probes = new T.Points(geometry, sampler)
  probes.frustumCulled = false
  scene.add(probes)
  const xy = [],
    xyz = new T.BufferAttribute(new Float32Array(n * n * 3), 3)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) xy.push(((i + 0.5) * 2) / n - 1, ((j + 0.5) * 2) / n - 1)
  geometry.setAttribute('slot', new T.Float32BufferAttribute(xy, 2))
  geometry.setAttribute('position', xyz)
  function trace(point, alt) {
    const [x, y, z] = unitPoint(point, c.R + alt)
    let peak = -Infinity
    for (let d = 0; d <= 4800; d += 8) {
      const a = x + sun[0] * d,
        b = y + sun[1] * d,
        f = z + sun[2] * d
      const r = Math.hypot(a, b, f)
      if (r - c.R > 2900) break
      const k = c.R / r
      peak = Math.max(peak, c.height(a * k, b * k, f * k) - (r - c.R))
      if (peak > 32) break
    }
    return peak
  }
  function pass(at, height) {
    const state = {
      phase: 'air',
      at,
      height,
      yaw: 0.63,
      pitch: 0,
      bank: 0,
      gear: 0,
      tilt: 0.13,
      groundSpeed: 168,
      speed: 168,
      vs: 0,
      thrust: 0.86,
      lift: 0.43,
      auto: false,
      target: 0,
      focus: chart.sites[0],
    }
    view.reset()
    view.render(state, 1672, { cut: true, force: true })
    let uniforms
    view.scene.traverse((node) => {
      if (node.material?.uniforms?.hillDepth) uniforms = node.material.uniforms
    })
    return uniforms
  }
  let clear = 0,
    blocked = 0,
    grazing = 0,
    errors = 0
  try {
    // Resume in the dark without prepare(). A missing depth texture can
    // invalidate every surface draw even with the light switched off.
    const ctx = gl.getContext()
    const shadowSide = polar(sun.map((v) => -v))
    const night = pass(shadowSide, c.level(shadowSide) + 122)
    if (night.hillDay.value !== 0 || ctx.getError() !== ctx.NO_ERROR) throw Error('invalid night restart')
    if (pass(chart.sites[0].at, 7200).hillDay.value !== 0.5) throw Error('missing descent fade')
    for (const [east, north] of [
      [1984, 1152],
      [-1920, -640],
      [-1152, 1792],
    ]) {
      const at = offsetPoint(chart.sites[0].at, east, north, c.R)
      const height = c.level(at) + 136
      const uniforms = pass(at, height)
      if (!uniforms || uniforms.hillDay.value !== 1 || !uniforms.hillDepth.value.isDepthTexture)
        throw Error('missing daylight')
      sampler.uniforms.depthField.value = uniforms.hillDepth.value
      sampler.uniforms.light.value.multiplyMatrices(uniforms.hillView.value, view.cam.matrixWorldInverse)
      const frame = basis(at),
        expected = []
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const p = offsetPoint(at, (i - 13) * 72, (j - 13) * 72, c.R)
          const alt = c.level(p) + 64
          const local = localPoint(frame, c.R, p, alt)
          xyz.setXYZ(j * n + i, local[0], local[1] - height, local[2])
          expected.push(trace(p, alt))
        }
      xyz.needsUpdate = true
      const data = new Uint8Array(n * n * 4)
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(scene, eye)
      gl.readRenderTargetPixels(target, 0, 0, n, n, data)
      gl.setRenderTarget(null)
      for (const [i, peak] of expected.entries()) {
        if (data[4 * i + 1] !== 255) throw Error('unreadable shadow probe')
        if (Math.abs(peak) < 28) {
          grazing++
          continue
        }
        if (peak >= 28) blocked++
        else clear++
        const lit = data[4 * i] > 127
        if (lit !== peak < 0) errors++
      }
    }
    // Compare the hull alone in a shadowed inlet, preserving material
    // detail, ambient light and the close-range directional shadow.
    const inlet = offsetPoint(chart.sites[0].at, -1536, -3200, c.R)
    const controls = pass(inlet, 210)
    for (const node of view.scene.children) {
      if (!node.isLight && node !== view.craft.node) node.visible = false
    }
    function hull(day) {
      controls.hillDay.value = day
      gl.clear()
      gl.render(view.scene, view.cam)
      const data = new Uint8Array(640 * 360 * 4)
      ctx.readPixels(0, 0, 640, 360, ctx.RGBA, ctx.UNSIGNED_BYTE, data)
      return data
    }
    const shade = hull(1),
      noon = hull(0)
    let shaded = 0
    for (let i = 0; i < noon.length; i += 4) if (noon[i] - shade[i] > 8) shaded++
    if (ctx.getError() !== ctx.NO_ERROR) throw Error('invalid shadow draw')
    return { clear, blocked, grazing, errors, fractional, shaded }
  } finally {
    target.dispose()
    geometry.dispose()
    sampler.dispose()
    view.dispose()
  }
}
