import { ruinNumber } from './berthspec.js'
import { restPort, ruinFinish } from './fallenport.js'
import { squadronVisual } from './fighterformation.js'
import { picketModel } from './picket.js'
import { castingMetal } from './castfinish.js'
import { heatMaterial } from './fortressheat.js'
import { installationRadius } from './stationgauge.js'
import {breakwater} from './breakwater.js'
import { modelRequest } from './modelrequest.js'
// One card and one casting key per product. Simulated identity and range
// continue to come from the server even while its meshes are in transit.
import * as T from 'three'
import { linkage, template, positionParts, unpackCasting, castingBounds } from './partsweep.js'
import { installScreen } from './vesselscreen.js'
import { plateStock } from './rolledplate.js'
import { inFieldbook, inhabited, customsModule, fieldRim } from './fieldtypes.js'
import { commissionOptics } from './aperture.js'
import { districtBeacon } from './fieldbook.beacon.js'
import { distantFrame } from './fieldrange.js'
let catalogue
export function harborPlates() {
  if (!catalogue)
    catalogue = modelRequest('/territory.json', async (r) => {
      if (!r.ok) throw Error('星港货品目录未就绪')
      const m = await r.json()
      if (m.version !== 150 || m.articles.length !== 3718 || m.courses.length !== 301) throw Error('星港目录版本错误')
      return m
    }).catch((e) => {
      catalogue = null
      throw e
    })
  return catalogue
}
const pool = new Map()
function prune() {
  for (const [id, f] of pool) {
    if (pool.size <= 16) break
    if (f.use || !f.bank) continue
    pool.delete(id)
    for (const geo of f.bank.geometries) geo.dispose()
    f.bank.flightMesh?.dispose()
    f.bank.distant?.dispose()
    f.bank.frame?.dispose()
  }
}
function casting(key) {
  let c = pool.get(key)
  if (c) pool.delete(key)
  else {
    c = { use: 0 }
    c.ready = modelRequest(
      ((key >= 7600 && key <= 7630) || (key >= 9410 && key <= 9415) ? '/art/soundings/' : '/art/mill/') + key + '.bin',
      async (r) => {
        if (!r.ok) throw Error('模型读取失败')
        const { parts, eye } = unpackCasting(await r.arrayBuffer(), 10000 + key)
        const geometries = parts.map(template)
        const { center, radius } = castingBounds(geometries)
        c.bank = { geometries, parts, center, radius, eye }
        prune()
        return c.bank
      },
    ).catch((e) => {
      pool.delete(key)
      throw e
    })
  }
  c.use++
  pool.set(key, c)
  return c
}
export function alloy(large, reactor = null, ruin = false) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.66 })
  m.customProgramCacheKey = () =>
    ruin ? 'shoal-shell-1' : reactor ? 'harbor-vault-2' : large ? 'harbor-plating-1' : 'harbor-skin-1'
  m.onBeforeCompile = (shader) => {
    if (reactor) shader.uniforms.reactorHue = reactor
    shader.vertexShader =
      `
    attribute vec3 paint;
    attribute vec4 finish;
    varying vec3 relief, pigment, localNormal;
    varying vec4 glaze;
   ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    relief=position; pigment=paint; glaze=finish; localNormal=normal;
   `,
      )
    shader.fragmentShader =
      `
    uniform vec3 reactorHue;
    varying vec3 relief, pigment, localNormal;
    varying vec4 glaze;
    float dice(vec2 q){
     vec3 p=fract(q.xyx*vec3(.1031,.11369,.13787));
     p+=dot(p,p.yzx+31.41);
     return fract((p.x+p.y)*p.z);
    }
    vec2 planking(vec3 p,vec3 n){
     vec3 a=abs(n);
     return a.z>max(a.x,a.y)?p.xy:a.x>a.y?p.yz:p.xz;
    }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec2 local=planking(relief,localNormal);
    float ao=glaze.w;
    float tile=1.;
    vec3 baffles=vec3(0.);
    ${
      large
        ? `
     vec2 h=local*vec2(18.,35.);
     vec2 cell=floor(h);
     vec2 sep=abs(fract(h)-.5), fade=fwidth(h);
     float panel=1.-smoothstep(.22,.91,max(fade.x,fade.y));
     tile+=panel*(.28*(dice(cell)-.5)-.38*smoothstep(.433,.5,max(sep.x,sep.y)));
     vec2 l=local*vec2(65.,123.);
     vec2 noiseCell=floor(local*vec2(7.,13.));
     tile*=mix(.79,1.17,dice(noiseCell));
     vec2 lamp=abs(fract(l)-.5);
     float zone=step(.55,dice(floor(l/vec2(9.,5.))))*step(.57,dice(floor(l)))*(1.-smoothstep(.5,.98,abs(localNormal.z)));
     float windows=(1.-smoothstep(.08,.23,lamp.y))*(1.-smoothstep(.22,.41,lamp.x));
     float c=dice(floor(l/vec2(22.,14.)));
     baffles=zone*panel*mix(.098,windows,1.-smoothstep(.42,1.43,fwidth(l.y)))*mix(vec3(.4,1.05,1.66),vec3(1.88,1.17,.51),smoothstep(.72,.9,c));`
        : ''
    }
    diffuseColor.rgb=pigment*tile*mix(.28,1.,ao);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(glaze.y + .18*(1.-tile),.17,.88);',
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=glaze.x;')
        .replace(
          '#include <emissivemap_fragment>',
          `
    vec3 litPigment=pigment;
    ${reactor ? 'if(glaze.z>3.01&&glaze.z<4.93)litPigment=reactorHue;' : ''}
    totalEmissiveRadiance+=litPigment*(glaze.z*.77+glaze.x*.126*ao)+baffles;
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    ${
      ruin
        ? `// Cut foreground metal back smoothly around the camera when passing through a broken span.
    float closeView = smoothstep(.63,1.58,length(vViewPosition));
    if (closeView < 1. && closeView < fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;`
        : ''
    }
    float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    outgoingLight+=vec3(.112,.213,.359)*rim*ao;
    ${
      ruin
        ? `float hazeDepth = smoothstep(1.,19.,length(vViewPosition));
      outgoingLight = mix(outgoingLight*.746, vec3(.021,.044,.078)+.012*reactorHue, .5*hazeDepth);`
        : ''
    }
    #include <opaque_fragment>
   `,
        )
  }
  return m
}
// These spans are kilometres across and long abandoned. Reuse the measured
// surface atlases from shipyards, preserve local texture density on each
// projection and light only a small fraction of the former habitation belts.
export function ruinMetal(tone) {
  return platedMetal(tone, false)
}
export function labMetal(tone) {
  return platedMetal(tone, true)
}
labMetal.prepare = installScreen
function platedMetal(tone, occupied) {
  const m = alloy(true, tone, !occupied)
  if (occupied) m.customProgramCacheKey = () => 'laboratory-skin-1'
  const standard = m.onBeforeCompile
  const { texture, label, cabin, ready } = plateStock()
  const active = { value: 0 }
  ready.then((values) => {
    active.value = +values.every(Boolean)
  })
  m.onBeforeCompile = (shader, renderer) => {
    standard(shader, renderer)
    Object.assign(shader.uniforms, {
      pressedHull: { value: texture },
      remnants: { value: label },
      cabinGlass: { value: cabin },
      ruinAtlas: active,
    })
    shader.fragmentShader =
      `
    uniform sampler2D pressedHull,remnants,cabinGlass;
    uniform float ruinAtlas;
    const float habitation=${occupied?'1.0':'0.0'};
   ` +
      shader.fragmentShader
        .replace(
          'diffuseColor.rgb=pigment*tile*mix(.28,1.,ao);',
          `
     vec2 st=local*mix(10.75,3.81,habitation);
     vec4 grain=texture2D(pressedHull,st);
     vec4 wear=texture2D(remnants,st+vec2(.317,.256));
     vec4 panes=texture2D(cabinGlass,st*.664);
     float zoneDetail=dice(floor(st*vec2(2.2,5.4)));
     float enamelZone=ruinAtlas*(1.-step(.04,glaze.z));
     float strength=mix(.24,1.,smoothstep(.11,.37,max(max(pigment.r,pigment.g),pigment.b)));
     float run=smoothstep(.61,.85,zoneDetail);
     float flake=grain.b*.82;
     float patina=wear.a*mix(1.21*grain.a,1.074*panes.a,run);
     tile*=mix(1.,(.841*patina+.062*flake)+habitation*.118,enamelZone);
     diffuseColor.rgb=pigment*tile*mix(.18,1.,ao);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.674,.205,.061)*tile,enamelZone*wear.r*.7);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.698,.74)*tile,enamelZone*wear.g*.74);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.04,.079)*tile,enamelZone*panes.b*run*.83);
     baffles*=.19+.12*habitation;
     baffles+=enamelZone*mix(.37,1.,strength)*ao*(.57*wear.b*reactorHue+
        (vec3(1.39,.648,.31)*panes.r+reactorHue*panes.g)*(.064+.233*habitation+1.45*run));
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     vec3 posDx=-dFdx(vViewPosition);
     vec3 posDy=-dFdy(vViewPosition);
     vec2 tcDx=dFdx(st);
     vec2 tcDy=dFdy(st);
     vec3 sideS=cross(posDy,normal),sideT=cross(normal,posDx);
     vec3 surfaceX=sideS*tcDx.x+sideT*tcDy.x;
     vec3 surfaceY=sideS*tcDx.y+sideT*tcDy.y;
     float invR=inversesqrt(max(1.e-18,max(dot(surfaceX,surfaceX),dot(surfaceY,surfaceY))));
     vec2 pits=(grain.xy-128./255.)*enamelZone*2.22;
     normal=normalize(normal+(surfaceX*pits.x+surfaceY*pits.y)*invR);
    `,
        )
        .replace('glaze.z*.77+glaze.x*.126*ao', 'glaze.z*(.64-.18*habitation)+glaze.x*(.058+.012*habitation)*ao')
  }
  return m
}
const steel = alloy(true),
  skin = alloy(false)
const core = new T.IcosahedronGeometry(0.7, 0)
const matte = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const coaming = new T.MeshStandardMaterial({
  color: 0x849aa5,
  metalness: 0.6,
  roughness: 0.31,
  emissive: 0x0e2939,
})
const glimmer = new T.ShaderMaterial({
  depthWrite: false,
  transparent: true,
  blending: T.AdditiveBlending,
  vertexShader: `varying vec2 q;
 void main(){
  vec4 e=modelViewMatrix*vec4(0.,0.,0.,1.);
  q=position.xy;
  float size=length(modelViewMatrix[0].xyz);
  e.xy+=q*max(.23*size,min(-.009*e.z,.7*size));
  gl_Position=projectionMatrix*e;
 }`,
  fragmentShader: `varying vec2 q;
 void main(){
  float d=length(q);
  gl_FragColor=vec4(vec3(.38,1.28,1.67)*(exp(-d*6.)+.19*exp(-abs(q.y)*22.)),1.-smoothstep(.4,1.,d));
 }`,
})
const patch = new T.PlaneGeometry(2, 2)
export function postCasting(e, scale) {
  if (e.kind === 'habitat' && e.variant === 5394) return picketModel(e, scale)
  const root = new T.Group(),
    lod = new T.LOD(),
    body = new T.Group()
  const ruin = ruinNumber(e)
  const flight = e.kind === 'drone',
    large = e.kind === 'habitat' || !!ruin
  const envelope = new T.Mesh(core, coaming)
  envelope.scale.set(1, flight ? 0.18 : 0.95, flight ? 0.53 : 0.76)
  let lamp,
    squad,
    actor = e
  if (flight) {
    lamp = new T.Mesh(patch, glimmer)
    lamp.position.x = -0.73
    lamp.renderOrder = 6
    root.add(lamp)
  }
  root.add(lod)
  lod.addLevel(envelope, 0)
  let closed = false,
    disposeRuin,
    cool,
    handle,
    plating,
    links,
    optics,
    convertedParts,
    screen,
    gearClock = 0,
    gearTick,
    still = false
  const live = []
  const pedestal = new T.Group()
  pedestal.rotation.x = -Math.PI / 2
  pedestal.add(body)
  const at = performance.now()
  root.userData.loaded = harborPlates()
    .then(async (chart) => {
      if (closed) return
      const article = chart.articles[e.variant - 5000]
      if (!article?.art) return
      handle = casting(article.art)
      const b = await handle.ready
      if (closed) return
      if (flight && article.branch === 'fighter') {
        squad = squadronVisual(b, skin, article)
        squad.read(actor)
        root.remove(lamp)
        lod.removeLevel(0)
        lod.addLevel(squad.near, 0)
        lod.addLevel(squad.middle, scale * 15, 0.11)
        lod.addLevel(squad.far, scale * 34, 0.11)
        root.userData.squadronSize = squad.size
        root.userData.cast = article.art
        return
      }
      links = linkage(b.parts)
      const ports = large && b.parts[0]?.ports
      const field = inFieldbook(article.id)
      if (ports?.length || field) root.userData.eye = b.eye
      if (ports?.length && !ruin) {
        // Express the service emitters in the same unit sphere as the
        // casting. The parent carries the installation yaw and radius.
        root.userData.ports = (b.parts[0].emitters || ports).map(([x, y, z]) =>
          new T.Vector3(x - b.center.x, z - b.center.z, b.center.y - y).divideScalar(b.radius),
        )
      }
      const quarters = !!ruin || !!ports?.length || inhabited(article.id)
      if (quarters || field) {
        const radius = e.rimM || installationRadius(article.id) || fieldRim(article.id, article.stats?.rim)
        plating = castingMetal(article.id, radius, b.radius, quarters)
      }
      const finish = plating || (large ? steel : skin)
      for (const [i, geometry] of b.geometries.entries()) {
        const node = new T.Mesh(geometry, finish)
        node.name = b.parts[i].role
        body.add(node)
        live.push([node, links.get(node.name)])
      }
      if (large && article.id === 5129) {
        optics = districtBeacon(b.parts,body)
        optics?.read(actor)
      } else if (large && (article.id === 5346 || article.id === 5347)) {
        optics = commissionOptics(article.id, b.parts, body)
        optics?.update(actor.machinery, 0, still)
      }
      if (!ruin && large && plating && (article.id === 5334 || article.id === 5340)) {
        root.userData.citadel = body
        root.userData.heat = heatMaterial(plating)
      }
      if (large && !ruin) installScreen(body)
      body.position.copy(b.center).negate()
      pedestal.scale.setScalar(1 / b.radius)
      lod.removeLevel(0)
      lod.addLevel(pedestal, 0)
      if (ruin) {
        cool = ruinFinish(plating, b, ruin)
        cool(actor.ttl || 0)
        disposeRuin = restPort(body, article.id, scale, b, ruin)
        root.userData.ruin = true
        links = undefined
      } else if (field || ports?.length) {
        b.distant ??= distantFrame(
          optics ? { ...b, parts: b.parts.filter((p, i) => i !== optics.index) } : b, large,
        )
        const far = new T.Mesh(b.distant, matte)
        optics?.distant(far, b.center, b.radius)
        lod.addLevel(far, Math.max(5, scale * 139), 0.11)
        if (article.id === 6834) {
          // The same anchorage can change from frame to office while it
          // remains on screen. Only this instance changes visibility.
          const addOns = body.children.filter((mesh) => customsModule(mesh.name))
          b.frame ??= distantFrame({ ...b, parts: b.parts.filter((p) => !customsModule(p.role)) }, true)
          convertedParts = () => {
            const on = actor.machinery !== 'frame'
            for (const mesh of addOns) mesh.visible = on
            far.geometry = on ? b.distant : b.frame
          }
          convertedParts()
        }
      } else lod.addLevel(envelope, Math.max(5, scale * 134), 0.11)
      root.userData.cast = article.art
      if (ports?.length) root.userData.fortressVisible = () => pedestal.visible
      // The live model can already draw. Single-frame inspection cameras
      // wait for the bitmaps as well, including reduced-motion views.
      if (plating) await plating.userData.ready
    })
    .catch(() => {
      if (!closed) root.userData.cast = -1
    })
  root.userData.read = (entity, reduced) => {
    // Berth previews only set the motion preference, with no live entity.
    still = reduced
    if (!entity) return
    actor = entity
    cool?.(entity.ttl || 0)
    optics?.read?.(entity)
    if(large&&actor.variant>=5346&&actor.variant<=5349&&actor.immortal&&actor.badge==='强化防护') {
      screen ||= breakwater(root)
    } else if(screen){
      screen.close()
      screen=undefined
    }
    convertedParts?.()
    squad?.read(entity)
  }
  root.userData.animate = (t, power) => {
    root.userData.heat?.reset()
    if (squad) {
      const course=root.parent?.rotation
      squad.thrust(power,t,course?.y,course?.z,still)
      return
    }
    screen?.update(t,still)
    optics?.update(actor.machinery, t, still)
    if (!links) return
    // No jumps in phase on startup or when the operator stops the machine.
    // The clock survives both zooming out and a temporary reinforcement.
    if (actor.machinery) {
      if (gearTick !== undefined && !still && actor.machinery === 'active') {
        gearClock += Math.max(0, t - gearTick)
      }
      gearTick = t
      t = gearClock
    }
    if (!pedestal.visible) return
    positionParts(links, (still && !actor.machinery ? 0 : t * 0.65) + at * 0.00004, 0)
    for (const [mesh, joint] of live) {
      mesh.position.copy(joint.offset)
      mesh.quaternion.copy(joint.q)
    }
    if (flight) pedestal.rotation.z = 0.032 * Math.cos(t * 1.63) * (1 + power)
  }
  root.userData.release = () => {
    if (closed) return
    closed = true
    screen?.close()
    optics?.close()
    squad?.dispose()
    disposeRuin?.()
    plating?.dispose()
    if (handle) {
      handle.use--
      prune()
    }
  }
  return root
}

export function tideCasting(key, parent, placeholder, light, surface = null) {
  const handle = casting(key)
  const live = []
  const tone = { value: new T.Color(light) }
  const cover = surface ? surface(tone) : alloy(true, tone)
  let closed = false,
    links
  const solid = new T.Group()
  const detailed = handle.ready
    .then((b) => {
      if (closed) return false
      links = linkage(b.parts)
      for (const [i, geometry] of b.geometries.entries()) {
        const part = new T.Mesh(geometry, cover)
        part.name = b.parts[i].role
        solid.add(part)
        live.push([part, links.get(part.name)])
      }
      if (surface) surface.prepare?.(solid)
      else installScreen(solid)
      parent.add(solid)
      parent.userData.archive = key
      placeholder.visible = false
      return true
    })
    .catch(() => {
      if (!closed) parent.userData.archive = -1
      return false
    })
  return {
    ready: detailed,
    frame(t, glow) {
      if (!links) return
      tone.value.copy(glow)
      positionParts(links, t, 0)
      for (const [part, link] of live) {
        part.position.copy(link.offset)
        part.quaternion.copy(link.q)
      }
    },
    dispose() {
      if (closed) return
      closed = true
      parent.remove(solid)
      cover.dispose()
      handle.use--
      prune()
    },
  }
}
