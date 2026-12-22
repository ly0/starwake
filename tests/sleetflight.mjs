// Compare the GPU's decaying precipitation history with the exact
// CPU weather clock at geographically distinct points. The texture is
// attached to a moving frame, including at a pole and longitude 180.
export async function precipitationMap(chart) {
  const T = await import('three')
  const { polar, basis } = await import('./geodesy.js')
  const { localFrame } = await import('./lowerair.js')
  const { groundWeather } = await import('./rainfield.js')
  const { snowPack } = await import('./snowpack.js')
  const gl = new T.WebGLRenderer({ antialias: false })
  const ctx = gl.getContext()
  gl.setSize(161, 161)
  const u = {
    worldR: { value: chart.radius },
    globalFrame: { value: null },
    rainFront: { value: new T.Vector4() },
    mantleMap: { value: null },
    adhesion: { value: new T.Vector2() },
  }
  const pack = snowPack(u)
  const cam = new T.Camera()
  const scene = new T.Scene()
  const mat = new T.ShaderMaterial({
    uniforms: { mantleMap: u.mantleMap },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `uniform sampler2D mantleMap;
    void main(){gl_FragColor=vec4(texture2D(mantleMap,gl_FragCoord.xy/161.).rrr,1.);}`,
  })
  const face = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  face.frustumCulled = false
  scene.add(face)
  const px = new Uint8Array(161 * 161 * 4)
  let count = 0,
    worst = 0,
    dry = 0,
    damp = 0
  const offset = (x) => ((x - 80) / 80) * (1240 + (7200 * Math.abs(x - 80)) / 80)
  try {
    for (const at of [chart.sites[0].at, [Math.PI / 2, 1.91], [0.226, Math.PI], [-0.226, -Math.PI]]) {
      const frame = basis(at)
      u.globalFrame.value = localFrame(at, frame)
      for (const seconds of [3183.4, 1724115993.25, 1724116412.75]) {
        const w = groundWeather(chart, at, seconds)
        u.rainFront.value.fromArray(w.phase)
        pack.update(gl, cam, { ...w, field: 1 }, 300)
        if (gl.getRenderTarget()) throw Error('Leaked precipitation pass')
        gl.render(scene, cam)
        ctx.readPixels(0, 0, 161, 161, ctx.RGBA, ctx.UNSIGNED_BYTE, px)
        if (ctx.getError()) throw Error('Failed to sample precipitation')
        for (let j = 0; j <= 160; j += 8)
          for (let i = 0; i <= 160; i += 8) {
            const world = frame.u.map(
              (a, k) => a * chart.radius + offset(i) * frame.e[k] - offset(j) * frame.n[k],
            )
            const { wet } = groundWeather(chart, polar(world), seconds)
            const gpu = px[4 * (161 * j + i)] / 255
            worst = Math.max(worst, Math.abs(gpu - wet))
            if (gpu < 0.01) dry++
            if (gpu > 0.9) damp++
            count++
          }
      }
    }
    pack.update(gl, cam, null, 121)
    if (u.adhesion.value.x) throw Error('Residual moisture after shutdown')
  } finally {
    pack.dispose()
    mat.dispose()
    face.geometry.dispose()
    gl.dispose()
    gl.forceContextLoss()
  }
  return { count, dry, damp, worst, buffers: gl.info.memory.textures }
}
