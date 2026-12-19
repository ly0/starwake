// Capture a private game's rendered frame stream and its own Web Audio
// mix. No access to the host desktop, its speakers, or a microphone.
// No simulation changes, debug endpoints or frame-by-frame state injection.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
export async function prepare(p) {
  await p.addInitScript(() => {
    const orig = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      const result = orig.apply(this, args)
      if (args[0] === this.context.destination && !window.filmSource) {
        window.filmSource = this.context.createMediaStreamDestination()
        orig.call(this, window.filmSource)
      }
      return result
    }
  })
}

export async function record(p, folder, fn, buffers = null) {
  const session = await p.context().newCDPSession(p)
  const images = []
  const dir = resolve(folder)
  mkdirSync(dir, { recursive: true })
  const { width, height } = p.viewportSize()
  const ack = (sessionId) => session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  const snap = ({ data, metadata, sessionId }) => {
    ack(sessionId)
    const name = 'still-' + images.length + '.jpg'
    const t = metadata.timestamp || Date.now() / 1000
    if (buffers) buffers.push(Buffer.from(data, 'base64'))
    else writeFileSync(join(dir, name), Buffer.from(data, 'base64'))
    images.push({ name, t })
  }
  session.on('Page.screencastFrame', snap)
  // A pilot loaded directly into a dock has not interacted with the page.
  // Give Web Audio a user gesture without issuing a ship command.
  if (!(await p.evaluate(() => window.filmSource?.stream.active))) await p.keyboard.press('Shift')
  await p.waitForFunction(() => window.filmSource?.stream.active)
  const start = await p.evaluate(() => {
    const capture = (window.filmTake = new MediaRecorder(window.filmSource.stream, {
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 160000,
    }))
    const chunks = []
    capture.ondataavailable = (ev) => chunks.push(ev.data)
    window.filmAudio = new Promise((ok) => {
      capture.onstop = () => {
        const reader = new FileReader()
        reader.onload = () => ok(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }))
      }
    })
    capture.start(500)
    return (performance.timeOrigin + performance.now()) / 1000
  })
  await session.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 93,
    maxWidth: width,
    maxHeight: height,
    everyNthFrame: 1,
  })
  const marks = []
  const mark = (name) => marks.push([name, Date.now() / 1000 - start, images.length])
  try {
    await fn(mark)
  } finally {
    await session.send('Page.stopScreencast')
    session.removeListener('Page.screencastFrame', snap)
    const end = await p.evaluate(() => {
      window.filmTake.stop()
      return (performance.timeOrigin + performance.now()) / 1000
    })
    const audio = await p.evaluate(() => window.filmAudio)
    writeFileSync(join(dir, 'score.webm'), Buffer.from(audio, 'base64'))
    await session.detach()
    if (images.length > 2) {
      let top = 0
      const onset = images[0].t - start
      const length = end - start
      const data = images
        .map(({ name, t }, i) => {
          const dt = Math.max(0.001, (images[i + 1]?.t ?? end) - (i === 0 ? start : t))
          top = Math.max(dt, top)
          return `file '${name}'\noption framerate 1000\nduration ${dt.toFixed(5)}\n`
        })
        .join('')
      if (!buffers) writeFileSync(
        join(dir, 'frames.ffconcat'),
        'ffconcat version 1.0\n' + data + `file '${images.at(-1).name}'\noption framerate 1000\n`,
      )
      writeFileSync(join(dir, 'timing.json'), JSON.stringify({ length, start, end, marks, images }))
      console.log(
        'RECORD',
        folder,
        marks,
        images.length,
        'frames',
        length.toFixed(3),
        's',
        (images.length / length).toFixed(2),
        'fps, max dt',
        top.toFixed(3),
        'offset',
        onset.toFixed(3),
        'audio',
        audio.length,
      )
    }
  }
}

// Short reels can keep their JPEG frames in RAM. Use the timestamp of
// each frame boundary, as in the concat + fps=60 path. Repeating the last
// real exposure across gaps avoids playing a slow device in fast motion.
export async function encodeMemory(folder, out, buffers) {
  const dir = resolve(folder)
  const { start, end, images } = JSON.parse(readFileSync(join(dir, 'timing.json'), 'utf8'))
  if (images.length !== buffers.length || images.length < 3) throw new Error('incomplete film')
  function* frames() {
    let n = 0
    for (let i=0; i<images.length; i++) {
      const until = Math.round(60 * ((images[i+1]?.t ?? end) - start))
      while (n < until) {
        yield buffers[i]
        n++
      }
      buffers[i] = null
    }
  }
  const args = [
    '-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0',
    '-i','score.webm','-vf','format=yuv420p,setsar=1','-c:v','libx264','-preset','fast','-crf','20',
    '-maxrate','10M','-bufsize','16M','-pix_fmt','yuv420p','-threads','8','-c:a','aac','-b:a','192k',
    '-movflags','+faststart','-shortest',resolve(out)
  ]
  console.log('RAM film',buffers.length,'frames',buffers.reduce((n,b)=>n+b.length,0),'bytes')
  const child=spawn('ffmpeg',args,{cwd:dir,stdio:['pipe','ignore','inherit']})
  const [[status]]=await Promise.all([once(child,'close'),pipeline(Readable.from(frames()),child.stdin)])
  if(status!==0) throw new Error('film encoding failed, exit '+status)
}

export function encode(folder, out, delivery = false) {
  const dest = resolve(out)
  const dir = resolve(folder)
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'frames.ffconcat',
      '-i',
      'score.webm',
      '-vf',
      'fps=fps=60:round=near,format=yuv420p,setsar=1',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      delivery ? '20' : '16',
      ...(delivery ? ['-maxrate', '10M', '-bufsize', '16M'] : []),
      '-pix_fmt',
      'yuv420p',
      '-threads',
      '8',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      '-shortest',
      dest,
    ],
    { cwd: dir },
  )
  console.log('Saved', dest)
}

// Preserve every frame and audio packet. Chapters are derived from the
// observed handover events, not from their estimated time of arrival.
export function publishJourney(folder, rawFile, out) {
  const labels = {
    departures: '岚港 · 规划航线',
    launch: '折航至避风塘星门',
    docked: '双泽自由港 · 停靠',
  }
  return chapters(
    folder,
    rawFile,
    out,
    '星潮 · 双泽自由港五跳实录',
    (key) => labels[key] ?? '抵达 ' + key,
  )
}

export function chapters(folder, rawFile, out, title, label = (key) => key) {
  const dir = resolve(folder)
  const { marks, length } = JSON.parse(readFileSync(join(dir, 'timing.json'), 'utf8'))
  const meta = join(dir, 'voyage.ffmetadata')
  const tags = [';FFMETADATA1', 'title=' + title, 'artist=STARWAKE']
  for (const [i, [key, t]] of marks.entries()) {
    const start = i ? Math.round(t * 1000) : 0
    const end = Math.round((marks[i + 1]?.[1] ?? length) * 1000)
    if (end <= start) throw Error('Invalid timing for ' + key)
    tags.push('[CHAPTER]', 'TIMEBASE=1/1000', 'START=' + start, 'END=' + end, 'title=' + label(key))
  }
  writeFileSync(meta, tags.join('\n') + '\n')
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    resolve(rawFile),
    '-f',
    'ffmetadata',
    '-i',
    meta,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0',
    '-map_chapters',
    '1',
    '-map_metadata',
    '1',
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    resolve(out),
  ])
}
