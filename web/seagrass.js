// Each shoot is an open fan of ribbons. The distant strips coincide
// with every other section of the first nine near blades. Collapse the
// intermediate sections before changing the index buffer.
import * as T from 'three'
import { apparentShelf } from './waterlens.js'
import { grassRadius, grassStride } from './reefscape.js'
import { smooth } from './geodesy.js'

export function bladeFan(fine) {
  const points = [],
    ribbons = [],
    ribs = [],
    index = []
  const rows = fine ? 6 : 3
  for (let j = 0; j < (fine ? 18 : 9); j++) {
    const a = j * 2.399963,
      b = ((j * 13) % 19) / 19
    const lift = 0.58 + (0.38 * ((j * 7 + 5) % 19)) / 18
    const spread = 0.2 + 1.09 * b
    const narrow = 0.014 + 0.022 * (1 - b * 0.28) * (0.5 + 0.5 * Math.cos(j * 3.3))
    const radius = 0.021 + 0.17 * b
    const x = Math.cos(a),
      z = Math.sin(a)
    for (let k = 0; k <= rows; k++) {
      const base = points.length / 3
      for (const sign of [-1, 1]) {
        points.push(x * radius, k / rows, z * radius)
        ribbons.push(x * spread, z * spread, lift, narrow * sign)
        ribs.push(Math.sin(1.9 * j), j >= 9 ? 1 : 0, Math.floor((3 * k) / rows) / 3, sign)
      }
      if (k < rows) index.push(base, base + 1, base + 3, base, base + 3, base + 2)
    }
  }
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('ribbon', new T.Float32BufferAttribute(ribbons, 4))
  geo.setAttribute('rib', new T.Float32BufferAttribute(ribs, 4))
  geo.setIndex(index)
  return geo
}

function grassSkin(shared) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.77, side: T.DoubleSide })
  mat.name = 'Sunlit sea grass'
  mat.customProgramCacheKey = () => 'swelling-ribbons'
  mat.onBeforeCompile = (s) => {
    for (const k of ['stoneAxes', 'formerAxes', 'seaPhase', 'priorSeaPhase', 'formerWeight'])
      s.uniforms[k] = shared[k]
    s.vertexShader =
      `
     uniform mat3 stoneAxes,formerAxes;
     uniform vec2 seaPhase,priorSeaPhase;
     uniform float formerWeight;
     attribute vec4 grassRoot,grassTurn,ribbon,rib;
     varying vec4 strand;
     // Both fronts use the same phase and chart basis as the displaced
     // sea. Horizontal motion follows wave travel with a small lag.
     vec2 surge(mat3 axes,vec2 phase,vec3 point){
       vec2 chart=(axes*point).xz;
       vec2 dir=phase+vec2(.081*chart.x,.161*chart.y-.08*chart.x);
       vec2 v=sin(dir-vec2(.52,.38))*exp2(-grassTurn.y*vec2(.117,.259));
       vec3 flow=vec3(-.47*v.x+.216*v.y,0.,-.435*v.y);
       return (flow*axes*mat3(modelMatrix)).xz;
     }
   ` +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      mat2 yaw=mat2(cos(grassTurn.x),sin(grassTurn.x),-sin(grassTurn.x),cos(grassTurn.x));
      vec3 point=(modelMatrix*vec4(grassRoot.xyz,1.)).xyz;
      vec2 wind=surge(stoneAxes,seaPhase,point);
      if(formerWeight>0.)wind=mix(wind,surge(formerAxes,priorSeaPhase,point),formerWeight);
      float detail=grassTurn.w;
      float rise=mix(rib.z,position.y,detail);
      float scale=grassRoot.w*mix(1.,detail,rib.y);
      vec2 spread=yaw*ribbon.xy;
      float nature=dot(spread,vec2(.72,.29));
      vec2 bend=spread*(1.+.29*yaw[0].y+.17*nature)+wind*(.97+.16*rib.x)+vec2(.083,.038);
      float curve=max(.001,length(bend));
      vec2 dir=bend/curve;
      float arc=rise*curve;
      vec2 sc=vec2(sin(arc),cos(arc));
      vec3 axis=vec3(dir.x*sc.x,sc.y,dir.y*sc.x);
      // Carry each blade's base frame along the arc. Wind can cancel
      // the natural bend without flipping the blade around its stem.
      vec2 rootWidth=normalize(vec2(-spread.y,spread.x));
      vec3 across=vec3(rootWidth.x,0.,rootWidth.y)
          -(axis+vec3(0.,1.,0.))*(dot(axis.xz,rootWidth)/(1.+axis.y));
      float twist=(rib.x+.37*yaw[0].x)*(.29+1.65*rise);
      vec3 span=cos(twist)*across+sin(twist)*cross(axis,across);
      vec3 objectNormal=normalize(cross(span,axis));
      strand=vec4(rib.w,rise,grassTurn.z+.095*nature,rib.x);
   `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      // Integrate the tangent rather than swinging the tip as a rigid
      // plane. A changing current preserves the arc length of each blade.
      vec3 axisPoint=vec3(dir.x*(1.-sc.y),sc.x,dir.y*(1.-sc.y))*(ribbon.z*(.91+.09*yaw[0].x*rib.x)/curve);
      float taper=(.68+.32*smoothstep(.0,.32,rise))*(1.-.91*smoothstep(.69,1.,rise));
      vec2 base=yaw*position.xz;
      vec3 transformed=grassRoot.xyz+scale*(vec3(base.x,0.,base.y)+axisPoint+ribbon.w*(1.12+.17*nature)*taper*span);
   `,
        )
    apparentShelf(s, shared)
    s.fragmentShader =
      'varying vec4 strand;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
     float line=abs(strand.x);
     float veins=1.-smoothstep(.18,.91,fwidth(strand.x));
     float mid=1.-smoothstep(.06,.285,line);
     float side=smoothstep(.74,.98,line);
     float t=strand.y;
     vec3 leaf=mix(vec3(.086,.306,.049),vec3(.494,.377,.042),smoothstep(.14,.97,strand.z));
     leaf*=mix(.14,1.07,smoothstep(.03,.94,t))*(1.+.22*strand.w);
     leaf+=vec3(.157,.19,.014)*t*veins*(.7*mid+.46*side);
     leaf=mix(leaf,vec3(.66,.55,.161),smoothstep(.69,1.,t)*(.38+.2*strand.w));
     diffuseColor.rgb*=leaf;
   `,
      )
  }
  return mat
}

function clumps(root, material, fine) {
  const geo = bladeFan(fine)
  const mesh = new T.Mesh(geo, material)
  mesh.name = fine ? 'Sea grass blades' : 'Sea grass shoots'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  root.add(mesh)
  let count = 0,
    buffer
  function grow(capacity) {
    const old = buffer
    if (old) geo.dispose()
    buffer = new T.InstancedInterleavedBuffer(new Float32Array(8 * capacity), 8).setUsage(T.DynamicDrawUsage)
    if (old) buffer.array.set(old.array)
    geo.setAttribute('grassRoot', new T.InterleavedBufferAttribute(buffer, 4, 0))
    geo.setAttribute('grassTurn', new T.InterleavedBufferAttribute(buffer, 4, 4))
  }
  grow(fine ? 64 : 512)
  mesh.visible = false
  return {
    push(v, i, height, detail) {
      if (count === buffer.count) grow(count * 2)
      const a = buffer.array,
        j = 8 * count++
      a[j] = v[i]
      a[j + 1] = v[i + 1] - 0.064
      a[j + 2] = v[i + 2]
      a[j + 3] = height
      a[j + 4] = v[i + 5]
      a[j + 5] = v[i + 4]
      a[j + 6] = v[i + 6]
      a[j + 7] = detail
    },
    flush() {
      mesh.visible = count > 0
      geo.instanceCount = count
      if (count) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, count * 8)
        buffer.needsUpdate = true
      }
      count = 0
      return geo.instanceCount
    },
    dispose() {
      geo.dispose()
    },
  }
}

export function grassBeds(root, uniforms) {
  const material = grassSkin(uniforms)
  const near = clumps(root, material, true)
  const far = clumps(root, material, false)
  const ball = new T.Sphere()
  return {
    select(v, eye, frustum, pixels, start) {
      if (!v) return
      for (let i = 0; i < v.length; i += grassStride) {
        const d2 = ball.center.set(v[i], v[i + 1], v[i + 2]).distanceToSquared(eye)
        if (d2 > grassRadius * grassRadius) continue
        const h = v[i + 3],
          depth = v[i + 4]
        const rise = 0.74 * depth * uniforms.shelfView.value.z
        ball.center.y += 0.5 * rise
        ball.radius = 1.33 * h + 0.5 * rise + 0.08
        if (!frustum.intersectsSphere(ball)) continue
        const range = Math.sqrt(d2)
        const px = (pixels * h) / Math.max(0.1, range)
        const gain =
          start * smooth((grassRadius - 8 * depth - 13 * v[i + 7] - range) / 53) * smooth((px - 1.38) / 3.16)
        if (gain < 0.036) continue
        const size = px * (0.91 + 0.19 * v[i + 7])
        const detail = smooth((size - 15) / 14)
        const clump = size > 14 ? near : far
        clump.push(v, i, h * gain, detail)
      }
    },
    flush() {
      return far.flush() + near.flush()
    },
    dispose() {
      near.dispose()
      far.dispose()
      material.dispose()
    },
  }
}
