import { harborLabel, harborName } from './berthspec.js'
// Orthographic orders use the published docking sphere, not the visible
// mesh or the location of a particular tower. Rotating the miniature only
// changes the view. The sector selects the actual inbound bearing and fix.
import { escapeHTML as esc, icon } from './icons.js'
import { berthAddress, standDistances } from './citadel.js'
import { standbySeconds } from './standby.js'
import { tau } from './propulsion.js'
import { stars } from './galaxy.js'

export function approachBand(km, drive) {
  const exit = Math.min(100, (drive?.cruise || 0) / 2)
  const coast = drive && exit ? exit * tau(drive) / 1000 : 0
  return { low: km - 2.5, high: km + 2.5, exit, coast, near: km - 2.5 - coast <= 10 }
}

export function fortLanding(root, s, site, plan) {
  const $ = (key) => root.querySelector(key)
  const entry = berthAddress(s, site)
  const seconds = standbySeconds(s, plan.to, entry.seconds).toFixed(1)
  const radius = site.rimM / 1000
  const drive = s.brief?.stats?.drive
  const { exit, coast } = approachBand(30, drive)
  const art = site.variant && Number.isInteger(site.variant) ? '/art/mill/' + site.variant + '.webp' : ''
  const time = seconds + ' 秒'
  const label = harborLabel(site)
  root.dataset.kind = 'citadel'
  root.dataset.way = plan.to
  root.dataset.site = site.id
  root.removeAttribute('data-lane')
  root.removeAttribute('data-adjusted')
  root.innerHTML = `<div class="fp-heading">${icon('tune', 16)}城塞落点<span></span>
    <button data-dismiss title="关闭 [Esc]" aria-label="关闭">${icon('close', 16)}</button></div>
    <div class="fp-leg">
      ${icon('habitat', 27)}<div><small>${esc(stars[plan.id].name)}　/　${label}</small><b>${esc(site.name)}</b></div>
      <div><small>含校准约 ${time}</small><strong>${esc(entry.distance)}</strong></div>
    </div>
    <div class="mo-section">
      <div class="mo-scene" aria-label="城塞边界与预计退出区间的径向示意">
        <canvas class="mo-dial" aria-hidden="true"></canvas>
        <div class="mo-model" data-mode="plate">
          ${art ? `<img src="${art}" alt="" draggable="false">` : ''}
        </div>
        <span class="mo-legend"><i></i>停靠 1 km<i></i>系留 10 km</span>
      </div>
      <div class="mo-readings">
        <div class="mo-target"><small>距城塞外缘</small><output aria-live="polite"></output></div>
        <div><small>预计退出范围</small><b data-envelope></b></div>
        <div><small>退出速度</small><b>${exit ? +exit.toFixed(1) + ' m/s' : '—'}</b></div>
        <div title="按退出速度和当前舰船冷态惯性估计，保持不操作"><small>预计继续滑行</small><b>${exit ? coast.toFixed(2) + ' km' : '—'}</b></div>
      </div>
    </div>
    <div class="mo-limits"><span>${icon('ruler', 15)}落距</span><span>${Number.isFinite(radius) ? '城塞半径 ' + radius + ' km　·　' : ''}落点偏差 ≤ 2.5 km</span></div>
    <div class="fp-slide"><button data-less title="缩短 1 km" aria-label="缩短 1 km">−</button>
      <input type="range" min="${plan.min}" max="${plan.max}" step="1" aria-label="距城塞外缘（公里）" autofocus>
      <button data-more title="增加 1 km" aria-label="增加 1 km">+</button></div>
    <div class="fp-options">${standDistances.map(n=>`<button data-km="${n}" aria-label="${n} 公里">${n}<span>km</span></button>`).join('')}</div>
    <div class="fp-state"><span class="fp-remaining"></span><span class="fp-cost"></span></div>
    <div class="fp-actions"><span class="fp-hint">抵达后将在站外滑行。需要停靠时选中${harborName(site)}按 D。</span>
      <button data-dismiss>取消</button><button data-begin>${icon('send', 16)}<span></span></button></div>`
  const stage = $('.mo-model')
  const canvas = $('.mo-dial')
  let current, disposed = false, viewer
  if (!s.saver && art) {
    import('./berthmodel.js').then(({ viewCitadel }) => {
      if (!disposed) viewer = viewCitadel(stage, site.variant)
    }).catch(() => { stage.dataset.mode = 'plate' })
  }
  function draw(km = current) {
    if (disposed || !km || !root.open) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (w < 1 || h < 1) return
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    const ctx = canvas.getContext('2d')
    ctx.scale(dpr, dpr)
    // Same distance scale for the rigid exterior and the tick bands.
    // Only the navigation cursor and its caption have a minimum pixel size.
    const R = radius > 0 ? radius : 50
    const scale = Math.min((h - 46) / (2 * (R + 12)), (w - 33) / (2 * R + 119))
    const rad = scale * R
    const x = (w - 104 * scale) / 2
    const y = (h - 12) / 2
    const at = x + rad + km * scale
    const edge = x + rad
    const xy = (a,b) => { ctx.beginPath(); ctx.moveTo(a,b) }
    const line = (a,b,color) => { ctx.strokeStyle=color; ctx.lineTo(a,b); ctx.stroke() }
    const circle = (a,b,r,color) => {
      ctx.beginPath()
      ctx.arc(a,b,r,0,Math.PI*2)
      ctx.strokeStyle=color
      ctx.stroke()
    }
    const rr = Math.max(1, rad)
    Object.assign(stage.style, { left: x - rr + 'px', top: y - rr + 'px', width: 2*rr+'px', height: 2*rr+'px' })
    ctx.lineWidth = 1
    for (let j=0; j<2; j++) {
      for (let n=-16; n<=16; n++) {
        if (j) { xy(x+n*24,0); line(x+n*24,h,'#84bbe50d') }
        else { xy(0,y+n*24); line(w,y+n*24,'#84bbe50d') }
      }
    }
    const outer = rad + 10 * scale
    ctx.lineWidth = scale * 10
    circle(x,y,rad+scale*5,'#7bc3ff1a')
    ctx.lineWidth = 1
    ctx.setLineDash([3,4])
    circle(x,y,outer,'#88c6ffb5')
    ctx.setLineDash([])
    ctx.lineWidth = Math.max(scale, 1.2)
    circle(x,y,rad+scale*.5,'#77dac4ea')
    ctx.lineWidth = 1
    for (let n=0; n<60; n++) {
      const a = n * Math.PI / 30
      const major = n % 5 === 0
      const far = outer + (major ? 7 : 3)
      xy(x+Math.cos(a)*(outer+2), y+Math.sin(a)*(outer+2))
      line(x+Math.cos(a)*far, y+Math.sin(a)*far, major ? '#75b0d3a9' : '#77bfeb5a')
    }
    xy(edge,y); line(at,y,'#ffc984')
    ctx.setLineDash([5,4])
    xy(at,y); line(w-8,y,'#efc2809c')
    ctx.setLineDash([])
    for(let i=0;i<=100;i+=5){
      const px = edge + scale * i
      xy(px,y+4)
      line(px,y+(i%10?7:11),'#adcfe076')
    }
    const glow = ctx.createRadialGradient(at,y,1,at,y,18)
    glow.addColorStop(0,'#ffaa3eb3')
    glow.addColorStop(1,'#ff751400')
    ctx.fillStyle=glow
    ctx.fillRect(at-18,y-18,36,36)
    circle(at,y,scale*2.5,'#ffe5ad')
    ctx.beginPath()
    ctx.moveTo(at-6,y); ctx.lineTo(at+4,y-4); ctx.lineTo(at+2,y); ctx.lineTo(at+4,y+4)
    ctx.fillStyle='#ffdaa0'
    ctx.fill()
    const tag = Math.max(edge+4, Math.min(w-70,at-20))
    xy(at,y-10); ctx.lineTo(at,y-26)
    line(tag+22,y-41,'#ffcb87b8')
    ctx.font='500 13px system-ui, sans-serif'
    ctx.fillText(km+' km',tag,y-47)
    ctx.fillStyle='#8db1c8'
    ctx.font='11px system-ui, sans-serif'
    ctx.fillText('退出点',tag,y-65)
    viewer?.resize()
  }
  function change(km) {
    current = km
    const {low, high, near} = approachBand(km, drive)
    root.dataset.range = km
    $('input').value = km
    $('input').setAttribute('aria-valuetext', '距城塞外缘 ' + km + ' 公里')
    $('output').textContent = km + ' km'
    $('[data-envelope]').textContent = low + ' – ' + high + ' km'
    $('[data-less]').disabled = km <= plan.min
    $('[data-more]').disabled = km >= plan.max
    for (const b of root.querySelectorAll('[data-km]')) b.setAttribute('aria-pressed', +b.dataset.km === km)
    $('.fp-remaining').textContent = near ? '可能进入系留范围，请确认系留状态。' : '落点在系留范围外，无系留保护。'
    $('.fp-remaining').classList.toggle('pending', !near)
    $('[data-begin] span').textContent = '仅折航 · ' + km + ' km'
    draw(km)
  }
  function dispose() {
    disposed = true
    viewer?.close()
    delete root.dataset.site
  }
  const matches = x => x && x.id === site.id && x.port === site.port &&
    x.variant === site.variant && x.rimM === site.rimM && x.name === site.name && x.restricted === site.restricted
  return { change, draw, matches, dispose }
}
