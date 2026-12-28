// Tension members, guide rails and the lift core share a draw call.
// The zero of the mesh is always the end nearest the observer. Measuring
// position from the middle of a 5,000 km cable makes the last few metres
// of the joint tremble as the view is rotated.
import * as T from 'three'
import { cableStock } from './surfacestock.js'
import { haulPitch, haulSpeed, haulClock } from './haulclock.js'

function reach(length, turn, fromOrbit) {
  const pts = [],
    normals = [],
    section = [],
    indices = []
  const count = 48
  function add(x, z, w, d, segments, channel = 0, serial = 0) {
    const start = pts.length / 3
    for (let j = 0; j <= count; j++) {
      // Concentrate sections near both ends of the run. Finish the
      // change of azimuth before the two orbital views overlap.
      const h = 0.5 - 0.5 * Math.cos((j * Math.PI) / count)
      const y = (h - (fromOrbit ? 1 : 0)) * length
      const a = turn * T.MathUtils.smoothstep(h, 0, 0.62)
      const ca = Math.cos(a),
        sa = Math.sin(a)
      for (let i = 0; i <= segments; i++) {
        const phase = (2 * Math.PI * i) / segments
        const u = Math.sin(phase),
          v = Math.cos(phase)
        const X = x + w * u,
          Z = z + d * v
        pts.push(ca * X + sa * Z, y, ca * Z - sa * X)
        const nz = v / d,
          nx = u / w,
          size = Math.hypot(nx, nz)
        normals.push((ca * nx + sa * nz) / size, 0, (ca * nz - sa * nx) / size)
        section.push(i / segments, y, channel, serial)
        if (i > 0 && j > 0) {
          const b = start + j * (segments + 1) + i
          const c = b - segments - 1
          indices.push(c - 1, c, b - 1, b - 1, c, b)
        }
      }
    }
  }
  add(0, 0, 20.31, 11.71, 16, 0, 0.357)
  for (const sign of [-1, 1]) {
    add(sign * 39, 0, 14.01, 14.01, 20, 0, 0.21)
    // Opposite guideways continue the two channels below the end cap.
    add(0, sign * 26.8, 12.39, 11.44, 16, sign, 0.817)
    for (const face of [-1, 1]) {
      add(22 * sign, 35 * face, 6.55, 6.55, 12, 0, 0.64)
      add(13.6 * sign, 28.7 * face, 1.27, 4.9, 8, 0, 0.91)
      add(30 * sign, 12 * face, 2.41, 4.01, 8, 0, 0.92)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('loom', new T.Float32BufferAttribute(section, 4))
  g.setIndex(indices)
  return g
}
export function counterCable(length, offset = 0, turn = 0, fromOrbit = false) {
  const geometry = reach(length, turn, fromOrbit)
  const material = new T.MeshStandardMaterial({ color: 0xc0cad3, roughness: 0.667, metalness: 0.312 })
  const phase = { value: 0 }
  const sheet = { swScuff: { value: null }, swWorn: { value: new T.Vector3() } }
  // Keep the fractional part of a metre at either end of the line.
  const end = offset + (fromOrbit ? length : 0)
  material.customProgramCacheKey = () => 'sw-haulage-2'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sheet, {
      transit: phase,
      originM: { value: end % haulPitch },
      registerM: { value: end % 500 },
    })
    s.vertexShader =
      'attribute vec4 loom;varying vec4 ribbon;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ribbon=loom;
   `,
      )
    s.fragmentShader =
      `
      varying vec4 ribbon;
      uniform float transit,originM,registerM;
      uniform sampler2D swScuff;
      uniform vec3 swWorn;
      // Rolled, longitudinal steel. Heat streaks follow the wire.
      // Sample the fine scratches only while there is enough screen space.
      vec2 finishMap(vec2 p,float r){
        vec2 tile=p/vec2(39.,82.)+vec2(6.2,9.4)*r;
        vec2 s=dFdx(tile),t=dFdy(tile);
        float weight=swWorn.x*(1.-smoothstep(.42,1.22,max(length(s),length(t))));
        if(weight<.002)return vec2(0.);
        vec3 tarnish=textureGrad(swScuff,tile*vec2(.613,.228),s*vec2(.613,.228),t*vec2(.613,.228)).rgb;
        vec3 chips=textureGrad(swScuff,tile,s,t).rgb;
        vec3 grey=vec3(.2126,.7152,.0722);
        return weight*clamp(vec2(dot(tarnish,grey),dot(chips,grey))-.539,-.411,.35);
      }
      float wireBand(float x,float r,float k){return 1.-smoothstep(max(0.,r-k),r+k,x);}
      vec3 drawnSteel(vec3 N,vec3 p,float h){
        vec3 x=dFdx(p),y=dFdy(p),s=cross(y,N),t=cross(N,x);
        float d=dot(x,s);
        return normalize(N-sign(d)*(dFdx(h)*s+dFdy(h)*t)/max(1.e-9,abs(d)));
      }
   ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       float u=ribbon.x;
       float hand=ribbon.z;
       float r=ribbon.w;
       float rail=abs(hand);
       float y=ribbon.y+registerM;
       float py=max(.001,fwidth(ribbon.y)),pu=max(.0001,fwidth(u));
       vec2 chip=finishMap(vec2(u*83.,y),r);
       float service=abs(fract(y/500.)-.5)*500.;
       float clampSeat=wireBand(service,19.,.7+.55*py)*(1.-smoothstep(29.,104.,py));
       float copper=wireBand(abs(service-16.),1.5,.21+.7*py)*(1.-smoothstep(1.4,5.,py));
       float w=(u*8.-y*.064)*6.283185;
       float crevice=pow(.5+.5*cos(w),4.);
       float twist=(1.-smoothstep(.097,.48,pu*8.+py*.064))*(1.-rail);
       float rope=1.-smoothstep(.04,.228,abs(fract(u*8.-y*.064)-.5));
       float crown=cos(w);

       float fiber=cos((u*64.-y*.512)*6.283185)*(1.-smoothstep(.093,.51,pu*64.+py*.512));
       float ribs=abs(fract(u*16.+.5)-.5);
       float lip=(1.-smoothstep(.063,.29,ribs))*(1.-smoothstep(.097,.491,pu*16.));
       float tied=abs(fract(y*.016+.5)-.5)*62.5;
       float binding=wireBand(tied,2.09,.09+.57*py)*(1.-smoothstep(3.,13.,py));
       float retainer=wireBand(abs(tied-1.78),.37,.065+.57*py)*(1.-smoothstep(.61,3.,py));
       float joint=abs(fract(y/25.+.5)-.5)*25.;
       float inset=wireBand(joint,.371,.061+py*.58)*(1.-smoothstep(.8,4.,py));
       float facet=abs(fract(u*12.+.5)-.5);
       float seam=(1.-smoothstep(.034,.089+pu*4.,facet))*(1.-smoothstep(.011,.04,pu));
       float stripe=1.-smoothstep(.18,.41,abs(sin(u*6.283185)));
       float channel=rail*(.19+.81*stripe);
       float travel=ribbon.y+originM-transit*${haulSpeed}.*hand;
       float berth=(fract(travel/${haulPitch}.)-.5)*${haulPitch}.;
       float wagon=abs(berth);
       float cars=wireBand(wagon,108.,.45+.55*py)*channel;
       float cleat=wireBand(abs(fract((berth+12.)/24.)-.5)*24.,8.,.42+.6*py);
       float hatch=cleat*(1.-smoothstep(6.,14.,py));
       float wheel=wireBand(abs(wagon-99.),2.16,.3+.66*py)*(1.-smoothstep(5.,103.,py));
       float panel=fract(sin(dot(floor(vec2(u*11.,y*.04)+r),vec2(13.31,3.976)))*431.4)-.5;
       panel*=1.-smoothstep(3.,16.,py+761.*pu);
       vec3 base=mix(vec3(.168,.206,.231),vec3(.439,.397,.347),r);
       base*=.941+.23*panel-.31*crevice*twist-.283*inset-.11*seam;
       base=mix(base,vec3(.049,.063,.078)*(.791+.26*inset),channel);
       base=mix(base,vec3(.431,.429,.412)*(.832+.24*panel-.27*seam),clampSeat);
       base=mix(base,vec3(.561,.198,.059),copper);
       base=mix(base,mix(vec3(.28,.279,.251),vec3(.714,.72,.674),hatch),cars);
       base*=1.-.26*twist*rope;
       base*=1.+.31*twist*crown+.12*fiber*twist;
       base=mix(base,vec3(.129,.148,.161)*(.61+.37*lip),binding);
       base=mix(base,vec3(.433,.398,.341),retainer);
       base*=clamp(.939+1.59*chip.x+1.44*chip.y,.398,1.3);
       base*=1.-.16*lip;
       float heightRun=(1.-clampSeat)*(.94*twist*(-cos(w)-crevice)-.049*seam-.031*inset);
       heightRun+=.149*copper+.279*clampSeat+.27*cars+.099*binding+.04*retainer;
       heightRun+=.026*chip.y-.046*lip+.169*twist*rope-.021*twist*fiber;
       diffuseColor.rgb*=base;
       vec3 lead=mix(vec3(2.4,.702,.193),vec3(.279,1.25,2.19),step(0.,hand));
       float lights=(1.-smoothstep(.08,.25,facet))*(1.-smoothstep(.04,.13,pu));
       float landing=wireBand(abs(service-13.),.88,.24+.55*py)*(1.-smoothstep(4.,19.,py));
       vec3 lamps=lead*channel*(wheel*1.26+.012);
       lamps+=vec3(1.,.754,.49)*landing*lights*(.28+.39*r);
     `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       normal=drawnSteel(normal,-vViewPosition,heightRun);
     `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=clamp(roughnessFactor+.064*crevice*twist-.15*copper+.134*inset-.13*cars-.51*chip.y-.17*retainer,.29,.91);
     `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
       #include <emissivemap_fragment>
       totalEmissiveRadiance+=lamps;
     `,
        )
  }
  const mesh = new T.Mesh(geometry, material)
  // A-01 can be commissioned later on an otherwise empty planet.
  // Do not start a download merely because its chart lists a location.
  mesh.onBeforeRender = () => {
    const source = cableStock(material)
    sheet.swScuff.value = source.swScuff.value
    sheet.swWorn.value = source.swWorn.value
    mesh.onBeforeRender = T.Object3D.prototype.onBeforeRender
  }
  mesh.name = 'A-01 / composite tether'
  mesh.userData.animate = (t) => {
    phase.value = haulClock(t)
  }
  return mesh
}
