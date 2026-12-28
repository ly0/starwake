// The coaming, hub and inspection room share a sun and the station's
// own occlusion. The light falling from a work lamp also follows its
// physical housing. All surface dimensions below are local metres.
import * as T from 'three'
import { vacuumSkin } from './orbitfinish.js'
import { mechanismStock } from './surfacestock.js'
import { shadowData, directionalPass } from './sundial.js'
import { berthRelief } from './berthrelief.js'
import { sectorMask, maskPaint } from './dockstencil.js'

export function berthFinish(shell, scale, timer) {
  const enamel = new T.MeshStandardMaterial({ vertexColors: true })
  const stock = mechanismStock(enamel)
  const mask = sectorMask()
  enamel.addEventListener('dispose', () => mask.dispose())
  const fields = `
    varying vec3 yardPoint, yardNormal;
    varying vec3 localPoint, localNormal;
    varying vec2 sheet, rotor;
    varying vec3 localRay;
    varying vec4 work;
  `
  enamel.customProgramCacheKey = () => 'sw-mooring-1'
  enamel.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stock, {
      sectorMask: { value: mask },
      armScale: { value: scale },
      armTime: timer,
    })
    shader.vertexShader =
      fields +
      `
      attribute vec2 code;
      attribute vec4 fitting;
      uniform vec3 sourceLocal;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      mat3 rig=mat3(instanceMatrix);
      vec3 squares=vec3(dot(rig[0],rig[0]),dot(rig[1],rig[1]),dot(rig[2],rig[2]));
      yardPoint=(instanceMatrix*vec4(position,1.)).xyz;
      yardNormal=normalize(rig*(normal/squares));
      localPoint=position;
      localNormal=normal;
      vec3 axis=abs(normal);
      sheet=axis.z>max(axis.x,axis.y)?position.xy:(axis.x>axis.y?position.zy:position.xz);
      work=vec4(fitting.xyz,code.x);
      rotor=vec2(cos(fitting.w),sin(fitting.w));
      localRay=(sourceLocal*rig)/squares;
    `,
      )
    shader.fragmentShader =
      fields +
      vacuumSkin +
      maskPaint +
      berthRelief +
      `
      uniform float armScale,armTime;
      uniform sampler2D swScuff;
      uniform vec3 swWorn;
      // Lit faces of the window ledge and of the moored survey boat. The nearest
      // point of the line source sets direction, range and incidence.
      vec3 workLight(vec3 p,vec3 normal,vec3 origin,float lengthX,vec3 light){
        vec3 ray=origin-p;
        ray.x-=clamp(ray.x,-lengthX,lengthX);
        float d=dot(ray,ray)+31.;
        return light*(.12+.88*max(0.,dot(ray,normal)*inversesqrt(d)))/(1.+.0036*d);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 P=yardPoint*armScale;
        vec3 N=normalize(yardNormal);
        float seed=work.x;
        float panel=work.y;
        float bulb=1.-step(.5,abs(work.w-2.));
        float mark=(1.-step(.5,abs(work.w-3.)))*step(.8,localNormal.z);
        float danger=step(3.5,work.w);
        float collar=1.-step(-.5,panel);
        vec3 tool=localRelief(localPoint,localRay,rotor,panel);
        vec3 base=diffuseColor.rgb;
        float value=sheetLight(base);
        float porcelain=smoothstep(.224,.483,value);
        float activeFace=mix(smoothstep(-41.,-2.,localPoint.z),1.,collar);
        float exposed=.171+.829*activeFace;
        Shield oil=thermalPanels(sheet,seed,porcelain,58.+34.*porcelain);
        vec2 uv=sheet*.073+seed*vec2(11.48,3.76);
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        float footprint=max(length(dx),length(dy));
        vec2 coarser=uv*.137;
        vec3 rough=textureGrad(swScuff,uv,dx,dy).rgb;
        vec3 patina=textureGrad(swScuff,coarser,dx*.137,dy*.137).rgb;
        float closeUp=(1.-smoothstep(.13,.67,footprint))*swWorn.x;
        float grain=(sheetLight(rough)-.539)*closeUp;
        float streak=(sheetLight(patina)-.539)*swWorn.x;
        float chip=smoothstep(.033,.185,abs(grain));
        float smut=clamp(3.49*streak+1.996*grain,-.251,.196);
        vec3 paint=mix(base,vec3(value),.281);
        paint*=mix(vec3(.87,.90,.97),vec3(1.036,1.,.949),seed);
        paint*=mix(vec3(1.),oil.finish,.89-.229*porcelain);
        // A gap between replaceable plates, resolved over the local
        // pixel footprint. Leave the broad number panel uninterrupted.
        vec2 grid=sheet/vec2(39.64,16.72)+seed*8.27;
        vec2 px=max(fwidth(grid),vec2(.000001));
        vec2 cuts=smoothstep(.49-px*.51,.495+px*.61,abs(fract(grid)-.5))*
                  (1.-smoothstep(.049,.39,px));
        float parting=max(cuts.x,cuts.y)*(1.-.93*mark);
        float intact=clamp(1.+smut*1.6-.6*oil.well-.44*chip,0.,1.);
        vec2 ink=registration((localPoint.xy-vec2(-109.,72.))/vec2(153.,77.)+.5,work.z)*mark;
        paint=mix(paint,vec3(.019,.022,.028),ink.x*intact);
        paint=mix(paint,vec3(.41,.075,.027),ink.y*intact);
        float bar=(sheet.x+sheet.y*.72)*.078;
        float alias=max(.0001,fwidth(bar));
        float stripe=smoothstep(.189-.5*alias,.272+.5*alias,abs(fract(bar)-.5));
        stripe=mix(stripe,.51,smoothstep(.15,.67,alias));
        vec3 warning=mix(vec3(.028,.031,.033),vec3(.53,.263,.051),stripe);
        paint=mix(paint,warning,danger*intact);
        paint*=1.+smut*1.77;
        paint=mix(paint,vec3(.081,.087,.096),chip*.53);
        paint*=exposed*(1.-.49*parting);
        paint=mix(paint,vec3(.266,.283,.31),tool.y*clamp(.32+smut,.05,.87));
        paint*=tool.x;
        diffuseColor.rgb=mix(paint,base*.183,bulb);
        float relief=(oil.height*.82+.076*grain-.009*chip-.125*parting)*(1.-bulb);
      `,
        )
        .replace('#include <normal_fragment_maps>', 'normal=hullGradient(normal,-vViewPosition,P,relief);')
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float roughnessFactor=clamp(.438+.081*porcelain+.076*(1.-exposed)+.91*oil.rough+
                                    .59*smut-.15*chip+.107*parting-.208*tool.y,.239,.831);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        float metalnessFactor=clamp(.518-.248*porcelain+.081*oil.foil+.16*chip+.21*tool.y-.19*oil.well,.121,.78);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        vec3 lap=vec3(0.);
        vec3 n=normalize(localNormal);
        if (panel>4.5){
          lap=workLight(localPoint,n,vec3(11.,102.,6.),14.,vec3(1.53,.688,.253));
        }else if (abs(panel-1.)<.5){
          lap=workLight(localPoint,n,vec3(103.,91.,-8.),55.,vec3(5.79,2.86,1.15));
          lap+=workLight(localPoint,n,vec3(99.,35.,-13.),41.,vec3(.473,.895,1.57));
          lap+=workLight(localPoint,n,vec3(0.,-30.,-8.),184.,vec3(1.114,.896,.589));
        }else if(abs(panel-2.)<.5){
          vec3 at=vec3(sign(localPoint.x)*111.,0.,-11.);
          lap=workLight(localPoint,n,at,36.,vec3(2.25,.98,.287));
        }else if(abs(panel-3.)<.5||abs(panel)<.5){
          // The bearing turns below fixed floodlights. Rotate its
          // receiver position and normal back into the frame of the
          // rails before adding the light from the moving carriage.
          vec3 p=localPoint;
          if(panel<.5){
            mat2 turn=mat2(rotor.x,rotor.y,-rotor.y,rotor.x);
            p.xy=turn*p.xy-vec2(72.,0.);
            n.xy=turn*n.xy;
          }
          vec3 aft=vec3(-72.,0.,0.);
          vec3 amberLight=vec3(1.,.48,.165);
          vec3 blueLight=vec3(.376,.662,1.);
          lap=workLight(p,n,vec3(108.,0.,-1.),28.,vec3(1.19,.826,.441));
          lap+=workLight(p,n,aft+vec3(-73.,73.,5.),5.,amberLight*5.2);
          lap+=workLight(p,n,aft+vec3(73.,73.,4.),5.,blueLight*2.13);
          lap+=workLight(p,n,aft+vec3(-73.,-73.,2.),5.,blueLight*3.17);
          lap+=workLight(p,n,aft+vec3(73.,-73.,6.),5.,blueLight*2.91);
          float rail=155.*sin(.0314*armTime+6.28*seed);
          vec3 path=vec3(rail,98.,6.);
          float distanceY=path.y-p.y;
          float width=19.+max(0.,distanceY)*.49;
          float cone=(1.-smoothstep(.29,1.,abs(path.x-p.x)/width))*
                     smoothstep(-18.,13.,distanceY)*(1.-smoothstep(106.,175.,distanceY));
          lap+=workLight(p,n,path,12.,vec3(.574,.805,1.)*cone*7.14);
        }
        float louvres=uv.x*9.9;
        float bw=fwidth(louvres);
        float lens=mix(.51+.49*step(.205,fract(louvres)),.9,smoothstep(.09,.51,bw));
        totalEmissiveRadiance+=base*bulb*(1.78+.96*seed)*lens;
        totalEmissiveRadiance+=lap*(1.-bulb)*(paint+.037)*(.62+.38*tool.x);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.76)*exposed;
        float solar=max(0.,dot(N,sourceLocal))*(1.-yardShadow)*beam*localFraction;
        vec3 cool=vec3(.055,.09,.146)*(.58+.42*max(0.,-N.y));
        outgoingLight+=(cool*(paint+.019)+rim*(cool+starTint*solar*.78))*(1.-bulb);
        outgoingLight+=oil.foil*(.013+.072*rim)*mix(vec3(.76,.78,.91),starTint,solar);
        #include <opaque_fragment>
      `,
        )
    directionalPass(shader, shadowData(shell))
    shader.fragmentShader = shader.fragmentShader.replace(
      'float yardShadow=eclipseAt(normalize(yardNormal));',
      'float yardShadow=max(eclipseAt(normalize(yardNormal)),tool.z); yardAmbient*=tool.x;',
    )
    shader.vertexShader = shader.vertexShader.replace(
      'lightPos=sunProjection*position+.5;',
      'lightPos=sunProjection*yardPoint+.5;',
    )
  }
  return enamel
}
