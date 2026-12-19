// Optional offline theatre. Capture the actual WebGL rig from the isolated gallery.
// Requires Node, Go, Chrome, Playwright and FFmpeg. No pilot credentials or remote traffic.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const { chromium } = await import(join(process.cwd(), 'node_modules/playwright/index.mjs'))
const out = resolve(process.argv[2])
const medical = process.argv.includes('--triage')
const industrial = process.argv.includes('--industry')
assert(!(medical && industrial))
const lastFrame = industrial ? 624 : 144
const only = process.argv.slice(3).filter((arg) => !['--triage', '--industry'].includes(arg))
const all = !only.length
await mkdir(out)
const temporary = await mkdtemp(join(tmpdir(), 'dread-stage-'))
let server, browser
try {
  const exe = join(temporary, 'server')
  execFileSync('go', ['build', '-trimpath', '-o', exe, './cmd/server'])
  server = spawn(exe, ['-data', join(temporary, 'data'), '-addr', '127.0.0.1:0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const [log] = await once(server.stderr, 'data')
  const url = log.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
  assert.ok(url)
  server.stderr.resume()
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal'],
  })
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  p.on('websocket', (ws) => errors.push(ws.url()))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await p.route(url + 'proof', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><style>body{margin:0}main,canvas{width:100vw;height:100vh}</style><main><canvas></canvas></main>',
    }),
  )
  await p.goto(url + 'proof')
  const fleet = await p.evaluate(
    async ({ medical, industrial, lastFrame }) => {
      const T = await import('three')
      const { lightStage } = await import('/showlight.js')
      const { hullTour } = await import('/titancamera.js')
      const { strokeSeconds } = await import('/heatwings.js')
      if (Math.round(30 * strokeSeconds) !== 144) throw Error('Update frame sampling')
      const { description } = await import('/loftframe.js')
      const { shipModel } = await import('/shipkeys.js')
      const catalog = await (await fetch('/catalog.json')).json()
      const manifest = await (await fetch('/media/hulls/manifest.json')).json()
      const fleet = catalog.hulls
        .map((h, i) => [h, i])
        .filter(([h]) => {
          const path = hullTour(h.code)
          return path?.siege && path.medical === medical && path.industrial === industrial
        })
        .map(([h, i]) => {
          const plate = manifest[shipModel(i)]
          return {
            index: i,
            code: h.code,
            name: h.name,
            group: h.group,
            family: h.family,
            length: h.length,
            panel: industrial
              ? plate.kilns.filter((b) => !b.period).length
              : (medical ? plate.projectors : plate.vanes).length,
            ...(industrial ? { periods: plate.kilns.filter((b) => b.period).map((b) => b.period) } : {}),
            drives: plate.drives.length,
            model: shipModel(i),
            steps: hullTour(h.code).points.map((p) => [p.id, p.name]),
          }
        })
      const canvas = document.querySelector('canvas')
      const stage = lightStage(canvas, catalog)
      const screen = document.createElement('canvas')
      const W = (screen.width = 1600),
        H = (screen.height = 900)
      const c = screen.getContext('2d', { alpha: false })
      const gl = canvas.getContext('webgl2')
      let world, eye, rig, model, sky
      const draw = stage.renderer.render.bind(stage.renderer)
      stage.renderer.render = (a, b) => {
        world = a
        eye = b
        draw(a, b)
      }
      const tick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const backdrops = await Promise.all(
        ['dawn', 'ember', 'equinox'].map(async (s) => {
          const sky = new Image()
          sky.src = '/media/' + s + '.webp'
          await sky.decode()
          const image = document.createElement('canvas')
          image.width = W
          image.height = H
          const g = image.getContext('2d')
          g.fillStyle = '#050b14'
          g.fillRect(0, 0, W, H)
          const k = Math.max(W / sky.width, H / sky.height)
          const x = sky.width * k,
            y = sky.height * k
          g.globalAlpha = 0.59
          g.drawImage(sky, (W - x) * 0.5, (H - y) * 0.5, x, y)
          const shadow = g.createRadialGradient(W * 0.49, H * 0.38, H * 0.21, W * 0.5, H * 0.46, W * 0.6)
          shadow.addColorStop(0, '#02050c00')
          shadow.addColorStop(1, '#00040ed9')
          g.globalAlpha = 1
          g.fillStyle = shadow
          g.fillRect(0, 0, W, H)
          return image
        }),
      )
      const snap = (fmt = 'webp', q = 0.91) => {
        if (gl.isContextLost() || gl.getError()) throw Error('WebGL')
        c.drawImage(sky, 0, 0)
        c.drawImage(canvas, 0, 0)
        return screen.toDataURL('image/' + fmt, q).split(',')[1]
      }
      window.studio = async (info) => {
        const plate = description('s' + info.model, 1, catalog)
        const n = info.index - (industrial ? 150 : medical ? 180 : 156)
        const theme = industrial
          ? [2, 0, 1, 2, 0, 1][n]
          : medical
            ? [0, 1, 0, 2, 1, 0][n]
            : [0, 1, 0, 2, 1, 0, 0, 2, 1, 0, 2, 2, 0, 1, 0, 0][n]
        sky = backdrops[theme]
        stage.setSun(theme)
        if (!(await stage.select(plate, 'side'))) throw Error('install ' + info.code)
        world.traverse((o) => {
          if (
            o.userData.siegeTravel &&
            !!o.userData.medical === medical &&
            !!o.userData.industrial === industrial
          )
            model = o
        })
        rig = model.parent
        if (plate.part !== info.code || !model.userData.detailed()) throw Error('wrong model')
        const focus = eye.clone()
        const pose = industrial
          ? new T.Euler(
              [0.47, 0.56, 0.31, 0.34, 0.53, 0.46][n],
              [-0.53, -0.67, -0.56, -0.34, -0.65, -0.47][n],
              [0.07, 0.08, -0.06, 0.06, -0.044, -0.094][n],
              'XYZ',
            )
          : medical
            ? new T.Euler(
                [0.31, 0.45, 0.55, 0.46, 0.36, 0.56][n],
                [-0.47, -0.65, -0.54, -0.71, -0.55, -0.41][n],
                [0.036, 0.092, 0.033, 0.151, 0.01, -0.046][n],
                'XYZ',
              )
            : new T.Euler(
                0.244 + 0.067 * (n % 3),
                [-0.361, 0.242, -0.162, 0.333][n % 4],
                [0.046, 0.074, -0.065, 0.08][n % 4],
                'XYZ',
              )
        const m = new T.Matrix4().makeRotationFromEuler(pose)
        const v = new T.Vector3()
        const tan = Math.tan((focus.fov * Math.PI) / 360)
        const fx = tan * focus.aspect * 0.862,
          fy = tan * 0.85
        // One shared crop for every position, measured in the rotating ship's local frame.
        let xp = -Infinity,
          xn = -Infinity,
          yp = -Infinity,
          yn = -Infinity
        function frame(values, factor) {
          for (let k = 0; k < values.length; k += 3) {
            v.fromArray(values, k).multiplyScalar(factor).applyMatrix4(m)
            xp = Math.max(xp, v.z + v.x / fx)
            xn = Math.max(xn, v.z - v.x / fx)
            yp = Math.max(yp, v.z + v.y / fy)
            yn = Math.max(yn, v.z - v.y / fy)
          }
        }
        frame(plate.coords, 10 / plate.span)
        // During the 20.8 second industrial cycle each rotor travels a whole
        // number of revolutions. Sample the integrated speed during both ramps.
        function place(i) {
          const time = i / 30
          if (!industrial) return model.userData.previewSiege(i / 144)
          const remaining = (lastFrame - i) / 30
          const speed = Math.min(1, time / strokeSeconds, remaining / strokeSeconds)
          const turn =
            i < 144
              ? (time * speed) / 2
              : i > lastFrame - 144
                ? 16 - (remaining * speed) / 2
                : time - strokeSeconds / 2
          model.userData.previewSiege(speed, turn, true)
        }
        for (let i = 0; i <= lastFrame; i++) {
          place(i)
          frame(model.userData.siegeExtents(), 1)
        }
        const center = new T.Vector3((xn - xp) * fx * 0.5, (yn - yp) * fy * 0.5, 0)
        focus.position.z = Math.max(xp + xn, yp + yn) * 0.5
        window.exhibit = (i, video = false) => {
          place(i)
          model.userData.animate(200 + i / 30, 0)
          rig.position.copy(center)
          rig.rotation.copy(pose)
          draw(world, focus)
          return video ? snap('jpeg', 0.975) : snap()
        }
        window.detail = async (id) => {
          if (industrial) place(312)
          stage.home(id)
          await tick()
          draw(world, eye)
          return snap('webp', 0.864)
        }
        return [focus.position.z, ...center.toArray()]
      }
      return fleet
    },
    { medical, industrial, lastFrame },
  )
  assert.equal(fleet.length, medical || industrial ? 6 : 16)
  assert(
    only.every((code) => fleet.some((h) => h.code === code)),
    'Unknown ship',
  )
  await writeFile(join(out, 'roster.json'), JSON.stringify(fleet, null, 2) + '\n')
  for (const info of fleet) {
    if (!all && !only.includes(info.code)) continue
    const begin = Date.now()
    const result = await p.evaluate((o) => window.studio(o), info)
    const dest = (type) => join(out, info.code + '-' + type)
    const image = async (suffix, b) => writeFile(dest(suffix + '.webp'), Buffer.from(b, 'base64'))
    const frame = (i, video = false) => p.evaluate(([i, v]) => window.exhibit(i, v), [i, video])
    await image('closed', await frame(0))
    await image('open', await frame(144))
    const video = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-n',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-framerate',
        '30',
        '-i',
        '-',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-preset',
        'medium',
        '-crf',
        '17',
        '-g',
        '48',
        '-keyint_min',
        '48',
        '-sc_threshold',
        '0',
        '-movflags',
        '+faststart',
        '-pix_fmt',
        'yuv420p',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709',
        '-f',
        'mp4',
        dest('stroke.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = once(video, 'exit')
    try {
      for (let i = 0; i <= lastFrame; i++)
        if (!video.stdin.write(Buffer.from(await frame(i, true), 'base64'))) await once(video.stdin, 'drain')
    } finally {
      video.stdin.end()
    }
    assert.equal((await done)[0], 0)
    for (const [key] of info.steps) await image(key, await p.evaluate((k) => window.detail(k), key))
    const metrics = JSON.parse(
      execFileSync('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'stream=nb_frames,width,height,r_frame_rate',
        '-of',
        'json',
        dest('stroke.mp4'),
      ]),
    ).streams[0]
    assert.deepEqual(
      {
        width: metrics.width,
        height: metrics.height,
        r_frame_rate: metrics.r_frame_rate,
        nb_frames: metrics.nb_frames,
      },
      { width: 1600, height: 900, r_frame_rate: '30/1', nb_frames: String(lastFrame + 1) },
    )
    console.log(
      info.code,
      info.name,
      info.panel,
      'hinges',
      result.map((x) => x.toFixed(2)).join(' '),
      Date.now() - begin,
      'ms',
    )
    assert.deepEqual(errors, [])
  }
  const result = await (await fetch(url + 'health')).json()
  assert.equal(result.online, 0)
  assert.equal(result.saveErrors, 0)
  console.log('PASS', lastFrame + 1, 'positions per ship, zero pilots, no sockets, Chrome', browser.version())
} finally {
  await browser?.close()
  if (server && server.exitCode == null && server.signalCode == null) {
    const exit = once(server, 'exit')
    server.kill('SIGTERM')
    await exit
  }
  await rm(temporary, { recursive: true })
}
