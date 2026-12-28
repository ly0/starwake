// One deep casting at either end of the cross passage. The pressure
// shell is in metres, Z up in Blender. Rotation puts the painted face
// toward the approaching aircraft and preserves normal-map handedness.
import * as T from 'three'
import { ironBatch, ironStock, paintIron } from './ironstock.js'
import { surfacePrint } from './surfacestock.js'
import { shadePrint } from './yardshade.js'
import { yardLight } from './docklight.js'
import { portHaze } from './foundrypaint.js'

const casting = new URL('./media/forge.bin', import.meta.url)
export function furnacePose([x, y, z]) {
  const matrix = new T.Matrix4()
    .makeRotationY(x > 0 ? 0.572 : -2.185)
    .multiply(new T.Matrix4().makeRotationX(-Math.PI * 0.5))
    .multiply(new T.Matrix4().makeScale(0.955, 0.955, 0.955))
    .setPosition(x, y - 517, z)
  return { matrix, center: new T.Vector3(0, 0, 541) }
}

function anneal(shader, shared) {
  Object.assign(shader.uniforms, shared)
  paintIron(
    shader,
    `
    // Refractory rings radiate only while the line has power. The
    // inspection galleries keep their own white and blue task lamps.
    float hot=step(trim.b,.087)*step(.66,trim.r)*step(trim.g,.563)*step(radius,182.);
    float standby=mix(.39,.89,millLoad);
    vec3 source=mix(trim,vec3(1.,.26+.358*trim.g,.051),hot);
    totalEmissiveRadiance+=filament*source*mix(standby*(2.55-1.23*millSun),millFire*3.86,hot);
  `,
  )
  const data = 'varying vec3 rawIron; varying float opening;\n'
  shader.vertexShader =
    data +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n rawIron=position; opening=mix(milled.r,uv.x,step(.002,milled.w));',
    )
  shader.fragmentShader =
    data +
    `
    uniform sampler2D hullTile,oxidation;
    uniform float millLoad,millFire,millSun;
    uniform vec3 keyDir;
    uniform mat3 localNormal;
    ${yardLight}
    ${surfacePrint}
    ${shadePrint}
    uniform sampler2D swTower;
    uniform vec3 swLevels;
    uniform vec4 portRain;
  ` +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float radius=length(rawIron.xy);
      float throat=1.-smoothstep(51.,71.,radius-.688*(rawIron.z-800.));
      throat*=smoothstep(537.,702.,rawIron.z);
      vec3 scale=abs(yardNormal);
      // Sheet joints, service lines and mineral run-off in actual metres.
      vec2 sheet=(scale.y>.735?yardPoint.xz:vec2(scale.x>scale.z?yardPoint.z:yardPoint.x,yardPoint.y));
      vec3 plates=texture2D(hullTile,sheet/118.).rgb;
      vec3 fine=texture2D(hullTile,sheet/39.).rgb;
      vec3 worn=texture2D(oxidation,sheet/vec2(128.,312.)).rgb;
      float fade=clamp((1260.-yardPoint.y)/752.,.0,1.);
      float soot=smoothstep(968.,996.,rawIron.z)*(1.-smoothstep(164.,211.,radius));
      vec3 oxide=mix(vec3(.88,.72,.57),vec3(.97,1.,1.05),worn.g);
      diffuseColor.rgb*=mix(vec3(1.),oxide,.6*fade);
      float salt=clamp(.44*plates.b+.28*worn.r+.37*fine.b,.0,1.);
      float sheen=(.33+plates.r*.99)*(.441+fine.r*.796)*(.71+.44*salt);
      float streak=texture2D(oxidation,sheet/vec2(41.,182.)).r;
      float chalk=clamp(.6*streak+.57*worn.g-.102,.0,1.);
      diffuseColor.rgb*=sheen*(1.-soot*.57)*mix(vec3(1.16),vec3(.66,.51,.37),chalk);
      diffuseColor.rgb*=.27+.85*opening;
      float studio=clamp((rawIron.z-135.)/38.,0.,1.)*(1.-smoothstep(928.,983.,rawIron.z));
      float windows=smoothstep(.27,.57,plates.g-.10*plates.r)*studio*step(.09,abs(yardNormal.y-1.));
      float grit=smoothstep(.2,.81,streak+.15*plates.b);
      windows*=smoothstep(.25,.66,worn.g+.23*fine.b)*step(.28,opening);
      diffuseColor.rgb*=1.+.15*fade;
      float side=1.-smoothstep(.33,.91,abs(yardNormal.y));
      float exterior=(1.-filament)*(1.-throat);
      float radial=atan(rawIron.y,rawIron.x+.00001)/6.2831853;
      vec2 arc=vec2(radial*14.,rawIron.z/117.);
      vec2 horizontal=rawIron.xy/107.;
      vec3 jacket=marinePaint(arc*4.);
      vec3 plate=marinePaint(horizontal*4.);
      float pits=mix(sheetLight(plate),sheetLight(jacket),side)-.568;
      vec3 channel=serviceBay(arc*2.);
      vec3 conduit=mix(vec3(.431),texture2D(swTower,arc).rgb,swLevels.x);
      float bulk=smoothstep(211.,344.,rawIron.z)*(1.-smoothstep(648.,754.,rawIron.z));
      float flange=1.-smoothstep(.251,.423,abs(fract(radial*11.)-.5));
      float wellside=side*exterior*bulk*(1.-worked*.84)*flange;
      float pipeRun=side*exterior*smoothstep(.23,.68,worn.g)*(1.-wellside)*(1.-worked*.53);
      float openBay=sheetLight(channel)-.25;
      float steelDoor=sheetLight(conduit)-.431;
      float rain=clamp(max(portRain.x,portRain.z),0.,1.);
      float hotDeck=clamp(.64*millFire+soot,.0,.94);
      float film=rain*(1.-hotDeck)*(.32+.68*max(0.,yardNormal.y));
      float gleam=clamp(1.+2.89*pits+2.54*openBay*pipeRun,.163,1.72);
      vec3 glass=(.032+diffuseColor.rgb*.665)*pow(max(vec3(.017),1.881*conduit),vec3(1.814));
      vec3 hull=mix(diffuseColor.rgb*gleam,glass,wellside*.896);
      hull*=mix(vec3(.759,.764,.791),vec3(1.17,.98,.866),smoothstep(.023,.164,alloy.r));
      hull*=1.-.34*film;
      diffuseColor.rgb=mix(diffuseColor.rgb,hull,exterior);
      float relief=(.166*pits+.46*pipeRun*openBay+.59*wellside*steelDoor)*exterior;
    `,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `
      normal=sheetRelief(normal,-vViewPosition,relief);
      roughnessFactor=clamp(roughnessFactor+exterior*(.071-.52*pits-.241*wellside-.266*film),.143,.858);
      #include <lights_physical_fragment>
        `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 eye=normalize(vViewPosition);
      vec3 armour=diffuseColor.rgb;
      float fresnel=pow(1.-max(dot(normal,eye),0.),3.);
      float skylight=.27+.73*clamp(.5+.5*worldN.y,.0,1.);
      float altitude=smoothstep(398.,563.,yardPoint.y);
      vec3 sky=mix(vec3(.044,.071,.119),vec3(.43,.645,.861),millSun);
      vec3 fill=sky*(armour*.45+.009+.057*fresnel)*skylight;
      fill*=mix(.43,1.,altitude)*(1.-.87*throat);
      vec3 facing=localNormal*worldN;
      vec3 pool=yardIrradiance(yardPoint+facing*31.);
      fill+=pool*(armour+.036+.073*fresnel)*(.35+1.-millSun);
      float well=1.-smoothstep(-6.,66.,radius-.64*(rawIron.z-733.));
      float basin=smoothstep(517.,713.,rawIron.z);
      float backlight=millFire*basin*max(well,throat)*(1.-filament);
      vec3 light=vec3(1.,.223,.044);
      vec3 reflection=light*backlight*(armour+.083)*(.61+1.76*(1.-roughnessFactor));
      float returnPipe=exp(-abs(rawIron.z-731.)*.035)*smoothstep(206.,238.,radius);
      reflection+=vec3(1.,.531,.23)*returnPipe*(armour+.04)*standby*1.13;
      float portOpen=portVisibility(yardPoint,normalize(yardNormal));
      vec3 skyRay=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec3 ambient=mix(vec3(.061,.111,.143),vec3(.423,.611,.758),smoothstep(-.32,.08,skyRay.y));
      ambient*=(.031+.247*fresnel)*(.93-roughnessFactor)*exterior*(.08+.86*millSun);
      outgoingLight=mix(outgoingLight,outgoingLight*(.379+.621*portOpen),exterior);
      outgoingLight+=(fill+reflection+ambient*portOpen)*opening;
      vec3 led=mix(vec3(.31,.67,1.),vec3(.985,.571,.21),grit);
      outgoingLight+=led*windows*(.10+millLoad*.646)*(1.-.52*millSun);
      float grille=smoothstep(.063,.228,armour.r)*step(armour.g*2.4,armour.r)*step(armour.b*3.,armour.r);
      outgoingLight+=grille*vec3(.687,.17,.044)*millFire*step(.0,rawIron.z-176.)*(1.-worked);
      #include <opaque_fragment>
    `,
      )
      .replace('#include <fog_fragment>', portHaze.replace('millPoint', 'yardPoint'))
}

export function reductionPlant(work, shared) {
  let furnace,
    closed = false
  const { root, ovens, bays } = work
  if (!ovens.length) return
  const ready = ironStock(casting).then(
    (stock) => {
      if (closed) {
        stock.material.dispose()
        return false
      }
      const mat = stock.material
      mat.customProgramCacheKey = () => 'reduction-02'
      mat.onBeforeCompile = (s) => anneal(s, shared)
      furnace = ironBatch(
        stock,
        ovens.map((o) => furnacePose(o.center)),
        'Terminal / Refractory',
      )
      for (const obj of furnace.branch.children) obj.castShadow = obj.receiveShadow = true
      root.add(furnace.branch)
      // Only hide the fallback after all three texture maps and meshes
      // have decoded. The coarse terrain shadow keeps the original hull.
      for (const o of ovens) bays.replaced.add(o.bay)
      return true
    },
    () => false,
  )
  // A late asset may finish on approach. Never hold an entire descent
  // at the loading screen if the detailed model cannot be fetched.
  const warm = Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 930, false))])
  return {
    warm,
    ready,
    dispose() {
      closed = true
      furnace?.release()
    },
  }
}
