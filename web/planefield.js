import { localLimitKM } from './flightbounds.js'
import * as T from 'three'
// The distance rings and contact boundary live in the same depth buffer
// as the actual hulls. Labels are projected separately after the resolve.
function surface(geometry, uniforms, fragmentShader, order, side = T.DoubleSide) {
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
   varying vec3 offset;
   varying vec3 sight;
   void main(){
     offset=mat3(modelMatrix)*position;
     vec4 world=modelMatrix*vec4(position,1.);
     sight=cameraPosition-world.xyz;
     gl_Position=projectionMatrix*viewMatrix*world;
   }`,
    fragmentShader:
      `
   varying vec3 offset;
   varying vec3 sight;
   uniform float spacing, extent, live;
   uniform vec3 player;
   uniform vec2 lo,hi;
   float band(float r,float w){
     float d=max(.00001,fwidth(r));
     return 1.-smoothstep(d*max(0.,w-.5),d*(w+.5),abs(r));
   }
   float tick(float r,float w){
     float d=max(.00001,fwidth(r));
     return (1.-smoothstep(.17,.38,d))*(1.-smoothstep(d*max(0.,w-.5),d*(w+.5),abs(fract(r+.5)-.5)));
   }
   ` + fragmentShader,
    depthWrite: false,
    transparent: true,
    side,
  })
  material.forceSinglePass = true
  const q = new T.Mesh(geometry, material)
  q.renderOrder = order
  return q
}
export function volumeField(scene) {
  let group, grid, shell, wire
  const u = {
    spacing: { value: 1 },
    extent: { value: 25 },
    live: { value: 0 },
    player: { value: new T.Vector3() },
    lo: { value: new T.Vector2() },
    hi: { value: new T.Vector2() },
  }
  function build() {
    group = new T.Group()
    scene.add(group)
    grid = surface(
      new T.PlaneGeometry(2, 2),
      u,
      `
    void main(){
      vec2 p=offset.xz;
      float radius=length(p);
      float phase=radius/spacing;
      float heading=atan(p.y,p.x);

      float window=1.-smoothstep(.65,1.,radius/extent);
      float edge=max(max(lo.x-p.x,p.x-hi.x),max(lo.y-p.y,p.y-hi.y));
      float br=band(edge,.88);
      float major=tick(phase,.64);
      float outer=tick(phase*.5,.88);
      float grid=tick(p.x/spacing,.42)+tick(p.y/spacing,.42);
      float axis=max(band(p.x,.65),band(p.y,.65));
      float spoke=tick(heading*12./3.1415927,.52)*smoothstep(.2,1.25,phase);
      float divs=tick(heading*72./3.1415927,.84)*smoothstep(.65,1.35,phase);
      float strokes=divs*(1.-smoothstep(.046,.087,abs(fract(phase+.5)-.5)));
      float falloff=.76+.24*cos(phase*3.1415927);
      float level=dot(normalize(sight),vec3(0.,1.,0.));
      float ink=.032+.046*grid+.076*spoke+.19*axis+.182*major+.254*outer+.56*strokes;
      float shadow=exp(-min(7.,abs(radius-length(player.xz))/spacing)*7.);
      float arc=band(radius-length(player.xz),.8);
      float spot=band(length(p-player.xz)-spacing*.095,.89);
      float lineTo=dot(p,player.xz)/max(.0001,dot(player.xz,player.xz));
      float beam=band(dot(p,normalize(player.zx*vec2(-1.,1.)+vec2(.00003,.00001))),.75);
      float tail=(beam*step(0.,lineTo)*step(lineTo,1.)*step(.03,length(player.xz)));
      float current=arc*.55+spot+tail*.72+shadow*.061;
      float rim=1.-smoothstep(0.,.25*spacing,max(0.,edge));
      if(edge>.03||window<.001)discard;
      vec3 blue=vec3(.136,.39,.57);
      vec3 light=vec3(.26,.895,1.);
      float alpha=window*ink*falloff + current + br*.55;
      vec3 rgb=mix(mix(blue*1.38,light,clamp(current*1.55,0.,1.)),vec3(.87,.27,.11),br);
      gl_FragColor=vec4(rgb,clamp(alpha*rim*min(1.,.35+abs(level)*2.),0.,.94));
    }`,
      3,
    )
    grid.rotation.x = -Math.PI * 0.5
    group.add(grid)

    shell = surface(
      new T.SphereGeometry(1, 80, 64),
      u,
      `
    void main(){
      vec3 n=normalize(offset);
      float tangent=abs(dot(n,normalize(sight)));
      float rim=1.-smoothstep(0.,.35,tangent);
      float equator=band(n.y,1.13);
      float halfStep=tick(asin(clamp(n.y,-1.,1.))*10./3.1415927,.51);
      float meridian=tick(atan(n.x,n.z)*10./3.1415927,.51)*(1.-smoothstep(.77,1.,abs(n.y)));
      vec3 tone=mix(vec3(1.,.55,.16),vec3(.13,1.,.83),live);
      gl_FragColor=vec4(tone,.021+.53*rim+.19*equator+.105*max(halfStep,meridian));
    }`,
      5,
      T.FrontSide,
    )
    group.add(shell)
    wire = surface(
      new T.SphereGeometry(1, 36, 28),
      u,
      `
    void main(){
       vec3 n=normalize(offset);
       float edge=1.-smoothstep(.12,.7,abs(dot(n,normalize(sight))));
       float frets=step(.48,fract(atan(n.x,n.z)*3.8197));
       gl_FragColor=vec4(.36,.94,1.,.062+edge*(.42+.36*frets));
    }`,
      6,
      T.FrontSide,
    )
    group.add(wire)
  }
  function hide() {
    if (group) group.visible = false
  }
  function publish(frame) {
    if (!frame) return hide()
    if (!group) build()
    group.visible = true
    const { hub: a, player: b, destination: d, spacing: k, range, service, inside } = frame
    group.position.fromArray(a)
    u.player.value.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    u.spacing.value = k
    u.lo.value.set(-localLimitKM - a[0], -localLimitKM - a[2])
    u.hi.value.set(localLimitKM - a[0], localLimitKM - a[2])
    u.extent.value = Math.min(3.2 * localLimitKM, Math.max(8 * k, range * 1.26))
    grid.scale.setScalar(u.extent.value)
    shell.visible = service > 0
    if (service) {
      shell.scale.setScalar(service)
      u.live.value = inside ? 1 : 0
    }
    wire.visible = !!d
    if (d) {
      wire.position.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
      wire.scale.setScalar(frame.scale * 10)
    }
  }
  return { hide, publish }
}
