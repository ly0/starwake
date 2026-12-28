// Browser-side survey. Verify the renderer's live depth map against rays
// through the analytic terrain, independently of mesh indices and cameras.
export async function sunTrack({ chart, dusk }) {
  // The tall afternoon sun clears almost all the new cirques. Also trace
  // across a drowned ravine at a lower elevation on the same survey.
  if (dusk) chart.sun = [chart.sites[0].at[0] - 1.26, chart.sites[0].at[1] - 0.2]
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint, unitPoint, basis, polar } = await import('./crust.js')
  const { localPoint } = await import('./terrainkit.js')
  const { ridgeMatrix, hillFragment } = await import('./hillshade.js')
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
    uniforms: { hillDepth: { value: null }, hillDay: { value: 1 }, light: { value: new T.Matrix4() } },
    vertexShader: `
      uniform mat4 light;
      attribute vec2 slot;
      varying vec3 hillUV;
      void main(){
        gl_PointSize=1.;
        gl_Position=vec4(slot,0.,1.);
        hillUV=(light*vec4(position,1.)).xyz;
      }`,
    // Check both the stored depth and its apparent solar visibility at
    // a point facing the sun. Green flags a valid draw even in full shade.
    fragmentShader:
      hillFragment +
      `
      void main(){
        // The terrain occupies the first square. The upper square, when
        // present, stores the independent long-range district shadows.
        ivec2 size=textureSize(hillDepth,0);
        vec3 probe=hillUV*.5+.5;
        probe.y*=float(size.x)/float(size.y);
        gl_FragColor=vec4(texture(hillDepth,probe),1.,sunOnSlope(1.),1.);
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
    filteredErrors = 0,
    errors = 0
  try {
    // Resume in the dark without prepare(). A missing depth texture can
    // invalidate every surface draw even with the light switched off.
    const ctx = gl.getContext()
    const shadowSide = polar(sun.map((v) => -v))
    const night = pass(shadowSide, c.level(shadowSide) + 122)
    if (night.hillDay.value !== 0 || ctx.getError() !== ctx.NO_ERROR) throw Error('invalid night restart')
    if (pass(chart.sites[0].at, 7200).hillDay.value !== 0.5) throw Error('missing descent fade')
    const grid = dusk
      ? [[1584, -720]]
      : [
          [1984, 1152],
          [-1920, -640],
          [-1152, 1792],
        ]
    for (const [east, north] of grid) {
      const at = offsetPoint(chart.sites[0].at, east, north, c.R)
      const height = c.level(at) + 136
      const uniforms = pass(at, height)
      if (!uniforms || uniforms.hillDay.value !== 1 || !uniforms.hillDepth.value.isDepthTexture)
        throw Error('missing daylight')
      sampler.uniforms.hillDepth.value = uniforms.hillDepth.value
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
        if (data[4 * i + 2] > 127 !== peak < 0) filteredErrors++
      }
    }
    // Compare the hull alone in a shadowed inlet, preserving material
    // detail, ambient light and the close-range directional shadow.
    const inlet = offsetPoint(chart.sites[0].at, 1584, -720, c.R)
    if (c.level(inlet) > 0) throw Error('dry shadow probe')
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
    return { clear, blocked, grazing, errors, filteredErrors, fractional, shaded }
  } finally {
    target.dispose()
    geometry.dispose()
    sampler.dispose()
    view.dispose()
  }
}

// Isolate the sun shadow from leaf movement, fog and camera motion.
// Use the real receiving shader with one blocked pixel, a knife edge
// and a continuous slope in light space. Scan 16 steps per shadow texel.
export async function measurePenumbra() {
  const T = await import('three')
  const { hillFragment } = await import('./hillshade.js')
  // Use the same 3.5 m texels and 29 km depth interval as the sun camera.
  const res = 2048,
    rate = 16,
    n = 8 * rate + 1
  const gl = new T.WebGLRenderer()
  const plane = new T.PlaneGeometry(2, 2)
  const camera = new T.Camera()
  const depth = new T.DepthTexture(res, res, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const map = new T.WebGLRenderTarget(res, res, { format: T.RedFormat, depthTexture: depth })
  const out = new T.WebGLRenderTarget(n, n)
  const field = { value: 0 },
    slope = { value: new T.Vector2() }
  const caster = new T.ShaderMaterial({
    uniforms: { field, slope },
    colorWrite: false,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform float field;
      uniform vec2 slope;
      void main(){
        vec2 offset=gl_FragCoord.xy-${res / 2}.5;
        if(field<.5&&any(greaterThan(abs(offset),vec2(.25))))discard;
        if(field>.5&&field<1.5&&offset.x>.25)discard;
        gl_FragColor=vec4(0.);
        gl_FragDepth=field<1.5?.25:.5+dot(offset,slope)*3.5/29000.;
      }`,
  })
  const receiver = new T.ShaderMaterial({
    uniforms: { hillDepth: { value: depth }, hillDay: { value: 1 }, slope },
    vertexShader: `
      varying vec3 hillUV;
      uniform vec2 slope;
      void main(){
        gl_Position=vec4(position.xy,0.,1.);
        vec2 delta=position.xy*${n}./${2 * rate}.;
        hillUV.xy=2.*(delta+.5)/${res}.;
        hillUV.z=dot(delta,slope)*3.5/14500.;
      }`,
    fragmentShader:
      hillFragment +
      `
     uniform vec2 slope;
     void main(){
       float tilt=inversesqrt(1.+dot(slope,slope));
       float visibility=sunOnSlope(tilt);
       gl_FragColor=vec4(1.-visibility,0.,0.,1.);
     }`,
  })
  const mesh = new T.Mesh(plane, caster)
  mesh.frustumCulled = false
  const pixels = new Uint8Array(n * n * 4)
  function profile(mode, x = 0, z = 0) {
    slope.value.set(x, z)
    field.value = mode
    mesh.material = caster
    gl.setRenderTarget(map)
    gl.render(mesh, camera)
    mesh.material = receiver
    gl.setRenderTarget(out)
    gl.render(mesh, camera)
    gl.readRenderTargetPixels(out, 0, 0, n, n, pixels)
    let sum = 0,
      high = 0,
      peak = 0,
      regress = 0,
      partial = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const p = pixels[i]
      high = Math.max(high, p)
      if (p > 25 && p < 230) partial++
      if (i && i % (n * 4)) {
        peak = Math.max(peak, Math.abs(p - pixels[i - 4]))
        regress = Math.max(regress, p - pixels[i - 4])
      }
      sum += p
    }
    return { high, sum: sum / 255 / rate / rate, peak, regress, edge: partial / n }
  }
  try {
    const one = profile(0),
      wall = profile(1)
    let selfShadow = 0,
      slopeSamples = 0
    for (const grade of [0.25, 0.5, 1, 2, 3.5]) {
      for (const theta of [0, 0.33, Math.PI / 4]) {
        const result = profile(2, grade * Math.cos(theta), grade * Math.sin(theta))
        selfShadow = Math.max(selfShadow, result.high)
        slopeSamples++
      }
    }
    if (gl.getContext().getError()) throw Error('invalid light scan')
    return { one, wall, slopeSamples, selfShadow }
  } finally {
    gl.setRenderTarget(null)
    for (const item of [receiver, caster, map, plane, out, gl]) item.dispose()
    gl.forceContextLoss()
  }
}
