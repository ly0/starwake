import * as T from 'three'
import { gasField } from './astralfog.js'

// Visual afterglow of a confirmed server effect. The ring reaches the
// audited boundary and disperses there. It never models a moving hit zone.
export function novaRadius(age, quiet) {
  if (quiet) return 1
  const f = Math.max(0, 1 - age / 0.58)
  return 1 - 0.92 * f * f
}
export function novaMesh() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    uniforms: { grains: { value: gasField() }, age: { value: 0 }, hush: { value: 0 } },
    vertexShader: `
      varying vec3 axis, toward;
      void main() {
        vec4 here=modelMatrix * vec4(position,1.);
        axis=position;
        toward=cameraPosition-here.xyz;
        gl_Position=projectionMatrix*viewMatrix*here;
      }`,
    fragmentShader: `
      precision highp sampler3D;
      uniform sampler3D grains;
      uniform float age,hush;
      varying vec3 axis,toward;
      void main(){
        vec3 d=normalize(axis);
        float a=mix(age,.58,hush);
        float flow=texture(grains,d*.1616+vec3(0.,a,-a)*.034).x;
        float cloud=texture(grains,d*.37+vec3(flow*.042)+vec3(-a,0.,a)*.058).x;
        float w=texture(grains,d*.88+vec3(cloud*.037)).x;
        float rim=1.-min(1.,abs(dot(d,normalize(toward))));
        float wave=dot(d,normalize(vec3(.21,1.,.33)))+.023*(flow-.5);
        float fringe=exp(-abs(wave)*165.);
        float flame=smoothstep(.34,.85,.51*flow+.31*cloud+.18*w-.19*age);
        float energy=pow(rim,3.)*(.39+.73*flame)+.65*fringe+flame*(.093+.59*rim);
        vec3 color=mix(vec3(1.,.074,.012),vec3(1.,.63,.22),smoothstep(.05,1.,energy+fringe*.2));
        float release=(1.-smoothstep(.21,.9,age))*(1.-.62*hush);
        gl_FragColor=vec4(color,min(.93,energy*release*(gl_FrontFacing?.98:.67)));
      }`,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(1, 96, 48), material)
  mesh.renderOrder = 5
  return mesh
}
