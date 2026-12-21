// Light from the chart's star, projected onto the live terrain. The
// light frame stays fixed to the planet as the ship and local grids move.
import * as T from 'three'
import { basis, dot3, smooth } from './crust.js'

// The first eight terrain rings cover at least 20 km in each direction.
// Even near sunrise this extends past the far depth plane of the light.
const rings = 8
const resolution = 2048
const pitch = 3.5
const span = resolution * pitch * 0.5
const range = 14500

// Project east/up/south in this frame onto fixed axes perpendicular to
// the star. Discard integer texels in doubles before uploading the matrix:
// an unchanged point keeps its exact subtexel coordinates on every turn,
// even at a pole, after a map handoff, or over a large planet.
export function ridgeMatrix(at, h, radius, sun, out = new T.Matrix4()) {
  const { e, n, u } = basis(at)
  const row = (axis, extent, snap) => {
    const radial = dot3(axis, u)
    const base = radius * radial
    const residual = snap ? base - Math.round(base / pitch) * pitch : 0
    return [
      dot3(axis, e) / extent,
      radial / extent,
      -dot3(axis, n) / extent,
      (h * radial + residual) / extent,
    ]
  }
  return out.set(
    ...row(sun.e, span, true),
    ...row(sun.n, span, true),
    ...row(sun.u, -range, false),
    0,
    0,
    0,
    1,
  )
}

export const hillVertex = `
  varying vec3 hillUV;
  uniform mat4 hillView;
`
// Keep the near directional light and its shadow detail. This second,
// wider pass only attenuates direct sunlight. The depth bias grows with
// slope to avoid self-shadowing sunlit rock at grazing angles.
export const hillFragment = `
  uniform highp sampler2DShadow hillDepth;
  uniform float hillDay;
  varying vec3 hillUV;
  float sunOnSlope(float tilt){
    if(hillDay<=.0)return 1.;
    vec3 p=hillUV;
    float fade=1.-smoothstep(.71,.98,max(max(abs(p.x),abs(p.y)),abs(p.z)));
    if(fade<=.0)return 1.;
    p=p*.5+.5;
    p.z-= (0.24+1.3*min(4.,sqrt(max(0.,1.-tilt*tilt))/max(.19,abs(tilt)))) * ${(pitch / (2 * range)).toFixed(12)};
    vec3 a = vec3(.32,.76,0.)/${resolution}.;
    vec3 b = vec3(-.76,.32,0.)/${resolution}.;
    float pass = texture(hillDepth,p);
    pass += texture(hillDepth,p+a)+texture(hillDepth,p-a);
    pass += texture(hillDepth,p+b)+texture(hillDepth,p-b);
    return 1.-hillDay*fade*(1.-pass*.2);
  }
`
// Three unrolls its light loop and places shadow casters first. The
// primary light casts shadows and the blue rim light does not.
const direct = 'getDirectionalLightInfo( directionalLight, directLight );'
function receive(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader =
    hillVertex +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    hillUV=(hillView*mvPosition).xyz;
  `,
    )
  shader.fragmentShader =
    hillFragment +
    shader.fragmentShader
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin)
      .replace(
        direct,
        direct +
          `
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color*=sunOnSlope(dot(geometryNormal,directLight.direction));
      #endif
    `,
      )
}

export function hillShade(c, source, material, shared, reliefVertex) {
  const sun = basis(c.chart.sun)
  const depth = new T.DepthTexture(resolution, resolution, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const map = new T.WebGLRenderTarget(resolution, resolution, { format: T.RedFormat, depthTexture: depth })
  const frame = new T.Matrix4()
  const daylight = {
    hillDepth: { value: depth },
    hillDay: { value: 0 },
    hillView: { value: new T.Matrix4() },
  }
  const ground = { value: new T.Matrix4() }
  const caster = new T.ShaderMaterial({
    uniforms: { clipCenter: shared.clipCenter, worldR: shared.worldR, hillGround: ground },
    side: T.DoubleSide,
    colorWrite: false,
    vertexShader:
      reliefVertex +
      `
      uniform mat4 hillGround;
      void main(){
        vec3 p=mix(position,parentPosition,parentWeight(position));
        gl_Position=hillGround*vec4(p,1.);
      }`,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  })
  // Share the exact vertex/index buffers and LOD morph of each live
  // terrain ring. The terrain owner still controls uploads and disposal.
  const terrain = new T.Scene(),
    eye = new T.Camera(),
    ready = new WeakSet()
  for (const tile of source.children)
    if (tile.material === material && terrain.children.length < rings) {
      const mesh = new T.Mesh(tile.geometry, caster)
      mesh.frustumCulled = false
      terrain.add(mesh)
    }
  function attach(m) {
    if (!m || ready.has(m) || (!m.isMeshStandardMaterial && !m.isMeshLambertMaterial)) return
    ready.add(m)
    m.needsUpdate = true
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-valley'
    m.onBeforeCompile = function (shader, gl) {
      compile.call(this, shader, gl)
      receive(shader, daylight)
    }
  }
  function bind(node) {
    if (Array.isArray(node.material)) node.material.forEach(attach)
    else attach(node.material)
  }
  function prepare(gl) {
    gl.initRenderTarget(map)
    return gl.compileAsync(terrain, eye)
  }
  function update(gl, scene, cam, at, h, day) {
    // Handles new stands, ports and other pilots appearing after warmup.
    scene.traverse(bind)
    daylight.hillDay.value = source.visible ? smooth(day.y / 0.11) * (1 - smooth((h - 5300) / 3800)) : 0
    if (!daylight.hillDay.value) {
      // WebGL still validates the shadow sampler on the night side. A
      // restored session may draw before prepare() or the first sunlit pass.
      gl.initRenderTarget(map)
      return
    }
    ridgeMatrix(at, h, c.R, sun, frame)
    ground.value.multiplyMatrices(frame, source.matrix)
    daylight.hillView.value.multiplyMatrices(frame, cam.matrixWorld)
    const target = gl.getRenderTarget()
    const face = gl.getActiveCubeFace(),
      level = gl.getActiveMipmapLevel()
    try {
      gl.setRenderTarget(map)
      gl.clear(false, true, false)
      gl.render(terrain, eye)
    } finally {
      gl.setRenderTarget(target, face, level)
    }
  }
  return {
    uniforms: daylight,
    prepare,
    bind,
    update,
    dispose() {
      map.dispose()
      caster.dispose()
    },
  }
}
