import * as T from 'three'
import { bands, districtSignal } from './fieldbook.signal.js'

// The two runs follow different curves along the same wall. Use local
// casting coordinates for both LODs. The rear reads left-to-right too.
const mode = { dark: 0, registry: 1, building: 2, claim: 3, contest: 4, fortified: 5, score: 6, safe: 7 }
export function districtBeacon(parts, body) {
  const index = parts.findIndex((p) => p.role === '辖区信标')
  if (index < 0) return
  const mesh = body.children[index]
  const uniforms = {
    phase: { value: 0 },
    amount: { value: 0 },
    operation: { value: 0 },
    seconds: { value: 0 },
  }
  const emitter = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 point;
      void main(){
        point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float phase,amount,operation,seconds;
      varying vec3 point;
      void main(){
        float n=${bands}.0;
        float x=point.y>.334-.083*point.x*point.x ? -point.x:point.x;
        float u=clamp(x/6.+.5,0.,1.);
        float p=floor(u*n);
        float d=2.*(u-.5);
        float lo=mod(p,12.);
        vec3 ice=vec3(.194,.786,.989);
        vec3 pearl=vec3(.745,.921,1.);
        vec3 ember=vec3(1.,.464,.139);
        vec3 violet=vec3(.728,.449,1.);
        vec3 dark=vec3(.024,.06,.082);
        vec3 light=dark;
        if(phase==1.) light=lo==0. ? pearl*.83:ice*.124;
        if(phase==2.) light=lo<3. ? ember*.81:dark;
        if(phase==3.){
          light=lo==0. ? ice*.376:ice*.122;
          if(amount==0. && mod(p,24.)==0.)light=pearl;
          if(u<amount)light=operation<0.?ember:ice;
        }
        if(phase==4.){
          light=(d<0.?ember:ice)*(.094+(lo==0.?.244:0.));
          if(d*(-amount)>0. && abs(d)<abs(amount)) light=amount>0.?ember:ice;
          if(abs(d)<2./n)light=pearl;
        }
        if(phase==5.)light=mod(p,6.)<2.?violet:violet*.161;
        if(phase==6.)light=u<1.-amount ? ember:ice;
        if(phase==7.)light=lo<2.?pearl:ice*.224;
        if(operation==2.)light=mod(p,6.)<3.?ice:ember;
        if(operation==3.&&mod(p,8.)<2.)light=pearl;
        if(abs(operation)==1.){
          float bound=phase==3.?amount:.5-.5*amount;
          float pulse=1.-smoothstep(.003,.031,abs(bound-u));
          light=mix(light,pearl,pulse*(.572+.342*cos(seconds*3.14)));
        }
        // Three recessed emitters, lower service window and baffles.
        // Fade sub-pixel rails into a single legible signal at distance.
        float v=point.z;
        float h=max(.00001, fwidth(v));
        float l=abs(fract(u*n)-.5);
        float fw=max(.001,fwidth(u*n));
        float outer=1.-smoothstep(.041-.5*h,.041+.5*h,abs(v));
        float brass=smoothstep(.034-.25*h,.036+.25*h,abs(v))*outer;
        float top=1.-smoothstep(.003-.45*h,.004+.45*h,abs(v-.024));
        float core=1.-smoothstep(.007-.45*h,.009+.45*h,abs(v-.003));
        float toe=1.-smoothstep(.002-.4*h,.003+.4*h,abs(v+.017));
        float sill=1.-smoothstep(.002-.45*h,.0025+.45*h,abs(v+.032));
        float tongue=1.-smoothstep(.32-.5*fw,.35+.5*fw,l);
        float glow=.073+top*.67+core*.842+toe*.51+sill*.16*tongue;
        glow+=.113*exp(-1200.*(v-.005)*(v-.005));
        glow*=mix(.63,1.,tongue);
        float farMix=smoothstep(.004,.031,h);
        vec3 metal=vec3(.023,.045,.061)+brass*vec3(.26,.162,.081);
        vec3 close=metal+light*glow;
        vec3 distant=light*(.481+.371*outer);
        gl_FragColor=vec4(mix(close,distant,farMix),1.);
      }`,
  })
  mesh.material = emitter
  return {
    index,
    emitter,
    read(entity) {
      const info = districtSignal(entity.chain, entity.machinery === 'active')
      uniforms.phase.value = mode[info.mode]
      uniforms.amount.value = info.amount || 0
      uniforms.operation.value = info.frozen
        ? 2
        : info.warm
          ? 3
          : info.reverse
            ? -1
            : info.working
              ? 1
              : 0
    },
    update(_machinery, t, still) {
      uniforms.seconds.value = still ? 0 : t
    },
    distant(parent, centre, radius) {
      const lamp = new T.Mesh(mesh.geometry, emitter)
      lamp.name = mesh.name
      lamp.rotation.x = -Math.PI / 2
      lamp.position
        .copy(centre)
        .multiplyScalar(-1 / radius)
        .applyQuaternion(lamp.quaternion)
      lamp.scale.setScalar(1 / radius)
      parent.add(lamp)
    },
    close() {
      emitter.dispose()
    },
  }
}
