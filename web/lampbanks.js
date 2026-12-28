// A recessed bank of lenses, with a metal reveal around the light.
// Text boards share this geometry. Their painted atlas remains unlit.
import * as T from 'three'

export function lampBanks(mesh, boards, scale) {
  const { geometry, material } = mesh
  const p = geometry.attributes.position
  const lens = new Float32Array(p.count * 3)
  const labels = new Set(boards.map((v) => v[0]))
  function edge(i, j) {
    return Math.hypot(p.getX(i) - p.getX(j), p.getY(i) - p.getY(j), p.getZ(i) - p.getZ(j)) * scale
  }
  for (let i = 0; i < p.count; i += 4) {
    const w = 0.5 * (edge(i, i + 1) + edge(i + 2, i + 3))
    const h = 0.5 * (edge(i + 1, i + 2) + edge(i + 3, i))
    const phase = labels.has(i) ? -1 : (Math.imul(i + 31, 1640531535) >>> 0) / 4294967296
    for (let j = 3 * i; j < 3 * i + 12; j += 3) {
      lens[j] = w
      lens[j + 1] = h
      lens[j + 2] = phase
    }
  }
  geometry.setAttribute('swBank', new T.BufferAttribute(lens, 3))
  material.customProgramCacheKey = () => 'BerthLights1'
  material.onBeforeCompile = (shader) => {
    const bank = 'varying vec4 casing; varying float sequence;\n'
    shader.vertexShader =
      bank +
      'attribute vec3 swBank;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      int corner=gl_VertexID&3;
      vec2 at=vec2(corner==1||corner==2?1.:0.,corner>=2?1.:0.);
      casing=vec4(at-.5,max(vec2(.0625),swBank.xy));
      sequence=swBank.z;
    `,
      )
    shader.fragmentShader =
      bank +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 metre=casing.xy*casing.zw;
      vec2 width=casing.zw;
      vec2 delta=max(vec2(.0002),fwidth(metre));
      float size=min(width.x,width.y);
      float footprint=max(delta.x,delta.y);
      float visible=1.-smoothstep(.184,.813,footprint/max(.0625,size));
      vec2 edge=(.5-abs(casing.xy))*width;
      vec2 gasket=smoothstep(size*.068-.41*delta,size*.136+.53*delta,edge);
      vec2 p=clamp(floor(width/vec2(6.3,5.6)+.295),1.,739.);
      vec2 tile=(casing.xy+.5)*p;
      vec2 aa=max(fwidth(tile),vec2(.0001));
      vec2 lens=abs(fract(tile)-.5);
      float units=min(aa.x+aa.y,2.);
      vec2 hood=1.-smoothstep(.34-aa*.51,.422+aa*.52,lens);
      float light=mix(hood.x*hood.y,.595,smoothstep(.49,1.2,units));
      float core=exp(-9.*dot(lens,lens))*(1.-smoothstep(.316,.72,units));
      float bank=gasket.x*gasket.y;
      vec2 rib=abs(fract((casing.xy+.5)*max(vec2(1.),floor(p/6.)))-.5);
      float weld=smoothstep(.415,.485,max(rib.x,rib.y))*(1.-smoothstep(.321,1.39,units));
      float power=mix(.742,bank*(.061+.821*light+.492*core)*(1.-weld*.96),visible);
      vec3 housing=mix(vec3(.015,.029,.044),vec3(.085,.109,.129),sequence);
      vec3 panel=diffuseColor.rgb*power+housing*visible*(1.-.895*bank);
      if(sequence>=0.)diffuseColor.rgb=panel;
    `,
      )
  }
}
