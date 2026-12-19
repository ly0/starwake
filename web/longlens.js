// A compressed 360-degree exposure has a finite pixel grid. At high optical
// magnification, project the catalogue itself for the unresolved stellar cores.
// Sun and planet passes still run later and can actually obscure the stars.
import * as T from 'three'
import { stars, starTints, lyPerUnit, wayAt } from './galaxy.js'
import { direction } from './firmament.js'
const colour = starTints.map((c) => new T.Color(c).convertLinearToSRGB())
const brightness = [0.88, 1.3, 1.44, 0.78, 1.52, 0.64, 1.22]
export function longLens(scene, u, renderer) {
  const geom = new T.BufferGeometry()
  const coord = new T.BufferAttribute(new Float32Array(stars.length * 3), 3)
  const light = new T.BufferAttribute(new Float32Array(stars.length * 4), 4)
  geom.setAttribute('position', coord)
  geom.setAttribute('light', light)
  const ratio = { value: 1 }
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendEquation: T.AddEquation,
    uniforms: { ratio, skyBasis: u.skyBasis, telephoto: u.telephoto, linearOutput: u.linearOutput },
    vertexShader: `
    attribute vec4 light;
    varying vec4 flux;
    uniform float ratio;
    uniform mat3 skyBasis;
    void main(){
      vec3 ray=position*skyBasis;
      vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*ray,0.);
      gl_Position=clip.xyww;
      flux=light;
      gl_PointSize=(6.+min(light.a,1.25)*6.)*ratio;
    }`,
    fragmentShader: `
    varying vec4 flux;
    uniform float telephoto,linearOutput;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=dot(p,p);
      float psf=exp(-r*35.)+.105*exp(-r*4.4)*(1.-smoothstep(.54,1.,r));
      vec3 col=flux.rgb*psf*flux.a;
      if(linearOutput>.5)col=sRGBTransferEOTF(vec4(col,1.)).rgb;
      gl_FragColor=vec4(col*telephoto,0.);
    }`,
  })
  const group = new T.Points(geom, mat)
  group.frustumCulled = false
  group.visible = false
  group.renderOrder = -999
  scene.add(group)
  let lastSystem = -1,
    lastGrid = -1
  return (fov, id, grid, distorted) => {
    const amount = distorted ? 0 : 1 - T.MathUtils.smoothstep(fov, 16, 40)
    u.telephoto.value = amount
    u.starFocus.value = 1 + amount * Math.max(0, 0.138 / Math.tan((fov * Math.PI) / 360) ** 2 - 1)
    group.visible = amount > 0
    if (!group.visible) return
    ratio.value = renderer.getPixelRatio()
    if (lastSystem === id && lastGrid === grid) return
    lastSystem = id
    lastGrid = grid
    const home = stars[id],
      way = wayAt(home, grid) || home.ways[0]
    const origin = [way[0], way[6], way[1]]
    let i = 0
    for (const b of stars) {
      if (b === home) continue
      const q = direction(id, b.id, origin)
      const mag = Math.max(0.09, Math.min(1, (45 * lyPerUnit) / q.distance))
      const flux = home.links.includes(b.id) ? 1.52 : brightness[b.star] * (0.1 + 0.95 * mag * mag)
      const { r, g, b: blue } = colour[b.star]
      coord.setXYZ(i, q.x, q.y, q.z)
      light.setXYZW(i++, r, g, blue, flux)
    }
    geom.setDrawRange(0, i)
    coord.needsUpdate = light.needsUpdate = true
  }
}

// Tileable 3-D density at sub-plate scales. Sampling an inertial vector
// keeps these filaments on the sky as the lens tracks the two ships.
export function grain() {
  const size = 64
  const data = new Uint8Array(size ** 3)
  let seed = 0x52e1740b
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    data[i] = seed >>> 24
  }
  const t = new T.Data3DTexture(data, size, size, size)
  t.format = T.RedFormat
  t.magFilter = t.minFilter = T.LinearFilter
  t.wrapR = t.wrapS = t.wrapT = T.RepeatWrapping
  t.needsUpdate = true
  return t
}
export const wisps = `
 uniform highp sampler3D dustGrid;
 float fray(vec3 p){
   vec3 index=floor(p),q=fract(p);
   q=q*q*(3.-2.*q);
   return texture(dustGrid,(index+q+.5)*(1./64.)).r-.5;
 }
 vec3 threads(vec3 ray,vec3 nebula){
   vec3 p=ray*vec3(30.,55.,38.);
   vec3 drift=vec3(fray(p),fray(p.yzx),fray(p.zxy));
   p=2.3*p+drift*1.6;
   const mat3 turn=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60);
   float sum=0.;
   float f=.73;
   for(int i=0;i<5;i++){
     float curl=fray(p);
     sum+=f*curl;
     p=2.18*turn*p+vec3(curl*.87,sum*.45,-curl*.7);
     f*=.63;
   }
   // High density gives a cool absorption edge, then a thin bright rim.
   float crack=smoothstep(.10,.64,sum+.15*drift.y);
   float edge=exp(-abs(sum+.22*drift.x-.125)*19.);
   float cut=exp(-abs(sum+.22*drift.x-.08)*16.);
   float brightness=dot(nebula,vec3(.36,.5,.14));
   vec3 dust=nebula*(1.01+sum*.42-.58*crack+.17*edge-.10*cut);
   vec3 haze=vec3(.41,.66,.98)*max(0.,.17+sum)*(.017+.132*brightness);
   return dust+haze;
 }
`
