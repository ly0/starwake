// The reactor rests inside the inner flywheel. Winding loops are displaced
// along their own local normals, so a traveller can look over or under a
// filament. Depth is tested against the cage, bow and both rotating drums.
import * as T from 'three'

let loops
function traps() {
  const pos = [],
    arc = [],
    index = []
  const n = 21,
    layers = 24
  const tau = 2 * Math.PI
  for (let j = 0; j < layers; j++) {
    const az = tau * j * 0.6180339887498949
    const l = Math.asin((2 * j + 1) / layers - 1)
    const c = new T.Vector3(Math.cos(az) * Math.cos(l), Math.sin(az) * Math.cos(l), Math.sin(l))
    const e = new T.Vector3(-Math.sin(az), Math.cos(az), 0)
    const v = new T.Vector3().crossVectors(c, e)
    const curl = 0.35 + 0.13 * Math.sin(az * 7)
    const p = new T.Vector3()
    for (let k = 0; k <= n; k++) {
      const f = k / n
      const phi = f * Math.PI
      for (let h = -1; h <= 1; h++) {
        const a = pos.length / 3
        p.copy(c)
          .addScaledVector(e, curl * Math.cos(phi))
          .addScaledVector(v, 0.084 * Math.sin(phi * 2 + az))
          .normalize()
          .multiplyScalar(0.911 + Math.sin(phi) * (0.48 + 0.08 * Math.sin(az) + h * 0.05))
        pos.push(p.x, p.y, p.z)
        arc.push(f, az, 1 - Math.abs(h))
        if (k && h > -1) index.push(a - 4, a - 3, a, a - 4, a, a - 1)
      }
    }
  }
  // Nested shells give the optically thin corona a limb and a soft
  // fall-off. Their vertex shader shares the coordinate system above.
  for (const [r, weight] of [
    [1.008, 0.9],
    [1.032, 0.62],
    [1.112, 0.18],
    [1.204, 0.095],
    [1.33, 0.057],
    [1.496, 0.029],
    [1.68, 0.013],
  ]) {
    for (let i = 0; i <= 16; i++) {
      const t = (Math.PI * i) / 16
      for (let j = 0; j <= 28; j++) {
        const a = pos.length / 3
        const phi = (tau * j) / 28
        pos.push(r * Math.cos(phi) * Math.sin(t), r * Math.sin(phi) * Math.sin(t), r * Math.cos(t))
        arc.push(-r, weight, 0)
        if (i && j) index.push(a - 30, a - 29, a, a - 30, a, a - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('arc', new T.Float32BufferAttribute(arc, 3))
  g.setIndex(index)
  return g
}

export function crucible(group, bearing) {
  if (!bearing) return
  const hot = new T.Color(bearing.tint).convertLinearToSRGB()
  const uniforms = { color: { value: hot }, time: { value: 0 }, feed: { value: 0 } }
  const shroud = new T.ShaderMaterial({
    uniforms,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
    toneMapped: false,
    vertexShader: `
      attribute vec3 arc;
      uniform float time;
      uniform float feed;
      varying vec3 ribbon;
      varying vec3 place;
      varying float edge;
      void main(){
        vec3 p=position;
        ribbon=arc;
        if(arc.x>=0.) {
          float envelope=sin(3.14159265*arc.x);
          float t=sin(time*2.+arc.y*4.);
          float rise=feed*envelope*(.085*t+.024*sin(12.*arc.x+t*6.+time*9.));
          p*=.86+.14*feed+rise;
          float angle=.5*time+envelope*.23*t;
          p.xy=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p.xy;
        }
        place=p;
        vec4 local=modelViewMatrix*vec4(p,1.);
        vec3 n=normalize(normalMatrix*p);
        edge=1.-abs(dot(n,normalize(-local.xyz)));
        gl_Position=projectionMatrix*local;
      }`,
    fragmentShader: `
      uniform float time;
      uniform float feed;
      uniform vec3 color;
      varying vec3 ribbon;
      varying vec3 place;
      varying float edge;
      float plasma(vec3 p,float t) {
        vec3 v=p;
        float s=0.;
        for(int k=1;k<=4;k++) {
          float a=float(k);
          vec3 q=v.yzx*1.714+v.zxy*.61;
          v=q+.43*sin(v.zxy+t*a);
          s+=dot(sin(q+t),cos(v.xyz-t))*(.17/a);
        }
        return s;
      }
      void main() {
        float energy;
        vec3 light=color;
        if (ribbon.x<0.) {
          float face=clamp(edge,0.,1.);
          float t=plasma(place*6.,time*2.);
          float lane=.36+.64*pow(1.-min(abs(t),1.),5.);
          float brightness=.21+face*face*2.;
          energy=brightness*lane*ribbon.y*(.25+.96*feed);
          light=mix(color*color,vec3(1.),.23*feed*lane);
        } else {
          float knot=sin(37.699*ribbon.x+time*5.+ribbon.y);
          energy=(.25+.16*knot)*ribbon.z*feed;
          light=mix(color,vec3(1.),max(0.,knot)*.31);
        }
        gl_FragColor=vec4(light*energy,min(energy,1.));
      }`,
  })
  const mesh = new T.Mesh((loops ??= traps()), shroud)
  mesh.name = 'Flux loops'
  mesh.userData.collectors = true
  mesh.renderOrder = 7
  mesh.position.copy(bearing.pivot)
  mesh.scale.setScalar(bearing.reactor)
  mesh.raycast = () => {}
  group.add(mesh)
  return {
    set(feed, phase) {
      uniforms.time.value = (phase * Math.PI) / 4
      uniforms.feed.value = feed
    },
    dispose() {
      shroud.dispose()
    },
  }
}
