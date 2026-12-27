// A local volume for rain interception. It is anchored to the planting
// grid, independent of the camera frustum, sun and choice of tree LOD.
import * as T from 'three'

const n = 112, h = 46, slice = n * n
const spacing = 2.25, size = 1
const unit = 64

export const throughfall = `
uniform highp sampler3D foliage;
uniform mat4 rainFrame;
uniform vec3 rainCell;
uniform vec4 rainStep;
uniform float crownRain;
float throughfall(vec3 q, float range, float seed) {
  float fade = crownRain * (1.-smoothstep(12.,20.,range));
  if (fade <= 0.) return 1.;
  // The camera's motion changes the length of a streak, but not the
  // path a drop took through the tree. Follow that path back upwind.
  vec3 point = (rainFrame * vec4(q,1.)).xyz;
  float intercepted = 0.;
  for (int i=0; i<16; i++) {
    float layer = float(i)+.5;
    // Stay in the overlap between updates. Even a hard crosswind
    // cannot bring the edge of the moving volume into the result.
    float span = range+layer*rainStep.w;
    if (span >= 44.) break;
    // Quantise the path in planting space before applying the texture's
    // moving origin. This keeps the same filter taps across a grid shift.
    vec3 cell = floor((point+layer*rainStep.xyz)*256.+.5)/256.;
    vec3 at = (cell+rainCell)/vec3(${n}.,${h}.,${n}.);
    float weight=1.-smoothstep(39.,44.,span);
    intercepted += weight*textureLod(foliage,at.xzy,0.).r;
    if (intercepted >= 1.61) break;
  }
  // Leave a half-quantum of the R8 integral to the clear side.
  float passage = .10+.90*exp(-2.55*clamp(intercepted-.5/255.,0.,1.6));
  float wet = smoothstep(seed*.89,seed*.89+.11,passage);
  return mix(1.,wet,fade);
}
`

// Each deposit covers the eight neighbouring cell centres. The empty
// border also handles texture samples outside the survey.
function distribute(data, x, y, z, mass) {
  if (x < 1 || x >= n-2 || z < 1 || z >= n-2 || y < 1 || y >= h-2) return
  const a = x | 0, b = y | 0, c = z | 0
  const i = a + c*n + b*slice
  const u = x-a, v = y-b, w = z-c
  const a0=mass*(1-v), a1=mass*v
  data[i] += a0 * (1-u) * (1-w)
  data[i+1] += a0 * u * (1-w)
  data[i+n] += a0 * (1-u) * w
  data[i+n+1] += a0 * u * w
  data[i+slice] += a1 * (1-u) * (1-w)
  data[i+slice+1] += a1 * u * (1-w)
  data[i+slice+n] += a1 * (1-u) * w
  data[i+slice+n+1] += a1 * u * w
}

export function rainShelter() {
  const shapes = []
  const rainFrame = new T.Matrix4()
  const cells = new T.Matrix4().makeScale(1/size,1/spacing,1/size)
  const rainCell = new T.Vector3()
  const eye = new T.Vector3(), wind = new T.Vector3()
  const layers = []
  const foliage = { value: null }, crownRain = { value: 0 }
  const uniforms = { foliage, crownRain, rainCell: { value: rainCell }, rainFrame: { value: rainFrame } }
  let previous, batches, data, x0, y0, z0
  let raining = false, active = false
  function begin() {
    if (!foliage.value) {
      const bytes = new Uint8Array(h*slice)
      const texture = new T.Data3DTexture(bytes,n,n,h)
      texture.format = T.RedFormat
      texture.minFilter = texture.magFilter = T.LinearFilter
      texture.name = 'Crown interception'
      foliage.value = texture
      data = new Float32Array(bytes.length)
    }
    data.fill(0)
  }
  function bake(x, y, z) {
    previous=batches
    x0=x; y0=y; z0=z
    active=false
    const edge = n/2*size
    for(const batch of batches) {
      if(batch.kind !== 1 || batch.lod !== 0)continue
      const m=batch.matrix
      const points=shapes[batch.key % 10]
      for(let i=0;i<batch.count*16;i+=16) {
        const dx=m[i+12]-x, dz=m[i+14]-z, dy=m[i+13]-y
        // The whole model-space lattice fits inside a cube of half-width 1.14.
        if (Math.abs(dx)>edge+1.14*(Math.abs(m[i])+Math.abs(m[i+4])+Math.abs(m[i+8])) ||
            Math.abs(dz)>edge+1.14*(Math.abs(m[i+2])+Math.abs(m[i+6])+Math.abs(m[i+10])) ||
            Math.abs(dy-h*spacing/2)>h*spacing/2+1.14*(Math.abs(m[i+1])+Math.abs(m[i+5])+Math.abs(m[i+9])))continue
        if (!active) {
          begin()
          active=true
        }
        const area = Math.abs(m[i]*m[i+10]-m[i+2]*m[i+8])*unit/(size*size)
        for(let j=0;j<points.length;j+=4) {
          const a=points[j], b=points[j+1], c=points[j+2]
          const px=(dx+m[i]*a+m[i+4]*b+m[i+8]*c)/size+n/2-.5
          const py=(dy+m[i+1]*a+m[i+5]*b+m[i+9]*c)/spacing-.5
          const pz=(dz+m[i+2]*a+m[i+6]*b+m[i+10]*c)/size+n/2-.5
          distribute(data,px,py,pz,area*points[j+3])
        }
      }
    }
    if (!active) return
    const bytes=foliage.value.image.data
    for(let i=0;i<data.length;i++)bytes[i]=Math.min(255,data[i]+.5)
    foliage.value.needsUpdate=true
  }
  function place(root, cam) {
    crownRain.value=0
    if (!raining || !batches || !root.visible) return
    rainFrame.copy(root.matrix).invert()
    eye.copy(cam.position).applyMatrix4(rainFrame)
    // Keep a metre of hysteresis on each side of the horizontal grid.
    // The placement volume extends at least 28 m below the camera and
    // 64 m above it, leaving room for the whole upwind path and filter.
    const x=Math.abs(eye.x-x0)<=9*size ? x0 : Math.round(eye.x/(size*16))*16*size
    const y=Math.abs(eye.y-y0-15*spacing)<=2.5*spacing ? y0 : (Math.round(eye.y/(spacing*4))*4-15)*spacing
    const z=Math.abs(eye.z-z0)<=9*size ? z0 : Math.round(eye.z/(size*16))*16*size
    if(previous!==batches || x!==x0 || y!==y0 || z!==z0) bake(x,y,z)
    if(!active) return
    rainCell.set(n/2-x/size,-y/spacing,n/2-z/size)
    rainFrame.premultiply(cells)
    const a=rainFrame.elements
    for (const {value,speed} of layers) {
      value.set(
        a[4]*speed-a[0]*wind.x-a[8]*wind.z,
        a[5]*speed-a[1]*wind.x-a[9]*wind.z,
        a[6]*speed-a[2]*wind.x-a[10]*wind.z,0,
      ).multiplyScalar(spacing/speed)
      value.w=Math.max(Math.abs(value.x),Math.abs(value.z))*size
    }
    crownRain.value=1
  }
  return {
    uniforms, shapes, place,
    setRain(on, motion) { raining=on; wind.copy(motion) },
    survey(display) { batches=display.layers },
    column(speed) {
      const value=new T.Vector4()
      layers.push({value,speed})
      return {value}
    },
    dispose() {
      foliage.value?.dispose()
      foliage.value=null
      data=batches=previous=undefined
      shapes.length=layers.length=0
    },
  }
}
