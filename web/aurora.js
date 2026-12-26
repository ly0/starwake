// The magnetic meridian is part of the planet, never the pilot's tangent.
// Choose the most poleward district once, with reproducible axial tilt.
// The ovals and the rotation period are fictional properties of this world.
import * as T from 'three'
import { offsetPoint, unitPoint, tau } from './geodesy.js'

export const auroralPeriod = 512
export const heights = [48, 71, 86, 94, 100, 107, 117, 132, 157, 194, 246, 314, 398, 478]
export const ovals = [
  [0.259, 0.54],
  [0.286, 0.94],
  [0.356, 0.68],
  [0.404, 0.32],
]
export const sectors = 3072
export function magneticFrame(chart) {
  const at = chart.sites.reduce(
    (best, site) => (Math.abs(site.at[0]) > Math.abs(best[0]) ? site.at : best),
    chart.sites[0]?.at ?? [0, 0],
  )
  const heading = (((chart.seed >>> 14) & 255) / 255 - 0.5) * 0.86
  const axis = offsetPoint(at, 0.324 * Math.sin(heading), 0.324 * Math.cos(heading) * (at[0] < 0 ? -1 : 1), 1)
  const z = new T.Vector3().fromArray(unitPoint(axis))
  const x = new T.Vector3().fromArray(unitPoint(at))
  const y = new T.Vector3().crossVectors(z, x).normalize()
  x.crossVectors(y, z)
  return new T.Matrix3().setFromMatrix4(new T.Matrix4().makeBasis(x, y, z))
}

export function magneticTime(t) {
  return (t - Math.floor(t / auroralPeriod) * auroralPeriod) * (tau / auroralPeriod)
}

// The mesh stores magnetic longitude, altitude in km and a ribbon id.
// Share columns at the joins. The last longitude is repeated for correct
// derivatives of continuous coordinates on either side of the seam.
export function ovalSheet() {
  const stride = heights.length,
    count = ovals.length * stride * (sectors + 1)
  const samples = new Float32Array(count * 3)
  const indices = new Uint32Array(6 * ovals.length * sectors * (stride - 1))
  let pos = 0,
    n = 0
  for (let band = 0; band < ovals.length; band++) {
    for (let i = 0; i <= sectors; i++) {
      for (let j = 0; j < stride; j++) {
        const a = pos / 3
        samples[pos++] = tau * (i / sectors - 0.5)
        samples[pos++] = heights[j]
        samples[pos++] = band
        if (i === sectors || j + 1 === stride) continue
        indices[n++] = a
        indices[n++] = a + 1
        indices[n++] = a + stride
        indices[n++] = a + 1
        indices[n++] = a + stride + 1
        indices[n++] = a + stride
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(samples, 3))
  g.setIndex(new T.BufferAttribute(indices, 1))
  return g
}

const curtain = `
uniform float worldR, heightEye, cycle, phase, domePass;
uniform mat3 globalFrame, magnetic;
uniform vec2 oval[4];
varying vec3 line;
varying vec4 trace;
varying float day;
uniform vec3 daylight;

void main(){
  float a=position.x,h=position.y,k=position.z;
  vec2 belt=oval[int(k)];
  // Periodic waves, with a long curl carrying a train of finer pleats.
  float phase0=phase+2.83*k;
  float broad=sin(5.*a+phase0-4.*cycle);
  float flank=sin(13.*a-1.19*phase0+7.*cycle+.82*broad);
  float fold=25.*a+phase0+1.19*flank-11.*cycle;
  float curl=59.*a+1.2*sin(fold)+1.48*phase0+19.*cycle;
  float lon=a+.022*sin(fold)+.012*cos(curl)+.0018*sin(167.*a+32.*cycle+2.*flank);
  float colat=belt.x+.016*broad+.008*flank+.0043*cos(fold)+.0023*sin(curl)+.0009*cos(139.*a+flank-17.*cycle);
  // In a dipole r = L sin(theta)^2. Follow one field line
  // from its footpoint at the surface into the red emission layer.
  float R=worldR*.001;
  float r=R+h;
  float v=sin(colat)*sqrt(r/R);
  vec3 n=vec3(cos(lon)*v,sin(lon)*v,sqrt(max(.0,1.-v*v)));
  vec3 up=(magnetic*n)*globalFrame;
  vec3 eye=vec3(cameraPosition.x*.001,R+heightEye*.001,cameraPosition.z*.001);
  line=up*r-eye;
  trace=vec4(a,h,phase0,belt.y);
  day=dot(up,daylight);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*line,1.);
  gl_Position.z=.96*gl_Position.w;
  if(domePass>.5){
    // Stereographic sky, zenith in the centre. The denominator is
    // clamped only below the ground where back-side sheets are discarded.
    float d=length(line);
    gl_Position=vec4(.97*line.xz,0.,max(.48*d,d+line.y));
  }
}
`

const filaments = `
uniform float worldR, heightEye, cycle;
uniform vec3 daylight;
uniform vec4 storm;
varying vec3 line;
varying vec4 trace;
varying float day;

// Integrate the high harmonics out at the apparent width of a pixel.
// This controls scintillation on distant sheets without erasing the pleat.
float wave(float p){
  return .5+.5*sin(p)*(1.-smoothstep(.7,3.1,fwidth(p)));
}
void main(){
  float a=trace.x,h=trace.y,k=trace.z;
  float time=cycle;
  float longArc=wave(8.*a-k+3.*time);
  float spine=wave(23.*a+k-6.*time+2.25*longArc);
  float flutter=sin(69.*a-k+20.*time+2.55*spine);
  float w=a+.0042*flutter+.0015*sin(191.*a+k-27.*time);
  float streak=wave(264.*w+k+28.*time+1.5*spine);
  float g=wave(829.*w+23.*time-1.6*k+2.45*streak);
  float b=wave(1743.*w-39.*time+2.8*flutter+4.*streak);
  float d=wave(3851.*w+64.*time+2.9*g);
  float threads=.59+.153*streak+.272*g*g+.202*b*b+.126*d;
  float cascade=wave(45.*w+1.53*k-14.*time+flutter);
  float power=mix(.23,1.09,longArc)*(.425+.52*spine+.30*cascade);
  float altitude=h-5.2*flutter-9.8*spine+1.8*streak;
  float rim=smoothstep(79.,101.,altitude);
  float fall=exp2(-max(0.,altitude-102.)/(39.+13.*g+35.*cascade));
  float red=smoothstep(132.,231.,altitude)*(1.-smoothstep(219.,427.,altitude));
  float tip=smoothstep(74.,89.,altitude)*(1.-smoothstep(89.,113.,altitude));
  vec3 bottom=vec3(.25,.068,.192)*tip*(.16+.84*cascade);
  vec3 green=mix(vec3(.114,.734,.29),vec3(.035,.371,.435),smoothstep(90.,188.,altitude));
  vec3 top=vec3(.268,.072,.155)*red*mix(.28,1.,longArc);
  float halo=(1.-smoothstep(0.,69.,abs(h-112.)))*(.19+.125*spine);
  vec3 diffuse=halo*vec3(.134,.593,.292);
  float fade=1.-smoothstep(312.,467.,h);
  vec3 col=(bottom+rim*green*fall)*threads*fade+top*(.28+.66*threads)+diffuse;

  float R=worldR*.001;
  vec3 eye=vec3(cameraPosition.x*.001,R+heightEye*.001,cameraPosition.z*.001);
  float dist=length(line);
  vec3 ray=line/max(.0001,dist);
  float closest=clamp(-dot(eye,ray),0.,dist);
  float miss=length(eye+ray*closest)-R;
  if(miss<0.)discard;
  float dip=sqrt(max(0.,1.-R*R/dot(eye,eye)));
  float low=1.-smoothstep(4.,42.,heightEye*.001);
  float window=mix(1.,smoothstep(-.004,.171,ray.y+dip),low);
  float observer=1.-smoothstep(-.24,.051,daylight.y);
  float dark=mix(1.-smoothstep(-.24,.025,day),observer,low);
  float stormMask=1.-.84*storm.y*low;
  float signal=dark*window*stormMask*smoothstep(2.,24.,dist)*trace.w*power;
  gl_FragColor=vec4(1.-exp(-col*signal),1.);
}
`

export function northernLights(c, u) {
  if (c.chart.terrain !== 3 || c.chart.broken || !(c.chart.air > 0)) return
  const uniforms = {
    worldR: u.worldR,
    heightEye: u.heightEye,
    globalFrame: u.globalFrame,
    daylight: u.daylight,
    storm: u.storm,
    cycle: { value: 0 },
    domePass: { value: 0 },
    phase: { value: ((c.chart.seed & 65535) * tau) / 65536 },
    magnetic: { value: magneticFrame(c.chart) },
    oval: { value: ovals.map((v) => new T.Vector2(...v)) },
  }
  const material = new T.ShaderMaterial({
    vertexShader: curtain,
    fragmentShader: filaments,
    uniforms,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    // Apply exposure after all overlapping sheets. Each draw writes
    // 1-exp(-L) and combines with (1-dst), keeping folds in gamut.
    blending: T.CustomBlending,
    blendSrc: T.OneMinusDstColorFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    forceSinglePass: true,
  })
  const root = new T.Mesh(ovalSheet(), material)
  root.frustumCulled = false
  root.name = 'Magnetic curtains'
  const glow = new T.Scene()
  glow.add(root)
  const target = new T.WebGLRenderTarget(1, 1, {
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    generateMipmaps: true,
  })
  target.texture.name = 'Polar sky exposure'
  const ice = new T.WebGLRenderTarget(256, 256, {
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    generateMipmaps: true,
  })
  ice.texture.name = 'Hemispherical ice reflection'
  u.icePole = { value: null }
  u.icePoleStrength = { value: 0 }
  const size = new T.Vector2(),
    clear = new T.Color()
  const surface = {
    auroraMap: { value: null },
    auroraRadius: { value: -1 },
  }
  return {
    surface,
    prepare(gl, cam) {
      return gl.compileAsync(glow, cam)
    },
    render(gl, cam) {
      u.icePoleStrength.value = 0
      if (!root.visible) {
        surface.auroraRadius.value = -1
        return
      }
      // Build a half-resolution exposure. A few neighbouring mip levels
      // spread a thin sheet over a finite angle, independent of zoom and DPR.
      gl.getDrawingBufferSize(size)
      target.setSize(Math.max(1, Math.ceil(size.x * 0.5)), Math.max(1, Math.ceil(size.y * 0.5)))
      surface.auroraRadius.value = Math.max(
        0,
        Math.log2(0.00215 * target.height * cam.projectionMatrix.elements[5]),
      )
      const prev = gl.getRenderTarget(),
        face = gl.getActiveCubeFace(),
        mip = gl.getActiveMipmapLevel()
      gl.getClearColor(clear)
      const alpha = gl.getClearAlpha()
      try {
        gl.setRenderTarget(target)
        gl.setClearColor(0, 0)
        gl.clear(true, false, false)
        uniforms.domePass.value = 0
        gl.render(glow, cam)
        surface.auroraMap.value = target.texture
        if (u.heightEye.value < 18000) {
          gl.setRenderTarget(ice)
          gl.clear(true, false, false)
          uniforms.domePass.value = 1
          gl.render(glow, cam)
          u.icePole.value = ice.texture
          u.icePoleStrength.value = 1 - T.MathUtils.smoothstep(u.heightEye.value, 6200, 18000)
        }
      } finally {
        uniforms.domePass.value = 0
        gl.setClearColor(clear, alpha)
        gl.setRenderTarget(prev, face, mip)
      }
    },
    update(t) {
      uniforms.cycle.value = magneticTime(t)
      root.visible = u.heightEye.value > 4000 || u.daylight.value.y < 0.052
    },
    dispose() {
      target.dispose()
      ice.dispose()
      root.removeFromParent()
      root.geometry.dispose()
      material.dispose()
    },
  }
}
