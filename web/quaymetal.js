import * as T from 'three'
import { pressedMetal } from './pressmetal.js'
import { plateStock } from './casttextures.js'

// One material shared across the fixed frame and all independently driven
// drums. Project in assembly space so the welds do not slide as a drum turns.
let shared
export function quayMetal() {
  if (shared) return shared
  const metal = new T.MeshStandardMaterial({ roughness: 0.37, metalness: 0.66 })
  const { texture, label, cabin, ready } = plateStock()
  const field = { value: 0 }
  ready.then((images) => {
    field.value = +images.every(Boolean)
  })
  metal.customProgramCacheKey = () => 'sw-quay-arc-2'
  metal.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      rolls: { value: texture },
      markings: { value: label },
      apertures: { value: cabin },
      press: field,
    })
    const surface = `
      // Tiny distant panels can cover just one MSAA sample. Evaluate
      // the coating inside that triangle, never beyond its material.
      centroid varying vec3 relief, pigment, localNormal;
      centroid varying vec4 glaze;
    `
    shader.vertexShader =
      surface +
      `
      attribute vec3 paint;
      attribute vec4 finish;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      relief=position;
      pigment=paint;
      glaze=finish;
      localNormal=normal;
    `,
      )
    shader.fragmentShader =
      surface +
      pressedMetal +
      `
      uniform sampler2D rolls, markings, apertures;
      uniform float press;
      float dice(vec2 key) {
        vec3 u=fract(key.xyx*vec3(.1031,.11369,.13787));
        u+=dot(u,u.yzx+31.41);
        return fract((u.x+u.y)*u.z);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        // Castings are Z up. Cylindrical decks stay level through each
        // turn. The two wall samples share the same vertical station.
        vec3 axis=normalize(localNormal),weight=swCoverage(axis),stamp;
        float sheet=press*(1.-step(.012,glaze.z));
        vec3 pos=relief*5.67;
        vec2 roll=swRoll(rolls,pos,weight,stamp);
        vec4 marks=swSheet(markings,pos*.847+vec3(.427,.181,.352),weight);
        vec4 decks=texture2D(apertures,pos.yz*.51)*weight.x+
                   texture2D(apertures,pos.xz*.51)*weight.y;
        float exposed=sheet*roll.x;
        float cavity=mix(.091,1.,glaze.w*glaze.w);
        float level=relief.z;
        vec3 coords=relief*vec3(16.,16.,39.);
        vec3 width=max(fwidth(coords),vec3(.0001));
        vec3 seam=smoothstep(vec3(.482)-width*.48,vec3(.485)+width*.54,abs(fract(coords)-.5));
        seam*=1.-smoothstep(vec3(.25),vec3(.92),width);
        vec3 ribs=seam*(1.-weight);
        float pitch=1.-.354*max(ribs.z,max(ribs.x,ribs.y));
        // Group several decks between the major pressure seals. Hide
        // grid details below a pixel without popping at grazing angles.
        float course=level*13.;
        vec3 district=floor(relief*vec3(5.7,5.7,13.));
        float zone=dot(vec3(dice(district.yz),dice(district.xz),dice(district.xy)),weight);
        float estate=smoothstep(.36,.694,dice(floor(relief.xy*vec2(4.,4.))));
        float glass=1.-smoothstep(.103,.25,max(pigment.r,max(pigment.g,pigment.b)));
        float city=(1.-smoothstep(.38,.811,abs(axis.z)))*(1.-step(.012,glaze.z))*
                    max(glass,estate*smoothstep(.14,.316,glaze.y)*.652);
        #ifdef SW_UNCREWED
        city=0.;
        #endif
        float panel=dot(vec3(dice(floor(coords.zy)),dice(floor(coords.xz)),dice(floor(coords.xy))),weight);
        float tile=mix(.829,1.122,panel)*mix(.908,1.094,zone);
        tile*=mix(1.,roll.y*1.294*marks.a+.138*exposed,sheet);
        float windows=smoothstep(.28,.68,zone)*city;
        float terraces=course*2.;
        float ft=max(.0001,fwidth(terraces));
        float balcony=1.-smoothstep(.12-ft*.55,.14+ft*.55,abs(fract(terraces)-.39));
        balcony=mix(balcony,.24,smoothstep(.144,.63,ft));
        float court=city*balcony*smoothstep(.33,.712,zone);
        vec3 base=pigment*tile*pitch;
        base=mix(base,vec3(.58,.171,.047)*tile,sheet*marks.r*.62);
        base=mix(base,vec3(.75,.826,.87)*tile,sheet*marks.g*.68);
        base=mix(base,vec3(.012,.029,.041),max(windows*decks.b*.781,court*.71));
        diffuseColor.rgb=base*cavity;
        float warm=smoothstep(.404,.721,dice(vec2(7.17,floor(course))));
        vec3 grid=relief*vec3(178.,178.,291.);
        vec3 cell=floor(grid);
        vec3 spec=abs(fract(grid)-.5);
        vec2 row=(1.-smoothstep(vec2(.139),vec2(.347),spec.xy))*
                 step(vec2(.52),vec2(dice(cell.xz),dice(cell.yz)));
        float pan=dot(row,weight.yx)*(1.-smoothstep(.117,.329,spec.z));
        vec3 foot=fwidth(grid);
        float fade=smoothstep(.46,1.327,max(foot.z,dot(foot.xy,weight.yx)));
        pan=mix(pan,.075,fade);
        vec3 lights=court*pan*1.56*mix(vec3(.423,1.094,1.29),vec3(2.29,1.128,.392),warm);
        lights+=sheet*marks.b*vec3(.128,.32,.524);
        lights+=windows*1.28*(vec3(1.82,.849,.274)*decks.r+vec3(.437,1.149,1.743)*decks.g);
        lights*=.39+.61*cavity;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float roughnessFactor=clamp(glaze.y+.057+.162*(1.-tile)-.099*exposed-.131*windows*decks.b,.184,.82);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        float metalnessFactor=clamp(glaze.x+.122*exposed+.049*windows,.12,.87);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        normal=swEmboss(stamp*.773*sheet,axis,normal);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        totalEmissiveRadiance+=pigment*(glaze.z*.696+glaze.x*.038*cavity)+lights;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
        outgoingLight+=vec3(.058,.137,.214)*rim*cavity;
        float air=1.-exp2(-length(vViewPosition)*.00167);
        outgoingLight=mix(outgoingLight,vec3(.016,.037,.063),.161*air);
        #include <opaque_fragment>
      `,
        )
  }
  shared = metal
  return metal
}
