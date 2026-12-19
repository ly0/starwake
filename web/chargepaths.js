import * as T from 'three'

const glow = {
  transparent: true,
  depthWrite: false,
  forceSinglePass: true,
  blending: T.AdditiveBlending,
  toneMapped: false,
}
const links = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
  [9, 0],
]
function nodes(groups, index, tip) {
  const matrices = groups[index].matrices,
    n = groups[index].copies
  const m = new T.Matrix4()
  return Array.from({ length: n }, (_, j) =>
    new T.Vector3(...tip).multiplyScalar(1 / 2940).applyMatrix4(m.fromArray(matrices, 16 * j)),
  )
}

// Both endpoints of each stream follow the *actual* induction bells
// in the linked model, including sections which have tilted away.
export function dischargePaths(groups) {
  const bells = nodes(groups, 4, [115, 0, 0])
  const tips = nodes(groups, 7, [0, 0, 10])
  const filaments = links.map(([a, b], k) => {
    const start = bells[a],
      end = bells[b],
      centre = start.clone().add(end).multiplyScalar(0.5)
    const offset = centre
      .clone()
      .normalize()
      .multiplyScalar(0.06 + 0.04 * Math.sin(k * 1.24))
    const normal = end.clone().sub(start).cross(centre).normalize()
    offset.addScaledVector(normal, 0.066 * Math.cos(2 * k))
    return { start, end, offset, normal }
  })
  return { bells, tips, filaments }
}
function wires(paths, uniforms) {
  const geometry = new T.BufferGeometry()
  const vertices = [],
    tangent = [],
    data = [],
    indices = []
  function line(k, strand) {
    const { start, end, normal, offset } = paths[k]
    const steps = 98
    const point = (t) =>
      start
        .clone()
        .lerp(end, t)
        .addScaledVector(offset, Math.sin(t * Math.PI))
    const base = vertices.length / 3
    for (let j = 0; j <= steps; j++) {
      const f = j / steps
      const a = point(f)
      const direction = point(f + 0.001)
        .sub(point(f - 0.001))
        .normalize()
      const swell = Math.sin(f * Math.PI)
      const bend = strand ? (strand - 1.5) * swell * 0.059 : 0
      a.addScaledVector(normal, bend)
      for (const sign of [-1, 1]) {
        vertices.push(...a.toArray())
        tangent.push(...direction.toArray())
        data.push(f, sign, k, strand)
      }
      const i = base + j * 2
      if (j) indices.push(i - 2, i - 1, i, i - 1, i + 1, i)
    }
  }
  for (let k = 0; k < paths.length; k++) for (let j = 0; j < 3; j++) line(k, j)
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('tangentDir', new T.Float32BufferAttribute(tangent, 3))
  geometry.setAttribute('thread', new T.Float32BufferAttribute(data, 4))
  const material = new T.ShaderMaterial({
    ...glow,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
    attribute vec3 tangentDir;
    attribute vec4 thread;
    uniform float clock,ignition;
    varying vec4 info;
    varying float gain;
    void main(){
      info=thread;
      float q=thread.x,seed=thread.z*18.65+thread.w*33.78;
      vec3 point=(modelViewMatrix*vec4(position,1.)).xyz;
      vec3 travel=normalize(mat3(modelViewMatrix)*tangentDir);
      vec3 ortho=normalize(cross(travel,normalize(-point))+vec3(.00001));
      vec3 upright=normalize(mat3(modelViewMatrix)*cross(tangentDir, position));
      vec3 lateral=cross(travel,upright);
      float dist=length(point);
      float omega=q*30.+seed;
      float beat=sin(omega*.29-.79*clock)+.4*cos(omega*.77-1.17*clock);
      float kink=.18*sin(omega*2.67-clock*2.)+.09*sin(omega*6.8+.74*clock);
      float bias=sin(q*3.14159265)*(.009+ignition*.012)*(1.+.35*thread.w);
      float width=clamp(.013*dist,.024,.22);
      point+=lateral*bias*sin(omega+clock*.71);
      point+=ortho*(width*thread.y)+upright*((kink+beat)*bias);
      gain=smoothstep(.21,.85,dist)*(.25+min(1.,7.7/dist)*.75);
      gl_Position=projectionMatrix*vec4(point,1.);
    }`,
    fragmentShader: `
    uniform vec3 spectrum;
    uniform float clock,ignition,hue;
    varying vec4 info;
    varying float gain;
    void main(){
      float time=clock*(.16+.044*info.z);
      float progress=info.x;
      float am=fract(time+.26*info.z-.17*info.w);
      float light=exp(-24.*abs(progress-am))+exp(-21.*abs(progress-hue));
      float burn=.55+.38*cos(progress*16.-time*5.+info.z);
      float bridge=max(0.,1.-sin(3.14159265*progress))+.025+ignition*burn;
      float v=abs(info.y);
      float beam=exp(-96.*v)+.52*exp(-21.*v)+.12*exp(-4.*v);
      float k=beam*(info.w==0.?1.:.25)*(bridge+.7*light)*gain;
      gl_FragColor=vec4(mix(spectrum,vec3(1.,.67,.32),.65*step(1.5,info.w))*k+vec3(.45,.76,1.)*k*light,1.);
    }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.renderOrder = 3
  return mesh
}

function sparks(points, uniforms) {
  const g = new T.BufferGeometry(),
    pos = [],
    spec = []
  for (const [j, p] of points.bells.entries()) {
    pos.push(...p.toArray())
    spec.push(j < 10 ? 1.06 : 0.65, j * 1.91, 0)
  }
  for (const [j, p] of points.tips.entries()) {
    pos.push(...p.toArray())
    spec.push(j % 3 ? 0.76 : 1.17, 6.9 * j, 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('lamp', new T.Float32BufferAttribute(spec, 3))
  const material = new T.ShaderMaterial({
    ...glow,
    uniforms,
    vertexShader: `
      attribute vec3 lamp;
      uniform float clock,ignition;
      varying vec3 chip;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float d=length(eye.xyz);
        float power=smoothstep(.17,.82,d)*(.85+.15*cos(1.3*clock+lamp.y));
        float scale=clamp(222./(1.+d),5.,116.)*lamp.x;
        chip=vec3(lamp.z,power*(.58+.67*ignition),scale);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=scale;
      }`,
    fragmentShader: `
      uniform vec3 spectrum;
      varying vec3 chip;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        float r=length(uv);
        float falloff=1.-smoothstep(.39,.99,r);
        float ray=exp(-68.*abs(uv.y)-2.9*abs(uv.x));
        float ember=exp(-10.7*r)+.12*exp(-2.2*r);
        float star=1.-smoothstep(.014,.052+1./chip.z,r);
        vec3 tint=mix(spectrum,vec3(1.,.384,.132),chip.x);
        vec3 color=tint*(ember*1.07+ray*.67)+vec3(.91,.96,1.)*star*1.5;
        gl_FragColor=vec4(color*chip.y*falloff,1.);
      }`,
  })
  const cloud = new T.Points(g, material)
  cloud.renderOrder = 4
  return cloud
}

export function connectArray(group, groups, uniforms) {
  const paths = dischargePaths(groups)
  const current = wires(paths.filaments, uniforms)
  const tips = sparks(paths, uniforms)
  group.add(current, tips)
  return {
    frame(d, saver) {
      current.visible = d < 39 && !saver
      tips.visible = d < 63
    },
    dispose() {
      for (const part of [current, tips]) {
        part.removeFromParent()
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
