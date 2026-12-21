// Read both the atmospheric image and the depth-tested composite.
// Fix the weather clock as a turn, a resize or a tab resume should
// never drag a cloud along with the camera.
export async function skyFlight(chart) {
  const T = await import('three')
  const { airLight, groundPictures } = await import('./lowerair.js')
  const { localWeather } = await import('./rainfield.js')
  const { cloudPass } = await import('./billow.js')
  const { Crust } = await import('./crust.js')
  const gl = new T.WebGLRenderer({ alpha: true, antialias: false, logarithmicDepthBuffer: true })
  const ctx = gl.getContext()
  gl.autoClear = false
  gl.setClearColor(0x000000, 0)
  const c = new Crust(chart)
  const assets = await groundPictures(c)
  if (!assets.cloudMap) throw Error('Missing cloud colours')
  const sky = airLight(c, assets)
  const veil = new T.Scene(),
    scene = new T.Scene()
  const mask = new T.Mesh(
    new T.PlaneGeometry(1, 2),
    new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=vec4(position.x-.5,position.y,0.,1.);}',
      fragmentShader: 'void main(){gl_FragDepth=.06;gl_FragColor=vec4(1.,0.,.0,1.);}',
    }),
  )
  mask.frustumCulled = false
  scene.add(mask)
  veil.add(sky.cloud)
  const bank = cloudPass(veil, sky.cloud, sky.uniforms)
  const cam = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
  const at = chart.sites[0].at
  const weather = localWeather(chart)
  const paint = ({
    block = false,
    yaw = 0.37,
    w = 472,
    h = 290,
    t = 522,
    alt = 320,
    fine = true,
    preset = 'clear',
  } = {}) => {
    gl.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    cam.lookAt(Math.sin(yaw), alt > 3000 ? -0.346 : 0.411, -Math.cos(yaw))
    cam.updateMatrixWorld()
    sky.update(cam, at, alt, t, weather(at, alt, { seconds: t, preset }))
    gl.clear()
    if (block) gl.render(scene, cam)
    bank.paint(gl, cam, fine)
    if (gl.getRenderTarget() !== null || ctx.getError()) throw Error('Cloud render state')
    const out = new Uint8Array(w * h * 4)
    ctx.readPixels(0, 0, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, out)
    return out
  }
  const error = (a, b) => {
    let l = 0
    for (let i = 0; i < a.length; i++) l += Math.abs(a[i] - b[i])
    return l / a.length
  }
  const results = {}
  try {
    const a = paint()
    results.turned = error(a, paint({ yaw: 2.48 }))
    results.resumed = error(a, paint())
    const w = 1040,
      h = 630
    const b = paint({ w, h })
    const d = paint({ w, h, block: true })
    let occluded = 0,
      uncovered = 0,
      opacity = 0
    for (let i = 0; i < w * h; i++) {
      if (i % w < w / 2) {
        if (d[4 * i] !== 255 || d[4 * i + 1] !== 0 || d[4 * i + 2] !== 0 || d[4 * i + 3] !== 255) occluded++
      } else {
        for (let j = i * 4; j < i * 4 + 4; j++) if (b[j] !== d[j]) uncovered++
        opacity += b[i * 4 + 3]
      }
    }
    results.cover = (opacity * 2) / (w * h * 255)
    results.failures = occluded + uncovered
    const memory = gl.info.memory.textures
    const small = paint({ w, h, fine: false })
    results.coarse = error(small, b)
    results.afterResize = error(b, paint({ w, h }))
    if (memory !== gl.info.memory.textures) throw Error('Cloud resize leaked a texture')
    results.slow = error(a, paint({ t: 522 + 1 / 60 }))
    results.moved = error(a, paint({ t: 578 }))
    const dry = paint({ t: 620, alt: 1200 })
    paint({ t: 621, preset: 'squall', alt: 1200 })
    const wet = paint({ t: 627, preset: 'squall', alt: 1200 })
    results.rain = error(dry, wet)
    for (const h of [6900, 2770.1, 2769.9, 7460.1, 7459.9, 13000, 157000]) {
      const frame = paint({ alt: h, t: 630, preset: 'squall' })
      if (h === 157000 && frame.some(Boolean)) throw Error('Cloud deck visible beyond shell')
    }
  } finally {
    bank.dispose()
    sky.dispose()
    mask.geometry.dispose()
    mask.material.dispose()
    results.buffers = gl.info.memory.geometries + gl.info.memory.textures
    gl.dispose()
    gl.forceContextLoss()
  }
  return results
}
