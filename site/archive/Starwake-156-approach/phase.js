(() => {
 const {ships,voyages}=window.measuredLanding
 const $=key=>document.getElementById(key)
 const write=(key,text)=>{$(key).textContent=text}
 const num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
 const metres=n=>num(n)+' m'
 const seconds=t=>(t/5).toFixed(1)+' 秒'
 const video=$('film')
 const time=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0')
 const root='Starwake-156-approach/'
 const choices=[...document.querySelectorAll('[data-voyage]')]
 const rates=[1,.25,2]
 let current,marks,rate=0
 function draw(){
  const t=video.currentTime, r=current, sun=r.name==='sun', hold=r.name==='hold'
  const j=r.legend.findLastIndex(x=>x[0]<=t+.0001)
  const e=r.legend[j]
  const docked=e?.[3]==='docked'
  const brake=e?.[3]==='brake'
  const title=!e?'末段减速':docked?sun?'完成接近，获准停靠':'圈内接入':hold?e[2]?'留在站外滑行':'在站外停稳':brake?'制动靠泊':'圈外自动接近'
  let detail
  if (!e) detail=hold?'已撤销停靠申请。航线、落点和退出速度与上一趟相同。':sun?'退出点在停靠圈外，距离圈边还有 1,819 米。':'退出点位于停靠圈内。本趟已申请到达后自动停靠。'
  else if (docked) detail=sun?'完成 77 秒的常规推进后进入机库，站内服务已开放。':'退出折航后的下一个模拟步已停靠。后续画面是入库镜头。'
  else if (hold) detail=e[2]?'船已经在圈内。没有停靠指令，惯性让它继续滑行。':'停在距外缘 675 米处。想进库时选中城塞，再按 D。'
  else detail=brake?'舰船正在减速。距离按米取整，最终以服务端的停靠回执为准。':'按船体质量和惯性继续前进。达到停靠距离时还要核对权限。'
  write('phase',title)
  write('explain',detail)
  write('offset',time(t))
  write('range-label',docked?'接入位置':e?'距城塞外缘':'退出落点')
  write('speed-label',docked||!e?'退出航速':'当前航速')
  write('gap',metres(e?e[1]:r.drop))
  write('velocity',num(docked||!e?r.speed:e[2])+' m/s')
  write('intent',hold?'已撤销':docked?'已获准':'自动停靠')
  const selected=Math.max(0,r.anchors.findLastIndex(([label,start])=>start<=t+.02))
  marks.forEach((b,i)=>{if(i===selected)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')})
 }
 function launch(key){
  video.pause()
  current=voyages[key]
  const r=current
  choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.voyage===key)))
  video.poster=root+key+'.jpg'
  video.src=root+key+'.mp4'
  video.load()
  video.playbackRate=rates[rate]
  $('download').href=video.src
  marks=r.anchors.map(([label,at])=>{
   const b=document.createElement('button')
   b.type='button'
   const v=document.createElement('i')
   v.textContent=time(at)
   b.append(v,label)
   b.onclick=()=>{video.pause();video.currentTime=at;draw()}
   return b
  })
  $('cue').replaceChildren(...marks)
  const a=key==='ring',b=key==='hold'
  write('result',a?'巡光者　·　圈内接入':b?'巡光者　·　停在站外':'太阳熔炉　·　自动接近')
  write('sum',(b?'校准与折航共 ':'全程 ')+seconds(r.ticks.reduce((u,v)=>u+v,0)))
  const labels=['校准','折航',a?'接入':b?'停靠':'接近']
  const line=document.querySelector('.r-line'),cols=document.querySelector('.slices')
  line.replaceChildren();cols.replaceChildren()
  r.ticks.forEach((v,i)=>{
   const bar=document.createElement('i'),col=document.createElement('li'),d=document.createElement('b')
   bar.style.flexGrow=v
   d.textContent=v?seconds(v):'已撤销'
   col.append(labels[i],d)
   line.append(bar);cols.append(col)
  })
  write('reason',a?'退出时已经在 1 公里圈内。对比「中途撤销停靠」，仅改变停靠指令就能留在站外。':b?'退出后船速从 100 m/s 逐渐降为零。停稳前继续滑行了约 179 米。没有生成停靠回执。':'退出时距离外缘 2,819 米，船以常规推进接近并制动，在距外缘 1,000 米处完成停靠。')
  draw()
 }
 for(const b of choices)b.onclick=()=>{if(current.name!==b.dataset.voyage)launch(b.dataset.voyage)}
 $('start').onclick=async()=>{
  if(!video.paused){video.pause();return}
  if(video.ended)video.currentTime=0
  try{await video.play()}catch(e){if(e.name!=='AbortError')write('explain','本地录像暂时无法播放，可用下方链接保存后查看。')}
 }
 $('rate').onclick=()=>{
  rate=(rate+1)%rates.length
  video.defaultPlaybackRate=video.playbackRate=rates[rate]
  write('rate', ['原速 1×','慢放 0.25×','快放 2×'][rate])
 }
 let request
 function pulse(){
  draw()
  if (!video.paused) request=requestAnimationFrame(pulse)
 }
 function action(){
  write('start',video.ended?'重新播放':video.paused?'播放实录':'暂停播放')
  cancelAnimationFrame(request)
  if(!video.paused)request=requestAnimationFrame(pulse)
  else draw()
 }
 for(const ev of ['pause','play','ended','loadedmetadata'])video.addEventListener(ev,action)
 for(const ev of ['timeupdate','seeking','seeked'])video.addEventListener(ev,draw)
 launch('ring')
 const select=$('pick')
 const groups=new Map()
 for(const item of ships){
  if(!groups.has(item.family)){
   const group=document.createElement('optgroup')
   group.label=item.family;groups.set(item.family,group);select.append(group)
  }
  const option=document.createElement('option')
  option.textContent=item.name+'　'+item.code
  option.value=item.order
  groups.get(item.family).append(option)
 }
 const buttons=document.querySelectorAll('[data-index]')
 const interval=document.querySelector('.interval'),gauge=document.querySelector('.gauge')
 function choose(i){
  const h=ships[i]
  select.value=i
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.index===i)))
  $('ship').src=root+'vessels/'+i+'.webp'
  $('ship').alt=h.name+' 舰体外观'
  write('family',h.family+'　/　'+h.code)
  write('count','圈内 '+num(h.inside)+' / 8,192')
  write('headline',h.inside? h.name+' · '+(h.inside/8192*100).toFixed(1)+'% 的落点在圈内':h.name+' · 本组落点全部在圈外')
  const range=(u,v)=>metres(u)+' – '+metres(v)
  write('window',range(h.near,h.far))
  write('mid',metres(h.mid))
  write('exit',num(h.exit)+' m/s')
  write('coast',metres(h.coast))
  write('stand',range(...h.hold))
  gauge.setAttribute('aria-label',h.name+'，近端范围 '+range(h.near,h.far)+'，中位数 '+metres(h.mid))
  const length=5000
  gauge.style.setProperty('--cut','20%')
  interval.style.left=h.near/length*100+'%'
  interval.style.width=(h.far-h.near)/length*100+'%'
  interval.firstElementChild.style.left=(h.mid-h.near)/(h.far-h.near)*100+'%'
 }
 for (let n=0;n<=5;n++){
  const s=document.createElement('i')
  s.textContent=String(n);document.querySelector('.units').append(s)
 }
 select.onchange=()=>choose(+select.value)
 buttons.forEach(b=>b.onclick=()=>choose(+b.dataset.index))
 choose(152)
})()
