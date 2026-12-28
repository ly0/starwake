// A recessed bank of lenses, with a metal reveal around the light.
// Text boards share this geometry. Their painted atlas remains unlit.
import * as T from 'three'

export function lampBanks(mesh, boards, scale, port) {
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
  material.customProgramCacheKey = () => (port ? 'QuayLamps2' : 'BerthLights1')
  material.onBeforeCompile = (shader) => {
    const bank = 'varying vec4 casing; varying float sequence; varying vec3 lampView;\n'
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
      lampView=(modelViewMatrix*vec4(position,1.)).xyz;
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
      ${port ? berthSignals : ''}
      if(sequence>=0.)diffuseColor.rgb=panel;
    `,
      )
  }
}

const berthSignals = `
      // Long light bars at a service berth are louvred cassettes.
      // The clear opening and the emitters are at different depths.
      // Integrate the blades before they shrink to a single pixel.
      vec2 cm=width.x>=width.y?metre:metre.yx;
      vec2 box=width.x>=width.y?width:width.yx;
      vec2 pixel=max(fwidth(cm),vec2(.0001));
      vec2 count=max(vec2(1.),floor(box/vec2(97.,41.)+.37));
      vec2 pitch=box/count;
      vec2 at=(cm+.5*box)/pitch;
      vec2 uv=fract(at)-.5;
      vec2 footprintUV=pixel/pitch;
      float random=fract(dot(floor(at),vec2(.874,.313))+.531*sequence);
      vec3 x=dFdx(lampView),y=dFdy(lampView);
      vec2 s=dFdx(cm),t=dFdy(cm);
      vec3 a=x*t.y-y*s.y,b=y*s.x-x*t.x;
      vec3 sight=isOrthographic?vec3(0.,0.,-1.):normalize(lampView);
      vec2 ray=vec2(dot(a,sight),dot(b,sight))*sign(s.x*t.y-s.y*t.x);
      ray*=inversesqrt(max(vec2(dot(a,a),dot(b,b)),vec2(1.e-25)));
      float cosA=sqrt(max(.054,1.-dot(ray,ray)));
      vec2 opening=vec2(.426,.347);
      vec2 border=opening-abs(uv);
      vec2 px=footprintUV*.53;
      vec2 gasket2=smoothstep(-px,px+.016,border);
      vec2 inset=uv+ray*(.21*min(pitch.x,pitch.y)/cosA)/pitch;
      vec2 back=smoothstep(-px,.016+px,opening-abs(inset));
      float well=gasket2.x*gasket2.y;
      float source=back.x*back.y*well;
      vec2 blades=abs(fract((inset+.5)*vec2(8.,4.))-.5);
      vec2 aa2=.43*footprintUV*vec2(11.,3.);
      vec2 fans=1.-smoothstep(vec2(.321,.14)-aa2,vec2(.376,.304)+aa2,blades);
      float resolved=1.-smoothstep(.22,.79,aa2.x+aa2.y);
      float slots=mix(.321,fans.x*fans.y,resolved);
      float halo=exp(-10.*dot(inset,inset));
      float angle=(1.-.64*abs(inset.y))*(.466+.714*cosA);
      vec3 glass=diffuseColor.rgb*(.082+1.673*slots+.261*halo)*angle;
      glass+=vec3(1.12,1.04,.793)*slots*halo*.728;
      float castEdge=min(border.x,border.y);
      float thin=1.-smoothstep(.033,.108,max(footprintUV.x,footprintUV.y));
      float bevel=thin*(1.-smoothstep(.009,.032+fwidth(castEdge),abs(castEdge+.039)));
      float closed=1.-smoothstep(.074,.124,random);
      vec2 gap=abs(uv);
      float bolt=(1.-smoothstep(.014,.046+px.x,abs(gap.x-.426)))*(1.-smoothstep(.02,.059+px.y,abs(gap.y-.417)));
      vec3 rim=housing*(.197+.47*random+.921*bevel+.851*bolt*thin);
      float reflector=exp(-13.*abs(.27+uv.y));
      rim+=diffuseColor.rgb*(1.-closed)*reflector*.161;
      float blade=1.-smoothstep(.052,.151+px.y*6.,abs(fract(uv.y*6.)-.5));
      vec3 shutter=housing*(.35+.71*blade*thin);
      vec3 cell=mix(rim,.021+diffuseColor.rgb*(.081+.163*halo),well);
      float clean=1.-smoothstep(.29,1.,max(footprintUV.x,footprintUV.y));
      float unbroken=mix(.398,.61,smoothstep(.261,.935,cosA));
      float signal=.536+.773*random;
      cell=mix(cell,glass*signal,source);
      cell=mix(cell,shutter,well*closed);
      vec3 distant=diffuseColor.rgb*unbroken;
      float fitted=smoothstep(4.7,13.8,size)*smoothstep(18.,56.,box.x);
      panel=mix(panel,mix(distant,cell,clean),fitted);
`
