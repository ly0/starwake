// One draw for the veil of blown dust/spray and the short-lived droplets
// around it. The phase belongs to a plume, never to a camera or a tile.
import * as T from 'three'
import { gravel } from './gravel.js'
import { jitter } from './crust.js'

const vertex = `
 #include <common>
 #include <logdepthbuf_pars_vertex>
 attribute vec4 seed;
 attribute vec2 scatter;
 uniform vec4 fans[4],floorY,afloat,flurry,storm,margins[8];
 uniform vec2 wind;
 uniform vec3 daylight,grainTone;
 uniform float clock,baseLight,platform,pixelSpan;
 varying vec4 pigment;
 varying vec4 vapor;
 varying vec2 local;
 void main(){
   int i=int(seed.x);
   vec4 fan=fans[i];
   float strength=fan.w;
   float wet=afloat[i];
   float angle=seed.y*1.273239545;
   int area=min(7,int(floor(angle)));
   wet=mix(wet,mix(margins[area][i],margins[(area+1)%8][i],fract(angle)),.86);
   float packet=step(1.,scatter.y);
   float age=fract(seed.z+clock*mix(.576+seed.w*.41,1.14+seed.w*.91,packet));
   float arc=4.*age*(1.-age);
   float ground=floorY[i];
   // Granules of loose snow and damp earth have different trajectories.
   float snow=flurry.y*smoothstep(-89.,113.,flurry.w+ground-cameraPosition.y);
   float bare=(1.-wet)*(1.-snow);
   float fire=bare*(1.-.89*storm.z)*(1.-.69*platform);
   float brightness=baseLight;
   float phase=seed.y+age*(scatter.x-.5)*.73;
   vec2 dir=vec2(sin(phase),cos(phase));
   float swirl=sin(phase*5.+clock*.88+float(i)*2.1);
   float first=fan.z*(.58+.56*seed.w+.124*swirl);
   float distance=first+age*(1.42+scatter.x*4.7+fan.z*(1.-packet*.49))*(1.-age*.32);
   float rise=(.36+2.36*scatter.x*scatter.x+seed.w*.56)*(1.-packet*.28);
   float altitude=.071+arc*rise*(.48+.57*strength);
   vec2 center=fan.xy+dir*distance+wind*(age*age*(.25+scatter.x*.39));
   vec3 p=vec3(center.x,ground+altitude,center.y);
   vec3 away=p-cameraPosition;
   float z=length(away);
   if(strength<.001 || (packet>.5 && wet+snow<.048)){
      gl_Position=vec4(2.,2.,2.,1.);return;
   }
   vec4 view=modelViewMatrix*vec4(p,1.);
   float unit=max(.003,-view.z*pixelSpan);
   float light=clamp(dot(away/max(z,.1),daylight),0.,1.);
   float shaft=light*light*light*light;
   float shine=.64+.33*shaft+.16*swirl+.075*seed.z;
   vec3 waterTint=vec3(.669,.887,1.);
   vec3 earth=mix(grainTone,vec3(.78,.857,.967),snow);
   vec3 rgb=mix(earth,waterTint,wet)*(.062+.956*brightness);
   float opacity;
   local=position.xy;
   if(packet>.5){
      // Short motion streaks follow the tangent of an ejected droplet.
      float r=.005+.024*seed.w*seed.w;
      float d=max(unit*1.05,r);
      vec3 motion=vec3(dir.x,1.31*(1.-2.*age),dir.y);
      vec2 axis=normalize((mat3(viewMatrix)*motion).xy+vec2(.0001,.0002));
      vec2 across=vec2(axis.y,-axis.x);
      float trail=(.018+.054*scatter.x)*(wet+.46*snow);
      view.xy+=d*across*position.x+axis*(d+trail)*position.y;
      float glint=.4+.6*pow(.5+.5*sin(7.*clock+seed.y+age*4.),5.);
      rgb*=1.+2.14*glint;
      opacity=min(1.,1.31*r/unit)*glint*(wet*.85+snow*.416);
   }else{
      float size=(.84+1.92*age+.46*seed.w)*(.69+.091*fan.z);
      view.xy+=position.xy*size*vec2(1.235,.63+.336*seed.w);
      rgb*=shine;
      opacity=(.151*wet+.163*snow*(1.-wet)*(1.-platform*.79)+.147*fire)*(.5+.85*seed.w);
   }
   gl_Position=projectionMatrix*view;
   float alpha=opacity*arc*strength*smoothstep(.15,1.87,z);
   pigment=vec4(rgb,alpha);
   vapor=vec4(seed.z,seed.y,age,packet);
   #include <logdepthbuf_vertex>
 }
`
const fragment = `
 #include <logdepthbuf_pars_fragment>
 varying vec4 pigment,vapor;
 varying vec2 local;
 uniform sampler2D patches;
 void main(){
   #include <logdepthbuf_fragment>
   float r=dot(local,local);
   if(r>1.)discard;
   float alpha=pigment.w;
   vec3 c=pigment.rgb;
   if(vapor.w<.5){
     vec2 uv=(local*.21+vapor.xy)+vec2(.036,.119)*vapor.z;
     vec2 cells=texture2D(patches,uv).rb;
     float mist=smoothstep(.18,.767,.48*cells.x+.52*cells.y);
     alpha*=exp(-3.17*r)*(.096+.98*mist);
     c*=.83+.39*mist;
   }else alpha*=1.-smoothstep(.018,1.,r);
   gl_FragColor=vec4(c,alpha);
   #include <colorspace_fragment>
 }
`

export function entrained(c, field, U) {
  const color = [0xb5b4a6, 0xaec5d8, 0xc39278, 0xd5efff, 0xbdb5aa, 0xe3b178, 0xb4c9cd, 0xb4a080][c.terrain]
  const uniforms = {
    ...field,
    grainTone: { value: new T.Color(color) },
    patches: { value: gravel() },
    daylight: U.daylight,
    baseLight: U.baseLight,
    storm: U.storm,
    flurry: U.flurry,
    pixelSpan: { value: 0 },
    clock: { value: 0 },
    wind: { value: new T.Vector2() },
    platform: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    depthWrite: false,
    transparent: true,
  })
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const veil = 116 * 4,
    count = veil + 4 * 1736
  const seed = new Float32Array(4 * count),
    scatter = new Float32Array(2 * count)
  const random = (i) => 0.5 + 0.5 * jitter(i * 11 + 378)
  for (let i = 0; i < count; i++) {
    seed.set([i % 4, 6.283185 * random(i), random(i + count), random(i + 2 * count)], i * 4)
    scatter.set([random(i + 3 * count), i >= veil ? 1 : 0], i * 2)
  }
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
  g.setAttribute('scatter', new T.InstancedBufferAttribute(scatter, 2))
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Fan spray'
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  mesh.visible = false
  function update(state, cam, t, pixels) {
    mesh.visible = field.blast.value > 0.002
    if (!mesh.visible) return
    const [x, z] = state.wind || [0, 0]
    uniforms.wind.value.set(x, -z)
    uniforms.clock.value = t
    uniforms.platform.value = state.surface?.site >= 0 ? 1 : 0
    uniforms.pixelSpan.value = 2 / (cam.projectionMatrix.elements[5] * pixels)
    const snow = U.flurry.value
    const wet = field.afloat.value.lengthSq() > 0.002
    g.instanceCount = wet || snow.z > 0.017 || (snow.y > 0.22 && snow.x < state.height) ? count : veil
  }
  return { mesh, update }
}
