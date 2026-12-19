// The drive is part of the opaque lamp geometry. Keep the illuminated
// vanes on the actual exhaust plane. Only the exhaust haze is billboarded.
import * as T from 'three'

export const courierDrives = [
  [-5.017, 0, -1.34, 0.5],
  [-5.017, 0, 1.34, 0.5],
]
function inlets(g, drives) {
  if (g.attributes.swNozzle) return
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 3)
  const courier = drives === courierDrives
  let hits = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    for (const [px, py, pz, r] of drives) {
      const along = (x - px) / r
      if (along < -0.002 || along > (courier ? 0.033 : 0.24)) continue
      const u = (y - py) / r,
        v = (z - pz) / r
      const opening = courier ? 0.74 : 0.7
      if (u * u + v * v > opening * opening) continue
      uv[3 * i] = u / opening
      uv[3 * i + 1] = v / opening
      // Wider apertures accommodate more pairs of vanes.
      uv[3 * i + 2] = 6 + 2 * Math.min(6, Math.floor(r * 7))
      hits++
      break
    }
  }
  g.setAttribute('swNozzle', new T.BufferAttribute(uv, 3))
  g.userData.drivePoints = hits
}
const prelude = `
varying vec3 swOutlet;
uniform float swPower, swStream;
uniform vec3 swIon;

float swBandAt(float r,float center,float span,float px){
   float blur=max(.003,px*.64);
   return (1.-smoothstep(span-blur,span+blur,abs(r-center)))*min(1.,span*1.45/blur);
}

vec3 swRadiance(vec2 uv, float px, float count) {
   float r=length(uv);
   float a=atan(uv.x+.00001,uv.y);
   float detail=1.-smoothstep(.03,.146,px);
   float modulate=.96+.04*cos(swStream*.38-6.*r);
   float turn=a*count+1.37*r+.32*count;
   float blade=smoothstep(-.54,-.32,cos(turn));
   float teeth=smoothstep(-.13,.41,cos(2.*turn));
   float slots=mix(.52,teeth,detail);
   float vents=mix(.64,blade,detail);
   float rim=swBandAt(r,.923,.042,px);
   float ports=swBandAt(r,.72,.081,px);
   float divider=swBandAt(r,.854,.009,px);
   float track=swBandAt(r,.573,.016,px);
   float arc=swBandAt(r,.443,.055,px);
   float inner=swBandAt(r,.326,.013,px);
   float star=exp(-r*r*23.);
   float flow=smoothstep(.02,.94,swPower);
   // Shade the gaps between ceramic ribs and the concentric plasma tracks.
   vec3 reflected=vec3(.012,.026,.039)*(.37+.63*vents);
   float lines=rim*(.24+.73*vents)+ports*(.032+.72*slots)+divider*.55+track*.71;
   float iris=arc*(.31+.66*vents)+inner*(.16+.53*slots)+star;
   vec3 hot=mix(swIon,vec3(1.),.62);
   vec3 gas=swIon*lines+mix(swIon,hot,star)*iris;
   gas += hot*(.66*star+.21*arc*vents+.16*ports*slots);
   gas += (hot*.8+swIon*.47)*flow*exp(-r*r*1.84);
   return reflected + gas*modulate;
}
`
export function driveLights(geometry, jet, drives = courierDrives) {
  inlets(geometry, drives)
  const m = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const u = jet.material.uniforms
  m.name = 'Thruster galleries'
  m.customProgramCacheKey = () => 'sw-flow'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.swIon = u.jetColor
    shader.uniforms.swPower = u.power
    shader.uniforms.swStream = u.stream
    shader.vertexShader =
      'attribute vec3 swNozzle; varying vec3 swOutlet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nswOutlet=swNozzle;',
      )
    shader.fragmentShader =
      prelude +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float swDiameter=fwidth(length(swOutlet.xy));
      if(swOutlet.z>5.99 && swDiameter<.32) {
        vec3 swMask=swRadiance(swOutlet.xy,swDiameter,floor(swOutlet.z+.5));
        diffuseColor.rgb=mix(swMask,diffuseColor.rgb,smoothstep(.13,.32,swDiameter));
      }
    `,
      )
  }
  return m
}
