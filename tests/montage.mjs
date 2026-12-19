// A normal-speed crossing with chapter stops, followed by four sightseeing cuts.
// The inputs are unmodified private browser recordings made with footage.mjs.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const dir = process.env.SW_TEST_ARTIFACTS
if (!dir) throw Error('Set SW_TEST_ARTIFACTS to the folder containing the footage')
const dest = resolve(process.argv[2] || 'docs/orbits.mp4')
const shots = ['transit', 'dunes', 'orchid', 'pilgrim', 'event']
const captions = {
  transit: '曙光星系 · 启航',
  chart: '星域地貌与风筝座',
  ruler: '从信风测量落帆',
  security: '去钛湾的两条航线',
  timing: '五跳先到港',
  doors: '远山群岛与双泽自由港',
  'orbital view': '曙光 III-1 · 测距与独立门区',
  auto: '自动导航',
  cross: '折航 39.71 AU',
  approach: '接近星门',
  arrival: '长夜之冠',
  dunes: '曙光 IV-1 · 月影',
  orchid: '药师 · 紫色星云',
  pilgrim: '回声墓地 · 断裂的方舟',
  event: '烬海 · 引力透镜',
}
const filters = [],
  chapters = [],
  inputs = []
const dissolve = 36 // frames at 60 Hz
let frames = 0
const seconds = (f) => (f / 60).toFixed(6)
shots.forEach((shot, i) => {
  const src = join(dir, shot + '.mp4')
  inputs.push('-i', src)
  const {
    streams: [{ nb_frames: n, r_frame_rate: fps }],
  } = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_frames,r_frame_rate',
      '-of',
      'json',
      src,
    ]),
  )
  if (!Number.isInteger(+n) || +n <= 2 * dissolve || fps !== '60/1')
    throw Error(src + ' must be 60fps and longer than 1.2s')
  const { marks } = JSON.parse(readFileSync(join(dir, shot, 'timing.json')))
  const offset = frames - (i ? dissolve : 0)
  for (const [key, t] of marks) {
    if (!captions[key]) throw Error('Unknown chapter ' + key)
    chapters.push([
      chapters.length === 0 ? 0 : Math.round((offset + (i ? dissolve / 2 : 0)) / 0.06 + t * 1000),
      captions[key],
    ])
  }
  frames = offset + Number(n)
  filters.push(`[${i}:v]settb=AVTB,setpts=PTS-STARTPTS,format=yuv444p[${i ? 'in' : 'out'}v${i}]`)
  filters.push(
    `[${i}:a]aresample=48000,asetpts=PTS-STARTPTS,apad,atrim=end_sample=${800 * n}[${i ? 'in' : 'out'}a${i}]`,
  )
  if (i) {
    filters.push(
      `[outv${i - 1}][inv${i}]xfade=transition=fade:duration=${seconds(dissolve)}:offset=${seconds(offset)}[outv${i}]`,
    )
    filters.push(`[outa${i - 1}][ina${i}]acrossfade=ns=${dissolve * 800}:c1=tri:c2=tri[outa${i}]`)
  }
})
const k = shots.length - 1
const fade = seconds(frames - 75)
filters.push(`[outv${k}]fade=t=in:st=0:d=0.35,fade=t=out:st=${fade}:d=1.25,format=yuv420p[video]`)
filters.push(
  `[outa${k}]volume=6dB,alimiter=limit=0.92:level=0:latency=1,afade=t=in:st=0:d=0.35,afade=t=out:st=${fade}:d=1.25[audio]`,
)
const meta = join(dir, 'film.ffmetadata')
const tags = [';FFMETADATA1', 'title=星潮 · 曙光出发', 'artist=STARWAKE']
chapters.forEach(([start, label], i) => {
  const end = chapters[i + 1]?.[0] ?? Math.round(frames / 0.06)
  if (end <= start) throw Error('Invalid chapter ' + label)
  tags.push('[CHAPTER]', 'TIMEBASE=1/1000', 'START=' + start, 'END=' + end, 'title=' + label)
})
writeFileSync(meta, tags.join('\n') + '\n')
console.log(chapters, frames, seconds(frames))
execFileSync('ffmpeg', [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-filter_complex_threads',
  '5',
  ...inputs,
  '-f',
  'ffmetadata',
  '-i',
  meta,
  '-filter_complex',
  filters.join(';'),
  '-map',
  '[video]',
  '-map',
  '[audio]',
  '-map_metadata',
  String(shots.length),
  '-map_chapters',
  String(shots.length),
  '-r',
  '60',
  '-c:v',
  'libx264',
  '-preset',
  'fast',
  '-crf',
  '19.5',
  '-pix_fmt',
  'yuv420p',
  '-threads',
  '10',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-movflags',
  '+faststart',
  '-shortest',
  dest,
])
console.log('Saved', dest)
