import * as T from 'three'
import { finishMap, plateShader } from './finishgrain.js'
import { workshopLight, shopPrint } from './shoplight.js'
import { surfaceStock, surfacePrint } from './surfacestock.js'

// Dimensions are local metres, before the district is placed on the
// moving planet. The worker and its hoses keep the same surface patterns
// even while pumping. The scanner and the light circuits are separate.
export function rolledParts(g) {
  const type = g.type === 'CylinderGeometry' ? 1 : g.type === 'SphereGeometry' ? 2 : 0
  g.setAttribute(
    'blank',
    new T.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count).fill(type), 1),
  )
  return g
}

export function worksFinish(sky, lights, fire, feed = {}) {
  const steel = new T.MeshStandardMaterial({ roughness: 0.56, metalness: 0.36 })
  const maps = surfaceStock(steel)
  Object.assign(feed, {
    ...maps,
    ...workshopLight(steel, lights, fire),
    stackRain: sky?.storm || { value: new T.Vector4() },
    stackSun: sky?.daylight || { value: new T.Vector3(0.62, 0.74, 0.24).normalize() },
  })
  const local = `
    varying vec3 unitPoint;
    varying vec4 siteFace;
    varying vec4 scribe;
    varying vec3 joinery;
    varying vec3 shopNormal;
  `
  steel.name = 'Mill / wet steel and concrete'
  steel.customProgramCacheKey = () => 'sw-machinery-2'
  const scratches = finishMap(steel)
  steel.onBeforeCompile = (s) => {
    s.uniforms.swFinishMap = scratches
    Object.assign(s.uniforms, feed)
    s.vertexShader =
      local +
      'attribute float blank;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    vec3 axes=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec3 base=instanceMatrix[3].xyz;
    unitPoint=(instanceMatrix*vec4(position,1.)).xyz;
    shopNormal=normalize(mat3(instanceMatrix)*(normal/(axes*axes)));
    vec3 N=abs(normal);
    vec2 extent=N.y>.5?axes.xz:N.x>N.z?axes.zy:axes.xy;
    vec2 coord=N.y>.5?position.xz:N.x>N.z?position.zy:position.xy;
    float tube=blank>.5?1.:0.;
    if(tube>.5){
       float r=axes.x;
       if(N.y>.85&&blank<1.5){
         extent=2.*axes.xz;
         coord=.5*position.xz;
       }else{
         extent=vec2(6.2831853*r,axes.y);
         coord=uv-.5;
       }
    }
    float stamp=fract(dot(base,vec3(.211,.071,.343))+.932*axes.z);
    vec2 m=coord*extent;
    siteFace=vec4(m,extent);
    scribe=vec4(coord+.5,tube,stamp);
    joinery=vec3(min(extent.x,extent.y),N.y,base.y);
    `,
      )
    s.fragmentShader =
      plateShader +
      local +
      surfacePrint +
      shopPrint +
      `
      uniform vec4 stackRain;
      uniform vec3 stackSun;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 primer=diffuseColor.rgb;
      float curved=scribe.z;
      float roll=scribe.w;
      float span=joinery.x;
      vec2 loc=siteFace.xy;
      vec2 face=siteFace.zw;
      float complexity=smoothstep(.31,1.27,span);
      vec2 clearance=face*.5-abs(loc);
      float gap=min(mix(clearance.x,999.,curved),clearance.y);
      float pixel=max(.00003,max(length(dFdx(loc)),length(dFdy(loc))));
      float visible=1.-smoothstep(.032,.285,pixel);
      float sharp=1.-smoothstep(.011,.087,pixel);
      float rim=1.-smoothstep(.002, min(.044,.141*span)+pixel*.71,gap);
      float horizontal=step(.85,joinery.y);
      float pavement=(1.-curved)*smoothstep(2.1,5.,span)*(1.-smoothstep(.12,.63,joinery.z));
      float sill=(1.-curved)*smoothstep(.52,.82,span)*(1.-smoothstep(.55,1.13,joinery.z));
      float masonry=max(pavement,sill);
      float windowGlass=step(.076,primer.b)*step(primer.r,.016)*step(.043,primer.g);

      vec2 tc=loc/vec2(5.56,5.56)+vec2(roll,roll*.37);
      if(curved>.5)tc.x=scribe.x*max(1.,floor(face.x/5.4+.5));
      vec3 panel=marinePaint(tc);
      vec3 mortar=formwork(loc*.162+vec2(roll,.43*roll));
      vec3 grime=formwork(loc*vec2(.062,.18)+roll*1.7);
      vec2 bayUV=scribe.xy;
      bayUV.x=mix(bayUV.x,1.-bayUV.x,step(.48,roll));
      vec3 bay=serviceBay(bayUV);
      float heat=smoothstep(9.,17.,unitPoint.y)*curved;
      float sillEdge=1.-smoothstep(0.,.39,unitPoint.y);
      float upper=smoothstep(3.1,6.2,span);
      float mainWall=upper*(1.-curved)*(1.-horizontal);
      float dark=1.-smoothstep(.095,.32,max(primer.r,max(primer.g,primer.b)));
      float aspect=span/max(.01,max(face.x,face.y));
      float access=complexity*max(mainWall,(1.-curved)*dark*.92)*(1.-horizontal*.74)*(1.-windowGlass)*smoothstep(.21,.62,aspect);
      float steelRelief=sheetLight(panel)-.568;
      float stoneRelief=sheetLight(mortar)-.54;
      float grain=clamp((sheetLight(grime)-.54)*3.,-.37,.37);
      float depth=sheetLight(bay)-.25;
      float seam=1.-smoothstep(.042,.163,sheetLight(bay));
      float pitted=max(0.,-stoneRelief*2.);
      float rough=clamp(.41+.21*roll-.64*steelRelief-.67*depth*access+.42*pitted,.13,.88);
      float chip=smoothstep(.031,.163,steelRelief+.054*grain+.093*rim);
      float ironEdge=clamp(.86*chip+.54*rim*sharp,0.,1.);
      float stains=clamp(.38+grain+.45*max(.0,-depth)*access+.14*sillEdge,.0,1.);
      float oxide=smoothstep(.027,.103,panel.r-panel.b+.05*stains);
      float luma=sheetLight(primer);
      vec3 body=mix(primer,luma*vec3(.91,.978,1.05),.27);
      vec3 lacquer=body*mix(.9,1.22,roll)+vec3(.009,.012,.014);
      lacquer=mix(lacquer,vec3(.41,.399,.345),ironEdge*.75);
      lacquer*=max(vec3(.11),1.+(panel-.568)*vec3(2.65,2.57,2.47)+.51*grain);
      vec3 equipment=vec3(.39,.418,.427)*pow(bay,vec3(.85));
      vec3 service=mix(lacquer*max(.11,1.+4.55*depth),equipment,.44+.32*seam);
      vec3 masonryTint=pow(mortar,vec3(1.93))*vec3(.61,.61,.59)*(.88+.38*grain);
      vec3 finish=mix(lacquer,service,access);
      finish=mix(finish,masonryTint,masonry);
      finish=mix(finish,finish*vec3(.72,.45,.24),oxide*.68);
      finish*=1.-.37*seam*access;
      finish*=1.-.17*stains;
      finish*=mix(1.,.68-.11*stains,heat);
      float paneIndex=loc.x/max(1.,face.x/max(1.,floor(face.x/1.49+.5)));
      float windowStep=fract(paneIndex);
      float glassPane=step(.06,windowStep)*step(windowStep,.94)*smoothstep(.003,.19,clearance.y);
      float shade=smoothstep(-.18,.47,scribe.y-.46);
      float staffed=smoothstep(.45,.59,fract(13.47*floor(paneIndex)+roll));
      float blinds=.74+.21*sin(53.*loc.y)*visible;
      vec3 cutLight=vec3(.117,.078,.042)*staffed+vec3(.014,.038,.057);
      cutLight*=windowGlass*glassPane*blinds*shopLights*max(.15,shade);
      vec3 glassTint=mix(vec3(.011,.024,.027),vec3(.026,.058,.083),shade)*(.36+.64*glassPane);
      finish=mix(finish,glassTint,windowGlass);
      vec3 faceN=inverseTransformDirection(normalize(vNormal),viewMatrix);
      float wet=clamp(max(stackRain.x,stackRain.z),0.,1.)*(.31+.69*max(.0,faceN.y));
      float stain=smoothstep(-.16,.03,grain);
      float film=wet*(.31+.65*stain);
      diffuseColor.rgb=mix(body,finish,.78+visible*.22)*(1.-(.26+.17*masonry)*film);
      float polished=mix(.216+.58*ironEdge,0.,masonry);
      polished=mix(polished,.17,windowGlass);
      float profile=mix(.044*steelRelief,.12*depth,access);
      profile=mix(profile,.05*stoneRelief,masonry);
      profile*=1.-.974*windowGlass;
      profile-=.022*rim*sharp;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(rough,.88,masonry);
      roughnessFactor=mix(roughnessFactor,.237,windowGlass);
      roughnessFactor=mix(roughnessFactor,.146,film);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=polished;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=sheetRelief(normal,-vViewPosition,profile*visible);
      weatherPlate(loc+vec2(4.21,7.44)*roll,1.33,masonry,film,(1.-windowGlass)*visible,
                   -vViewPosition,normal,diffuseColor.rgb,roughnessFactor,metalnessFactor);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 exposed=inverseTransformDirection(normal,viewMatrix);
      vec3 reflection=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float lit=smoothstep(-.19,.37,stackSun.y);
      float outer=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
      vec3 baySky=mix(vec3(.037,.093,.129),vec3(.42,.57,.69),smoothstep(-.18,.09,reflection.y));
      baySky=mix(baySky,vec3(.159,.327,.479),smoothstep(.09,.67,reflection.y));
      float spark=pow(max(.0,dot(reflection,stackSun)),72.)*(1.-.94*stackRain.y);
      vec3 reflected=baySky+spark*vec3(.96,.8,.59)*.45;
      reflected*=.07+.93*lit;
      vec3 reflectance=grazingLight(diffuseColor.rgb,metalnessFactor,roughnessFactor,
                                    dot(normalize(vViewPosition),normal));
      reflectance+=(.14+.86*outer)*(.079*film+.78*windowGlass*glassPane);
      outgoingLight+=reflected*reflectance*(.79-.26*roughnessFactor);
      outgoingLight+=diffuseColor.rgb*lit*vec3(.034,.054,.076)*max(0.,-exposed.y);
      outgoingLight*=1.-.18*seam*access-.19*sillEdge*(1.-horizontal);
      vec3 overcast=vec3(.061,.098,.133)*(.41+.59*lit)*clamp(max(stackRain.y,wet),0.,1.);
      outgoingLight+=(diffuseColor.rgb+.09)*overcast*(1.+.35*exposed.y);
      outgoingLight=shopLight(unitPoint,shopNormal,diffuseColor.rgb,outgoingLight)+cutLight;
      #include <opaque_fragment>
      `,
        )
  }
  return steel
}
