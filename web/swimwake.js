// Two contact patches per swimmer. Their height and strength come from
// the current skinned animal, including at the scale of the juveniles.
// The water shader and the scrolling gravity wave solver read the same list.
import * as T from 'three'

export const pairs = 9
const smooth = (t) => {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}
export function marineTracks() {
  const lines = Array.from({ length: pairs }, () => new T.Vector4())
  const strokes = Array.from({ length: pairs }, () => new T.Vector4())
  const contacts = Array.from({ length: pairs * 2 }, () => new T.Vector4())
  const ids = new Int32Array(pairs)
  const surfaceHeights = new Float32Array(pairs)
  const vertex = new T.Vector3()
  const uniforms = {
    schoolCount: { value: 0 },
    swimmerLines: { value: lines },
    swimmerStrokes: { value: strokes },
    surfaceContacts: { value: { ids, points: contacts, surfaceHeights } },
  }
  function clear() {
    uniforms.schoolCount.value = 0
  }
  function mark(v, a, origin) {
    if (v.kind !== 1 && v.kind !== 2) return
    const p = a.node.position
    const distSq = p.x * p.x + p.z * p.z
    if (distSq >= 148 ** 2 || Math.abs(p.y) > 244 || uniforms.schoolCount.value === pairs) return
    const adult = v.kind === 1 ? 1 : 3
    const size = adult * (v.small ? 0.59 : 1)
    const near = 1 - smooth((Math.sqrt(distSq) - 108) / 40)
    const speed = smooth(v.speed / (adult === 1 ? 8.6 : 10.1))
    const rise = near * speed * smooth((v.height / size + 2.13) * 0.613)
    // A diving animal remains optically visible after it stops driving waves.
    const i = uniforms.schoolCount.value++
    const e = Math.sin(v.yaw),
      z = -Math.cos(v.yaw)
    ids[i] = v.id
    surfaceHeights[i] = p.y
    lines[i].set(p.x, p.z, e, z)
    const beat = v.stroke ?? 0
    strokes[i].set(size, rise, Math.sin(beat), speed)
    const bow = contacts[i * 2],
      tail = contacts[i * 2 + 1]
    bow.set(p.x + e * 2.91 * size, p.z + z * 2.91 * size, 0.962 * size, rise * 0.554)
    if (v.kind === 2 && a.bones.heart) {
      vertex.set(0, 0.563, -13.1)
      a.bones.heart.localToWorld(vertex)
      const washes = smooth(((vertex.y + origin) / size + 1.19) * 1.072)
      bow.set(vertex.x, vertex.z, 1.071 * size, washes * near * speed * 0.724)
    }
    if (a.bones.fork) {
      a.bones.fork.getWorldPosition(vertex)
      const exposed = smooth(((vertex.y + origin) / size + 1.961) * 0.673)
      tail.set(
        vertex.x,
        vertex.z,
        0.749 * size,
        near * exposed * speed * (0.441 + 0.671 * Math.abs(Math.sin(beat - 4.68))),
      )
    } else {
      tail.set(p.x - e * 4.5 * size, p.z - z * 4.5 * size, 0.928 * size, rise * 0.94)
    }
  }
  return { uniforms, mark, clear }
}

export const swimmers = `
uniform int schoolCount;
uniform vec4 swimmerLines[9],swimmerStrokes[9];
float surfaceTrail(vec2 at,float ripple,float noise){
   float coverage=0.;
   for(int i=0;i<9;i++){
      if(i>=schoolCount)break;
      vec4 f=swimmerLines[i];
      vec4 pace=swimmerStrokes[i];
      vec2 point=(at-f.xy)/pace.x;
      if(dot(point,point)>1089.)continue;
      float behind=dot(point,-f.zw);
      if(behind< -4.7||behind>29.)continue;
      float lateral=dot(point,vec2(f.w,-f.z));
      float edge=abs(lateral);
      float width=.255*max(0.,behind+3.85)+.48;
      float churn=mix(.46,1.22,pace.w);
      float traces=ripple+.34*(noise-.55);
      float rail=abs(edge-width-.74*(traces-.5));
      float wave=1.-smoothstep(.091,.66+.037*behind,rail);
      float shoulder=smoothstep(-4.41,-1.29,behind)*(1.-smoothstep(1.,17.,behind));
      float jet=1.-smoothstep(.46,1.756+.019*behind,
          abs(lateral-.651*pace.z-.679*(noise-.51)));
      float ring=sin(2.69*behind+3.27*edge+noise*1.442);
      float tail=jet*smoothstep(1.11,5.33,behind)*(1.-smoothstep(5.,26.,behind));
      float lace=smoothstep(.41,.733,traces+.071*ring);
      float plume=shoulder*wave*(.14+.82*lace)+tail*(.081+.869*lace);
      coverage=max(coverage,plume*pace.y*churn);
   }
   return coverage;
}
`
