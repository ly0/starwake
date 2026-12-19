import * as T from 'three'
import { environment } from './regions.js'

const degree = Math.PI / 180
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))

// Orthographic surface chart. A ray through the unit sphere supplies
// longitude, latitude, incidence, limb glow and a geodetic reference grid.
// Site controls below project through the inverse of this same rotation.
function atlas(canvas, world) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
  })
  const surface = new T.TextureLoader().load('media/' + world.world.map + '.webp')
  surface.wrapS = T.RepeatWrapping
  surface.anisotropy = 4
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  camera.position.z = 1
  const scene = new T.Scene()
  const uniforms = {
    toLocal: { value: new T.Matrix3() },
    radius: { value: new T.Vector2() },
    terrain: { value: surface },
    sea: { value: world.globe === 0 ? 1 : 0 },
    atmosphere: { value: new T.Color(world.halo).convertLinearToSRGB() },
    clock: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `varying vec2 point;
    void main(){point=position.xy;gl_Position=vec4(point,0.,1.);}`,
    fragmentShader: `varying vec2 point;
    uniform sampler2D terrain;
    uniform float clock,sea;
    uniform mat3 toLocal;
    uniform vec2 radius;
    uniform vec3 atmosphere;
    const float TAU=6.28318530718;
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1137,.1173,.1091));q+=dot(q,q.yzx+31.38);return fract((q.x+q.y)*q.z);}
    void main(){
     vec2 p=point/radius;
     float r=length(p),aa=fwidth(r);
     vec3 light=normalize(vec3(-.75,.57,.64));
     float glow=exp(-max(0.,r-1.)*26.)*(.4+.28*dot(normalize(p+.0001),light.xy));
     if(r>1.+aa){ gl_FragColor=vec4(atmosphere,glow); return;}
     vec3 normal=normalize(vec3(p,sqrt(max(0.,1.-r*r))));
     vec3 local=toLocal*normal;
     vec2 ll=vec2(atan(local.x,local.z),asin(clamp(local.y,-1.,1.)));
     vec2 uv=vec2(.5+ll.x/TAU,.5+2.*ll.y/TAU);
     vec3 paint=texture2D(terrain,uv).rgb;
     float illumination=dot(normal,light);
     float direct=smoothstep(-.23,.56,illumination);
     float water=clamp((paint.b-paint.r)*3.,0.,1.)*sea;
     vec3 col=paint*(.22+.83*direct+.2*max(0.,illumination));
     col+=vec3(.035,.092,.148)*(1.-direct);
     vec2 c=uv*vec2(765.,390.);
     float lamps=pow(hash(floor(c)),34.)*(1.-smoothstep(.05,.48,length(fract(c)-.5)));
     col+=vec3(1.,.66,.29)*lamps*(1.-direct)*(1.-water)*.84;
     vec3 reflection=reflect(-light,normal);
     col+=vec3(.6,.83,1.)*pow(max(reflection.z,0.),34.)*(.04+.33*water);
     float limb=pow(1.-normal.z,3.2);
     col+=atmosphere*limb*(.34+.68*direct);
     col+=vec3(.73,.91,1.)*pow(limb,3.)*direct*.46;
     vec2 grid=ll*12./TAU;
     vec2 lines=abs(fract(grid-.5)-.5)/max(fwidth(grid),vec2(.00001));
     float line=1.-smoothstep(.04,.85,min(lines.x,lines.y));
     col=mix(col,vec3(.51,.85,1.),line*.19*smoothstep(.1,.32,normal.z));
     float sweep=fract(ll.y/3.14159+.5-clock*.065);
     col+=vec3(.20,.91,1.)*(.17*exp(-sweep*210.)+.04*exp(-sweep*15.))*normal.z;
     gl_FragColor=vec4(col,mix(1.,glow,smoothstep(1.-aa,1.+aa,r)));
    }`,
  })
  const geo = new T.PlaneGeometry(2, 2)
  scene.add(new T.Mesh(geo, material))
  let x = 0,
    y = 0
  function draw(w, h, r, m, t, saver) {
    if (w !== x || h !== y) {
      x = w
      y = h
      renderer.setPixelRatio(saver ? 1 : Math.min(2, devicePixelRatio))
      renderer.setSize(x, y, false)
    }
    uniforms.radius.value.set((2 * r) / x, (2 * r) / y)
    uniforms.toLocal.value.setFromMatrix4(m).transpose()
    uniforms.clock.value = t
    renderer.render(scene, camera)
  }
  function release() {
    surface.dispose()
    geo.dispose()
    material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return { draw, release }
}

export function surveyView() {
  let stop, root, current, state
  function release() {
    stop?.()
    current = stop = root = null
  }
  function attach(node, opts) {
    state = opts
    if (root === node && current === opts.survey.sector) return
    release()
    root = node
    current = opts.survey.sector
    const world = environment(current)
    let map
    node.innerHTML =
      '<div class="orbitHalo"></div><div class="orbitHalo flipped"></div><canvas aria-hidden="true"></canvas><div class="sitePins"></div>'
    const canvas = node.querySelector('canvas')
    if (opts.available) {
      try {
        map = atlas(canvas, world)
      } catch {
        map = null
      }
    }
    const pins = node.querySelector('.sitePins')
    const sites = opts.survey.details.map((data, i) => {
      const phi = data.lat * degree,
        lambda = data.lon * degree
      const local = new T.Vector3(
        Math.cos(phi) * Math.sin(lambda),
        Math.sin(phi),
        Math.cos(phi) * Math.cos(lambda),
      )
      const mark = document.createElement('button')
      mark.type = 'button'
      mark.className = 'geoPin'
      mark.textContent = String(i + 1).padStart(2, '0')
      mark.title = opts.names[i] + ' · ' + mark.textContent
      mark.setAttribute('aria-label', mark.title)
      mark.dataset.do = 'pick'
      mark.dataset.changes = JSON.stringify({ site: i })
      pins.append(mark)
      return { phi, lambda, local, mark }
    })
    if (!map) {
      canvas.hidden = true
      const fallback = document.createElement('div')
      fallback.className = 'sphereFallback'
      fallback.style.backgroundImage = 'url("media/' + world.world.map + '.webp")'
      pins.before(fallback)
    }
    let yaw = 0,
      pitch = 0.21,
      goalYaw = -0.8,
      goalPitch = 0,
      follow = -1,
      zoom = 1,
      drag,
      handle,
      stamp = 0
    const turn = new T.Matrix4(),
      yMatrix = new T.Matrix4(),
      temp = new T.Vector3()
    let motion = 0,
      appeared = false
    function frame(ms) {
      if (!node.isConnected) return release()
      handle = requestAnimationFrame(frame)
      if (ms - stamp < (state.saver ? 56 : 31)) return
      const dt = Math.min(0.12, (ms - stamp) / 1000)
      stamp = ms
      const w = node.clientWidth,
        h = node.clientHeight
      if (!w || !h) return
      if (state.site !== follow || motion !== state.motion) {
        follow = state.site
        motion = state.motion
        goalYaw = -sites[follow].lambda
        goalPitch = sites[follow].phi
        if (!appeared) {
          yaw = goalYaw - 0.2
          pitch = goalPitch - 0.14
          appeared = true
        }
      }
      const gain = drag ? 1 : 1 - Math.exp(-dt * 7.5)
      yaw += angle(goalYaw - yaw) * gain
      pitch += (goalPitch - pitch) * gain
      turn.makeRotationX(pitch).multiply(yMatrix.makeRotationY(yaw))
      const r = Math.min(w, h) * 0.412 * zoom
      if (map) map.draw(w, h, r, turn, ms / 1000, state.saver)
      else {
        const disc = node.querySelector('.sphereFallback')
        disc.style.width = disc.style.height = 2 * r + 'px'
        disc.style.backgroundPosition = 50 - (yaw * 180) / Math.PI / 1.8 + '% ' + (50 - pitch * 30) + '%'
      }
      sites.forEach(({ local, mark }, i) => {
        temp.copy(local).applyMatrix4(turn)
        const x = w * 0.5 + temp.x * r,
          y = h * 0.5 - temp.y * r
        const seen = temp.z > 0.15 && x > 22 && y > 22 && x < w - 22 && y < h - 22
        mark.hidden = !seen
        if (!seen) return
        mark.classList.toggle('chosen', i === follow)
        mark.classList.toggle('occupied', i === state.base)
        mark.style.transform =
          'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) translate(-50%,-50%)'
        mark.style.opacity = String(clamp(temp.z * 2.1, 0.46, 1))
      })
    }
    node.onpointerdown = (e) => {
      if (e.button || e.target.closest('button')) return
      node.setPointerCapture(e.pointerId)
      drag = [e.clientX, e.clientY, yaw, pitch]
    }
    node.onpointermove = (e) => {
      if (!drag) return
      goalYaw = drag[2] + ((e.clientX - drag[0]) * 0.008) / zoom
      goalPitch = clamp(drag[3] + ((e.clientY - drag[1]) * 0.008) / zoom, -1.48, 1.48)
    }
    node.onpointerup = node.onpointercancel = node.onlostpointercapture = () => (drag = null)
    node.onwheel = (e) => {
      if (innerWidth < 720 && !e.ctrlKey) return
      e.preventDefault()
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.72, 1.57)
    }
    stop = () => {
      cancelAnimationFrame(handle)
      map?.release()
      node.onpointerdown =
        node.onpointermove =
        node.onpointerup =
        node.onpointercancel =
        node.onlostpointercapture =
        node.onwheel =
          null
      node.replaceChildren()
    }
    handle = requestAnimationFrame(frame)
  }
  return { attach, release }
}
