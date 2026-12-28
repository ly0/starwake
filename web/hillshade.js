// Light from the chart's star, projected onto the live terrain. The
// light frame stays fixed to the planet as the ship and local grids move.
import * as T from 'three'
import { districtLight, skylineVertex, skylineFragment } from './monumentlight.js'
import { lithicShade } from './lithicshade.js'
import { solarMask, cloudMask } from './skyprint.js'
import { flightShadows } from './shadowfade.js'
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
export function ridgeMatrix(at, h, radius, sun, out = new T.Matrix4(), raster) {
  const stepSize = raster?.pitch ?? pitch
  const width = raster?.span ?? span
  const { e, n, u } = basis(at)
  const row = (axis, extent, snap) => {
    const radial = dot3(axis, u)
    const base = radius * radial
    const residual = snap ? base - Math.round(base / stepSize) * stepSize : 0
    return [
      dot3(axis, e) / extent,
      radial / extent,
      -dot3(axis, n) / extent,
      (h * radial + residual) / extent,
    ]
  }
  return out.set(
    ...row(sun.e, width, true),
    ...row(sun.n, width, true),
    ...row(sun.u, -(raster?.range ?? range), false),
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
// Only attenuate the direct sun. The near directional light has a
// separate shadow pass for the detailed silhouettes of branches and hulls.
export const hillFragment = `
  uniform highp sampler2DShadow hillDepth;
  uniform float hillDay;
  varying vec3 hillUV;

  // Project to the receiving plane at each lookup, before comparison.
  // Comparing the entire footprint at its centre depth would make an
  // unbroken sunlit slope shade itself when it moves across a texel.
  float ridgeLight(vec2 tap,vec3 p,vec2 grade){
    float depth=p.z+dot(grade,tap-p.xy);
    if(textureSize(hillDepth,0).y>${resolution})tap.y*=.5;
    return texture(hillDepth,vec3(tap,depth));
  }
  float sunOnSlope(float tilt){
    if(hillDay<=.0)return 1.;
    vec3 p=hillUV;
    vec3 plane=cross(dFdx(p),dFdy(p));
    float lateral=length(plane.xy);
    // The light frame spans different distances along and across its rays.
    // Bound the depth gradient to a 4:1 slope even at a silhouette.
    const float aspect=${(range / span).toFixed(9)};
    float dz=max(1.e-20,max(abs(plane.z),lateral*aspect*.25));
    vec2 grade=-plane.xy*(sign(plane.z)/dz);
    float fade=1.-smoothstep(.71,.98,max(max(abs(p.x),abs(p.y)),abs(p.z)));
    if(fade<=.0)return 1.;
    p=p*.5+.5;
    float slope=min(4.,sqrt(max(0.,1.-tilt*tilt))/max(.19,abs(tilt)));
    float bias=.24+1.26*max(lateral*aspect/dz,.75*slope);
    p.z-=bias*${(pitch / (2 * range)).toFixed(12)};

    // Integrate a four-texel square at the exact fractional position.
    // Each axis covers [1-f, 1, 1, 1, f]. Combine the outside two pairs
    // using the hardware's bilinear depth comparisons. Nine lookups
    // suffice and no individual terrain sample owns more than 1/16.
    vec2 cell=p.xy*${resolution}.;
    vec2 f=fract(cell);
    vec2 left=2.-f, right=1.+f;
    vec2 center=floor(cell)+.5;
    vec2 a=(center-2.+1./left)/${resolution}.;
    vec2 b=(center+2.-1./right)/${resolution}.;
    vec2 c=center/${resolution}.;
    float pass=ridgeLight(c,p,grade);
    pass+=left.x*ridgeLight(vec2(a.x,c.y),p,grade);
    pass+=right.x*ridgeLight(vec2(b.x,c.y),p,grade);
    pass+=left.y*ridgeLight(vec2(c.x,a.y),p,grade);
    pass+=right.y*ridgeLight(vec2(c.x,b.y),p,grade);
    pass+=left.x*left.y*ridgeLight(a,p,grade);
    pass+=right.x*left.y*ridgeLight(vec2(b.x,a.y),p,grade);
    pass+=left.x*right.y*ridgeLight(vec2(a.x,b.y),p,grade);
    pass+=right.x*right.y*ridgeLight(b,p,grade);
    return 1.-hillDay*fade*(1.-pass/16.);
  }
`
// Three unrolls its light loop and places shadow casters first. The
// primary light casts shadows and the blue rim light does not.
const direct = 'getDirectionalLightInfo( directionalLight, directLight );'
function receive(shader, uniforms, surface) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader =
    hillVertex +
    (surface ? skylineVertex : '') +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    hillUV=(hillView*mvPosition).xyz;
    ${surface ? 'worksUV=(worksView*mvPosition).xyz;' : ''}
  `,
    )
  shader.fragmentShader =
    hillFragment +
    (surface ? skylineFragment : '') +
    solarMask +
    shader.fragmentShader
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin)
      .replace(
        direct,
        direct +
          `
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color*=sunOnSlope(dot(geometryNormal,directLight.direction))*throughCloud()${surface ? '*districtSun()' : ''};
      #endif
    `,
      )
}

// A camera turn leaves the sun's depth image intact. The receiver
// matrices, cloud mask and nearby moving shadows still run every frame.
export function ridgePass(map, terrain, eye, shared, drawSun) {
  const matrix = new Float32Array(16)
  const casters = terrain.children.map(() => ({}))
  let valid = false,
    renderer,
    x,
    z,
    radius
  function forget() {
    valid = false
  }
  function listen(next) {
    renderer?.domElement.removeEventListener('webglcontextlost', forget)
    renderer?.domElement.removeEventListener('webglcontextrestored', forget)
    renderer = next
    renderer?.domElement.addEventListener('webglcontextlost', forget)
    renderer?.domElement.addEventListener('webglcontextrestored', forget)
    forget()
  }
  // contours binds position, parentPosition and parentVector to one
  // interleaved buffer. Indices may change in place when a child moves.
  function unchanged(ground, center) {
    if (!valid || center.x !== x || center.y !== z || shared.worldR.value !== radius) return false
    for (let i = 0; i < 16; i++) if (Math.fround(ground.elements[i]) !== matrix[i]) return false
    for (let i = 0; i < casters.length; i++) {
      const { geometry, visible } = terrain.children[i]
      const { index, attributes, drawRange } = geometry
      const row = casters[i]
      if (
        row.buffer !== attributes.position.data ||
        row.version !== row.buffer.version ||
        row.index !== index ||
        row.revision !== index?.version ||
        row.visible !== visible ||
        row.start !== drawRange.start ||
        row.count !== drawRange.count
      )
        return false
    }
    return true
  }
  function remember(ground, center) {
    matrix.set(ground.elements)
    x = center.x
    z = center.y
    radius = shared.worldR.value
    for (let i = 0; i < casters.length; i++) {
      const { geometry, visible } = terrain.children[i]
      const { index, attributes, drawRange } = geometry
      const row = casters[i]
      row.buffer = attributes.position.data
      row.version = row.buffer.version
      row.index = index
      row.revision = index?.version
      row.visible = visible
      row.start = drawRange.start
      row.count = drawRange.count
    }
    valid = true
  }
  function draw(gl, ground) {
    if (renderer !== gl) listen(gl)
    const center = shared.clipCenter.value
    if (unchanged(ground, center)) return
    forget()
    const target = gl.getRenderTarget()
    const face = gl.getActiveCubeFace(),
      level = gl.getActiveMipmapLevel()
    try {
      gl.setRenderTarget(map)
      gl.clear(false, true, false)
      drawSun(gl, terrain, eye, ground)
    } finally {
      gl.setRenderTarget(target, face, level)
    }
    remember(ground, center)
  }
  function dispose() {
    listen(undefined)
    map.removeEventListener('dispose', forget)
  }
  map.addEventListener('dispose', forget)
  return { draw, forget, dispose }
}

export function hillShade(c, source, material, shared, reliefVertex, drawSun) {
  let flight, lithic
  const sun = basis(c.chart.sun)
  const depth = new T.DepthTexture(resolution, resolution, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const map = new T.WebGLRenderTarget(resolution, resolution, { format: T.RedFormat, depthTexture: depth })
  const frame = new T.Matrix4()
  const beams = cloudMask(shared, span, range)
  const works = districtLight(map)
  const daylight = {
    ...works.uniforms,
    ...beams.sky,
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
  // Share the exact vertex buffers and LOD morph of each live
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
  let terminal, monuments, casting=0
  const ridge = ridgePass(map, terrain, eye, shared, (gl, scene, camera, matrix)=>{
    drawSun(gl,scene,camera,matrix)
    if(casting&1)terminal.project(gl,camera,frame)
    monuments?.project(gl,camera,frame)
  })
  function attach(m) {
    if (!m || ready.has(m) || (!m.isMeshStandardMaterial && !m.isMeshLambertMaterial)) return
    ready.add(m)
    m.needsUpdate = true
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-valley'
    m.onBeforeCompile = function (shader, gl) {
      compile.call(this, shader, gl)
      receive(shader, daylight, m === material)
      if (m === material) lithic?.receive(shader)
      flight?.receive(shader)
    }
  }
  function bind(node) {
    if (Array.isArray(node.material)) node.material.forEach(attach)
    else attach(node.material)
  }
  function prepare(gl) {
    ridge.forget()
    gl.initRenderTarget(map)
    lithic?.prepare(gl)
    return Promise.all([gl.compileAsync(terrain, eye), flight?.prepare(gl), beams.prepare(gl)])
  }
  function update(gl, scene, cam, at, h, day) {
    // Handles new stands, ports and other pilots appearing after warmup.
    scene.traverse(bind)
    flight?.update(gl, day)
    daylight.hillDay.value = source.visible ? smooth(day.y / 0.11) * (1 - smooth((h - 5300) / 3800)) : 0
    lithic?.update(gl, cam, at, h, daylight.hillDay.value)
    works.update(gl, cam, eye, daylight.hillDay.value, monuments, ridgeMatrix, c.R, sun, at, h)
    if (daylight.hillDay.value) ridgeMatrix(at, h, c.R, sun, frame)
    beams.update(gl, frame, h, daylight.hillDay.value)
    if (!daylight.hillDay.value) {
      ridge.forget()
      // WebGL still validates the shadow sampler on the night side. A
      // restored session may draw before prepare() or the first sunlit pass.
      gl.initRenderTarget(map)
      return
    }
    ground.value.multiplyMatrices(frame, source.matrix)
    daylight.hillView.value.multiplyMatrices(frame, cam.matrixWorld)
    const mask = Number(!!terminal?.root.visible) | (monuments?.casting || 0)
    if (casting !== mask) {
      casting = mask
      ridge.forget()
    }
    ridge.draw(gl, ground.value)
  }
  return {
    track(light, ship, land, port, districts) {
      monuments=districts
      terminal=port
      if (land?.lithics) lithic = lithicShade(land, c.R, sun, ridgeMatrix)
      flight = flightShadows(light, ship)
    },
    uniforms: daylight,
    prepare,
    bind,
    update,
    dispose() {
      lithic?.dispose()
      flight?.dispose()
      beams.dispose()
      works.dispose()
      ridge.dispose()
      map.dispose()
      caster.dispose()
    },
  }
}
