import { icon } from './icons.js'

// Distances and speeds are independent measurements from the authoritative
// flight controller. Interpolate only between adjacent samples. Never
// extrapolate the final velocity into the hangar, or create a braking phase.
export function approachAt(points,tick) {
  if(tick<=0) return points[0]
  const i=points.findIndex(p=>p[0]>=tick)
  if(i<0)return points.at(-1)
  if(points[i][0]===tick)return points[i]
  const a=points[i-1],b=points[i]
  const t=(tick-a[0])/(b[0]-a[0])
  return a.map((n,k)=>{
    if(k===0)return tick
    // North is both 0 and 360 degrees. Take the short turn across it.
    const delta=k===6?(b[k]-n+54000)%36000-18000:b[k]-n
    return n+t*delta
  })
}
export function profileChart(r) {
  const points=r.path
  const offset=Math.min(...points.map(a=>a[1]))
  const diff=Math.max(1,...points.map(a=>a[1]-offset))
  const fast=Math.max(1,...points.map(a=>a[2]))
  function x(t){return 1000*t/r.ticks}
  const build=fn=>points.map(a=>x(a[0]).toFixed(2)+','+fn(a).toFixed(2)).join(' ')
  return {
    range:build(a=>92-(a[1]-offset)*82/diff),
    speed:build(a=>92-a[2]*82/fast),
    ticks:points.map(a=>x(a[0])/10),
  }
}
// Orthographic projection of the local motion, used while meshes are
// loading, in low power mode and if WebGL is unavailable. The first axis
// follows the start/end chord. The second follows the largest deviation.
// Both axes have the same scale, so a straight flight stays straight.
export function approachProjection(points) {
  const sub=(a,b)=>a.map((n,i)=>n-b[i])
  const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0)
  const unit=a=>a.map(n=>n/(Math.hypot(...a)||1))
  const longest=vs=>vs.reduce((a,b)=>dot(a,a)>dot(b,b)?a:b)
  const origin=points[0].slice(3,6)
  const local=p=>sub(p.slice(3,6),origin)
  const all=points.map(local)
  const last=all.at(-1)
  const along=unit(dot(last,last)?last:longest(all))
  const across=unit(longest(all.map(p=>sub(p,along.map(d=>d*dot(p,along))))))
  const xs=all.map(p=>dot(p,along)),ys=all.map(p=>dot(p,across))
  const mid=a=>(Math.max(...a)+Math.min(...a))*.5
  const span=a=>Math.max(...a)-Math.min(...a)
  const x=mid(xs),y=mid(ys)
  const scale=Math.min(364/Math.max(1,span(xs)),106/Math.max(1,span(ys)))
  function project(point){
    const p=local(point)
    return [210+scale*(dot(p,along)-x),82-scale*(y-dot(p,across))]
  }
  return {project,outline:points.map(p=>project(p).map(n=>n.toFixed(2)).join(',')).join(' ')}
}
function projection(r){
  const map=approachProjection(r.path)
  const [a,b]=map.project(r.path[0]),[x,y]=map.project(r.path.at(-1))
  return `<svg viewBox="0 0 420 164" class="visit-path" aria-hidden="true">
   <path d="M${a} 8V156M${x} 8V156" stroke="#8de2f445" stroke-dasharray="3 4"/>
   <polyline points="${map.outline}" fill="none" stroke="#76c3d3" stroke-width="1.5" stroke-dasharray="5 3"/>
   <circle cx="${a}" cy="${b}" r="4" fill="#081828" stroke="#7ddbd6"/>
   <circle cx="${x}" cy="${y}" r="12" fill="none" stroke="#fdd28f"/>
   <circle cx="${x}" cy="${y}" r="16" fill="none" stroke="#fdd28f80"/>
   <g data-dot><circle r="12" fill="#78e7e439"/><circle r="5" fill="#b7f8ee" stroke="#297585"/></g>
  </svg>`
}

export function plotApproach(r) {
  const chart=profileChart(r)
  const rate=r.ticks>400?8:r.ticks>95?4:1
  return `<section class="visit-plot" data-persist data-key="plot-${r.at}-${r.ticks}" aria-label="接近过程回放">
   <header><b>最后接近</b><small>服务端采样 · ${r.path.length} 点</small></header>
   <div class="visit-stage">
     <div class="visit-space">${projection(r)}</div>
     <div class="visit-focus"><span>距离</span><b data-gap></b><span>航速</span><b data-speed></b></div>
     <div class="visit-vantage"><small data-camera>航迹投影</small><button type="button" data-view hidden>切换视角</button></div>
   </div>
   <div class="visit-series">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon class="visit-fill" points="0,100 ${chart.range} 1000,100"></polygon>
      <polyline points="${chart.range}" class="visit-line-range" vector-effect="non-scaling-stroke"></polyline>
      <polyline points="${chart.speed}" class="visit-line-speed" vector-effect="non-scaling-stroke"></polyline>
    </svg>
    <div class="visit-stops">${chart.ticks.map(t=>`<i style="left:${t.toFixed(4)}%"></i>`).join('')}</div>
    <i class="visit-marker"></i>
    <input type="range" value="0" min="0" step="1" max="${r.ticks}" aria-label="接近回放时间">
   </div>
   <div class="visit-controls">
    <button type="button" data-run>${icon('right',14)} 回放</button>
    <button type="button" data-rate title="回放倍率" aria-label="切换回放倍率">${rate}×</button>
    <output></output>
    <span><i></i>距离</span><span><i></i>航速</span>
   </div>
   <small class="visit-caption">拖动曲线查看记录。两条曲线各用独立刻度，采样点之间按直线插值。${r.ticks===1?'本次接入只用了 0.2 秒。':''}</small>
  </section>`
}
const fmt=n=>Math.round(n).toLocaleString('en-US')
const seconds=t=>(t/5).toFixed(1)
export function attachPlot(root,r,s) {
  if(!root||root.dataset.mounted)return
  root.dataset.mounted='true'
  const find=q=>root.querySelector(q)
  const {project}=approachProjection(r.path)
  const dot=find('[data-dot]')
  const slider=find('input')
  const play=find('[data-run]')
  const pace=find('[data-rate]')
  const panel=root.closest('dialog')
  let rate=parseInt(pace.textContent,10)
  let live=true,view,started=0,time=0,now=0,frame=0,running=false
  const active=()=>root.isConnected&&(!panel||panel.open&&!panel.classList.contains('folded'))
  function draw(t) {
    now=Math.min(r.ticks,Math.max(t,0))
    const point=approachAt(r.path,now)
    slider.value=String(Math.round(now))
    find('.visit-series').style.setProperty('--step',100*now/r.ticks+'%')
    const detail=fmt(point[1])+' m'
    const speed=fmt(point[2])+' m/s'
    const part=seconds(now)+' / '+seconds(r.ticks)+' s'
    find('[data-gap]').textContent=now===0&&r.outside?'略超 1 km':detail
    find('[data-speed]').textContent=speed
    find('output').textContent=part
    slider.setAttribute('aria-valuetext',part+' · '+detail+' · '+speed)
    dot.setAttribute('transform','translate('+project(point).join(' ')+')')
    view?.show(point)
  }
  function stop() {
    running=false
    cancelAnimationFrame(frame)
    play.textContent=now===r.ticks?'再看一次':'回放'
  }
  function playFrame(t) {
    if(!running||!live)return
    if(!active()||document.hidden)return stop()
    draw(time+Math.max(0,t-started)*rate/200)
    if(now>=r.ticks)stop()
    else frame=requestAnimationFrame(playFrame)
  }
  function toggle() {
    if(running)return stop()
    if(now===r.ticks)draw(0)
    started=performance.now()
    time=now
    running=true
    play.textContent='暂停'
    frame=requestAnimationFrame(playFrame)
  }
  play.onclick=toggle
  pace.onclick=()=>{
    time=now
    started=performance.now()
    rate=({1:2,2:4,4:8,8:16,16:1})[rate]||1
    pace.textContent=rate+'×'
  }
  slider.oninput=()=>{draw(+slider.value);stop()}
  function hide(){
    if(document.hidden){stop();view?.pause?.()}
    else if(active())view?.show(approachAt(r.path,now))
  }
  document.addEventListener('visibilitychange',hide)
  const cleanup=()=>{
    if(!live)return
    live=false
    stop()
    view?.destroy()
    document.removeEventListener('visibilitychange',hide)
    watch.disconnect()
    slider.oninput=pace.onclick=play.onclick=null
    delete root.dataset.mounted
  }
  const watch=new MutationObserver((updates)=>{
    if(!root.isConnected||panel&&!panel.open)return cleanup()
    if(!updates.some(x=>x.target===panel&&x.type==='attributes'))return
    if(!active()){stop();view?.pause?.()}
    else view?.show(approachAt(r.path,now))
  })
  if(panel)watch.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['open','class']})
  draw(0)
  if(!s.saver&&r.path.length){
    import('./portcamera.js').then(({landingView})=>{
      if(!live||!root.isConnected||panel&&!panel.open)return
      view=landingView(root,r,s)
      if(active())view?.show(approachAt(r.path,now))
    }).catch(()=>{if(live)find('[data-camera]').textContent='航迹投影'})
  }
}
