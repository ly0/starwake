import * as T from 'three'

// The tactical envelope lives outside the mechanical assembly. It has
// no pick surface and does not change the docking or weapon radius.
// Only the server's reinforced phase can light it.
let dome
export function breakwater(root) {
  dome ||= new T.SphereGeometry(1.022, 128, 80)
  const time = { value: 0 }
  const surface = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.FrontSide,
    uniforms: { t: time },
    vertexShader: `
   #include <common>
   #include <logdepthbuf_pars_vertex>
   varying vec3 ray;
   varying vec3 n;
   varying vec3 local;
   void main(){
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    ray=-mvPosition.xyz;
    n=normalMatrix*normal;
    local=position;
    gl_Position=projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
   }`,
    fragmentShader: `
   #include <common>
   #include <logdepthbuf_pars_fragment>
   varying vec3 ray;
   varying vec3 n;
   varying vec3 local;
   uniform float t;
   void main(){
    #include <logdepthbuf_fragment>
    vec3 p=normalize(local);
    float angle=max(0.,dot(normalize(ray),normalize(n)));
    float rim=pow(1.-angle,3.);
    float edge=pow(1.-angle,15.);
    float field=p.y+.077*sin(p.x*8.+p.z*4.+.13*t)+.034*cos(p.z*15.+p.x*7.-t*.08);
    float band=.5+.5*cos(17.*field-t*.36);
    float flicker=.5+.5*sin(52.*field+sin(32.*p.z+t*.21)*.65+t*.44);
    float curtain=band*band*(.43+.57*flicker)*(.64+.36*sin(p.x*5.+p.z*9.+t*.22));
    float wake=pow(.5+.5*cos(6.283*field-t*.42),28.);
    vec3 tint=mix(vec3(.033,.21,.55),vec3(.21,.9,1.05),curtain*.86+edge*.14);
    vec3 radiance=tint*((.43+curtain)*rim+.038*curtain+.052*wake);
    radiance+=vec3(.35,.8,1.)*(.6*edge+rim*.28*wake);
    gl_FragColor=vec4(radiance,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  })
  const orb = new T.Mesh(dome, surface)
  orb.name = '防护潮面'
  orb.renderOrder = 2
  orb.raycast = () => {}
  root.add(orb)
  return {
    update(t, still) {
      time.value = still ? 0 : t
    },
    close() {
      root.remove(orb)
      surface.dispose()
    },
  }
}
