// Local metres travel with each part of the mounting. Use the cylinder's
// developed length along the flank, and a separate chart on each end cap.
import * as T from 'three'
import { orbitalStock } from './surfacestock.js'
import { rackMask, shadowField } from './picketshade.js'
import { vacuumSkin } from './orbitfinish.js'

const radius = 180
export function skinChart(stock, shape, dim, first, shade) {
  const { position, normal, uv } = shape.attributes
  const tube = shape.type === 'CylinderGeometry' || shape.type === 'LatheGeometry'
  const p = new T.Vector3(),
    n = new T.Vector3()
  const serial = (Math.imul(first + 3, 1640531535) >>> 0) / 4294967296
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i)
    p.fromBufferAttribute(position, i).multiply(dim)
    let u, v
    if (tube && Math.abs(n.y) < 0.74) {
      u = (uv.getX(i) - 0.5) * Math.PI * dim.x
      v = p.y
    } else if (Math.abs(n.y) > 0.68) {
      u = p.x
      v = p.z
    } else {
      u = p.x * n.z - p.z * n.x
      v = p.y
    }
    stock.push(u * radius, v * radius, serial, shade)
  }
}

export function picketPaint(volume) {
  const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.52, roughness: 0.43 })
  const maps = { ...orbitalStock(metal), ...rackMask(volume, metal) }
  metal.name = 'Orbital picket / articulated cladding'
  metal.customProgramCacheKey = () => 'picket-workshop-1'
  metal.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, maps)
    const v = 'varying vec4 plating; varying vec3 hullPoint,castNormal; varying mat3 toVessel;\n'
    s.vertexShader =
      v +
      'attribute vec4 chart;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      plating=chart;
      hullPoint=position;
      castNormal=normal;
      toVessel=transpose(mat3(modelViewMatrix));
    `,
      )
    s.fragmentShader =
      vacuumSkin +
      v +
      shadowField +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 metre=plating.xy;
      float code=plating.z;
      vec2 f=max(fwidth(metre),vec2(.00001));
      float pixel=max(f.x,f.y);
      float detail=1.-smoothstep(.19,1.36,pixel);
      float fine=1.-smoothstep(.019,.217,pixel);
      vec3 basePaint=diffuseColor.rgb;
      float ceramic=smoothstep(.13,.496,sheetLight(basePaint));
      float ochre=smoothstep(.048,.36,basePaint.r-basePaint.b);
      float radiator=smoothstep(.011,.053,basePaint.b-basePaint.r)*(1.-ceramic);
      float coat=clamp(.049+.74*ceramic+.49*ochre-.19*radiator,0.,1.);
      Shield shell=thermalPanels(metre,code,coat,24.+17.*code);
      vec2 units=vec2(3.86,1.86);
      vec2 a=metre/units+vec2(code*6.78,.5);
      vec2 aa=f/units;
      vec2 d=abs(fract(a)-.5);
      vec2 joint=smoothstep(.478-.53*aa,.496+.51*aa,d);
      float cut=max(joint.x,joint.y)*detail;
      vec2 plate=(.5-d)*units;
      vec2 edge=(plate-vec2(.096,.085));
      float rivet=(1.-smoothstep(.021,.041+pixel*.64,length(edge)))*fine;
      vec3 grain=vec3(.226);
      vec2 ux=dFdx(metre)*.118,uy=dFdy(metre)*.118;
      if(detail>.001&&swSheets.y>.5)grain=textureGrad(swBelly,metre*.118+code,ux,uy).rgb;
      float fade=(sheetLight(grain)-.226)*detail;
      float intensity=mix(1.,.92+.21*code,.78);
      vec3 layer=basePaint*mix(vec3(1.),shell.finish,.829);
      float dirt=.71+.29*ceramic;
      layer*=clamp(1.+fade*dirt*1.73,.24,1.63);
      layer*=1.-.621*cut;
      layer+=vec3(.286,.305,.347)*(rivet*.74+shell.foil*.106);
      layer=mix(layer,layer*vec3(.731,.867,1.032),radiator*.59);
      float neck=1.-smoothstep(.121,.344,length(hullPoint.xz));
      float recess=1.-smoothstep(.113,.191,abs(hullPoint.y-.382));
      float bearing=neck*recess;
      vec3 skyNormal=normalize(castNormal);
      float moving=step(1.5,plating.w);
      float rackView=1.-smoothstep(1.16,4.4,pixel);
      float ambient=1.;
      if(rackView>.001)ambient=mix(1.,rackAmbient(hullPoint,skyNormal,moving),rackView);
      float shelter=(plating.w-2.*moving)*mix(.264,1.,ambient)*(1.-.57*bearing)*(1.-.49*shell.well);
      diffuseColor.rgb=max(vec3(.0013),layer*shelter*intensity);
      float arris=.023*rivet-.011*cut+.037*fade+shell.height;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       normal=hullGradient(normal,-vViewPosition,vec3(metre,0.),arris);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      float roughnessFactor=clamp(.379+shell.rough+.085*ceramic+.166*(1.-shelter)+.079*cut,.211,.801);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      float metalnessFactor=clamp(.64+.17*ochre-.322*ceramic+.146*shell.foil,.11,.89);
    `,
        )
        .replace(
          '#include <lights_fragment_begin>',
          T.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            `getDirectionalLightInfo( directionalLight, directLight );
       if(rackView>.01&&dot(directLight.color,directLight.color)>.56){
         directLight.color*=mix(1.,rackSun(hullPoint,skyNormal,normalize(toVessel*directLight.direction),moving),rackView);
       }`,
          ),
        )
        .replace(
          '#include <opaque_fragment>',
          `
       vec3 eyesight=normalize(vViewPosition);
       float bow=pow(clamp(1.-abs(dot(normal,eyesight)),0.,1.),4.);
       vec3 ray=inverseTransformDirection(reflect(-eyesight,normal),viewMatrix);
       float gate=smoothstep(-.26,.021,ray.y);
       vec3 sky=mix(vec3(.009,.021,.042),vec3(.182,.262,.391),gate);
       outgoingLight+=sky*(.117+.588*bow)*(1.-roughnessFactor)*shelter;
       outgoingLight+=basePaint*vec3(.063,.085,.113)*shelter;
       #include <opaque_fragment>
    `,
        )
  }
  return { metal, bearing: maps.swBearing.value }
}
