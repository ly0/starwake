// Local participating media. March only the small boxes around the two
// cooling beds and the hot intake. All samples are in plant space, so
// changing the heading never slides the steam across the opening.
import * as T from 'three'

export function turbulence() {
  const size = 48,
    v = new Uint8Array(size ** 3)
  let seed = 3774
  for (let i = 0; i < v.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    v[i] = seed >>> 24
  }
  const noise = new T.Data3DTexture(v, size, size, size)
  noise.format = T.RedFormat
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.wrapS = noise.wrapR = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true
  return noise
}

const vertex = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 exitPoint,origin;
  void main(){
    exitPoint=position;
    origin=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
  }
`
const fragment = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform highp sampler3D turbulence;
  uniform float seconds,millFire,millSun,millLoad,falloff;
  varying vec3 exitPoint,origin;
  float smoke(vec3 coord){
    return texture(turbulence,coord).r*.58+texture(turbulence,coord*2.7).r*.26+texture(turbulence,coord*7.9).r*.16;
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 dir=normalize(exitPoint-origin);
    vec3 inv=sign(dir)/max(abs(dir),vec3(.000001));
    vec3 nearT=min((vec3(-.5)-origin)*inv,(vec3(.5)-origin)*inv);
    float start=max(max(max(nearT.x,nearT.y),nearT.z),0.);
    float stepLength=(length(exitPoint-origin)-start)/12.;
    float lost=0.;
    vec3 energy=vec3(0.);
    for(int j=0;j<12;j++){
      vec3 q=origin+dir*(start+(float(j)+.5)*stepLength);
      float y=q.y+.5;
      #ifdef EXHAUST
        float h=.069+.168*sqrt(y);
        vec2 bend=vec2(.233*y*y,.047*y*sin(7.*y-seconds*.177));
        vec2 r=(q.xz+vec2(.073,0.)-bend)/h;
        float radius=dot(r,r);
        if(radius>1.4)continue;
        float plume=smoke(q*vec3(.282,.296,.295)+vec3(.3,-.0083,.1)*vec3(1.,seconds,1.));
        float fall=exp(-3.51*radius)*(1.-smoothstep(.112,.95,y))*smoothstep(.0,.082,y);
        float part=fall*smoothstep(.178,.734,plume)*stepLength*4.6*millLoad;
        vec3 hue=mix(vec3(.16,.21,.28),vec3(.98,.963,.89),millSun);
        hue+=vec3(1.,.32,.067)*millFire*exp(-13.*y);
      #else
        float r=length(q.xz);
        if(r>.487)continue;
        float plume=smoke(q*.128+vec3(0.,.0089*seconds,.0));
        float shape=exp(-r*r*21.)+.37*exp(-700.*(r-.29)*(r-.29));
        float part=millFire*shape*pow(y,2.4)*(.7+plume)*stepLength*1.41;
        vec3 hue=mix(vec3(1.,.16,.021),vec3(1.,.64,.176),clamp(y-r*2.42,.0,1.));
      #endif
      energy+=hue*(1.-lost)*part;
      lost+=(1.-lost)*part;
    }
    if(lost<.002)discard;
    gl_FragColor=vec4(energy/lost,lost*falloff);
    #include <colorspace_fragment>
  }
`

export function processHeat(plan, shared, air) {
  const root = new T.Group(),
    gas = turbulence(),
    box = new T.BoxGeometry()
  const falloff = { value: 1 },
    seconds = { value: 0 }
  const materials = [], chimneys = []
  function make(exhaust) {
    const mat = new T.ShaderMaterial({
      uniforms: { turbulence: { value: gas }, falloff, seconds, ...shared },
      defines: exhaust ? { EXHAUST: 1 } : {},
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: exhaust ? T.NormalBlending : T.AdditiveBlending,
    })
    materials.push(mat)
    return mat
  }
  const steam = make(true)
  for (const {
    kind,
    center: [x, y, z],
    size: [w, h],
  } of plan.parts) {
    if (kind === 'kiln' && air > 0.05) {
      const plume = new T.Mesh(box, steam)
      plume.position.set(x + 54, y + h * 0.5 + 350, z)
      plume.scale.set(740, 700, 740)
      chimneys.push(plume)
      root.add(plume)
    }
    if (kind === 'dynamo') {
      const fire = new T.Mesh(box, make(false))
      fire.position.set(x, y - 191, z)
      fire.scale.set(w, 288, w)
      root.add(fire)
    }
  }
  return {
    root,
    gas,
    integrateExhaust() {
      // The depth-aware pass owns these outlets on capable hardware.
      for (const cloud of chimneys) cloud.visible = false
    },
    update(t, d) {
      seconds.value = t
      falloff.value = 1 - T.MathUtils.smoothstep(d, 4350, 8650)
      root.visible = falloff.value > 0 && shared.millLoad.value > 0
    },
    dispose() {
      gas.dispose()
      box.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
