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
uniform float swPower, swStream, swNozzleYard;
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
   // All injectors fit the same circular emission plane. Use the actual
   // yard, not a colour heuristic, including on expedition liveries.
   if(swNozzleYard>.5){
      float rimShade=1.-smoothstep(.87,.963,r);
      vec3 core=mix(swIon,vec3(1.),.63);
      float resolved=detail*(1.-smoothstep(.016,.057,px));
      float grill=smoothstep(-.46,.22,cos(48.*a+6.9*r));
      float grate=mix(.69,grill,resolved*smoothstep(.28,.65,r));
      float light,fire;
      if(swNozzleYard<1.5){
         // Three concentric ignition races with a broad, scalloped lip.
         float flute=.5+.5*cos(6.*a-.51*r);
         light=swBandAt(r,.821+.067*flute,.043,px)*(.41+flute);
         light+=swBandAt(r,.612,.016,px)+.49*swBandAt(r,.347,.016,px);
         light+=swBandAt(r,.71,.056,px)*grate+.73*swBandAt(r,.491,.068,px)*vents;
         fire=1.51*exp(-r*r*34.)+.44*flute*ports*grate+.62*swBandAt(r,.27,.039,px)*slots;
      }else if(swNozzleYard<2.5){
         // Open radial flaps and an exposed combustion chamber.
         float valve=smoothstep(-.39,.29,cos(a*8.+.096));
         float flaps=smoothstep(-.68,-.21,cos(a*24.-2.17*r));
         light=swBandAt(r,.668,.162,px)*(.042+.97*valve)*mix(.68,flaps,resolved);
         light+=.66*swBandAt(r,.46,.017,px)+.97*swBandAt(r,.37,.052,px)*grate;
         fire=exp(-r*r*22.8)*1.56+.65*valve*(swBandAt(r,.861,.026,px)+swBandAt(r,.583,.032,px));
      }else if(swNozzleYard<3.5){
         // A shallow three-lobed spiral rotating inside the fixed cowling.
         float phase=3.*a+3.84*r-swStream*.063;
         float clover=.81+.154*sin(phase);
         light=swBandAt(r,.82*clover,.074,px)*(.18+.87*grate);
         light+=.75*swBandAt(r,.92*clover,.012,px)+.82*swBandAt(r,.52*clover,.017,px);
         light+=swBandAt(r,.36*clover,.063,px)*slots+.91*swBandAt(r,.865,.044,px)*vents;
         fire=exp(-r*r*27.)*(1.+.51*sin(phase))*1.28+.46*swBandAt(r,.657*clover,.022,px);
      }else{
         // A stack of straight induction bars behind a clipped faceplate.
         vec2 v=abs(uv);
         float rail=max(max(v.x,v.y),.742*(v.x+v.y));
         float grille=mix(.61,smoothstep(-.58,.19,cos(60.*v.y)),resolved);
         light=swBandAt(rail,.796,.037,px)*grate+swBandAt(rail,.865,.009,px);
         light+=.65*swBandAt(rail,.694,.014,px)+.83*swBandAt(rail,.565,.034,px)*slots;
         float slat=swBandAt(v.x,.242,.036,px)+swBandAt(v.x,.389,.029,px);
         fire=(slat+1.1*swBandAt(v.x,.075,.044,px))*(1.-smoothstep(.291,.512,v.y+.35*v.x));
         fire=fire*(.12+grille)+.58*star;
      }
      vec3 metal=vec3(.011,.019,.026)*(.21+.44*vents+.3*grate+.28*rim);
      vec3 pressure=mix(swIon,core,.45*rimShade)*(.081+.872*flow)*exp(-r*r*1.77);
      vec3 burner=(swIon*light+core*fire)*(.61+.52*flow)*rimShade;
      burner+=swIon*swBandAt(r,.947,.013,px)*(.22+.6*slots);
      return metal+(mix(.31*swIon*rimShade,burner,detail)+pressure)*modulate;
   }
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
export function driveLights(geometry, jet, drives = courierDrives, yard = 0) {
  inlets(geometry, drives)
  const m = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const u = jet.material.uniforms
  m.name = 'Thruster galleries'
  m.customProgramCacheKey = () => 'sw-flow'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.swIon = u.jetColor
    shader.uniforms.swPower = u.power
    shader.uniforms.swNozzleYard = { value: yard }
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
