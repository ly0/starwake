// Two linear channels of periodic 3-D cellular noise. The red channel
// shapes large updrafts, the green channel breaks their edges into curls.
// Keep the older analytical field usable while offline or without a map.
import * as T from 'three'
import { bins } from './treeline.js'

export function cellTexture(bytes) {
  const n = 80
  if (bytes.byteLength !== n * n * n * 2) throw Error('云场数据不完整')
  const tex = new T.Data3DTexture(bytes, n, n, n)
  tex.format = T.RGFormat
  tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export async function cloudVolume(c) {
  if (!c.chart.air || c.chart.broken || ![0, 1, 6, 7].includes(c.terrain)) return null
  try {
    const r = await fetch(new URL('./media/descent/cells.bin', import.meta.url), {
      signal: AbortSignal.timeout(5500),
    })
    if (r.ok) return cellTexture(new Uint8Array(await r.arrayBuffer()))
  } catch {}
  return null
}

// Below the lower shell, every ray hitting the planet ends before
// reaching a cloud. The apparent disc is convex. Four corners suffice,
// including a rolled or off-centre lens.
export function underHorizon(look, cam, height, radius) {
  if (height < 0 || height >= 2770) return false
  const tangent = Math.sqrt(height * (2 * radius + height) + cam.x * cam.x + cam.z * cam.z)
  const p = look.elements
  for (let i = 0; i < 4; i++) {
    const a = i & 1 ? 1 : -1,
      b = i & 2 ? 1 : -1
    const x = a * p[0] + b * p[3] - p[6],
      y = a * p[1] + b * p[4] - p[7],
      z = a * p[2] + b * p[5] - p[8]
    const toward = cam.x * x + (radius + height) * y + cam.z * z
    if (toward >= -tangent * Math.hypot(x, y, z)) return false
  }
  return true
}

// March only the smooth atmospheric field at reduced resolution. The
// final depth test against the terrain, trees and wings still runs at
// the physical resolution of the view. No colour history crosses a turn.
export function cloudPass(veil, cloud, uniforms, ridge, terminal) {
  const volume = !!uniforms.hasCells.value
  const layer = new T.Scene()
  if (terminal) {
    cloud.material.defines.HARBOUR_DEPTH = 1
    cloud.material.uniforms.harbourDepth = { value: null }
    cloud.material.uniforms.clipHarbour = { value: false }
  }
  let profile
  if (volume && ridge) {
    profile = new T.DataTexture(new Float32Array(4 * bins), bins, 4, T.RedFormat, T.FloatType)
    profile.needsUpdate = true
    cloud.material.defines.RIDGE_LINE = bins
    Object.assign(cloud.material.uniforms, {
      contourLine: { value: profile },
      toGround: { value: new T.Matrix3() },
      margin: { value: 0 },
    })
  }
  function trace(cam, w, h) {
    if (!profile) return
    const u = cloud.material.uniforms
    const contour = ridge(cam, uniforms.heightEye.value, u.toGround.value)
    u.margin.value = 0
    if (!contour) return
    profile.image.data = contour
    profile.needsUpdate = true
    const p = cam.projectionMatrix.elements
    // A two-texel halo in both axes bounds interpolation, jitter
    // reconstruction and partial pixel coverage on an MSAA surface.
    u.margin.value = 4.2 * Math.hypot(1 / (w * p[0]), 1 / (h * p[5])) + 0.00015
  }
  const sheets = []
  if (volume) {
    cloud.material.depthWrite = true
    cloud.material.blending = T.NoBlending
    const material = new T.ShaderMaterial({
      uniforms: { haze: { value: null }, depth: { value: null } },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 lookup;
        void main(){
          gl_Position=vec4(position.xy,1.,1.);
          lookup=position.xy*.5+.5;
        }
      `,
      fragmentShader: `
        varying vec2 lookup;
        uniform sampler2D haze,depth;
        void main(){
          // Integrate the stratified ray jitter spatially on this frame.
          // Filter premultiplied colour only. Depth stays a point sample
          // so a clear neighbour cannot move a cloud in front of a wing.
          vec2 dx=vec2(.82,.62)/vec2(textureSize(haze,0));
          vec2 dy=vec2(-.62,.82)/vec2(textureSize(haze,0));
          vec4 fog=texture2D(haze,lookup+dx)+texture2D(haze,lookup-dx)
                  +texture2D(haze,lookup+dy)+texture2D(haze,lookup-dy);
          gl_FragColor=.31*texture2D(haze,lookup)+.1725*fog;
          gl_FragDepth=texture2D(depth,lookup).r;
        }
      `,
    })
    const face = new T.Mesh(cloud.geometry, material)
    face.frustumCulled = false
    layer.add(face)
  }
  function paint(gl, cam, fine, opaque) {
    if (terminal) {
      cloud.material.uniforms.harbourDepth.value = opaque || null
      cloud.material.uniforms.clipHarbour.value = !!opaque
    }
    if (
      !cloud.visible ||
      underHorizon(uniforms.lookRay.value, cam.position, uniforms.heightEye.value, uniforms.worldR.value)
    )
      return
    if (!volume) {
      gl.render(veil, cam)
      return
    }
    const prior = gl.getRenderTarget()
    const width = prior?.width || gl.domElement.width
    const height = prior?.height || gl.domElement.height
    // Mirror and main camera have different resolutions. Keep their
    // targets separate to avoid reallocating both on every frame.
    const reflection = !!uniforms.reflectedSky?.value
    const budget = reflection ? (fine ? 109000 : 54700) : fine ? 549000 : 243000
    const scale = Math.min(1, Math.sqrt(budget / (width * height)))
    const w = Math.max(1, Math.round(scale * width)),
      h = Math.max(1, Math.round(scale * height))
    let sheet = sheets[+reflection]
    if (!sheet || sheet.width !== w || sheet.height !== h) {
      sheet?.dispose()
      const depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType)
      sheets[+reflection] = sheet = new T.WebGLRenderTarget(w, h, { depthTexture })
    }
    layer.children[0].material.uniforms.haze.value = sheet.texture
    layer.children[0].material.uniforms.depth.value = sheet.depthTexture
    if (!reflection) trace(cam, w, h)
    gl.setRenderTarget(sheet)
    gl.clear()
    gl.render(veil, cam)
    gl.setRenderTarget(prior)
    gl.render(layer, cam)
  }
  return {
    paint,
    prepare(gl, cam) {
      if (volume) return gl.compileAsync(layer, cam)
    },
    dispose() {
      profile?.dispose()
      for (const sheet of sheets) sheet?.dispose()
      layer.children[0]?.material.dispose()
      layer.clear()
    },
  }
}
