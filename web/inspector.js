import * as T from 'three'
import { castTouch } from './casttouch.js'
import { seamHull } from './undertow.js'
import { wovenForms, vesselInfo } from './vessels.js'
import { batteries } from './batteries.js'
import { hull, rememberModel } from './hulls.js'
import { flightUrl } from './flightgroups.js'
import { orbitFramer, workshopAxis, workshopRoll } from './turnfit.js'
import { icon } from './icons.js'

// One additional transparent renderer for all workshop pages. The same
// geometry and engine code also produce our offline item portraits.
export function studio(canvas, options = {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: !!options.still,
  })
  renderer.setClearColor(0x030810, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.13
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 1, 0.08, 175)
  const lamps = []
  const light = (color, intensity, x, y, z) => {
    const l = new T.DirectionalLight(color, intensity)
    l.position.set(x, y, z)
    scene.add(l)
    lamps.push(l)
  }
  scene.add(new T.HemisphereLight(0xcce6ff, 0x776968, 0.92))
  light(0xffedcd, 3.72, 2.8, 4.3, -3.2)
  light(0x96ccff, 1.53, -4, 1, 2)
  light(0x61bcff, 1.49, 1.5, 2, 3)
  light(0xfc8b43, 1.23, -2, -0.2, -1.9)
  // Fit the key light to one bearing. A ship-wide shadow map would put
  // the smallest vents, deck seam and muzzle lips in the same texel.
  const key = lamps[0]
  const resting = key.position.clone()
  const arm = new T.Vector3()
  scene.add(key.target)
  renderer.shadowMap.type = T.PCFShadowMap
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.radius = 2.4
  key.shadow.bias = -0.000012
  function lightMount(point, gauge) {
    const shadow = key.shadow
    const reach = gauge * 8
    const view = shadow.camera
    if (view.right !== reach) {
      Object.assign(view, { left: -reach, bottom: -reach, top: reach, right: reach, near: 1, far: 29 })
      view.updateProjectionMatrix()
      shadow.normalBias = gauge * 0.0045
    }
    // Rake light across either deck. Keep the penumbra under the gun
    // when the pilot turns from the dorsal cradle to the ventral bank.
    arm.set(-1, 0.41, 0.57).applyQuaternion(cam.quaternion).addScaledVector(cam.up, 0.47).setLength(15)
    key.target.position.copy(point)
    key.position.copy(point).add(arm)
    renderer.shadowMap.enabled = key.castShadow = true
    scene.traverseVisible((item) => {
      if (item.isMesh && item.material?.isMeshStandardMaterial) item.castShadow = item.receiveShadow = true
    })
  }
  function restLight() {
    if (!key.castShadow) return
    renderer.shadowMap.enabled = key.castShadow = false
    key.position.copy(resting)
    key.target.position.set(0, 0, 0)
  }
  const lighting = [
    [
      [0xffedcd, 3.72],
      [0x96ccff, 1.53],
      [0x61bcff, 1.49],
      [0xfc8b43, 1.23],
    ],
    [
      [0xffa54c, 5],
      [0xfbd6bd, 0.75],
      [0xa0d7ff, 1.5],
      [0xff5423, 2.6],
    ],
    [
      [0x9fccff, 1.5],
      [0x8d9eff, 1.24],
      [0x3ccffa, 0.88],
      [0x9042ff, 2.62],
    ],
  ]
  let room = 0
  const ships = new Map()
  const frameDistance = orbitFramer()
  const mounts = batteries(scene)
  let previewRack
  let id = -1,
    model,
    angle = 0,
    pitch = 0.31,
    zoom = 1
  const initialPitch = (i) => ({ 8: 0.15, 17: 0.72, 19: 0.59, 20: 0.26, 21: 0.4 })[i] ?? 0.33
  function select(index, fit = 0, livery = 0, setup = 0, previewSlots) {
    previewRack = previewSlots
    if (room !== setup && lighting[setup]) {
      room = setup
      for (const [i, [color, power]] of lighting[room].entries()) {
        lamps[i].color.setHex(color)
        lamps[i].intensity = power
      }
      renderer.toneMappingExposure = [1.13, 1.14, 0.98][room]
    }
    if (id !== index) {
      id = index
      if (model) scene.remove(model)
      model = rememberModel(ships, index, () =>
        wovenForms.includes(index) ? seamHull(index) : hull(index),
      )
      scene.add(model)
      angle = 0
      pitch = initialPitch(index)
      zoom = 1
    }
    model.userData.setFit(fit, livery)
    return model.userData.detail
  }
  function resize(width, height, dpr = 1) {
    if (width <= 0 || height <= 0) return
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    cam.setViewOffset(width, height, -width * 0.047, height * 0.04, width, height)
    cam.updateProjectionMatrix()
  }
  function draw(t, rotation = 0) {
    if (!model) return
    const view = T.MathUtils.degToRad(cam.fov * 0.5)
    const size =
      [
        3.45, 4.05, 3.82, 3.95, 3.89, 3.93, 5.08, 4.93, 6.18, 3.93, 4.25, 4.82, 4.2, 4.52, 6.57, 4.57,
        4.21, 4.21, 4.87, 4.13, 5.18, 4.58,
      ][id] ??
      ([4.13, 5.52, 5.57, 6.33][id - 7615] || 4.21)
    const nominal = Math.max(size, 6.42 / cam.aspect) / Math.tan(view)
    const safe = previewRack?.close ? 0 : frameDistance(model.children[0], cam, pitch)
    const d = Math.max(nominal, safe) * zoom
    const near = previewRack?.close ? 0.003 : 0.08
    const far = Math.max(175, d + 15)
    if (cam.near !== near || cam.far !== far) {
      cam.near = near
      cam.far = far
      cam.updateProjectionMatrix()
    }
    cam.up.set(0, 1, 0)
    cam.position
      .set(...workshopAxis)
      .normalize()
      .multiplyScalar(d)
    cam.lookAt(0, 0, 0)
    model.rotation.order = 'YXZ'
    model.rotation.set(
      pitch,
      angle +
        rotation +
        ({
          7615: -1,
          7616: -0.916,
          7617: -1.07,
          7618: -1.1,
          8: -1.63,
          11: -0.37,
          13: -1.21,
          14: -1.38,
          15: -1.0,
          17: -1.17,
          18: -0.28,
          19: -1.25,
          20: -0.16,
          21: -1.13,
        }[id] || 0),
      workshopRoll,
    )
    model.userData.animate(t, 0)
    mounts.inspect(model, previewRack, t)
    if (
      !previewRack?.close ||
      !mounts.frameGun(model, previewRack, cam, angle + rotation + 0.63, pitch, zoom, lightMount)
    )
      restLight()
    renderer.render(scene, cam)
  }
  function rotate(a, b) {
    angle += a
    pitch = T.MathUtils.clamp(pitch + b, -1.43, 1.43)
  }
  function dolly(n) {
    zoom = T.MathUtils.clamp(zoom * n, 0.53, 1.63)
  }
  function home() {
    angle = 0
    pitch = initialPitch(id)
    zoom = 1
  }
  function release() {
    mounts.dispose()
    key.shadow.dispose()
    for (const h of ships.values()) h.userData.release?.()
    renderer.dispose()
  }
  function flank(side) {
    if (previewRack?.close) previewRack.side = side
  }
  return { select, resize, draw, rotate, dolly, home, flank, release, renderer }
}

export function inspector(game, chart) {
  let preview,
    model,
    fit,
    frame,
    el,
    canvas,
    compare,
    tour,
    loft,
    lens,
    opening,
    staticHolder,
    tool,
    bad = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let drag,
    phase = 0,
    auto = true,
    stamp = 0,
    resize
  function start() {
    tour = document.createElement('a')
    tour.className = 'titan-look'
    tour.target = '_blank'
    tour.rel = 'noopener noreferrer'
    tour.innerHTML = icon('play', 14) + '<span>巡览</span>'
    compare = document.createElement('button')
    compare.type = 'button'
    compare.className = 'open-loft'
    compare.innerHTML = icon('ruler', 16) + '<span>同尺对照</span>'
    compare.title = '等比例对照舰船、星门和空间站'
    compare.addEventListener('click', async () => {
      if (loft || opening || !game || !el || !preview) return
      opening = true
      compare.disabled = true
      const holder = el
      try {
        const { openLoft } = await import('./loft.js')
        if (el !== holder || !el.isConnected) return
        drag = null
        loft = openLoft(preview, game, { id: model, fit, paint: +el.dataset.paint || 0, chart }, () => {
          loft = null
          if (!el) return
          el.prepend(canvas)
          preview.resize(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1))
          compare.focus({ preventScroll: true })
        })
      } finally {
        compare.disabled = false
        opening = false
      }
    })
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-label', '拖动旋转，滚轮缩放，双击重置')
    canvas.title = '拖动旋转 · 滚轮缩放 · 双击重置'
    canvas.addEventListener('pointerdown', (e) => {
      if (loft || e.button !== 0) return
      drag = [e.clientX, e.clientY]
      canvas.setPointerCapture(e.pointerId)
      auto = false
    })
    canvas.addEventListener('pointermove', (e) => {
      if (loft || !drag) return
      if (tool) {
        tool.yaw -= (e.clientX - drag[0]) * 0.009
        tool.pitch = T.MathUtils.clamp(tool.pitch + (e.clientY - drag[1]) * 0.009, -2.43, 1.2)
      } else preview.rotate((e.clientX - drag[0]) * 0.009, (e.clientY - drag[1]) * 0.009)
      drag = [e.clientX, e.clientY]
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (loft) return
        e.preventDefault()
        if (tool) tool.zoom = T.MathUtils.clamp(tool.zoom * Math.exp(-e.deltaY * 0.001), 0.65, 2.6)
        else preview.dolly(Math.exp(e.deltaY * 0.001))
      },
      { passive: false },
    )
    for (const event of ['lostpointercapture', 'pointercancel', 'pointerup'])
      canvas.addEventListener(event, () => (drag = null))
    canvas.addEventListener('dblclick', () => {
      if (loft) return
      if (tool) Object.assign(tool, { yaw: 0, pitch: 0, zoom: 1 })
      else preview.home()
      phase = 0
      auto = el?.dataset.optic !== '1'
    })
    try {
      preview = studio(canvas)
    } catch {
      bad = true
      return
    }
    resize = new ResizeObserver(() => {
      if (el && !loft && !lens)
        preview.resize(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1))
    })
  }
  // Reuse the actual fitting canvas. No second context, duplicate hull
  // request, separate specimen or change to the pilot's fitting.
  function enlarge(event) {
    if (loft || opening || lens || !el?.isConnected || !preview || el.dataset.optic !== '1') return
    const origin = event.currentTarget
    const holder = el
    const modal = document.createElement('dialog')
    modal.className = 'ft-lens'
    modal.setAttribute('aria-label', '炮位全景')
    const button = (cmd, name, label) =>
      `<button type="button" data-lens="${cmd}" title="${label}" aria-label="${label}">${icon(name, 18)}</button>`
    modal.innerHTML = `<header><div><small></small><strong></strong></div>${button('dismiss', 'close', '返回装配')}</header>
      <div class="ft-lens-controls">
        <button type="button" data-lens="swap">${icon('orbit', 17)}<span></span></button>
        ${button('out', 'minus', '缩小')}${button('home', 'reset', '复位')}${button('in', 'plus', '放大')}
      </div>`
    const label = holder.parentElement.querySelector('.ft-callout')?.textContent
    modal.querySelector('strong').textContent = label
    const simulated = holder.closest('.simulation') ? '试装 · ' : ''
    const side = Number(holder.dataset.side) === -1 ? -1 : 1
    const update = () => {
      modal.querySelector('small').textContent = simulated + (lens.side === 1 ? '舰背炮位' : '舰腹炮位')
      modal.querySelector('button span').textContent = lens.side === 1 ? '看舰腹' : '看舰背'
      preview.flank(lens.side)
    }
    const fitLens = () => {
      if (lens) preview.resize(modal.clientWidth, modal.clientHeight, Math.min(2, devicePixelRatio || 1))
    }
    const observer = new ResizeObserver(fitLens)
    const close = () => {
      if (lens?.close !== close) return
      observer.disconnect()
      lens = null
      drag = null
      preview.flank(side)
      if (modal.open) modal.close()
      modal.remove()
      if (el === holder && holder.isConnected) {
        holder.prepend(canvas)
        preview.resize(holder.clientWidth, holder.clientHeight, Math.min(2, devicePixelRatio || 1))
        origin.focus({ preventScroll: true })
      }
    }
    lens = { side, close, key: holder.dataset.aimSeat, label }
    drag = null
    auto = false
    modal.addEventListener('cancel', close)
    modal.addEventListener('close', close)
    modal.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    })
    modal.addEventListener('click', (e) => {
      const cmd = e.target.closest('button')?.dataset.lens
      if (cmd === 'dismiss') return close()
      if (cmd === 'swap') {
        lens.side *= -1
        update()
      }
      if (cmd === 'out') preview.dolly(1.22)
      if (cmd === 'in') preview.dolly(1 / 1.22)
      if (cmd === 'home') preview.home()
    })
    document.body.append(modal)
    modal.prepend(canvas)
    update()
    modal.showModal()
    observer.observe(modal)
    fitLens()
  }
  // Lend the existing dock canvas to one inspection at a time. Static
  // previews have the same lifecycle even when no renderer could be made.
  async function inspect(source) {
    const holder = el || staticHolder
    if (loft || opening || !holder?.isConnected || !game?.self) return
    const focus = document.activeElement
    const captain = game.id
    opening = true
    try {
      const { openCutaway } = await import('./cutaway.js')
      if (!holder.isConnected || holder !== (el || staticHolder) || captain !== game.id) return
      drag = null
      loft = openCutaway(el ? preview?.renderer : null, game, source, () => {
        loft = null
        if (el?.isConnected) {
          el.prepend(canvas)
          preview.resize(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1))
        }
        if (focus?.isConnected) focus.focus({ preventScroll: true })
      })
    } finally {
      opening = false
    }
  }
  // Share one WebGL context with the hull viewer and hand it back on tab
  // change. Keep the Cycles view in place until the first full 3D frame.
  async function component(holder) {
    if (el === holder) return
    const paired = holder.dataset.pair != null
    const assembly = holder.dataset.press != null
    const casting = holder.dataset.casting != null
    const last = paired && tool?.paired ? tool : null
    if (assembly && holder.pressFault) {
      holder.dataset.pressFault = 'failed'
      if (el) stop()
      return
    }
    if (casting && holder.castFault === 'failed') {
      if (el) stop()
      return
    }
    if (casting) holder.castFault = ''
    stop()
    el = holder
    model = -1
    const request = new AbortController()
    const local = {
      request,
      paired,
      reset: holder.dataset.reset,
      yaw: last?.yaw ?? 0,
      pitch: last?.pitch ?? 0,
      zoom: last?.zoom ?? 1,
      open: +holder.dataset.explode || 0,
    }
    tool = local
    if (!last) auto = true
    const valid = () => tool === local && el === holder && holder.isConnected && !request.signal.aborted
    try {
      const { componentStage, pairedStage } = await import('./driveglass.js')
      if (!valid()) return
      const processPose = assembly && (await import('./pressrig.js')).processPose
      if (!valid()) return
      const stage = (local.stage = (paired ? pairedStage : componentStage)(preview.renderer, assembly))
      const source = paired
        ? holder.dataset.pair.split(',').map(Number)
        : holder.dataset.equipment != null
          ? +holder.dataset.equipment
          : 100 + Number(holder.dataset.resonator)
      const record = await stage.load(source, request.signal)
      if (!record || !valid()) return
      if (assembly || casting) holder.partNames = record.parts.map((p) => p.role)
      if (casting && +holder.dataset.aircraft > 0) {
        const { flightBench } = await import('./flightbench.js')
        if (!valid()) return
        local.flight = flightBench(stage, preview.renderer, holder, Number(holder.dataset.aircraft))
      }
      const viewer = local.flight || stage
      holder.append(canvas)
      const pointer = casting ? castTouch(viewer, holder, canvas, request.signal) : null
      local.resize = new ResizeObserver(() => stage.resize(holder.clientWidth, holder.clientHeight))
      local.resize.observe(holder)
      stage.resize(holder.clientWidth, holder.clientHeight)
      let now = last?.now ?? 0,
        tilt = last?.tilt ?? 0
      function step(ms) {
        if (!valid()) {
          if (tool === local) stop()
          return
        }
        frame = requestAnimationFrame(step)
        if (document.hidden || ms - stamp < 32 || holder.clientWidth === 0 || holder.clientHeight === 0)
          return
        const dt = Math.min(0.08, Math.max(0, (ms - stamp) / 1000))
        stamp = ms
        if (paired && local.reset !== holder.dataset.reset) {
          Object.assign(local, { yaw: 0, pitch: 0, zoom: 1, reset: holder.dataset.reset })
          now = tilt = 0
          auto = true
        }
        let target = +holder.dataset.explode || 0,
          cut = 0
        if ((assembly || casting) && local.reset !== holder.dataset.reset) {
          Object.assign(local, { yaw: 0, pitch: 0, zoom: 1, reset: holder.dataset.reset })
          auto = true
        }
        if (assembly && holder.dataset.inspect !== '1') {
          const clock = game?.now?.() ?? Date.now() / 1000
          if (local.second !== clock) {
            local.second = clock
            local.since = ms
          }
          const pose = processPose(
            +holder.dataset.builtFrom,
            +holder.dataset.builtTo,
            clock + Math.min(0.999, (ms - local.since) * 0.001),
            target,
            reduced.matches,
          )
          target = pose.apart
          cut = pose.cut
        }
        local.open += (target - local.open) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 9))
        if (!reduced.matches) {
          now += dt
          if (auto) tilt = Math.sin(now * 0.21) * 0.31
        }
        local.now = now
        local.tilt = tilt
        viewer.draw({
          still: reduced.matches,
          apart: local.open,
          t: now,
          yaw: local.yaw + tilt,
          pitch: local.pitch,
          zoom: local.zoom,
          chosen:
            (assembly || casting) && holder.dataset.inspect === '1' ? holder.dataset.role || '' : '',
          solo: !!(
            (assembly || casting) &&
            holder.dataset.inspect === '1' &&
            holder.dataset.solo === '1'
          ),
          power: 0.29 + cut * 0.45,
          cut,
        })
        if (!holder.dataset.mounted) holder.dataset.mounted = '1'
        pointer?.(ms)
      }
      frame = requestAnimationFrame(step)
    } catch {
      if (tool === local) {
        if (assembly && valid()) {
          // Do not redownload a damaged rig on every network tick.
          holder.pressFault = true
          holder.dataset.pressFault = 'failed'
        }
        if (casting && valid()) holder.castFault = 'failed'
        stop()
      }
    }
  }
  function stop() {
    lens?.close()
    if (tool) {
      tool.request.abort()
      tool.resize?.disconnect()
      tool.flight?.dispose()
      tool.stage?.dispose()
      if (el) delete el.dataset.mounted
      tool = null
      drag = null
    }
    loft?.()
    staticHolder = null
    compare?.remove()
    tour?.remove()
    if (frame) cancelAnimationFrame(frame)
    resize?.disconnect()
    canvas?.remove()
    el = null
    frame = 0
  }
  function attach(holder, id, style, disable = false) {
    if (holder?.dataset.equipment != null) {
      const thumb = holder.querySelector('img')
      const file = holder.dataset.explode === '1' ? holder.dataset.open : holder.dataset.whole
      if (thumb && file && thumb.getAttribute('src') !== file) thumb.src = file
    }
    if (holder?.dataset.resonator != null) {
      const thumb = holder.querySelector('img')
      const file =
        'media/resonance/' +
        holder.dataset.resonator +
        (holder.dataset.explode === '1' ? '-open' : '') +
        '.webp'
      if (thumb && thumb.getAttribute('src') !== file) thumb.src = file
    }
    if (holder && !bad && !disable && !preview) start()
    if (!holder || disable || !preview) {
      if (holder?.dataset.casting && holder.castFault !== 'failed') holder.castFault = 'static'
      if (holder && staticHolder === holder) return
      stop()
      staticHolder = holder
      return
    }
    if (holder.dataset.resonator != null || holder.dataset.equipment != null || holder.dataset.pair != null)
      return component(holder)
    if (tool) stop()
    if (model !== id) {
      model = id
      phase = 0
      auto = true
    }
    fit = style
    const close = holder.dataset.optic === '1'
    const launch = close && holder.parentElement?.querySelector('.ft-enlarge')
    if (launch) launch.onclick = enlarge
    if (
      lens &&
      (!close ||
        el !== holder ||
        lens.key !== holder.dataset.aimSeat ||
        lens.label !== holder.parentElement?.querySelector('.ft-callout')?.textContent)
    )
      lens.close()
    if (el?.dataset.optic !== holder.dataset.optic || compare.hidden !== close) {
      phase = 0
      auto = !close
      preview.home()
    }
    compare.hidden = close
    const ship = !close && game?.catalog && vesselInfo(id, game.catalog)
    const comparison = flightUrl(ship)
    if (
      comparison ||
      ship?.family === '泰坦' ||
      ['CV', 'CC', 'SC', 'XC', 'DN', 'ND', 'XD', 'LC'].includes(ship?.line)
    ) {
      const paint = game.catalog.paints?.[holder.dataset.paint] ? Number(holder.dataset.paint) : 0
      const sun = [1, 2].includes(+holder.dataset.light) ? +holder.dataset.light : 0
      // This second tab is a guest view. Only the public hull, lighting
      // and finish travel with it. The pilot keeps the current session.
      const href = comparison
        ? '/' + comparison
        : '/showroom.html#' + encodeURIComponent(ship.code) + '/5334/ship/' + sun + '/' + paint + '/tour'
      if (tour.getAttribute('href') !== href) {
        tour.setAttribute('href', href)
        tour.querySelector('span').textContent = comparison ? '同级' : '巡览'
        tour.title = comparison ? '在新标签页对照' + ship.family : '在新标签页巡览' + ship.name
        tour.setAttribute('aria-label', tour.title)
      }
      if (el === holder && tour.parentNode !== el) el.append(tour)
    } else {
      tour.remove()
      tour.removeAttribute('href')
    }
    preview.select(id, fit, +holder.dataset.paint || 0, +holder.dataset.light || 0, {
      close,
      side: lens?.side ?? (Number(holder.dataset.side) === -1 ? -1 : 1),
      sockets: holder.dataset.hardpoints,
      swivels: holder.dataset.swivels,
      seat: +holder.dataset.aimSeat,
      km: +holder.dataset.vesselKm,
    })
    if (el === holder) return
    stop()
    el = holder
    el.append(canvas, compare)
    if (tour.hasAttribute('href')) el.append(tour)
    resize.observe(el)
    preview.resize(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1))
    function step(ms) {
      if (!el?.isConnected) return stop()
      frame = requestAnimationFrame(step)
      if (loft || ms - stamp < 29) return
      const dt = Math.min(0.1, (ms - stamp) / 1000)
      stamp = ms
      if (auto && !reduced.matches) phase += dt * 0.12
      preview.draw(ms / 1000, phase)
    }
    frame = requestAnimationFrame(step)
  }
  return { attach, stop, inspect }
}
