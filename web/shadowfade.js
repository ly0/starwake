import {
  ShaderChunk,
  Vector3,
  Matrix4,
  WebGLRenderTarget,
  DepthTexture,
  UnsignedIntType,
  LessEqualCompare,
  LinearFilter,
  RedFormat,
  Scene,
  OrthographicCamera,
  MeshDepthMaterial,
  BackSide,
  Mesh,
} from 'three'
import { dot3, smooth } from './crust.js'

// The sun uses a 350 m orthographic map around the subject. Buildings
// and tall trees can cross its sides or depth planes well inside the
// view. Fade the map alone at the border; the wider contact layer stays.
export function fadeSunShadow(shader) {
  const base = ShaderChunk.lights_fragment_begin
  const strength = 'directionalLightShadow.shadowIntensity'
  const chunk = base.replace(strength, '(' + strength + '*sunEdge(vDirectionalShadowCoord[ i ]))')
  shader.fragmentShader =
    `
    float sunEdge(vec4 point) {
      vec3 edge=abs(point.xyz/point.w*2.-1.);
      return 1.-smoothstep(.65,.97,max(max(edge.x,edge.y),edge.z));
    }
  ` + shader.fragmentShader.replace('#include <lights_fragment_begin>', chunk)
}

// The valley light has a planet-fixed raster. Keep the finer 350 m
// silhouette pass on the same celestial axes. Round only the two
// coordinates perpendicular to sunlight, in doubles, before upload.
export function anchorSun(light, sun) {
  const east = new Vector3()
  const { camera, mapSize } = light.shadow
  function offset(out, axis, frame, r, step, focus) {
    out.set(dot3(axis, frame.e), dot3(axis, frame.u), -dot3(axis, frame.n))
    const d = r * out.y
    const center = focus ? d + out.dot(focus) : d
    return Math.round(center / step) * step - d
  }
  return (frame, r, day, focus) => {
    const x = offset(east, sun.e, frame, r, (camera.right - camera.left) / mapSize.x, focus)
    const y = offset(camera.up, sun.n, frame, r, (camera.top - camera.bottom) / mapSize.y, focus)
    const target = light.target.position
    target.copy(east).multiplyScalar(x).addScaledVector(camera.up, y)
    // The inspection decks can also be kilometres away along the ray.
    // A lateral re-centre alone would leave them beyond the depth planes.
    if (focus) target.addScaledVector(day, focus.dot(day))
    light.position.copy(day).multiplyScalar(355).add(target)
  }
}

// Translating the sun grid with the aircraft would make a stationary
// canopy shimmer. Locking the grid to the ground would move it across
// the rivets on the wings. Use a separate depth pass for the local hull.
// Both maps project along the same rays, including onto the landing pad.
const side = 512
const half = 32
export function flightShadows(light, vessel) {
  const depth = new DepthTexture(side, side, UnsignedIntType)
  depth.compareFunction = LessEqualCompare
  depth.minFilter = depth.magFilter = LinearFilter
  const map = new WebGLRenderTarget(side, side, { format: RedFormat, depthTexture: depth })
  const source = new Scene()
  const eye = new OrthographicCamera(-half, half, half, -half, 1, 780)
  const caster = new MeshDepthMaterial({ colorWrite: false, side: BackSide })
  const parts = []
  vessel.traverse((p) => {
    if (!p.isMesh || !p.castShadow) return
    p.castShadow = false
    const proxy = new Mesh(p.geometry, caster)
    proxy.matrixAutoUpdate = proxy.matrixWorldAutoUpdate = proxy.frustumCulled = false
    source.add(proxy)
    parts.push([p, proxy])
  })
  const uniforms = {
    flightDepth: { value: depth },
    flightView: { value: new Matrix4() },
    flightDay: { value: 0 },
  }
  const screen = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  function prepare(gl) {
    gl.initRenderTarget(map)
    return gl.compileAsync(source, eye)
  }
  function update(gl, day) {
    // In an observation view the ship can be well outside the
    // illuminated patch. Keep a valid sampler even on a cold start.
    const center = vessel.position
    const visible = vessel.visible && light.intensity > 0
    const approach = 1 - smooth((center.length() - 600) / 200)
    uniforms.flightDay.value = visible ? light.shadow.intensity * approach : 0
    if (!uniforms.flightDay.value) {
      gl.initRenderTarget(map)
      return
    }
    vessel.updateWorldMatrix(true, true)
    for (const [p, proxy] of parts) {
      proxy.visible = p.visible
      proxy.matrixWorld.copy(p.matrixWorld)
    }
    eye.position.copy(center).addScaledVector(day, 355)
    eye.up.copy(light.shadow.camera.up)
    eye.lookAt(center)
    eye.updateMatrixWorld()
    uniforms.flightView.value.multiplyMatrices(screen, eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    const prior = gl.getRenderTarget(),
      face = gl.getActiveCubeFace(),
      level = gl.getActiveMipmapLevel()
    try {
      gl.setRenderTarget(map)
      gl.clear(false, true, false)
      gl.render(source, eye)
    } finally {
      gl.setRenderTarget(prior, face, level)
    }
  }
  function receive(shader) {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      `
      uniform mat4 flightView;
      varying vec4 flightUV;
    ` +
      shader.vertexShader.replace(
        '#include <shadowmap_vertex>',
        `
      #include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        flightUV=flightView*vec4(worldPosition.xyz+shadowWorldNormal*.052,1.);
      #endif
    `,
      )
    // The extruded footprint has no caster near its lateral edges.
    // Fade along the ray before it reaches the far depth plane on a climb.
    // Overlap obscures the same light once, even under a canopy.
    shader.fragmentShader =
      `
      uniform highp sampler2DShadow flightDepth;
      uniform float flightDay;
      varying vec4 flightUV;
    ` +
      shader.fragmentShader
        .replace(
          '#include <shadowmap_pars_fragment>',
          `
          #include <shadowmap_pars_fragment>
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            float hullShade(){
              vec3 border=abs(2.*flightUV.xyz-1.);
              if(flightDay<=0. || max(border.x,border.y)>=1. || border.z>=.97)return 1.;
              float fade=1.-smoothstep(.65,.97,border.z);
              return getShadow(flightDepth,vec2(${side}.),flightDay*fade,-.00004,1.,flightUV);
            }
          #endif
        `,
        )
        .replace(
          /getShadow\( directionalShadowMap\[ i \].*?vDirectionalShadowCoord\[ i \] \)/,
          'min($&,hullShade())',
        )
  }
  function dispose() {
    for (const [p] of parts) p.castShadow = true
    map.dispose()
    caster.dispose()
  }
  return { prepare, update, receive, dispose }
}
