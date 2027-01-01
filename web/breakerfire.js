import * as T from 'three'

// Torn top cover and exposed conductors of the two auxiliary panels.
// Dimensions in metres match the electric() castings in bridgeinlay.py.
function breaker(at, side) {
  return new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(-0.36, -side * 0.57, 0, 'YXZ'))
    .setPosition(at.x + side * 0.692, at.y - 0.365, at.z - 0.936)
}

export function cableOutlet(at, s) {
  const p = new T.Vector3(s < 0 ? -0.019 : 0.047, 0.051, -0.044).applyMatrix4(breaker(at, s))
  return [p.x, p.y, p.z, s < 0 ? 0.388 : 0.268, -s * 0.73, 1.48, 0.27]
}

export function splitCovers(group, at, uniforms) {
  const vertices = [],
    exposure = []
  let seed = 1703
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (const s of [-1, 1]) {
    const transform = breaker(at, s)
    function vertex(p, power) {
      const v = p.clone().applyMatrix4(transform)
      vertices.push(v.x, v.y, v.z)
      exposure.push(s, power)
    }
    // The peeled lips have a cooler outside skin, a glowing torn edge
    // and soot on the side receiving the flame.
    const centre = s < 0 ? -0.019 : 0.047
    const span = s < 0 ? 0.253 : 0.177
    for (const side of [-1, 1]) {
      let row
      for (let i = 0; i <= 41; i++) {
        const t = i / 41
        const x = centre + span * (t - 0.5)
        const bend = (0.48 + 0.36 * rand()) * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.cos(i * 0.94 + s))
        const y = 0.106 + 0.003 * rand(),
          z = -0.044 + side * (0.039 + 0.005 * rand())
        const lift = bend * (rand() > 0.93 ? 0.037 : 0.024)
        const edge = new T.Vector3(x + 0.014 * (rand() - 0.5), y + lift, z + side * bend * 0.019)
        const next = [
          new T.Vector3(x, 0.102, z),
          new T.Vector3(x, y + 0.004, z + side * 0.006),
          edge,
          edge.clone().add(new T.Vector3(0, 0.002, -side * 0.0025)),
          new T.Vector3(x, y - 0.002, z - side * 0.014),
        ]
        if (row) {
          const heat = 0.087 + rand() ** 2 * 0.96
          const power = [0, 0.004 * rand(), 0.031 * rand(), heat, 1.08]
          for (let j = 0; j < 4; j++) {
            for (const [v, k] of [
              [row, j],
              [row, j + 1],
              [next, j],
              [next, j],
              [row, j + 1],
              [next, j + 1],
            ])
              vertex(v[k], power[k])
          }
        }
        row = next
      }
    }
    function conductor(points, radius, power) {
      const curve = new T.CatmullRomCurve3(points)
      const tube = new T.TubeGeometry(curve, 17, radius, 7)
      const { position, uv } = tube.attributes
      for (const index of tube.index.array) {
        vertex(new T.Vector3().fromBufferAttribute(position, index), power(uv.getX(index)))
      }
      tube.dispose()
    }
    // Most cable ends stay low. A few cracked jackets reveal finer,
    // hotter strands. No matching pair of ends on the opposite bank.
    for (let j = 0; j < 7; j++) {
      const direction = j % 2 ? 1 : -1
      const a = centre + (0.23 + 0.275 * rand()) * span * direction
      const y = 0.113 + rand() * 0.041,
        z = -0.047 + rand() * 0.036
      const tip = a + direction * (0.07 * rand() - 0.033)
      const last = new T.Vector3(tip, y - 0.036 + rand() * 0.049, z + 0.049 * rand())
      const radius = 0.00145 + 0.00196 * rand()
      const run = [
        new T.Vector3(a, 0.082, z),
        new T.Vector3(a + direction * (rand() - 0.63) * 0.057, 0.114, z - 0.009),
        new T.Vector3(a + direction * 0.025, y, z + 0.03 * rand()),
        last,
      ]
      conductor(run, radius, (t) => 0.109 * Math.pow(t, 11))
      const v = last.clone().sub(run[2]).normalize()
      for (let k = 0; k < 3; k++) {
        const stub = last.clone().addScaledVector(v, 0.003 + rand() * 0.018)
        stub.x += rand() * 0.009 - 0.0045
        stub.y += rand() * 0.018 - 0.009
        const heat = 0.41 + rand() * 0.72
        conductor([last, last.clone().addScaledVector(v, 0.004), stub], 0.00068, (t) => 0.17 + heat * t * t)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('contact', new T.Float32BufferAttribute(exposure, 2))
  geo.computeVertexNormals()
  const material = new T.ShaderMaterial({
    uniforms,
    toneMapped: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec2 contact;
      uniform vec4 scars[4];
      varying vec3 at,face;
      varying vec2 heat;
      void main(){
        float power=contact.x<0.?scars[0].w:scars[1].w;
        if(power<.013){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        at=position;
        face=normal;
        heat=vec2(power,contact.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D cells;
      varying vec3 at,face;
      varying vec2 heat;
      void main(){
        float grit=textureLod(cells,at*7.6,0.).r;
        float chip=textureLod(cells,at*2.6,0.).r;
        vec3 n=normalize(face+vec3(.00001))*(gl_FrontFacing?1.:-1.);
        float rod=max(0.,dot(n,normalize(vec3(.13,.67,-.74))));
        float edge=pow(1.-abs(dot(normalize(at),n)),4.);
        float e=heat.y*min(1.47,heat.x)*(.62+.67*grit);
        vec3 colour=vec3(.007,.008,.011)*(.31+1.08*grit);
        colour+=min(1.27,heat.x)*vec3(.37,.087,.021)*(rod+.23*edge)*(.11+.82*chip);
        colour+=vec3(e*2.71,e*e*.682,e*e*e*.09);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
  })
  const torn = new T.Mesh(geo, material)
  torn.name = 'Split switch housings'
  torn.raycast = () => {}
  group.add(torn)
  return torn
}
