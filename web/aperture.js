import * as T from 'three'

// The exciter and the light source are separate groups in the castings.
// Leave the inspection lights on ordinary structural metal. One material
// per installation lets two identical arrays show different supply states.
const scatteringShell = new T.SphereGeometry(1.171, 32, 20)
const source = {
  5346: '扫频波导',
  5347: '引导灯核',
}
export function commissionOptics(model, parts, body) {
  const index = parts.findIndex((p) => p.role === source[model])
  if (index < 0) return
  const beacon = model === 5347
  const group = body.children[index]
  const u = {
    phase: { value: 0 },
    timeS: { value: 0 },
    origin: { value: new T.Vector3(...parts[index].pivot) },
  }
  const assembly = new T.ShaderMaterial({
    uniforms: u,
    defines: beacon ? { LENS: 1 } : {},
    vertexShader: `
      attribute vec3 paint;
      uniform vec3 origin;
      varying vec3 p, ink, n, toEye;
      void main(){
        vec4 view = modelViewMatrix * vec4(position,1.);
        p=position-origin;
        ink=paint;
        n=normalMatrix*normal;
        toEye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform float phase,timeS;
      varying vec3 p, ink, n, toEye;
      void main(){
        float edge=pow(1.-clamp(abs(dot(normalize(toEye),normalize(n))),0.,1.),2.);
        vec3 light=mix(vec3(.009,.018,.029),vec3(.062,.112,.143),edge)+ink*.008;
        #ifdef LENS
          if(phase>1.5){
            float wave=.5+.5*cos(1.391*timeS);
            float radius=length(p.xy);
            float arc=smoothstep(.31,.76,length(p));
            vec3 heat=mix(vec3(.571,1.37,1.029),vec3(.07,1.09,.833),arc);
            light=heat*(.344+.349*wave+.243*edge)+ink*.554;
            light+=vec3(.471,1.046,1.129)*exp(-13.*radius);
          }
        #else
          if (phase>.5 && phase<1.5){
            float sweep=.5+.5*cos(p.x*1.83-timeS*2.034);
            float lit=.304+1.52*pow(sweep,5.);
            light=vec3(1.64,.579,.062)*lit*(.718+.702*ink.g);
          }
          if (phase>1.5){
            float crest=.5+.5*cos(abs(p.x)*3.272-timeS*1.344);
            light=(ink+vec3(.313,.101,.887))*(.72+.438*crest);
          }
        #endif
        gl_FragColor=vec4(light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  group.material = assembly
  let volume, distantVolume
  if (beacon) {
    // Integrate a radial profile over the near side of an actual volume.
    // Its visible cross-section remains round even along the line of the
    // bearing. The depth buffer occludes the glow behind the return case.
    const fog = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: u,
      vertexShader: `
        varying vec3 toCentre, point;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          float unit=length(modelViewMatrix[0].xyz);
          toCentre=-mat3(modelViewMatrix)*position/unit;
          point=projectionMatrix[2].w==0. ? vec3(0.,0.,-1.) : eye.xyz/unit;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader: `
        varying vec3 toCentre,point;
        uniform float timeS;
        void main(){
          float d=length(cross(toCentre,normalize(point)));
          float mid=.5+.5*cos(1.391*timeS);
          float glow=exp(-3.19*d*d)*.281+exp(-18.*d*d)*.901;
          float wing=1.-smoothstep(.69,1.17,d);
          vec3 c=mix(vec3(.148,.753,.812),vec3(.981,.916,.694),exp(-9.*d*d));
          gl_FragColor=vec4(c,wing*glow*(.62+.38*mid));
        }`,
    })
    volume = new T.Mesh(scatteringShell, fog)
    volume.name = '灯核散射'
    volume.position.copy(u.origin.value)
    volume.visible = false
    volume.renderOrder = 4
    body.add(volume)
  }
  return {
    index,
    // Use one small luminous submesh at both distances. The simplified
    // structural shell is cached by casting, separate from this supply.
    distant(main, centre, radius) {
      const lamp = new T.Mesh(group.geometry, assembly)
      lamp.name = group.name
      lamp.rotation.x = -Math.PI / 2
      lamp.position
        .copy(centre)
        .multiplyScalar(-1 / radius)
        .applyQuaternion(lamp.quaternion)
      lamp.scale.setScalar(1 / radius)
      main.add(lamp)
      if (volume) {
        distantVolume = volume.clone()
        lamp.add(distantVolume)
      }
    },
    update(mode, t, still) {
      u.phase.value = mode === 'active' ? 2 : mode === 'preheat' && !beacon ? 1 : 0
      u.timeS.value = still ? 0 : t
      if (volume) volume.visible = u.phase.value === 2
      if (distantVolume) distantVolume.visible = volume.visible
    },
    close() {
      assembly.dispose()
      volume?.material.dispose()
    },
  }
}
