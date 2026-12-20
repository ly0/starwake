import * as T from 'three'

// The field is in the same kilometre frame as the ship hull and the
// generator. Evaluate both sides so the surface can pass through the
// camera during a close escape. No screen-space geometry or ray targets.
const sphere = new T.SphereGeometry(1, 112, 72)
const vertexShader = `
  varying vec3 at,eye;
  void main(){
    at=position;
    vec4 world=modelMatrix*vec4(position,1.);
    eye=cameraPosition-world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }
`
const fragmentShader = `
  varying vec3 at,eye;
  uniform float clock,heat,scale,interest,preheat,mobile;
  float strand(float t,float width){
    float aa=clamp(fwidth(t),.00006,.28);
    float dx=abs(fract(t+.5)-.5);
    return (1.-smoothstep(width,width+aa,dx))*(width/(width+aa))*(1.-smoothstep(.16,.28,aa));
  }
  void main(){
    vec3 p=normalize(at);
    float face=abs(dot(p,normalize(eye)));
    float rim=1.-face;
    float thin=pow(rim,14.);
    float glow=pow(rim,3.);
    float tide=.6*sin(dot(p,vec3(7.,2.,3.))+clock*.26)+.24*cos(dot(p,vec3(5.,3.,9.))-clock*.17);
    float front=dot(p,vec3(.33,.91,.25));
    float ripple=front*5.+.28*tide-clock*.083;
    float arc=sin(4.3*p.x+1.5*p.y+clock*.11);
    float current=ripple+.24*arc+.09*sin(p.z*13.-clock*.2)+.025*sin(p.y*34.+p.x*15.);
    float mist=mix(.18,1.,.5+.5*sin(6.283185*current));
    float dust=sin(dot(p.xz,vec2(26.,8.))+3.*sin(p.y*7.)+clock*.46);
    float silk=strand(current, .019)+.52*strand(current+.08,.01);
    float stream=smoothstep(.10,.95,.62+.25*dust+.36*arc);
    float band=pow(max(0.,1.-abs(front+.15*tide)),28.);
    float contour=strand(front*4.-.08*clock,.008)*(.4+.6*stream);
    vec3 warm=vec3(1.,.57,.235);
    vec3 pearl=vec3(1.,.806,.505);
    vec3 deep=vec3(.18,.372,.58);
    // Thin bent waveguides run on different great circles. Short
    // travelling light packets make the shell legible from the inside.
    vec3 g=vec3(dot(p,vec3(.76,.21,.61)),dot(p,vec3(-.64,.52,.56)),dot(p,vec3(.08,-.81,.58)));
    float track=3.4*g.x+.15*sin(g.y*6.+.1*clock)+g.z*g.y*.5;
    float seam=2.9*g.z+.2*cos(g.x*5.-.08*clock)-g.y*g.x*.6;
    float lineA=strand(track,.008);
    float lineB=strand(seam,.007);
    float flare=pow(max(0.,sin(12.*g.y-.86*clock+g.z*7.)),14.);
    float move=pow(max(0.,cos(7.*g.y+.7*clock-g.x*5.)),17.);
    float filament=pow(max(0.,cos(6.283185*seam)),18.);
    float soft=.018+glow*(.29+.21*mist)+.042*band;
    vec3 color=mix(deep,warm,.29+.25*mist+.38*glow)*soft;
    color+=warm*(.02*mist+.092*silk)*stream;
    color+=pearl*(.08+.93*flare)*lineA;
    color+=vec3(.22,.64,1.)*((.09+.84*move)*lineB+.135*filament*move);
    color+=pearl*(.48*lineA*lineB);
    color+=pearl*(.68*thin+.15*band*mist+.08*contour);
    color+=deep*(.02*mist+.052*silk)*(1.-glow);
    // A live countdown is projected onto the fixed surface. Never shrink
    // the sphere itself: the impulse samples the whole radius at ignition.
    if(mobile>=0.){
      float pole=abs(dot(p,normalize(vec3(.17,.87,.23))));
      float swell=1.-smoothstep(.002,.026,abs(pole-mobile));
      float rim=strand(pole*5.+.04*sin(clock*.7),.012);
      color=mix(color,color.gbr,.58)+vec3(.28,.92,.86)*(.32*swell+.06*rim+.11*thin);
    }
    if(preheat>=0.){
      float arc=abs(dot(p,normalize(vec3(.19,.8,-.54))));
      float echo=1.-smoothstep(.005,.04,abs(arc-1.+preheat));
      float sweep=.6+.4*cos(arc*26.-clock*2.);
      float stripe=.36*strand(arc*4.,.01)*sweep;
      color=vec3(1.,.42,.13)*(.02+.32*glow+.04*mist+stripe+.064*sweep)
        + vec3(1.,.78,.49)*(.4*echo+.67*thin+lineB*.12);
    }
    float visible=gl_FrontFacing?1.:.58;
    // The near clipping plane should never flare when the camera
    // crosses the spherical rim. Keep the opposite face in sight.
    float coverage=smoothstep(.003,.04,length(eye)/scale);
    float intensity=visible*heat*coverage*(.82+interest*.33);
    gl_FragColor=vec4(color*intensity,1.);
  }
`
function shell() {
  const mesh = new T.Mesh(
    sphere,
    new T.ShaderMaterial({
      uniforms: {
        preheat: { value: -1 },
        mobile: { value: -1 },
        clock: { value: 0 },
        heat: { value: 0 },
        scale: { value: 1 },
        interest: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader,
      fragmentShader,
    }),
  )
  mesh.renderOrder = 5
  mesh.raycast = () => {}
  mesh.name = 'interdiction'
  return mesh
}
export function netGlass(scene) {
  const shells = new Map()
  let epoch = 0
  function clear() {
    for (const entry of shells.values()) entry.mesh.visible = false
  }
  function draw(s, actors, t, quiet, ship) {
    epoch++
    for (const f of s.scene?.fields ?? []) {
      if ((f.kind !== 'interdiction' && f.kind !== 'stasisWave' && f.kind !== 'movingField') || !(f.radius > 0)) continue
      const obj = f.ship===s.id ? ship : actors.get(f.ship)?.obj
      if (!obj) continue
      const moving=f.kind==='movingField'
      const key=moving?f.ship+'/'+f.radius:f.ship
      let entry = shells.get(key)
      if (!entry) {
        entry = { mesh: shell(), first: t, seen: epoch }
        scene.add(entry.mesh)
        shells.set(key, entry)
      }
      entry.seen = epoch
      const m = entry.mesh
      m.visible = true
      const radius = f.radius * 0.001
      m.position.copy(obj.position)
      m.scale.setScalar(radius)
      const u = m.material.uniforms
      u.interest.value = s.selected === f.ship || s.self.interdiction?.source === f.ship ? 1 : 0
      u.mobile.value = moving ? (f.charge||0)/100 : -1
      u.preheat.value = f.kind === 'stasisWave' ? (f.charge || 0) / 100 : -1
      u.scale.value = radius
      u.heat.value = quiet ? 1 : Math.min(1, 0.4 + Math.max(0, t - entry.first) * 0.8)
      u.clock.value = quiet ? 0 : t % 6400
    }
    for (const [id, entry] of shells) {
      if (entry.seen === epoch) continue
      scene.remove(entry.mesh)
      entry.mesh.material.dispose()
      shells.delete(id)
    }
  }
  return { draw, clear }
}
