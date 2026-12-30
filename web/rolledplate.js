import * as T from 'three'
import { task, texture, cabin, street, lanes, label, ensureStock } from './casttextures.js'
export { plateStock } from './casttextures.js'
import { stone } from './geology.js'
import { lampBanks } from './lampbanks.js'
import { stationStock, prepareOrbital } from './surfacestock.js'
import { claddingTools, stationLayer, reflectance } from './stationfinish.js'
import { plateStream } from './castings.js'
import { objectScale } from './proportions.js'
import { stationDesignCount } from './harbours.js'

// Each elevation uses one continuous metre scale. Old UV islands identify
// the faces that the architect marked as inhabited. The unused interval
// on the negative U axis keeps metal cladding separate under repetition.
export function wallCoordinates(geometry, scale) {
  const { uv, position } = geometry.attributes
  const up = new Int8Array(position.count * 2)
  const length = (i, j) =>
    Math.hypot(
      position.getX(i) - position.getX(j),
      position.getY(i) - position.getY(j),
      position.getZ(i) - position.getZ(j),
    )
  for (let i = 0; i < position.count; i += 4) {
    const inhabited = uv.getY(i) < 0.49
    // Whole repeats preserve phase at 256 m and 512 m, while addressing
    // different precincts within the 8.192 km sheet on neighbouring faces.
    const district = Math.imul(i / 4 + 1, 0x9e3779b1) >>> 24
    const tile = 1 + (district & 15)
    const v = (district >> 4) + ((Math.imul(i + 1, 16749103) >>> 0) % 128) / 128
    const width = ((length(i, i + 1) + length(i + 3, i + 2)) * 0.5 * scale) / 512
    const height = ((length(i, i + 3) + length(i + 1, i + 2)) * 0.5 * scale) / 512
    // Repetition preserves the texture phase after a whole-tile shift.
    // Keep the entire face on one side of the shader's glass boundary,
    // including armour panels wider than 32 repeated tiles (16.384 km).
    const anchor = uv.getX(i) + (inhabited ? tile : -Math.ceil(width + uv.getX(i)) - tile)
    // Round the endpoint of larger magnitude first. The small endpoint
    // can absorb its rounding error at much finer Float32 resolution.
    const u = inhabited ? Math.fround(anchor + width) - width : Math.fround(anchor)
    const top = Math.fround(v + height)
    uv.setXY(i, u, top-height)
    uv.setXY(i + 1, u + width, top-height)
    uv.setXY(i + 2, u + width, top)
    uv.setXY(i + 3, u, top)
    // Take the steeper normalised edge as the local up direction. The
    // other edge runs along the deck, even across a mirrored UV island.
    const x = (position.getY(i + 1) - position.getY(i)) / Math.max(0.000001, width)
    const y = (position.getY(i + 3) - position.getY(i)) / Math.max(0.000001, height)
    const turn = Math.abs(x) > Math.abs(y)
    const direction = (turn ? x : y) < 0 ? -1 : 1
    for (let j = 0; j < 4; j++) up[2 * (i + j) + (turn ? 0 : 1)] = direction
  }
  geometry.setAttribute('swAxis', new T.BufferAttribute(up, 2))
}
let precinct, blocks
export function foundry(group, mesh, key, inlay, signs) {
  if (typeof document === 'undefined' || !key) return
  if (key==='port2')mesh.material.defines.SW_BEDROCK=1
  ensureStock()
  const scale = objectScale({ kind: key.startsWith('port') ? 'station' : 'gate' }, Number(key.slice(4)))
  if (inlay) lampBanks(inlay, signs, scale, key.startsWith('port'))
  if (!blocks) {
    blocks = new Promise((resolve) => {
      precinct = new T.TextureLoader().load(
        new URL('./media/yards/precincts.png', import.meta.url).href,
        () => resolve(true),
        undefined,
        () => resolve(false),
      )
      precinct.wrapS = precinct.wrapT = T.RepeatWrapping
      precinct.anisotropy = 4
      precinct.name = 'Industrial decks and service corridors, 8 m'
    })
  }
  applyFixture(group, mesh, key, scale)
}
function applyFixture(group, mesh, key, scale) {
  wallCoordinates(mesh.geometry, scale)
  const mat = mesh.material
  mat.emissiveMap = cabin
  mat.normalMap = texture
  mat.roughnessMap = label
  const port = key.startsWith('port')
  mat.customProgramCacheKey = () => 'SWRigid9'
  mat.userData.armWindows = { value: 0 }
  const state = {
    insulation: stationStock(mat, port),
    pier: { value: port ? (Number(key.slice(4)) + 0.5) / 29 : 1 },
    plate: { value: 0 },
    baked: { value: 0 },
    district: { value: 0 },
    trim: { value: 0 },
    blocks: { value: 0 },
  }
  const rays = plateStream(group, mesh, key, stationDesignCount).then((ok) => {
    state.baked.value = Number(ok)
    return ok
  })
  const metal = task.then((ok) => {
    state.plate.value = Number(ok)
    return ok
  })
  const lamps = street.then((ok) => {
    state.district.value = Number(ok)
    return ok
  })
  const trim = lanes.then((ok) => {
    state.trim.value = Number(ok)
    return ok
  })
  const streets = blocks.then((ok) => {
    state.blocks.value = Number(ok)
    return ok
  })
  group.userData.detail = Promise.all([rays, metal, lamps, trim, streets]).then((values) => values.every(Boolean))
  params.set(mat, state)
}
// A successful load can make a plate available well before its first
// visible draw. Let the current renderer stagger the GPU uploads.
export function preparePlates(queue) {
  prepareOrbital(queue)
  if (!task) return
  task.then((ok) => ok && queue(texture))
  street.then((ok) => ok && queue(cabin))
  lanes.then((ok) => ok && queue(label))
  blocks?.then((ok) => ok && queue(precinct))
}
const params = new WeakMap()
const surface = `
varying vec2 leafUV,leafSpan;
varying vec4 leafShade;
varying float facingGlass, coating, panelId;
varying vec2 swCourse;
#ifdef SW_BEDROCK
  uniform highp sampler3D igneous;
#endif
varying vec4 easedEdges;
`
const vertex = `
  coating=swCoat.x;
  swCourse=swCoat.yz*vec2(1./65535.,1./57600.);
  facingGlass=step(0.,uv.x);
  int tip=gl_VertexID&3;
  uint part=uint(gl_VertexID)>>2u;
  panelId=float((part*2654435769u)>>12u)/1048576.;
  leafUV=vec2(tip==1||tip==2?1.:0.,tip>1?1.:0.);
  leafSpan=exp2(vec2(mod(swPress.y,256.),swPress.z)/16.-4.);
  leafShade.zw=swAxis;
  leafShade.xy=vec2(floor(swPress.x/256.),mod(swPress.x,256.))/255.;
  vec4 codes=mod(floor(floor(swPress.y/256.)/vec4(1.,4.,16.,64.)),4.);
  easedEdges=mix(vec4(0.),vec4(-.48),step(.5,codes))
    +1.01*step(1.5,codes)+.41*step(2.5,codes);
  // Stations use the high codes of the rolled-plate stream for the
  // caps of the mooring arms. Keep a single plate, wear pattern and
  // material seed across the three quads. The baked light stays put.
  if(swCoat.x>=256.){
    coating=0.;
    leafUV=swCourse;
    leafSpan=exp2(vec2(floor(swCoat.x/256.),mod(swCoat.x,256.))/16.-1.);
    leafShade.zw=vec2(0.,1.);
    panelId=fract(.0371*position.z+.0793*leafSpan.x+.0629*leafSpan.y);
    vec2 chart=leafUV*leafSpan/512.+vec2(7.269,11.452)*panelId;
    vNormalMapUv=chart;
    vEmissiveMapUv=chart;
    vRoughnessMapUv=chart;
    easedEdges=vec4(0.);
  }
`
const fragment = `
  // Width in actual metres. The silhouette, docking limits and sensor
  // points remain the vertices of the mechanical drawing.
  float formed=step(.5,coating);
  float shadowWell=step(3.5,coating)*(1.-step(4.5,coating));
  float conservatory=step(5.5,coating);
  vec2 course=swCourse*vec2(31.,18.);
  vec2 spanPx=max(fwidth(course),vec2(.00006));
  float row=floor(course.y);
  float shift=fract(.47*row+.175);
  float stepX=mix(.53,1.36,fract(row*.732051));
  vec2 tileP=vec2(course.x*stepX+shift,course.y);
  vec2 tile=floor(tileP);
  vec2 here=fract(tileP);
  vec2 grid=min(here,1.-here);
  vec3 seq=fract(tile.xyx*vec3(.1367,.7615,.4793));
  seq+=dot(seq,seq.yzx+18.133);
  vec2 tone=fract((seq.xx+seq.yz)*seq.zy);
  vec2 texel=spanPx*vec2(stepX,1.);
  float fillet=max(.0,.136-grid.y-grid.x)*step(.57,tone.y);
  vec2 border=grid-fillet*.69;
  vec2 trough=(1.-smoothstep(vec2(.0),vec2(.016)+.67*texel,border))
             *.016/(.016+.35*texel);
  float seamVal=max(trough.x,trough.y);
  float resolve=1.-smoothstep(.23,.51,max(spanPx.x,spanPx.y));
  // The paint breaks only at dressed plate boundaries. Leave an
  // equatorial channel for the warm windows and the recessed lift rails.
  float cutLine=abs(here.y-.24);
  float rail=(1.-smoothstep(.027,.048+texel.y,cutLine))*.05/(.05+texel.y);
  float service=rail*step(.50,tone.x)*smoothstep(.048,.12,grid.x);
  float rimMark=1.-smoothstep(.003,.017+texel.y,abs(grid.y-.082));
  rimMark*=step(.38,tone.y)*.018/(.018+texel.y);
  float notch=1.-smoothstep(.068,.096+texel.y,abs(here.y-.78));
  notch*=step(.82,tone.y)*step(.42,tone.x)*smoothstep(.159,.26,grid.x);
  vec2 detailUV=swCourse*vec2(5.,3.);
  vec4 wells=texture2D(precinctAtlas,detailUV);
  float slit=clamp(notch+service,0.,1.)*resolve*formed;
  float join=clamp(seamVal+.29*rimMark,0.,1.)*resolve*formed;
  float porcelain=formed*(1.-step(1.5,coating));
  float gilding=step(1.5,coating)*(1.-step(2.5,coating));
  vec3 cleanPaint=diffuseColor.rgb;
  float rib=min(leafSpan.x,leafSpan.y);
  float width=min(.81,.066*rib+.07);
  vec4 dist=vec4(leafUV.y,1.-leafUV.x,1.-leafUV.y,leafUV.x)*leafSpan.yxyx;
  vec4 fp=max(vec4(.001),fwidth(dist));
  vec4 weight=width/(width+.38*fp);
  vec4 slope=easedEdges*weight*(1.-smoothstep(vec4(0.),vec4(width*1.64)+fp*.55,dist));
  vec2 chamfer=vec2(slope.y-slope.w,slope.z-slope.x);
  float polish=length(chamfer)*pressedSurface;
  float shelter=mix(1.,.31+.69*sqrt(max(0.,dot(leafShade.xy,vec2(.65,.35)))),pressedSurface);
  vec4 plateInfo=texture2D(normalMap,vNormalMapUv*2.);
  vec4 stripe=texture2D(roughnessMap,vRoughnessMapUv*2.);
  vec4 cabins=texture2D(emissiveMap,vEmissiveMapUv);
  vec2 blockUV=vNormalMapUv*(1./16.);
  vec4 block=texture2D(precinctAtlas,blockUV);
  vec2 pixel=fwidth(blockUV);
  float coverage=(1.-.93*formed)*pressedBlocks*pressedSurface*smoothstep(24.,108.,rib)
        *(1.-smoothstep(.009,.066,length(pixel)));
  // Use the same mip footprint for the height gradient. At distance it
  // integrates to a flat surface, with no unresolved one-texel highlights.
  vec2 pitch=max(vec2(1./1024.),pixel*.64);
  vec2 roof=vec2(texture2D(precinctAtlas,blockUV+vec2(pitch.x,0.)).a,
                 texture2D(precinctAtlas,blockUV+vec2(0.,pitch.y)).a);
  vec2 bevel=(block.a-roof)*coverage*2.4/(1024.*pitch);
  float deck=facingGlass*pressedDistrict;
  float glass=cabins.b*deck;
  float exposed=plateInfo.b*pressedAtlas;
  diffuseColor.rgb*=.835+.27*polish+.096*exposed;
  float ground=(1.-.84*deck)*pressedTrim*(1.-.97*formed);
  float damage=mix(1.,stripe.a,ground);
  shelter*=damage;
  diffuseColor.rgb*=mix(1.,plateInfo.a*1.36,pressedAtlas*(1.-deck*.57));
  diffuseColor.rgb*=mix(1.,cabins.a*1.1,deck);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.266,.054),stripe.r*ground*.91);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.87,.92),stripe.g*ground*.81);
  diffuseColor.rgb*=damage*mix(1.,1.72*block.r,coverage);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.046,.071),glass*.84);
  // Ceramic and gold leaf retain their long reflections. Keep the
  // neighbouring access panels, roof plant and work lights in the joints.
  float toneShift=(tone.x-.6)*.151*resolve;
  vec3 panel=cleanPaint*(.799+toneShift+.129*wells.r+.04*polish);
  panel*=mix(.76,.984,1.-gilding);
  diffuseColor.rgb=mix(diffuseColor.rgb,panel,formed*.91);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.023,.043,.059)*(wells.r+.48),slit);
  diffuseColor.rgb*=1.-.81*join;
  diffuseColor.rgb=mix(diffuseColor.rgb,cleanPaint*.51,shadowWell);
  vec2 glazingCoord=swCourse*vec2(58.,42.);
  vec2 divider=abs(fract(glazingCoord)-.5);
  vec2 glazingFoot=max(fwidth(glazingCoord),vec2(.0001));
  vec2 mullion=(1.-smoothstep(vec2(.0),vec2(.02)+glazingFoot*.59,divider))
             *.02/(.02+glazingFoot*.21);
  float transom=max(mullion.x,mullion.y)*conservatory;
  vec3 innerGlass=cleanPaint*(.61+.42*wells.r+.081*resolve*(tone.x-.5));
  diffuseColor.rgb=mix(diffuseColor.rgb,innerGlass,conservatory);
  diffuseColor.rgb*=1.-.81*transom;
  float windowDuct=step(.79,tone.x)*smoothstep(.09,.32,grid.x);
  diffuseColor.rgb+=vec3(.085,.046,.011)*formed*rimMark*windowDuct;
#ifdef SW_BEDROCK
  float rock = step(4.5,coating);
  vec3 strataPos=yardPoint*.0021;
  strataPos.z = (strataPos.z+.38*strataPos.x-.24*strataPos.y)*1.73;
  vec3 coarse=texture(igneous,strataPos*.216).rgb-.5;
  vec3 broken=strataPos+.155*coarse;
  vec3 bed=texture(igneous,broken*.527).rgb-.5;
  vec3 rubble=texture(igneous,broken*1.52).rgb-.5;
  vec3 sand=texture(igneous,broken*4.21).rgb-.5;
  vec3 grain=texture(igneous,broken*12.47).rgb-.5;
  float cut=abs(coarse.x+.31*bed.x+.091*rubble.b+.043*grain.y);
  float split=1.-smoothstep(.006,.063,cut);
  float vein=split*smoothstep(.08,.41,coarse.b+.59*bed.r+.21*grain.g);
  float scree=.54*bed.y+.39*rubble.b+.32*sand.g+.38*grain.y+.38*coarse.x;
  float bedHeight=scree-.28*split+.116*vein;
  vec3 rockDust=cleanPaint*max(.055,.75+scree*1.47-split*.51);
  rockDust+=vec3(.19,.083,.022)*vein;
  diffuseColor.rgb=mix(diffuseColor.rgb,rockDust,rock);
#endif
`
export function press(shader, material) {
  const state = params.get(material)
  if (!state) return
  if(material.defines.SW_BEDROCK)shader.uniforms.igneous={value:stone}
  Object.assign(shader.uniforms, state.insulation)
  shader.uniforms.swPier = state.pier
  shader.uniforms.armWindows = material.userData.armWindows
  shader.uniforms.pressedSurface = state.baked
  shader.uniforms.pressedAtlas = state.plate
  shader.uniforms.pressedDistrict = state.district
  shader.uniforms.pressedTrim = state.trim
  shader.uniforms.pressedBlocks = state.blocks
  shader.uniforms.precinctAtlas = { value: precinct }
  shader.vertexShader =
    surface +
    'attribute vec2 swAxis; attribute vec3 swPress; attribute vec3 swCoat; uniform float armWindows;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      vertex + `
      #include <project_vertex>
      if (armWindows>.5 && swAxis.x>1.5) gl_Position=vec4(2.,2.,2.,1.);
      `,
    )
  shader.fragmentShader =
    claddingTools + surface +
    'uniform float pressedSurface,pressedAtlas,pressedDistrict,pressedTrim,pressedBlocks;\n' +
    'uniform sampler2D precinctAtlas;\n' +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        fragment + stationLayer +
          `
   // Resolve bare alloy, paint and ceramic separately. Keep the wear
   // tied to the original normal and coating atlases as a ship rotates.
   float shellSkin=clamp((1.-glass)*(1.-conservatory)*(1.-.89*inWell),0.,1.);
   float scuff=smoothstep(.025,.23,panelGrain+.48*depthGrain+.061*exposed);
   float brokenPaint=clamp(.68*polish+.47*exposed+.37*scuff*serviceWeight,0.,1.)*shellSkin;
   float ferrule=clamp(.73*blanket.foil*serviceWeight+brokenPaint+.85*gilding,0.,1.);
   float oxide=clamp((1.-damage)+rust*.27+blanket.well*.31*serviceWeight,0.,1.);
   vec3 alloy=mix(vec3(.398,.434,.451),vec3(.73,.476,.139),gilding);
   diffuseColor.rgb=mix(diffuseColor.rgb,alloy*(.88+.24*panelGrain),.34*brokenPaint*(1.-oxide));
   float roughnessFactor=clamp(roughness+.101-.19*exposed-.23*polish-.163*glass,.176,.76);
   roughnessFactor=mix(roughnessFactor,.36-.091*porcelain-.13*gilding+.021*exposed+.127*slit+.143*join+.382*shadowWell,formed);
   roughnessFactor=mix(roughnessFactor,clamp(roughnessFactor+.047+blanket.rough*.71,.297,.818),serviceWeight);
   roughnessFactor=mix(roughnessFactor,clamp(roughnessFactor+glossChange,.173,.87),portPlate);
   roughnessFactor=mix(roughnessFactor,.186+.034*tone.x*resolve+.37*transom,conservatory);
   roughnessFactor=clamp(roughnessFactor+shellSkin*(.18*oxide-.127*ferrule
                         -.32*panelGrain+.107*porcelain),.153,.94);
   #ifdef SW_BEDROCK
     roughnessFactor=mix(roughnessFactor,clamp(.89-.147*scree-.177*vein,.52,.993),rock);
   #endif
   `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor=clamp(metalness+.246*exposed+.21*polish+.14*glass,.142,.89);
   metalnessFactor=mix(metalnessFactor,.38-.246*porcelain+.31*gilding-.231*shadowWell,formed);
   metalnessFactor=clamp(metalnessFactor+serviceWeight*(.236*blanket.foil-.156*blanket.well),.06,.89);
   float exposedAlloy=mix(metalnessFactor*(1.-.92*porcelain),.925,ferrule);
   metalnessFactor=clamp(exposedAlloy*(1.-.77*oxide)*shellSkin,.0,.97);
   #ifdef SW_BEDROCK
     metalnessFactor=mix(metalnessFactor,.24*smoothstep(.32,.74,vein),rock);
   #endif
   `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
   vec2 detail=(plateInfo.xy-vec2(128./255.))*1.9*pressedAtlas*(1.-deck*.54)*(1.-.914*portPlate);
   vec2 recess=formed*(trough*sign(here-.5)*.33*resolve);
   vec3 mapped=tbn*normalize(vec3(chamfer*pressedSurface*(1.-.84*formed)+detail*(1.-formed*.93)+bevel+recess,1.));
   normal=hullGradient(normalize(mapped),-vViewPosition,vec3(zoneUV,0.),emboss);
   // Broaden highlights when subpixel ridges merge in a mip level.
   vec2 sxAtlas=dFdx(detail),syAtlas=dFdy(detail);
   float unresolved=min(.071,.21*(dot(sxAtlas,sxAtlas)+dot(syAtlas,syAtlas)));
   roughnessFactor=sqrt(min(.99,roughnessFactor*roughnessFactor+unresolved));
   #ifdef SW_BEDROCK
     vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
     vec3 ux=cross(sy,normal),uy=cross(normal,sx);
     float det=dot(sx,ux);
     vec3 rockSlope=sign(det)*(dFdx(bedHeight)*ux+dFdy(bedHeight)*uy);
     float unit=length(sx)/max(length(dFdx(yardPoint)),.0001);
     vec3 rough=normalize(normal-max(.0,unit)*rockSlope*2.57/max(.0000001,abs(det)));
     normal=mix(normal,rough,rock);
   #endif
   `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance*=deck*(vec3(.91,.455,.172)*cabins.r+vec3(.353,.762,1.)*cabins.g)+ground*stripe.b*vec3(.92,1.81,2.32);
   totalEmissiveRadiance+=slit*(vec3(1.32,.67,.241)*wells.g+vec3(.62,1.17,1.52)*wells.b);
   totalEmissiveRadiance+=conservatory*(1.-transom)*cleanPaint*(.63+.41*wells.r);
   totalEmissiveRadiance+=coverage*mix(.44,1.,deck)*
     (vec3(2.31,1.09,.37)*block.g+vec3(.71,1.63,2.46)*block.b);
   totalEmissiveRadiance*=1.-shutOld;
   totalEmissiveRadiance*=1.-.349*serviceWeight;
   totalEmissiveRadiance+=bulbs;
   #ifdef SW_BEDROCK
     totalEmissiveRadiance*=1.-rock;
   #endif
   `,
      )
      .replace(
        '#include <aomap_fragment>',
        `
    #include <aomap_fragment>
    reflectedLight.indirectDiffuse*=shelter;
    reflectedLight.indirectSpecular*=shelter;
    // The cold sky and the warmer sunward hemisphere are broad sources.
    vec3 bounce=reflect(-normalize(vViewPosition),normal);
    float skyBand=pow(max(0.,1.-abs(dot(bounce,normalize(vec3(.31,.79,.52))))),7.);
    float glint=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    vec3 foilLight=mix(vec3(.39,.65,.918),vec3(1.24,.806,.419),gilding);
    vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
    reflectedLight.indirectSpecular+=shelter*shellSkin*f0*foilLight*
         (.067+.347*skyBand+.156*glint)*(1.-roughnessFactor*.85)*(1.-.91*shadowWell);
    reflectedLight.indirectSpecular+=shelter*formed*(1.-.94*shadowWell)*(.024+.139*skyBand+.082*glint)
       *mix(vec3(.43,.62,.84),vec3(1.,.64,.18),gilding)*(1.-.83*slit-.52*join);
    reflectedLight.indirectSpecular+=conservatory*shelter*(.48*skyBand+.45*glint)
         *vec3(.4,.72,.81)*(1.-.88*transom);
    reflectedLight.indirectDiffuse+=cleanPaint*shelter*(porcelain*.071+gilding*.036);`,
      )
      .replace('if(levels.y>levels.x){', reflectance + 'if(levels.y>levels.x){')
      .replace('float yardShadow=eclipseAt', 'yardAmbient=shelter;\nfloat yardShadow=eclipseAt')
}
