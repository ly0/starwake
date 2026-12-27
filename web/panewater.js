import * as T from 'three'
import { fieldPrograms } from './fieldprograms.js'
import { glassFlow } from './glassflow.js'

// The pane is several metres across. Draw the wet parts only. Both the
// refracted view and the lit meniscus are sampled in display colour.
const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 bead, surface, flow;
uniform float clock, rain, light;
uniform vec3 sun;
varying vec3 streak;
varying vec2 top;
uniform vec2 size;
uniform vec3 relative;
varying vec2 shape, axis;
varying vec3 lens;
varying float tail;
void main() {
  vec3 centre=(modelViewMatrix*vec4(bead.xyz,1.)).xyz;
  vec3 n=normalMatrix*surface.xyz;
  vec3 ray=normalize(centre);
  float facing=max(.0,dot(n,ray));
  vec3 localUp=mat3(viewMatrix)*vec3(0.,1.,0.);
  vec2 vertical=localUp.xy-localUp.z*centre.xy/min(-.002,centre.z);
  top=vertical/max(.12,length(vertical));
  vec3 source=mat3(viewMatrix)*sun;
  float fraction=fract(surface.w*51.877);
  streak=vec3(.72+fraction*.64,sin(surface.w*63.),dot(source,-ray));
  float strike=clamp(-dot(surface.xyz,relative),.0,1.);
  float cover=sqrt(rain)*(.5+.62*strike);
  float alpha=smoothstep(fraction,fraction+.06,cover);
  bool slip=flow.w>=0.;
  float age=fract(clock*(.084+.122*surface.w)+surface.w);
  float wet=slip?flow.w:smoothstep(0.,.14,age)*(1.-smoothstep(.75,1.,age));
  // Larger beads collect more water before running off the pane.
  float radius=bead.w*(.50+.50*wet)*(1.+rain*(slip ? .15 : .04));
  float pixels=.5*radius*size.y*projectionMatrix[1][1]/max(.1,-centre.z);
  alpha*=wet*smoothstep(.045,.24,facing)*smoothstep(.26,.96,pixels);
  if (alpha<=.001 || centre.z>=-.31) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }

  // Resolve the direction in the same image plane as the moving eye.
  vec3 motion=normalMatrix*flow.xyz;
  vec2 delta=motion.xy-motion.z*centre.xy/centre.z;
  float speed=length(delta);
  axis=speed<.001?vec2(0.,-1.):delta/speed;
  vec2 perp=vec2(axis.y,-axis.x);
  tail=slip?min(12.,speed*(12.+streak.y*2.6)):.0;
  shape=vec2(position.x,mix(-1.-tail,1.,.5+.5*position.y));
  vec2 v=perp*shape.x+axis*shape.y;
  vec2 skew=n.xy-n.z*ray.xy/ray.z;
  v-=skew*dot(skew,v)*(.59-.59*facing)/max(.001,dot(skew,skew));
  lens=vec3(alpha,clamp(pixels,.76,10.),light);
  gl_Position=projectionMatrix*vec4(centre+vec3(v*radius,0.),1.);
  #include <logdepthbuf_vertex>
}
`

const fragment = `
#include <logdepthbuf_pars_fragment>
uniform sampler2D outside;
varying vec3 streak;
varying vec2 top;
uniform vec2 size;
varying vec2 shape, axis;
varying vec3 lens;
varying float tail;
void main() {
  float fraction=clamp(-shape.y/max(1.,tail+1.),0.,1.);
  float stretch=max(0.,-shape.y);
  float trail=1.-smoothstep(.38,.9,stretch);
  float width=mix(.17,.57,pow(1.-fraction,2.));
  float trace=sin(6.*fraction*streak.x)*streak.y*.18*smoothstep(.2,2.,tail);
  vec2 q=vec2((shape.x-trace)/mix(width,1.,trail),max(0.,shape.y)+min(0.,shape.y)*trail);
  if(tail<.03)q=shape;
  float r=length(q);
  r*=1.05+.065*sin(2.9*q.x+streak.x*2.1)*cos(4.*q.y+streak.y);
  float edge=clamp(.68/lens.y,.08,.78);
  float wet=lens.x*(1.-smoothstep(1.-edge,1.,r));
  wet*=mix(.69*(1.-fraction),1.,trail);
  if(wet<.01)discard;
  vec2 xy=vec2(axis.y,-axis.x)*q.x+axis*q.y;
  vec2 xy0=gl_FragCoord.xy/size;
  // A spherical cap bends the background more strongly towards its
  // edge. Use the colour already drawn behind the pane, in screen space.
  vec3 cap=normalize(vec3(xy,sqrt(max(.06,1.-r*r))));
  vec3 bent=refract(vec3(0.,0.,-1.),cap,.75);
  vec2 sampleAt=xy0+bent.xy*(7.8*lens.y)/size;
  vec3 image=texture2D(outside,sampleAt).rgb;
  // The upper meniscus reflects the sky and the lower one carries
  // a thin, inverted band. Keep 'up' attached to the horizon in a bank.
  vec2 up=top;
  vec2 side=vec2(up.y,-up.x);
  float height=dot(up,xy);
  float upper=smoothstep(.0,.65,height);
  float lower=smoothstep(.05,.67,-height);
  float shine=1.-smoothstep(.06,.31,length(xy-up*.55+side*.27*streak.x));
  float curve=1.-smoothstep(.04,.26,abs(r-.71));
  float edgeLight=1.-smoothstep(.03,.17,abs(r-.87));
  float blue=.24*curve*lower+.057*upper+.044*edgeLight;
  float point=shine*(.52+.21*streak.z);
  vec3 rim=(vec3(.74,.88,1.)*blue+point)*lens.z;
  vec3 colour=image*(.99-.33*upper-.24*edgeLight)+rim;
  gl_FragColor=vec4(colour,wet*.93);
  #include <logdepthbuf_fragment>
}
`

function glazing(gravity, sky) {
  const batch = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(2, 2)
  batch.setIndex(quad.index)
  batch.setAttribute('position', quad.attributes.position)
  // Leave the viewport-sized texture until the first wet frame.
  let field, buffer
  function populate(glass, scale) {
    field = glassFlow(glass, scale)
    buffer = new T.InstancedInterleavedBuffer(field.data, 12).setUsage(T.DynamicDrawUsage)
    for (const [i, name] of ['bead', 'surface', 'flow'].entries())
      batch.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, i * 4))
    batch.instanceCount = field.count
  }
  const uniforms = {
    outside: { value: null },
    size: { value: new T.Vector2() },
    relative: { value: new T.Vector3() },
    clock: { value: 0 },
    rain: { value: 0 },
    light: sky.baseLight,
    sun: sky.daylight,
  }
  const film = new T.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  film.forceSinglePass = true
  const sheet = new T.Mesh(batch, film)
  sheet.frustumCulled = false
  sheet.name = 'Rain on glass'
  const scene = new T.Scene()
  scene.add(sheet)
  const down = new T.Vector3()
  const inverse = new T.Quaternion()
  const air = new T.Vector3()
  const size = uniforms.size.value
  let outside
  function prime(hull) {
    if (field) return true
    const glass = hull.getObjectByName('windscreen')?.children[0]
    if (!glass) return false
    populate(glass.geometry, hull.scale.x)
    return true
  }
  function release() {
    outside?.dispose()
    outside = uniforms.outside.value = null
    size.set(0, 0)
  }
  return {
    release,
    prime,
    prepare: (gl, cam) => fieldPrograms(gl, scene, cam),
    paint(gl, cam, hull, s, wet, t, dt) {
      if (!prime(hull)) return
      sheet.quaternion.copy(hull.quaternion)
      sheet.position.copy(hull.position)
      inverse.copy(hull.quaternion).invert()
      down.set(0, -gravity, 0).applyQuaternion(inverse)
      const [east, north] = s.wind || [0, 0]
      const sn = Math.sin(s.yaw),
        cs = Math.cos(s.yaw)
      const f = s.speed || 0,
        v = s.side || 0
      air.set(
        east * 0.68 - sn * f - cs * v,
        -8.4 - s.vs,
        -north * 0.68 + cs * f - sn * v,
      ).applyQuaternion(inverse)
      uniforms.relative.value.copy(air).normalize()
      uniforms.clock.value = t
      uniforms.rain.value = wet
      field.advance(dt, down, air)
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, 12 * field.moving)
      buffer.needsUpdate = true
      const { width, height } = gl.domElement
      if (size.x !== width || size.y !== height) {
        outside?.dispose()
        outside = new T.FramebufferTexture(width, height)
        outside.magFilter = outside.minFilter = T.LinearFilter
        uniforms.outside.value = outside
        size.set(width, height)
      }
      gl.copyFramebufferToTexture(outside)
      gl.render(scene, cam)
    },
    dispose() {
      batch.dispose()
      film.dispose()
      release()
    },
  }
}

export function canopyRain(hull, gravity, sky) {
  const drops = glazing(gravity, sky)
  let last,
    wet = 0,
    ready = false,
    failed = false
  return {
    async prepare(gl, cam) {
      if (ready || failed) return
      try {
        await drops.prepare(gl, cam)
        ready = true
      } catch (error) {
        // A weather accent cannot block approach or rejoin.
        failed = true
        console.warn('跳过风挡雨珠', error)
      }
    },
    prime: () => failed || (ready && drops.prime(hull)),
    draw(gl, cam, state, t, rain) {
      if (!ready || (!wet && !rain)) return
      const dt = last === undefined ? 0 : Math.min(0.1, Math.max(0, t - last))
      const change = 1 - Math.exp(-dt * (rain > wet ? 3 : 0.88))
      wet = last === undefined ? rain : T.MathUtils.lerp(wet, rain, change)
      last = t
      if (wet < 0.003) {
        if (!rain) wet = 0
        drops.release()
        return
      }
      drops.paint(gl, cam, hull, state, wet, t, dt)
    },
    stop() {
      last = undefined
      wet = 0
      drops.release()
    },
    dispose() {
      drops.dispose()
    },
  }
}
