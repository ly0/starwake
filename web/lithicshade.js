// Shadow silhouettes in vacuum. Both views are locked to the ground
// in the star's frame. The left half of the map resolves loose pebbles,
// the right half catches the horizon-facing side of larger boulders.
import * as T from 'three'
import { mountFields, mountBand, mountHeight, looseEdge, shrinkStone } from './rockfoot.js'

export const rockRaster = [
  { pitch: 1 / 32, range: 296 },
  { pitch: 57 / 64, range: 1536 },
]
const side = 1536
for (const tile of rockRaster) tile.span = (side * tile.pitch) / 2

const receive = `
 uniform highp sampler2DShadow rockDepth;
 uniform mat4 closeStone,wideStone;
 uniform float rockSun;
 float stoneShadow(vec3 p,float halfId,float bias){
   float edge=max(max(abs(p.x),abs(p.y)),abs(p.z));
   if(edge>=.994)return 0.;
   vec3 uv=vec3(p.x*.25+.25+.5*halfId,p.y*.5+.5,p.z*.5+.5-bias);
   const vec2 stepSize=vec2(.5,1.)/${side}.;
   float light=texture(rockDepth,uv);
   // A compact rotated filter takes the hard stair steps out of a
   // moving silhouette without losing its attachment to the source.
   light+=.5*texture(rockDepth,uv+vec3(stepSize*vec2(-.24,.67),0.));
   light+=.5*texture(rockDepth,uv+vec3(stepSize*vec2(.67,.24),0.));
   light+=.5*texture(rockDepth,uv-vec3(stepSize*vec2(-.24,.67),0.));
   light+=.5*texture(rockDepth,uv-vec3(stepSize*vec2(.67,.24),0.));
   return (1.-light/3.)*(1.-smoothstep(.68,.994,edge));
 }
 float stoneLight(vec3 eye){
   if(rockSun<=.0)return 1.;
   vec3 small=(closeStone*vec4(-eye,1.)).xyz;
   vec3 wide=(wideStone*vec4(-eye,1.)).xyz;
   float nearby=stoneShadow(small,0.,.000003);
   float away=stoneShadow(wide,1.,.00001);
   // The distant map contains the larger rocks only. Avoid stacking
   // darkness at the seam and favour the sharper of the two edges.
   float amount=smoothstep(.48,.91,max(max(abs(small.x),abs(small.y)),abs(small.z)));
   return 1.-rockSun*max(nearby,away*amount);
 }
`
const block = `
    ${mountHeight}
    transformed.y+=offsetY;
    vec3 under=(modelMatrix*vec4(mount,1.)).xyz;
    float distanceToEye=max(length(under.xz),abs(under.y)*.71);
    ${looseEdge}
`
export function lithicShade(land, radius, star, project) {
  const { table, center, chips } = land.lithics
  const depth = new T.DepthTexture(2 * side, side, T.UnsignedIntType)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const map = new T.WebGLRenderTarget(side * 2, side, { format: T.RedFormat, depthTexture: depth })
  const uniforms = {
    rockDepth: { value: depth },
    rockSun: { value: 0 },
    closeStone: { value: new T.Matrix4() },
    wideStone: { value: new T.Matrix4() },
  }
  const chart = { value: new T.Matrix4() }
  const matrices = [uniforms.closeStone, uniforms.wideStone]
  const queue = new T.Scene(),
    eye = new T.Camera()
  queue.name = 'Regolith shadow casters'
  const proxies = new Map()
  function caster(loose) {
    return new T.ShaderMaterial({
      uniforms: { chart, planRadius: { value: radius }, clipCenter: center },
      colorWrite: false,
      side: T.DoubleSide,
      vertexShader: `
        uniform mat4 chart;
        ${loose ? '' : mountFields + mountBand + 'attribute vec4 fragmentRoot;'}
        void main(){
           vec3 transformed=position;
           ${loose ? shrinkStone : block}
           gl_Position=chart*instanceMatrix*vec4(transformed,1.);
        }
      `,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    })
  }
  const large = caster(false),
    fine = caster(true)
  function proxy(layer, loose) {
    if (!proxies.has(layer)) {
      const node = new T.InstancedMesh(layer.geometry, loose ? fine : large, 0)
      node.frustumCulled = false
      node.matrixAutoUpdate = false
      proxies.set(layer, node)
      queue.add(node)
    }
    const node = proxies.get(layer)
    node.count = layer.count
    node.visible = layer.visible && node.count > 0
    node.instanceMatrix = layer.instanceMatrix
    node.instanceColor = layer.instanceColor
    node.matrix.copy(land.root.matrix)
    node.matrixWorldNeedsUpdate = true
    return node
  }
  function update(gl, cam, at, h, amount) {
    uniforms.rockSun.value = land.root.visible ? amount : 0
    if (!uniforms.rockSun.value) {
      gl.initRenderTarget(map)
      return
    }
    const parent = gl.getRenderTarget()
    const face = gl.getActiveCubeFace(),
      level = gl.getActiveMipmapLevel()
    try {
      for (let i = 0; i < 2; i++) {
        const tile = rockRaster[i]
        project(at, h, radius, star, chart.value, tile)
        matrices[i].value.multiplyMatrices(chart.value, cam.matrixWorld)
        chart.value.multiply(land.root.matrix)
        for (const [key, layer] of table) {
          if (key >= 100 && key < 400) continue
          proxy(layer, false)
        }
        if (chips)
          for (const layer of chips) {
            const node = proxy(layer, true)
            node.visible = node.visible && i === 0 && layer.parent.visible
          }
        map.viewport.set(i * side, 0, side, side)
        gl.setRenderTarget(map)
        if (!i) gl.clear(false, true, false)
        gl.render(queue, eye)
      }
    } finally {
      gl.setRenderTarget(parent, face, level)
    }
  }
  return {
    update,
    prepare(gl) {
      gl.initRenderTarget(map)
    },
    receive(shader) {
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader =
        receive +
        shader.fragmentShader.replace(
          'directLight.color*=sunOnSlope(',
          'directLight.color*=stoneLight(vViewPosition)*sunOnSlope(',
        )
    },
    dispose() {
      for (const node of proxies.values()) node.dispose()
      queue.clear()
      proxies.clear()
      large.dispose()
      fine.dispose()
      map.dispose()
    },
  }
}
