// Welded cladding at three scales. All dimensions are in metres. Keep
// the paint, inspection decks and tiny bright windows stable across LODs.
import * as T from 'three'
import { yardLight } from './docklight.js'

export const portHaze = `

      #ifdef USE_FOG
        vec3 look=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
        float len=length(vViewPosition);
        float density=clamp(fogDensity*5420.,0.,1.);
        float slope=abs(look.y);
        float column=fogDensity*len*(.42-.166*slope);
        float marine=clamp(1.-millPoint.y*.000265,.04,1.);
        float depth=(.000076*len*marine+.000018*len)*(1.-.61*slope);
        float along=clamp(dot(look,keyDir),0.,1.);
        float silver=pow(along,7.);
        vec3 tint=mix(fogColor,vec3(.44,.53,.61),.33*millSun);
        tint=mix(tint,vec3(.94,.86,.76),millSun*silver*.81);
        float weight=1.-exp(-column*column-depth*density*(.74+silver));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,weight);
      #endif
    `

function cladding() {
  const c = document.createElement('canvas'),
    p = c.getContext('2d')
  c.width = c.height = 1024
  let seed = 731
  const roll = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  // R: paint and recesses. G: work lights. B: rough reflective sheets.
  function rect(x, y, w, h, r, g = 0, b = 70) {
    p.fillStyle = 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')'
    p.fillRect(x, y, w, h)
  }
  rect(0, 0, 1024, 1024, 48)
  function plate(x, y, w, h) {
    const paint = 163 + roll() * 69,
      gloss = 64 + roll() * 104
    rect(x + 1, y + 1, w - 2, h - 2, 246, 0, 90)
    rect(x + 1, y + 3, w - 4, h - 4, paint, 0, gloss)
    rect(x + 1, y + h - 4, w - 4, 2, 105)
    if (h > 58 && w > 52) {
      if (roll() < 0.36) {
        const n = 6 + Math.floor(roll() * 8)
        rect(x + 7, y + 11, 27, n * 3 + 4, 53, 0, 39)
        for (let k = 0; k < n; k++) rect(x + 8, y + 12 + k * 3, 25, 1, 191)
      } else if (roll() < 0.43) {
        rect(x + w - 45, y + h - 22, 39, 15, 74)
        for (let k = 0; k < 5; k++) rect(x + w - 43 + k * 7, y + h - 20, 5, 11, 202)
      }
      for (const i of [5, w - 9]) for (const j of [6, h - 9]) rect(x + i, y + j, 3, 3, 85)
      for (let k = 0; k < 9; k++) {
        const x0 = x + 4 + roll() * (w - 16)
        p.globalAlpha = 0.079
        rect(x0, y + 3, 1 + roll() * 8, h * (0.1 + roll() * 0.87), 43)
      }
      p.globalAlpha = 1
    }
  }
  for (let i = 0; i < 1024; i += 256)
    for (let j = 0; j < 1024; j += 128) {
      const n = roll() < 0.43 ? 2 : roll() < 0.63 ? 1 : 4
      for (let k = 0; k < n; k++) plate(i + (256 * k) / n, j, 256 / n, 128)
    }
  for (let y = 0; y < 1024; y += 64)
    for (let x = 0; x < 1024; x += 48) {
      const v = roll()
      if (v > 0.69) {
        // The window channel is independent of the plate layout.
        p.globalCompositeOperation = 'lighter'
        rect(x + 5, y + 14, 28, 8, 0, roll() < 0.24 ? 221 : 92, 39)
        rect(x + 6, y + 14, 25, 2, 0, 22, 32)
        p.globalCompositeOperation = 'source-over'
      }
    }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

// Packed paint erosion. Salt follows vertical joints, while the coarse
// two-dimensional deposit crosses multiple plates. No view-space noise.
function oxideMap() {
  const n = 256,
    p = new Uint8Array(n * n * 4)
  let x = 182712
  const noise = new Float32Array(256 * 256)
  for (let i = 0; i < noise.length; i++) {
    x = (x * 1664525 + 1013904223) >>> 0
    noise[i] = x / 4294967296
  }
  const grain = (i, j) => noise[((j & 255) << 8) + (i & 255)]
  const lerp = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t)
  function at(x, y, u, v) {
    const i = Math.floor(x / u),
      j = Math.floor(y / v),
      a = x / u - i,
      b = y / v - j
    const I = (i + 1) % (n / u),
      J = (j + 1) % (n / v)
    return lerp(lerp(grain(i, j), grain(I, j), a), lerp(grain(i, J), grain(I, J), a), b)
  }
  for (let y = 0, k = 0; y < n; y++)
    for (let i = 0; i < n; i++) {
      const f = grain(i, y)
      const stain = 0.44 * at(i, y, 64, 64) + 0.28 * at(i, y, 32, 32) + 0.17 * at(i, y, 8, 8) + 0.11 * f
      p[k++] = Math.min(255, Math.max(0, (stain - 0.24) * 477))
      p[k++] = 255 * (0.42 * at(i, y, 1, 64) + 0.37 * at(i, y, 4, 32) + 0.21 * at(i, y, 8, 64))
      p[k++] = 255 * f
      p[k++] = 255
    }
  const t = new T.DataTexture(p, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipMapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function stencil() {
  const c = document.createElement('canvas'),
    p = c.getContext('2d')
  c.width = 1024
  c.height = 512
  p.fillStyle = '#f4f1d9'
  p.font = '900 364px sans-serif'
  p.textAlign = 'center'
  p.fillText('01', 510, 364)
  p.font = '800 46px sans-serif'
  p.fillText('A   /   T I D A L     L I F T', 512, 450)
  p.fillRect(86, 67, 852, 13)
  for (let i = 0; i < 7; i++) {
    const y = 137 + i * 34
    p.fillRect(86, y, 58, 17)
    p.fillRect(880, y, 58, 17)
  }
  p.clearRect(294, 89, 8, 307)
  p.clearRect(170, 231, 660, 6)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 4
  return map
}

// Normal shadow receivers still use the planet's cloud cover, PCF and
// horizon. A broad sky reflection and the amber bounce off the hot throat
// remain visible when the sun is hidden behind a loading floor.
export function foundryPaint() {
  const panel = cladding(),
    mark = stencil(),
    wear = oxideMap()
  const shared = {
    keyDir: { value: new T.Vector3(0, 1, 0) },
    oxidation: { value: wear },
    hullTile: { value: panel },
    yardFlux: { value: null },
    localNormal: { value: new T.Matrix3() },
    hullMark: { value: mark },
    millSun: { value: 1 },
    millLoad: { value: 0 },
    millFire: { value: 0 },
  }
  const mat = new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.23 })
  mat.customProgramCacheKey = () => 'kiln-panel-v1'
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared)
    s.vertexShader =
      `
      attribute vec2 plate;
      varying vec4 millWall;
      varying vec3 millPoint;
      varying vec2 millUV;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 gauge=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 n=abs(normal), m=position*gauge;
      vec2 tile=n.y>.66?m.xz:(n.x>n.z?m.zy:m.xy);
      if(plate.x>=10. && n.y<.66)tile=uv*vec2(gauge.x*3.14159,gauge.y);
      millWall=vec4(tile/103.+vec2(plate.y,plate.y*.581),mod(plate.x,10.),plate.y);
      millUV=uv;
      millPoint=(instanceMatrix*vec4(position,1.)).xyz;
    `,
      )
    s.fragmentShader =
      `
      uniform sampler2D hullTile,hullMark,oxidation;
      ${yardLight}
      uniform mat3 localNormal;
      uniform vec3 keyDir;
      uniform float millSun,millLoad,millFire;
      varying vec4 millWall;
      varying vec3 millPoint;
      varying vec2 millUV;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `

      #include <color_fragment>
      vec3 steel=texture2D(hullTile,millWall.xy).rgb;
      float band=millWall.z;
      vec3 rivet=texture2D(hullTile,millWall.xy*4.311).rgb;
      vec2 wallUV=vec2(millPoint.x+.61*millPoint.z, millPoint.y-.106*millPoint.z);
      vec3 wear=texture2D(oxidation,wallUV/283.).rgb;
      vec3 streak=texture2D(oxidation,vec2(wallUV.x,millPoint.y)/66.).rgb;
      float windowMask=(band>.5&&band<1.5)?steel.g:0.;
      float ID=band>4.5&&band<5.5?texture2D(hullMark,millUV).a:0.;
      float plateLight=.12+.98*steel.r;
      plateLight*=.51+.59*rivet.r;
      float floors=abs(fract(millWall.y*16.)-.5);
      float alias=smoothstep(.001,.08,fwidth(millWall.y));
      float shade=mix(smoothstep(.024,.094,floors),.84,alias);
      if(band>.5&&band<1.5)plateLight*=.75+.34*shade;
      windowMask*=smoothstep(.03,.27,floors)*smoothstep(.17,.78,wear.r+.21*streak.g);
      float rust=smoothstep(.34,.72,wear.r*.65+streak.g*.31+streak.b*.13);
      float runoff=clamp(.71*wear.r+.55*streak.g-.19,0.,1.);
      vec3 wash=mix(vec3(.79,.79,.76),vec3(.48,.393,.31),rust);
      vec3 dirty=mix(vec3(1.26), wash,runoff);
      float salt=.49*steel.b+.24*rivet.r+.27*streak.b;
      float patina=.57+.62*salt;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.81,.7),ID);
      if(band<1.5||band>4.5)diffuseColor.rgb*=plateLight*dirty*patina;
      vec3 kilnBase=diffuseColor.rgb;

    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.68-.54*steel.b+.132*runoff-windowMask*.32,.17,.81);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Surface gradient in view space. Perspective filtering weakens
      // millimetre seams before they can sparkle at cruising speed.
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 nx=cross(dy,normal),ny=cross(normal,dx);
      float det=dot(dx,nx);
      float lift=.151*steel.r+.058*rivet.r+.009*streak.b;
      vec3 perturb=(nx*dFdx(lift)+ny*dFdy(lift))*sign(det)/max(abs(det),.00001);
      normal=normalize(normal-perturb/(1.+1.27*length(perturb)));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      vec3 skyRay=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float fresnel=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),4.);
      float sheen=mix(.024,.293,fresnel)*smoothstep(-.32,.5,skyRay.y);
      // The covered yard has relatively little view of the sky. On the
      // outside of the truss the ocean remains a large blue reflector.
      vec3 offset=millPoint-vec3(0.,1000.,-3260.);
      float under=(1.-smoothstep(580.,1310.,length(offset.xz)))*(1.-smoothstep(-220.,-70.,offset.y));
      float inside=1.-smoothstep(380.,852.,length(offset.xz));
      float shaded=1.-smoothstep(-.32,.89,worldN.y);
      float indirect=clamp(1.-.25*shaded-.19*under-.11*inside,.31,1.);
      outgoingLight*=indirect;
      outgoingLight+=kilnBase*(.08+.21*max(0.,-worldN.y))*vec3(.38,.64,.76)*millSun;
      vec3 skyTint=mix(vec3(.22,.39,.52),vec3(.67,.76,.78),1.-abs(skyRay.y));
      outgoingLight+=skyTint*sheen*(.038+millSun)*(.17+steel.b)*indirect;
      float keyDot=clamp(dot(skyRay,keyDir),0.,1.);
      float keyLight=pow(keyDot,24.)*.16+pow(keyDot,150.)*.76;
      outgoingLight+=vec3(1.,.84,.59)*millSun*keyLight*indirect*steel.b*(.42+fresnel);
      float bounce=length((millPoint-vec3(0.,825.,-3260.))*vec3(.0023,.003,.0023));
      vec3 spill=vec3(1.,.33,.105)*millFire*(1.-smoothstep(.37,2.33,bounce));
      outgoingLight+=(.009+kilnBase)*spill*(.62+.54*max(0.,worldN.y));
      // Sample just outside the plating to bias the indirect light
      // toward the lamps facing this side of the housing.
      vec3 ln=localNormal*worldN;
      vec3 flux=yardIrradiance(millPoint+ln*36.);
      vec3 opposite=yardIrradiance(millPoint-ln*57.);
      vec3 pool=max(flux*.46,flux*1.46-opposite*.72);
      float spec=.44+1.17*fresnel+steel.b;
      outgoingLight+=pool*(kilnBase*.94+.019*spec)*(.23+.96*(1.-millSun));
      vec3 windows=mix(vec3(1.,.62,.28),vec3(.61,.84,1.),step(.63,fract(millWall.w*17.31)));
      outgoingLight+=windows*windowMask*(.65+millLoad*.95)*(1.-.54*millSun);
      if(band>1.5&&band<4.5) {
        float glow=band<2.5?1.:band<3.5?millLoad:millFire;
        outgoingLight+=kilnBase*glow*(band>3.5?2.14:1.22);
      }
      #include <opaque_fragment>
    `,
        )
        .replace(
          '#include <fog_fragment>',
          portHaze,
        )
  }
  return {
    mat,
    shared,
    dispose() {
      mat.dispose()
      panel.dispose()
      mark.dispose()
      wear.dispose()
      shared.yardFlux.value?.dispose()
    },
  }
}
